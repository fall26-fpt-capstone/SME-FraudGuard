#!/bin/sh
set -eu

while true; do
    # First startup may still be installing WordPress and WooCommerce.
    if wp core is-installed >/dev/null 2>&1 && wp cli has-command "action-scheduler run" >/dev/null 2>&1; then
        wp action-scheduler run --hooks=woocommerce_deliver_webhook_async --batch-size=25 --batches=1 --quiet \
            || echo 'Webhook queue runner failed; check WooCommerce delivery logs and worker logs.' >&2
    fi
    sleep 5
done
