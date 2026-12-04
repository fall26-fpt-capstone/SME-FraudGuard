<?php
if (!defined('WP_CLI') || !WP_CLI || wp_get_environment_type() !== 'local') {
    throw new RuntimeException('Design installation is limited to the local CLI environment.');
}

function miu_business_state() {
    $products = [];
    foreach (wc_get_products(['limit' => -1, 'status' => 'publish', 'orderby' => 'ID', 'order' => 'ASC']) as $product) {
        $products[$product->get_id()] = [$product->get_sku(), $product->get_price(), $product->get_stock_quantity()];
    }
    $orders = [];
    foreach (wc_get_orders(['limit' => -1, 'orderby' => 'ID', 'order' => 'ASC']) as $order) {
        $orders[$order->get_id()] = [$order->get_status(), $order->get_total(), $order->get_payment_method()];
    }
    return [$products, $orders];
}

$before = miu_business_state();
$theme = wp_get_theme('miu-mart');
if (!$theme->exists() || $theme->parent()->get_stylesheet() !== 'storefront') {
    WP_CLI::error('Mount the Miu Mart child theme through compose.yaml before applying the design.');
}
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';
require_once ABSPATH . 'wp-admin/includes/image.php';

$images = json_decode(file_get_contents('/workspace/theme/assets/images/catalog-images.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($images as $sku => $filename) {
    $product = wc_get_product(wc_get_product_id_by_sku($sku));
    if (!$product) { WP_CLI::error('Missing product: ' . $sku); }
    $source = '/workspace/theme/assets/images/' . basename($filename);
    if (!is_file($source)) { WP_CLI::error('Missing image: ' . $filename); }
    $hash = hash_file('sha256', $source);
    $existing = get_posts(['post_type' => 'attachment', 'post_status' => 'inherit', 'posts_per_page' => 1,
        'fields' => 'ids', 'meta_key' => '_miu_image_hash', 'meta_value' => $hash]);
    if ($existing && is_file(get_attached_file($existing[0]))) {
        $attachment_id = $existing[0];
    } else {
        $temporary = wp_tempnam($source);
        if (!$temporary || !copy($source, $temporary)) { WP_CLI::error('Cannot stage product image.'); }
        $attachment_id = media_handle_sideload(['name' => basename($source), 'tmp_name' => $temporary], 0, $product->get_name());
        if (is_wp_error($attachment_id)) {
            if (is_file($temporary)) { unlink($temporary); }
            WP_CLI::error($attachment_id->get_error_message());
        }
        update_post_meta($attachment_id, '_miu_image_hash', $hash);
        update_post_meta($attachment_id, '_wp_attachment_image_alt', $product->get_name() . ' · Miu Mart');
    }
    if ($product->get_image_id() !== (int) $attachment_id) {
        $product->set_image_id($attachment_id);
        $product->save();
    }
}

$home = get_page_by_path('miu-mart-home');
if (!$home) {
    $home_id = wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_name' => 'miu-mart-home',
        'post_title' => 'Trang chủ Miu Mart'], true);
    if (is_wp_error($home_id)) { WP_CLI::error($home_id->get_error_message()); }
} else {
    $home_id = $home->ID;
}
update_option('show_on_front', 'page');
update_option('page_on_front', $home_id);
if (get_stylesheet() !== 'miu-mart') { switch_theme('miu-mart'); }
update_option('miu_mart_design_version', 1);
flush_rewrite_rules();
if ($before !== miu_business_state()) { WP_CLI::error('Unexpected business-data change during design installation.'); }
WP_CLI::success('Applied Miu Mart child theme and 8 product photographs. Prices, inventory and existing orders were preserved.');
