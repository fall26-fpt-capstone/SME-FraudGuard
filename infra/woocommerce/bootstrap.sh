#!/bin/sh
set -eu

if ! wp core is-installed >/dev/null 2>&1; then
    wp core install --url="$SHOP_URL" --title="Miu Mart" \
        --admin_user="$SHOP_ADMIN_USER" --admin_password="$SHOP_ADMIN_PASSWORD" \
        --admin_email="$SHOP_ADMIN_EMAIL" --skip-email
fi

if [ "$(wp option get miu_mart_demo_provisioned 2>/dev/null || true)" = "1" ]; then
    if [ "$(wp option get miu_mart_design_version 2>/dev/null || true)" != "1" ]; then
        wp eval-file /workspace/apply-design.php
    fi
    wp eval-file /workspace/verify.php
    echo 'Existing shop preserved; bootstrap did not change products, stock, orders, credentials or settings.'
    exit 0
fi

installed_woocommerce=$(wp plugin get woocommerce --field=version 2>/dev/null || true)
if [ -z "$installed_woocommerce" ]; then
    wp plugin install woocommerce --version="$WOOCOMMERCE_VERSION" --activate
elif [ "$installed_woocommerce" != "$WOOCOMMERCE_VERSION" ]; then
    echo 'WooCommerce version differs from the configured version. Review the upgrade explicitly.' >&2
    exit 1
else
    wp plugin activate woocommerce
fi

installed_storefront=$(wp theme get storefront --field=version 2>/dev/null || true)
if [ -z "$installed_storefront" ]; then
    wp theme install storefront --version="$STOREFRONT_VERSION" --activate
elif [ "$installed_storefront" != "$STOREFRONT_VERSION" ]; then
    echo 'Storefront version differs from the configured version. Review the upgrade explicitly.' >&2
    exit 1
else
    wp theme activate storefront
fi

wp language core install vi --activate
wp language plugin install woocommerce vi
wp language theme install storefront vi
wp eval-file /workspace/provision.php
wp eval-file /workspace/apply-design.php
wp rewrite structure '/%postname%/' --hard
wp core version
wp plugin get woocommerce --field=version
wp theme get storefront --field=version
