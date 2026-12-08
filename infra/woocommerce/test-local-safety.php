<?php
/** Pure URL guard checks; no WordPress installation or outgoing HTTP required. */
function wp_get_environment_type() { return 'local'; }
function add_filter(...$args) {}
function wp_parse_url($url) { return parse_url($url); }
require __DIR__ . '/local-safety.php';
$id = '12345678-1234-1234-1234-123456789abc';
$base = 'http://host.docker.internal:8080';
$cases = [
    "$base/api/v1/sandbox/webhooks/woocommerce/$id" => false,
    "$base/api/v1/ingestion/woocommerce/$id" => true,
    "$base/api/v1/ingestion/woocommerce/$id?extra=1" => false,
    "$base/api/v1/ingestion/woocommerce/$id#fragment" => false,
    "$base/api/v1/ingestion/woocommerce/invalid" => false,
    "http://localhost:8080/api/v1/ingestion/woocommerce/$id" => false,
    "http://user:pass@host.docker.internal:8080/api/v1/ingestion/woocommerce/$id" => false,
    "http://host.docker.internal:8081/api/v1/ingestion/woocommerce/$id" => false,
    "$base/api/v1/transactions" => false,
];
foreach ($cases as $url => $expected) {
    if ((bool) miu_is_local_fraudguard_webhook($url) !== $expected) {
        fwrite(STDERR, "URL guard check failed\n");
        exit(1);
    }
}
echo 'Passed ' . count($cases) . " local webhook URL checks.\n";
