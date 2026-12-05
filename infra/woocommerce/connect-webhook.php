<?php
/** Configure only the fictional local store's order.created transport-test connection. */
if (wp_get_environment_type() !== 'local' || !class_exists('WC_Webhook')) {
    WP_CLI::error('Requires local WooCommerce.');
}
$url = getenv('MIU_WEBHOOK_URL');
$secret = getenv('MIU_WEBHOOK_SECRET');
if (!$url || !miu_is_local_fraudguard_webhook($url) || !$secret || strlen($secret) < 32) {
    WP_CLI::error('Supply the local sandbox URL and a 32+ character secret through environment variables.');
}
$id = (int) get_option('miu_fraudguard_sandbox_webhook_id', 0);
$owner = get_user_by('login', getenv('SHOP_ADMIN_USER'));
if (!$owner || !user_can($owner, 'manage_woocommerce')) {
    WP_CLI::error('The existing shop administrator must own the webhook.');
}
$webhook = new WC_Webhook($id);
if ($id && !$webhook->get_id()) {
    WP_CLI::error('The saved webhook no longer exists; review its ID before creating another.');
}
$webhook->set_name('FraudGuard local transport test');
$webhook->set_topic('order.created');
$webhook->set_delivery_url($url);
$webhook->set_secret($secret);
$webhook->set_api_version(3);
$webhook->set_user_id($owner->ID);
$webhook->set_status('active');
$webhook->save();
update_option('miu_fraudguard_sandbox_webhook_id', $webhook->get_id(), false);
$ping = $webhook->deliver_ping();
if (is_wp_error($ping)) {
    $webhook->set_status('paused');
    $webhook->save();
    WP_CLI::error('Setup ping failed; connection paused. Start the configured backend and retry.');
}
WP_CLI::success('Webhook #' . $webhook->get_id() . ' active; setup ping succeeded. No order or production transaction created.');
