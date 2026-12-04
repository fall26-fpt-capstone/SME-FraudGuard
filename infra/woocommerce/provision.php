<?php
if (!defined('WP_CLI') || !WP_CLI || wp_get_environment_type() !== 'local') {
    throw new RuntimeException('Provisioning is limited to the local CLI environment.');
}
if (get_option('miu_mart_demo_provisioned')) {
    WP_CLI::success('Shop already provisioned; existing products, stock, orders and settings were preserved.');
    return;
}

foreach ([
    'blogdescription' => 'Thức ăn cho mèo · Cửa hàng thử nghiệm',
    'blog_public' => '0',
    'timezone_string' => 'Asia/Ho_Chi_Minh',
    'woocommerce_default_country' => 'VN',
    'woocommerce_currency' => 'VND',
    'woocommerce_price_num_decimals' => '0',
    'woocommerce_price_thousand_sep' => '.',
    'woocommerce_price_decimal_sep' => ',',
    'woocommerce_currency_pos' => 'right_space',
    'woocommerce_weight_unit' => 'kg',
    'woocommerce_dimension_unit' => 'cm',
    'woocommerce_allowed_countries' => 'specific',
    'woocommerce_specific_allowed_countries' => ['VN'],
    'woocommerce_ship_to_countries' => '',
    'woocommerce_default_customer_address' => 'base',
    'woocommerce_calc_taxes' => 'no',
    'woocommerce_manage_stock' => 'yes',
    'woocommerce_enable_guest_checkout' => 'yes',
    'woocommerce_enable_signup_and_login_from_checkout' => 'yes',
    'woocommerce_enable_myaccount_registration' => 'yes',
    'woocommerce_registration_generate_password' => 'no',
    'woocommerce_cod_settings' => [
        'enabled' => 'yes', 'title' => 'Thanh toán khi nhận hàng (COD)',
        'description' => 'Thanh toán khi nhận hàng. Đây là đơn đặt thử, không giao hàng hoặc thu tiền thật.',
        'instructions' => 'Đơn thử nghiệm đã được ghi nhận, không cần thanh toán.',
    ],
    'woocommerce_demo_store' => 'yes',
    'woocommerce_demo_store_notice' => 'Cửa hàng thử nghiệm Miu Mart. Không giao hàng hoặc thu tiền thật.',
    'woocommerce_coming_soon' => 'no',
    'woocommerce_onboarding_profile' => ['completed' => true, 'skipped' => true],
    'woocommerce_task_list_hidden' => 'yes',
] as $key => $value) {
    update_option($key, $value);
}

WC_Install::create_pages();
wp_update_post(['ID' => wc_get_page_id('shop'), 'post_title' => 'Thức ăn cho mèo']);
wp_update_post(['ID' => wc_get_page_id('cart'), 'post_title' => 'Giỏ hàng']);
wp_update_post(['ID' => wc_get_page_id('checkout'), 'post_title' => 'Thanh toán']);
wp_update_post(['ID' => wc_get_page_id('myaccount'), 'post_title' => 'Tài khoản']);
update_option('show_on_front', 'page');
update_option('page_on_front', wc_get_page_id('shop'));

$zones = WC_Shipping_Zones::get_zones();
$zone = null;
foreach ($zones as $existing) {
    if ($existing['zone_name'] === 'Việt Nam') { $zone = new WC_Shipping_Zone($existing['zone_id']); break; }
}
if (!$zone) {
    $zone = new WC_Shipping_Zone();
    $zone->set_zone_name('Việt Nam');
    $zone->set_zone_order(0);
    $zone->add_location('VN', 'country');
    $zone->save();
    $method_id = $zone->add_shipping_method('flat_rate');
    update_option('woocommerce_flat_rate_' . $method_id . '_settings', [
        'title' => 'Giao hàng tiêu chuẩn', 'tax_status' => 'none', 'cost' => '25000',
    ]);
}

$catalog = json_decode(file_get_contents('/workspace/catalog.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($catalog as $item) {
    if (wc_get_product_id_by_sku($item['sku'])) { continue; }
    $term = term_exists($item['category'], 'product_cat');
    if (!$term) { $term = wp_insert_term($item['category'], 'product_cat'); }
    if (is_wp_error($term)) { throw new RuntimeException($term->get_error_message()); }
    $product = new WC_Product_Simple();
    $product->set_name($item['name']);
    $product->set_sku($item['sku']);
    $product->set_status('publish');
    $product->set_catalog_visibility('visible');
    $product->set_regular_price($item['price']);
    $product->set_manage_stock(true);
    $product->set_stock_quantity($item['stock']);
    $product->set_backorders('no');
    $product->set_weight($item['weight']);
    $product->set_category_ids([(int) $term['term_id']]);
    $product->set_description($item['description']);
    $product->set_short_description($item['description']);
    $product->save();
}

$menu = wp_get_nav_menu_object('Miu Mart');
$menu_id = $menu ? $menu->term_id : wp_create_nav_menu('Miu Mart');
if (is_wp_error($menu_id)) { throw new RuntimeException($menu_id->get_error_message()); }
if (!wp_get_nav_menu_items($menu_id)) {
    foreach (['shop', 'cart', 'myaccount'] as $page) {
        wp_update_nav_menu_item($menu_id, 0, [
            'menu-item-object-id' => wc_get_page_id($page), 'menu-item-object' => 'page',
            'menu-item-type' => 'post_type', 'menu-item-status' => 'publish',
        ]);
    }
}
$locations = get_theme_mod('nav_menu_locations', []);
$locations['primary'] = $menu_id;
$locations['handheld'] = $menu_id;
set_theme_mod('nav_menu_locations', $locations);
update_option('miu_mart_demo_provisioned', 1);
WP_CLI::success('Provisioned Miu Mart: 8 sample cat-food products, VND, Vietnam shipping and COD.');
