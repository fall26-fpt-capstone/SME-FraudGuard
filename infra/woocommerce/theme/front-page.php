<?php
defined('ABSPATH') || exit;
get_header();
$products = wc_get_products(['status' => 'publish', 'limit' => -1]);
$prices = array_filter(array_map(fn($product) => (float) $product->get_price(), $products));
?>
<!-- Product store: chalk-tomato, Bricolage/Figtree, photo hero, word-highlight. Native WooCommerce commerce controls. -->
<main id="primary" class="miu-home">
    <section class="hero hero--photo miu-hero" data-enter data-calm="left" aria-labelledby="hero-h">
        <img class="hero__bg" src="<?php echo esc_url(miu_asset('images/hero-cat.webp')); ?>" alt="Mèo vàng trắng bên bát hạt và túi thức ăn Miu Mart" width="1536" height="1024" fetchpriority="high">
        <div class="wrap"><div class="hero-text"><div class="hero__text">
            <p class="miu-eyebrow">Dành riêng cho chiếc bụng nhỏ</p>
            <h1 id="hero-h">Thức ăn cho<br>mèo nhà mình.</h1>
            <p class="hero__lead">Hạt, pate và bánh thưởng cho mèo con lẫn mèo trưởng thành. Chọn món mèo thích, mỗi bữa một chút cưng chiều.</p>
            <div class="btn-row"><a class="btn btn--primary" href="#catalog">Chọn thức ăn</a></div>
            <p class="miu-hero-note"><?php echo esc_html(count($products)); ?> món trong tiệm <span aria-hidden="true">·</span> Từ <?php echo $prices ? wp_kses_post(wc_price(min($prices))) : ''; ?></p>
        </div></div></div>
    </section>
    <section id="catalog" class="miu-catalog section" aria-labelledby="catalog-h">
        <div class="wrap">
            <div class="miu-section-heading"><div><p class="miu-eyebrow">Thực đơn của mèo</p><h2 id="catalog-h">Hôm nay mèo ăn gì?</h2></div><p>Từ bữa chính đến món thưởng,<br>chọn một chút theo khẩu vị.</p></div>
            <nav class="miu-category-links" aria-label="Chọn loại thức ăn">
                <a class="is-current" href="#catalog" aria-current="page">Tất cả <span><?php echo esc_html(count($products)); ?></span></a>
                <?php foreach (['Thức ăn hạt', 'Pate', 'Bánh thưởng'] as $name) { $term = get_term_by('name', $name, 'product_cat'); if (!$term) { continue; } ?>
                    <a href="<?php echo esc_url(get_term_link($term)); ?>"><?php echo esc_html($name); ?> <span><?php echo esc_html($term->count); ?></span></a>
                <?php } ?>
            </nav>
            <?php echo do_shortcode('[products limit="8" columns="4" orderby="date" order="ASC"]'); ?>
        </div>
    </section>
    <section class="section miu-statement" data-moment="word-highlight" aria-labelledby="statement-h">
        <div class="wrap">
            <span class="miu-statement-mark" aria-hidden="true"><?php echo miu_icon('cat'); ?></span>
            <h2 id="statement-h" class="mo-wh__text">Một tiệm nhỏ cho những bữa ăn của mèo, từ gói hạt đầu tiên đến món <strong>bánh thưởng</strong> mỗi ngày.</h2>
        </div>
    </section>
    <section id="questions" class="miu-questions section" aria-labelledby="questions-h">
        <div class="wrap miu-question-grid">
            <div><p class="miu-eyebrow">Trước khi đặt món</p><h2 id="questions-h">Chuyện mua sắm<br>ở Miu Mart.</h2><a class="miu-text-link" href="<?php echo esc_url(wc_get_page_permalink('myaccount')); ?>">Xem tài khoản của mình</a></div>
            <dl class="miu-faq">
                <div><dt>Tiệm có những loại thức ăn nào?</dt><dd>Hiện có hạt gói 1 kg, pate gói 85 g và bánh thưởng túi 60 g. Quy cách, giá và số lượng còn lại được ghi ở từng sản phẩm.</dd></div>
                <div><dt>Phí giao hàng tính như thế nào?</dt><dd>25.000₫ cho mỗi đơn trong Việt Nam. Tổng tiền được hiển thị trong giỏ trước khi đặt hàng.</dd></div>
                <div><dt>Mình thanh toán lúc nào?</dt><dd>Shop đang dùng COD: thanh toán khi nhận hàng. Đây là cửa hàng thử nghiệm, không thu tiền hoặc giao hàng thật.</dd></div>
            </dl>
        </div>
    </section>
</main>
<?php get_footer(); ?>
