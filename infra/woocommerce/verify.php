<?php
if (!defined('WP_CLI') || !WP_CLI || wp_get_environment_type() !== 'local') {
    throw new RuntimeException('Verification is limited to the local CLI environment.');
}
function miu_check($condition, $message) {
    if (!$condition) { WP_CLI::error($message); }
}

miu_check(class_exists('WooCommerce'), 'WooCommerce must be active.');
miu_check(WC_VERSION === getenv('WOOCOMMERCE_VERSION'), 'Review the WooCommerce version change explicitly.');
miu_check(wp_get_theme('storefront')->get('Version') === getenv('STOREFRONT_VERSION'), 'Review the Storefront version change explicitly.');
miu_check(get_template() === 'storefront' && in_array(get_stylesheet(), ['storefront', 'miu-mart'], true),
    'Storefront or its Miu Mart child theme must be active.');
miu_check(get_locale() === 'vi', 'The store must use Vietnamese.');
miu_check(get_woocommerce_currency() === 'VND', 'The store must use VND.');
miu_check(get_option('woocommerce_manage_stock') === 'yes', 'Stock management must be enabled.');
miu_check(get_option('woocommerce_enable_guest_checkout') === 'yes', 'Guest checkout must be enabled.');
miu_check(get_option('woocommerce_enable_myaccount_registration') === 'yes', 'Customer registration must be enabled.');
foreach (['shop', 'cart', 'checkout', 'myaccount'] as $page) {
    miu_check(get_post_status(wc_get_page_id($page)) === 'publish', "Missing published $page page.");
}
$gateways = WC()->payment_gateways()->payment_gateways();
$enabled = array_keys(array_filter($gateways, fn($gateway) => $gateway->enabled === 'yes'));
miu_check($enabled === ['cod'], 'COD must be the only enabled payment gateway.');
$shipping = WC_Shipping_Zones::get_zone_matching_package([
    'destination' => ['country' => 'VN', 'state' => '', 'postcode' => '', 'city' => 'Ho Chi Minh City'],
]);
$methods = $shipping->get_shipping_methods(true);
miu_check(count($methods) === 1, 'Vietnam must have one enabled shipping method.');
$method = reset($methods);
miu_check($method->id === 'flat_rate' && (float) $method->get_option('cost') === 25000.0,
    'Vietnam flat-rate shipping must be 25,000 VND.');
$catalog = json_decode(file_get_contents('/workspace/catalog.json'), true, 512, JSON_THROW_ON_ERROR);
miu_check(count($catalog) === 8 && count(array_unique(array_column($catalog, 'sku'))) === 8, 'Expected 8 unique catalogue SKUs.');
foreach ($catalog as $item) {
    $product = wc_get_product(wc_get_product_id_by_sku($item['sku']));
    miu_check($product && $product->is_type('simple') && $product->get_status() === 'publish', 'Missing simple product: ' . $item['sku']);
    miu_check($product->get_manage_stock() && !$product->backorders_allowed(), 'Stock rules missing: ' . $item['sku']);
    miu_check($product->get_stock_quantity() >= 0 && (float) $product->get_price() === (float) $item['price'],
        'Invalid price or negative inventory: ' . $item['sku']);
    if (get_stylesheet() === 'miu-mart') {
        miu_check($product->get_image_id() > 0 && is_file(get_attached_file($product->get_image_id())),
            'Missing imported product photograph: ' . $item['sku']);
    }
}
miu_check(wp_mail('nobody@example.test', 'Local mail guard check', 'Synthetic local check'), 'Local mail guard must intercept delivery.');
WP_CLI::success('Verified catalogue, published pages, Vietnamese/VND, COD, shipping, stock and local mail guard. No order or stock was changed.');
