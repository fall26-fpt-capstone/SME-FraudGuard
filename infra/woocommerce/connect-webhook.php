<?php
/** Configure the fictional local store's enterprise ingestion webhooks. */
if (wp_get_environment_type() !== 'local' || !class_exists('WC_Webhook')) {
    WP_CLI::error('Requires local WooCommerce.');
}
$url = getenv('MIU_WEBHOOK_URL');
$secret = getenv('MIU_WEBHOOK_SECRET');
if (!$url || !miu_is_local_fraudguard_webhook($url) || !$secret || strlen($secret) < 32) {
    WP_CLI::error('Supply the local ingestion URL and a 32+ character secret through environment variables.');
}
$owner = get_user_by('login', getenv('SHOP_ADMIN_USER'));
if (!$owner || !user_can($owner, 'manage_woocommerce')) {
    WP_CLI::error('The existing shop administrator must own the webhooks.');
}
// Reuse the saved created-hook ID from older local setups instead of duplicating it.
foreach (['order.created' => 'miu_fraudguard_sandbox_webhook_id',
          'order.updated' => 'miu_fraudguard_order_updated_webhook_id'] as $topic => $option) {
    $id = (int) get_option($option, 0);
    $webhook = new WC_Webhook($id);
    if ($id && !$webhook->get_id()) {
        WP_CLI::error('A saved webhook no longer exists; review its ID before creating another.');
    }
    $webhook->set_name('FraudGuard local ingestion: ' . $topic);
    $webhook->set_topic($topic);
    $webhook->set_delivery_url($url);
    $webhook->set_secret($secret);
    $webhook->set_api_version(3);
    $webhook->set_user_id($owner->ID);
    $webhook->set_status('active');
    $webhook->save();
    update_option($option, $webhook->get_id(), false);
    $ping = $webhook->deliver_ping();
    if (is_wp_error($ping)) {
        $webhook->set_status('paused');
        $webhook->save();
        WP_CLI::error('Setup ping failed; this webhook is paused. Check the backend connection and retry.');
    }
    WP_CLI::success($topic . ' webhook #' . $webhook->get_id() . ' active; setup ping succeeded. No transaction created.');
}
