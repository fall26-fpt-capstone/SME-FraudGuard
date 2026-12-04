<?php
defined('ABSPATH') || exit;

function miu_asset($path) {
    return get_stylesheet_directory_uri() . '/assets/' . ltrim($path, '/');
}

function miu_icon($name) {
    $paths = [
        'bag' => '<path d="M6 7h12l1 13H5L6 7Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
        'user' => '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
        'search' => '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
        'menu' => '<path d="M4 7h16M4 12h16M4 17h16"/>',
        'cat' => '<path d="M5 10 4 3l6 4a10 10 0 0 1 4 0l6-4-1 7c2 2 3 4 2 7-1 3-5 4-9 4s-8-1-9-4c-1-3 0-5 2-7Z"/><path d="M8 13h.01M16 13h.01M11 16h2"/>',
    ];
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . ($paths[$name] ?? '') . '</svg>';
}

function miu_category_url($name) {
    $term = get_term_by('name', $name, 'product_cat');
    return $term ? get_term_link($term) : wc_get_page_permalink('shop');
}

add_action('wp_enqueue_scripts', function () {
    wp_dequeue_style('storefront-fonts');
    wp_dequeue_style('source-sans-pro');
    $assets = get_stylesheet_directory() . '/assets/';
    wp_enqueue_style('miu-fonts', miu_asset('fonts/fonts.css'), [], filemtime($assets . 'fonts/fonts.css'));
    wp_enqueue_style('miu-motion', miu_asset('vendor/motion.css'), [], '2.5.1');
    wp_enqueue_style('miu-style', miu_asset('miu.css'), ['storefront-woocommerce-style', 'miu-fonts', 'miu-motion'], filemtime($assets . 'miu.css'));
    wp_enqueue_script('miu-ui', miu_asset('miu.js'), [], filemtime($assets . 'miu.js'), true);
    wp_enqueue_script('wc-cart-fragments');
    if (is_front_page()) {
        wp_enqueue_script_module('miu-entrance', miu_asset('vendor/motion.js'), [], '2.5.1');
        wp_enqueue_script_module('miu-moments', miu_asset('vendor/moments/moments.js'), [], '2.5.1');
    }
}, 100);

add_action('wp_head', function () {
    echo '<meta name="theme-color" content="#f8f5ef">';
    echo '<meta name="page-type" content="product"><meta name="site-kind" content="other">';
    if (is_front_page()) {
        echo '<meta name="description" content="Miu Mart: hạt, pate và bánh thưởng cho mèo. Chọn trong 8 sản phẩm, thanh toán COD và theo dõi đơn hàng trên WooCommerce.">';
        echo '<meta property="og:title" content="Miu Mart · Thức ăn cho mèo nhà mình">';
        echo '<meta property="og:description" content="Hạt, pate và bánh thưởng. Một tiệm nhỏ dành riêng cho mèo.">';
        echo '<meta property="og:type" content="website"><meta property="og:image" content="' . esc_url(miu_asset('images/hero-cat.webp')) . '">';
        echo '<meta name="twitter:card" content="summary_large_image">';
        echo '<script>document.documentElement.classList.add("m-enter");setTimeout(()=>document.documentElement.classList.add("m-enter-done"),700)</script>';
    }
}, 2);

add_action('after_setup_theme', function () {
    remove_action('storefront_sidebar', 'storefront_get_sidebar', 10);
});
add_action('wp', function () {
    remove_action('wp_footer', 'woocommerce_demo_store', 10);
    remove_action('wp_body_open', 'woocommerce_demo_store', 10);
}, 20);
add_filter('loop_shop_columns', fn() => 4);
add_filter('woocommerce_output_related_products_args', function ($args) {
    $args['posts_per_page'] = 4;
    $args['columns'] = 4;
    return $args;
});
add_action('woocommerce_shop_loop_item_title', function () {
    global $product;
    $terms = get_the_terms($product->get_id(), 'product_cat');
    if ($terms && !is_wp_error($terms)) {
        echo '<span class="miu-product-category">' . esc_html($terms[0]->name) . '</span>';
    }
}, 5);
add_filter('woocommerce_add_to_cart_fragments', function ($fragments) {
    $count = WC()->cart ? WC()->cart->get_cart_contents_count() : 0;
    $fragments['span.miu-cart-count'] = '<span class="miu-cart-count">' . esc_html($count) . '</span>';
    return $fragments;
});
