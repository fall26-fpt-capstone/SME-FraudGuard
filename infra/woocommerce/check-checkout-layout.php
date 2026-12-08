<?php
if (!defined('WP_CLI') || !WP_CLI || wp_get_environment_type() !== 'local') {
    throw new RuntimeException('Layout verification is limited to local WP-CLI.');
}

$page = get_post(wc_get_page_id('checkout'));
$blocks = parse_blocks($page->post_content);
$checkout = current(array_filter($blocks, fn($block) => $block['blockName'] === 'woocommerce/checkout'));
if (!$checkout) { WP_CLI::error('Checkout block missing.'); }
$layout = apply_filters('render_block_data', $checkout, $checkout, null);
$find = function ($block, $name) use (&$find) {
    $count = ($block['blockName'] ?? '') === $name ? 1 : 0;
    foreach ($block['innerBlocks'] ?? [] as $child) { $count += $find($child, $name); }
    return $count;
};
foreach (['woocommerce/checkout-terms-block', 'woocommerce/checkout-actions-block'] as $name) {
    if ($find($layout, $name) !== 1) { WP_CLI::error('Expected exactly one native block: ' . $name); }
    foreach ($layout['innerBlocks'] as $child) {
        $expected = $child['blockName'] === 'woocommerce/checkout-totals-block' ? 1 : 0;
        if ($find($child, $name) !== $expected) { WP_CLI::error('Incorrect checkout block placement: ' . $name); }
    }
}
// Running the filter twice must not duplicate controls.
if ($layout !== apply_filters('render_block_data', $layout, $layout, null)) {
    WP_CLI::error('Checkout layout transformation is not idempotent.');
}
if (get_post($page->ID)->post_content !== $page->post_content) { WP_CLI::error('Stored checkout content changed.'); }
WP_CLI::success('One native confirmation action in Totals, none in Fields; repeat rendering preserves the layout and stored page. Browser interaction remains a separate check.');
