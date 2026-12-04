<?php defined('ABSPATH') || exit; ?>
    </div></div>
    <?php do_action('storefront_before_footer'); ?>
    <footer class="miu-footer closing" id="colophon">
        <div class="wrap">
            <div class="miu-footer-top">
                <div><a class="miu-wordmark" href="<?php echo esc_url(home_url('/')); ?>" aria-label="Miu Mart, trang chủ"><?php echo miu_icon('cat'); ?><span>miu<span class="miu-wordmark-light">mart</span><span class="miu-dot">.</span></span></a><p>Một tiệm nhỏ dành riêng cho mèo.<br>Hạt, pate và những món thưởng.</p></div>
                <nav aria-label="Sản phẩm"><h2>Thực đơn</h2><a href="<?php echo esc_url(miu_category_url('Thức ăn hạt')); ?>">Thức ăn hạt</a><a href="<?php echo esc_url(miu_category_url('Pate')); ?>">Pate cho mèo</a><a href="<?php echo esc_url(miu_category_url('Bánh thưởng')); ?>">Bánh thưởng</a></nav>
                <nav aria-label="Mua sắm"><h2>Mua sắm</h2><a href="<?php echo esc_url(wc_get_cart_url()); ?>">Giỏ hàng</a><a href="<?php echo esc_url(wc_get_page_permalink('myaccount')); ?>">Tài khoản & đơn hàng</a><a href="<?php echo esc_url(home_url('/#questions')); ?>">Thông tin mua hàng</a></nav>
                <div class="miu-footer-note"><h2>Cửa hàng thử nghiệm</h2><p>Không thu tiền hoặc giao hàng thật. Hình ảnh bao bì và sản phẩm được tạo bằng AI cho Miu Mart.</p><span>Vận hành bằng WooCommerce</span></div>
            </div>
            <div class="miu-footer-bottom"><span>© <?php echo esc_html(wp_date('Y')); ?> Miu Mart</span><span>Dành cho mèo. Được chọn bởi bạn.</span></div>
        </div>
    </footer>
    <?php do_action('storefront_after_footer'); ?>
</div>
<?php wp_footer(); ?>
</body></html>
