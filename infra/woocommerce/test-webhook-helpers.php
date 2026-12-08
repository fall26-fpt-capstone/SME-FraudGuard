<?php
/** Synthetic helper checks: no WordPress, network, orders or database writes. */
$options = ['miu_fraudguard_sandbox_webhook_id' => 7];
$hooks = [7 => ['id' => 7]];
$actions = [];
$paid = true;
$reply_mode = 'valid';
$deliveries = 0;
$fail_ping = false;
class WP_CLI {
    static function error($message) { throw new RuntimeException($message); }
    static function success($message) {}
}
function check($condition, $message) { if (!$condition) throw new RuntimeException($message); }
function wp_get_environment_type() { return 'local'; }
function wp_parse_url($url) { return parse_url($url); }
function add_filter(...$args) {}
function get_option($key, $fallback = false) { return $GLOBALS['options'][$key] ?? $fallback; }
function update_option($key, $value, ...$args) { $GLOBALS['options'][$key] = $value; }
function get_user_by(...$args) { return (object) ['ID' => 1]; }
function user_can(...$args) { return true; }
function is_wp_error($value) { return $value instanceof RuntimeException; }
function absint($value) { return abs((int) $value); }
function wc_get_order($id) {
    return new class {
        function has_status($statuses) { return true; }
        function get_date_paid() { return $GLOBALS['paid'] ? new DateTimeImmutable() : null; }
    };
}
function add_action($name, $callback, ...$args) { $GLOBALS['actions'][$name][] = $callback; }
function wp_remote_retrieve_response_code($response) { return $response['code']; }
function wp_remote_retrieve_body($response) { return $response['body']; }
class WC_Webhook {
    private array $data;
    function __construct($id) { $this->data = $GLOBALS['hooks'][$id] ?? []; }
    function get_id() { return $this->data['id'] ?? 0; }
    function get_delivery_url() { return $this->data['delivery_url'] ?? ''; }
    function __call($method, $arguments) {
        check(str_starts_with($method, 'set_'), 'Unexpected webhook call');
        $this->data[substr($method, 4)] = $arguments[0];
    }
    function save() {
        if (!$this->get_id()) $this->data['id'] = max(array_keys($GLOBALS['hooks'])) + 1;
        $GLOBALS['hooks'][$this->get_id()] = $this->data;
    }
    function deliver_ping() { return $GLOBALS['fail_ping'] ? new RuntimeException('Synthetic ping failure') : true; }
    function deliver($order) {
        $GLOBALS['deliveries']++;
        $second = $GLOBALS['deliveries'] === 2;
        $body = ['status' => $second ? 'DUPLICATE' : 'PROCESSED',
            'transaction' => ['id' => 'synthetic-transaction', 'duplicate' => $second]];
        if ($GLOBALS['reply_mode'] === 'different' && $second) $body['transaction']['id'] = 'another';
        if ($GLOBALS['reply_mode'] === 'not_duplicate') $body['transaction']['duplicate'] = false;
        if ($GLOBALS['reply_mode'] === 'unpaid') $body = ['status' => 'IGNORED_NOT_PAID', 'transaction' => null];
        foreach ($GLOBALS['actions']['http_api_debug'] ?? [] as $callback)
            $callback(['code' => 200, 'body' => json_encode($body)], 'response', '', [], $this->get_delivery_url());
    }
}
require __DIR__ . '/local-safety.php';
putenv('MIU_WEBHOOK_URL=http://host.docker.internal:8080/api/v1/ingestion/woocommerce/12345678-1234-1234-1234-123456789abc');
putenv('MIU_WEBHOOK_SECRET=synthetic-webhook-secret-longer-than-32');
require __DIR__ . '/connect-webhook.php';
check(count($hooks) === 2 && $hooks[7]['topic'] === 'order.created', 'Created hook must reuse old ID');
$updated = $options['miu_fraudguard_order_updated_webhook_id'];
check($hooks[$updated]['topic'] === 'order.updated', 'Paid updates need their own webhook');
require __DIR__ . '/connect-webhook.php';
check(count($hooks) === 2, 'Repeated setup must not duplicate hooks');
$fail_ping = true;
try { require __DIR__ . '/connect-webhook.php'; throw new LogicException('Expected ping failure'); }
catch (RuntimeException $error) { check(str_contains($error->getMessage(), 'paused'), 'Failed ping must pause the webhook'); }
check($hooks[7]['status'] === 'paused', 'Ping failure must persist paused state');
$fail_ping = false;
require __DIR__ . '/connect-webhook.php';
function replay($mode, $is_paid) {
    $GLOBALS['actions'] = [];
    $GLOBALS['deliveries'] = 0;
    $GLOBALS['reply_mode'] = $mode;
    $GLOBALS['paid'] = $is_paid;
    $args = [27];
    require __DIR__ . '/verify-webhook.php';
}
replay('valid', true);
check($deliveries === 2, 'Expected two signed delivery calls');
foreach (['different', 'not_duplicate', 'unpaid'] as $mode) {
    try { replay($mode, true); throw new LogicException('Expected invalid replay rejection'); }
    catch (RuntimeException $error) { /* The helper must reject invalid receipts. */ }
}
try { replay('valid', false); throw new LogicException('Expected unpaid COD rejection'); }
catch (RuntimeException $error) { check($deliveries === 0, 'Unpaid replay must stop before HTTP'); }
putenv('MIU_WEBHOOK_SECRET');
putenv('MIU_WEBHOOK_URL');
echo "Passed webhook setup reuse, both topics, ping failure, paid replay and duplicate checks.\n";
