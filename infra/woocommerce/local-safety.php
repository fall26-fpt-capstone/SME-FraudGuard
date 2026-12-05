<?php
/** Local mail guard and narrowly scoped Docker-host webhook reachability. */
if (wp_get_environment_type() === 'local') {
    add_filter('pre_wp_mail', '__return_true');

    function miu_is_local_fraudguard_webhook($url) {
        $parts = wp_parse_url($url);
        return is_array($parts)
            && ($parts['scheme'] ?? '') === 'http'
            && ($parts['host'] ?? '') === 'host.docker.internal'
            && ($parts['port'] ?? 0) === 8080
            && !isset($parts['user']) && !isset($parts['pass'])
            && !isset($parts['query']) && !isset($parts['fragment'])
            && preg_match('~^/api/v1/sandbox/webhooks/woocommerce/[0-9a-f-]{36}$~D', $parts['path'] ?? '');
    }
    // wp_safe_remote_post otherwise rejects WooCommerce's native setup ping to the Docker host.
    add_filter('http_request_host_is_external', function ($external, $host, $url) {
        return miu_is_local_fraudguard_webhook($url) ? true : $external;
    }, 10, 3);
    add_filter('http_allowed_safe_ports', function ($ports, $host, $url) {
        return miu_is_local_fraudguard_webhook($url) ? array_unique(array_merge($ports, [8080])) : $ports;
    }, 10, 3);
}
