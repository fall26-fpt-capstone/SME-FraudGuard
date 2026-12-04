<?php defined('ABSPATH') || exit; ?>
<!doctype html>
<html <?php language_attributes(); ?> data-type="product" data-radius="soft" data-buttons="solid">
<head>
    <meta charset="<?php bloginfo('charset'); ?>">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); do_action('storefront_before_site'); ?>
<div id="page" class="site">
    <header class="miu-header nav" id="masthead">
        <a class="miu-skip" href="#content">Chuyển đến nội dung</a>
        <div class="miu-announcement"><div class="wrap"><span>Một tiệm nhỏ dành riêng cho mèo</span><span>Giao hàng 25.000₫ · Thanh toán COD</span></div></div>
        <div class="miu-header-row wrap">
            <a class="miu-wordmark" href="<?php echo esc_url(home_url('/')); ?>" aria-label="Miu Mart, trang chủ"><?php echo miu_icon('cat'); ?><span>miu<span class="miu-wordmark-light">mart</span><span class="miu-dot">.</span></span></a>
            <nav class="miu-desktop-nav" aria-label="Danh mục sản phẩm">
                <a href="<?php echo esc_url(wc_get_page_permalink('shop')); ?>">Tất cả sản phẩm</a>
                <a href="<?php echo esc_url(miu_category_url('Thức ăn hạt')); ?>">Thức ăn hạt</a>
                <a href="<?php echo esc_url(miu_category_url('Pate')); ?>">Pate</a>
                <a href="<?php echo esc_url(miu_category_url('Bánh thưởng')); ?>">Bánh thưởng</a>
            </nav>
            <div class="miu-header-tools">
                <details class="miu-search"><summary aria-label="Tìm sản phẩm"><?php echo miu_icon('search'); ?></summary><div class="miu-search-panel"><?php get_product_search_form(); ?></div></details>
                <a class="miu-icon-link miu-account" href="<?php echo esc_url(wc_get_page_permalink('myaccount')); ?>" aria-label="Tài khoản"><?php echo miu_icon('user'); ?></a>
                <a class="miu-icon-link miu-cart-link" href="<?php echo esc_url(wc_get_cart_url()); ?>" aria-label="Xem giỏ hàng"><?php echo miu_icon('bag'); ?><span class="miu-cart-count"><?php echo esc_html(WC()->cart ? WC()->cart->get_cart_contents_count() : 0); ?></span></a>
                <button class="miu-menu-toggle" type="button" aria-expanded="false" aria-controls="miu-mobile-menu" aria-label="Mở danh mục"><?php echo miu_icon('menu'); ?></button>
            </div>
        </div>
        <nav id="miu-mobile-menu" class="miu-mobile-menu" aria-label="Danh mục trên điện thoại" hidden>
            <a href="<?php echo esc_url(wc_get_page_permalink('shop')); ?>">Tất cả sản phẩm</a>
            <a href="<?php echo esc_url(miu_category_url('Thức ăn hạt')); ?>">Thức ăn hạt</a>
            <a href="<?php echo esc_url(miu_category_url('Pate')); ?>">Pate</a>
            <a href="<?php echo esc_url(miu_category_url('Bánh thưởng')); ?>">Bánh thưởng</a>
            <a href="<?php echo esc_url(wc_get_page_permalink('myaccount')); ?>">Tài khoản của mình</a>
        </nav>
    </header>
    <?php if (!is_front_page()) { do_action('storefront_before_content'); } ?>
    <div id="content" class="site-content" tabindex="-1"><div class="col-full">
    <?php do_action('storefront_content_top'); ?>
