<?php
/** Local-only mail guard; checkout, orders and webhooks remain standard WooCommerce. */
if (wp_get_environment_type() === 'local') {
    add_filter('pre_wp_mail', '__return_true');
}
