<?php
/** Replay a paid synthetic local order; can create a FraudGuard transaction and detection result. */
if (wp_get_environment_type() !== 'local' || !class_exists('WC_Webhook')) {
    WP_CLI::error('Requires local WooCommerce.');
}
$id = (int) get_option('miu_fraudguard_order_updated_webhook_id',
    get_option('miu_fraudguard_sandbox_webhook_id', 0));
$hook = new WC_Webhook($id);
if (!$id || !$hook->get_id() || !miu_is_local_fraudguard_webhook($hook->get_delivery_url())) {
    WP_CLI::error('Configure the local enterprise ingestion connection first.');
}
$order_id = isset($args[0]) ? absint($args[0]) : 0;
$order = $order_id ? wc_get_order($order_id) : false;
if (!$order || !$order->has_status(['processing', 'completed']) || !$order->get_date_paid()) {
    WP_CLI::error('Supply an existing paid synthetic processing/completed order. Unpaid COD is not ingested.');
}
$receipts = [];
add_action('http_api_debug', function ($response, $context, $class, $request, $url) use (&$receipts, $hook) {
    if ($context !== 'response' || $url !== $hook->get_delivery_url()) {
        return;
    }
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) {
        $reason = is_wp_error($response) ? $response->get_error_code() : 'HTTP ' . wp_remote_retrieve_response_code($response);
        WP_CLI::error('Local webhook delivery failed (' . $reason . '). Inspect backend and WooCommerce delivery status.');
    }
    $body = json_decode(wp_remote_retrieve_body($response), true);
    if (!is_array($body) || !in_array($body['status'] ?? '', ['PROCESSED', 'DUPLICATE'], true)
            || empty($body['transaction']['id'])) {
        WP_CLI::error('Expected a paid-order ingestion receipt. Check activation, mapping and payment status.');
    }
    $receipts[] = $body;
}, 10, 5);
$hook->deliver($order_id);
$hook->deliver($order_id);
if (count($receipts) !== 2 || $receipts[0]['transaction']['id'] !== $receipts[1]['transaction']['id']
        || empty($receipts[1]['transaction']['duplicate'])) {
    WP_CLI::error('Replay did not return the same receipt.');
}
WP_CLI::success('Order #' . $order_id . ': two signed deliveries returned receipt ' . $receipts[0]['transaction']['id'] . '; replay deduplicated. Shop order unchanged; FraudGuard records may have been created.');
