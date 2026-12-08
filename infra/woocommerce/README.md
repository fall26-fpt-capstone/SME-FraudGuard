# Miu Mart: local WooCommerce cat-food shop

This isolated WordPress/WooCommerce store is the external ecommerce source for FraudGuard integration testing. It uses the Miu Mart child theme on the official Storefront parent and standard WooCommerce products, cart, checkout, orders, inventory and customer accounts. An optional native webhook connects to the backend's local transport-test receiver; production ingestion and detection remain separate work.

The initial milestone is a customer placing a COD order through the storefront, followed by checking the order and stock in WooCommerce. All eight products, prices, contacts and orders are synthetic. The hero and eight original packaging photographs were generated with ImageGen for this fictional brand, optimized to WebP and stored under `theme/assets/images/`. This is a local test store, not a live merchant; no shipment, real payment or fraud-detection result is produced.

## Requirements and start

- Docker Desktop with Linux containers and Docker Compose v2.
- PowerShell; run commands from this directory.
- Internet access for official images, WooCommerce, Storefront and Vietnamese translations on first setup.
- Port 8088 available on localhost.

```powershell
.\setup.ps1
```

The script creates an ignored `.env` with random database/admin passwords when it is absent, starts the two services, installs the pinned plugin/parent theme, provisions the catalogue, applies the child theme and imports its images. It never prints passwords, resets an existing account or reseeds stock. Repeating setup preserves existing orders and settings. Interrupted catalogue seeding resumes by SKU without overwriting an existing product. A plugin/theme version mismatch stops setup for explicit review rather than silently upgrading/downgrading.

Open [the shop](http://localhost:8088/) and [WordPress Admin](http://localhost:8088/wp-admin/). Read `SHOP_ADMIN_USER` and `SHOP_ADMIN_PASSWORD` privately from `.env` to sign in; never paste `.env` into Git, logs or chat. Admin email defaults to the non-deliverable `owner@example.test`. No customer accounts or orders are seeded automatically.

Runtime data uses the `fraudguard-cat-shop_mysql_data` and `fraudguard-cat-shop_wordpress_data` named volumes. MySQL has no host port; the site binds only to `127.0.0.1:8088`. This stack does not use the FraudGuard PostgreSQL database. Container images are pinned by digest in `compose.yaml`; WooCommerce and Storefront versions are pinned in `.env.example`. Review compatibility and upgrade deliberately before public deployment.

To select another local port before first setup, copy `.env.example` to `.env`, supply random nonempty secrets, and set both `SHOP_PORT` and `SHOP_URL` consistently. Do not change database passwords in `.env` after MySQL initialization: that does not rotate persisted database users. Changing a running store's hostname also requires reviewing stored WordPress URLs and permalink settings.

## Store behavior

- Vietnamese storefront/admin, VND without fractional digits, `Asia/Ho_Chi_Minh` timezone.
- Eight simple products: three dry foods, three pates and two treats; see `catalog.json` for SKUs, illustrative prices and initial stock.
- Sales/shipping limited to Vietnam; one flat-rate shipping method at 25,000 VND/order. Taxes are disabled for this local milestone; these are not commercial tax settings.
- COD is the only enabled payment method. Guest checkout and account registration are enabled.
- Standard WooCommerce stock management; no backorders. COD orders can be `processing` while unpaid. Do not interpret this status as proof of collected money.
- The separate homepage presents the cat-food catalogue, category links and purchase information. The native shop archive remains at `/shop/`; product, category, search, cart, checkout and account pages use the same child-theme header, footer and styling. WooCommerce creates the commerce pages.
- `local-safety.php` intercepts WordPress email only when `WP_ENVIRONMENT_TYPE=local`. It does not replace checkout, alter orders or send events to FraudGuard. Account email delivery, email-based password recovery and email-link setup cannot be validated in this mode.
- The footer identifies the local test store and AI-generated packaging. The large floating WooCommerce demo notice is replaced by that footer disclosure so it does not cover mobile controls. The search-engine indexing preference remains disabled; it does not replace authentication/access controls.

The base setup does not configure a generator plugin, AI model, bulk order seeding, payment gateway or webhook. The optional local webhook connection below is a separate action. Generated orders and manual event replays must be distinguished from browser checkout evidence.

## Presentation and image updates

`theme/` is mounted read-only as `wp-content/themes/miu-mart` in both WordPress and WP-CLI. Parent Storefront files and all native WooCommerce cart/checkout/order templates remain untouched. The child theme provides the homepage, shared header/footer, local Bricolage Grotesque/Be Vietnam Pro fonts with OFL licenses, responsive CSS, accessible mobile navigation and native product search. Be Vietnam Pro supplies complete Vietnamese body text; the previous Figtree files remain available for older styling but are not the active body face. Its original line icons are decorative; all icon controls have text alternatives. Motion comes from the installed taste skill's unchanged motion and word-highlight modules under `assets/vendor/`; reduced-motion users see the static content.

To apply or reapply the presentation to an existing local shop:

```powershell
.\apply-design.ps1
```

`apply-design.php` imports each image by content hash without duplicating existing media, changes only featured-image references, creates/reuses the homepage and activates the child theme. It compares prices, stock and order totals/statuses before and after. It does not alter products' commercial data, delete media or replace existing orders. Reapplying can deliberately replace the homepage/theme selection; use it only when that presentation update is intended.

Image mappings are explicit SKU-to-file entries in `theme/assets/images/catalog-images.json`. Future photography can replace individual assets and be applied through the same script. The eight packshots are packaging concepts, not photographs or nutritional certifications of commercial goods. No third-party merchant imagery, testimonials, customer counts or health claims are copied into the theme.

CSS/JS/PHP source edits in the bind mount are visible after reloading the browser. Asset URLs use file timestamps for cache invalidation. The WordPress containers retain the installation across restarts; no Node build or frontend package installation is needed for the theme. Design QA artifacts live in ignored `.design-qa/` and `.taste-skill/` directories.

The desktop hero uses a restrained zoom that keeps the cat's ears, packaging and food bowl visible; smaller laptops use less zoom and tablet/mobile have their own crop. Customer sign-in and registration retain WooCommerce's native forms, nonces, password controls and validation inside a responsive brand layout. Tabs support arrow/Home/End keys and fall back to both forms when JavaScript is unavailable. Checkout sections and the signed-in account area use distinct surfaces. The desktop checkout sidebar has separate summary and confirmation surfaces within an unpainted sticky layout column. Native terms/actions blocks are relocated before rendering without changing saved page content. If WooCommerce restores required actions under Fields, CSS hides that duplicate only when native sidebar actions exist. Mobile keeps the confirmation after the form. The sidebar never has its own scrollbar: it sticks only when its measured height fits below the fixed header, and otherwise scrolls naturally with the page. Product descriptions are omitted from the summary while names, quantities, variations and totals remain visible. WordPress sign-in has a separate `assets/login.css`; the administration dashboard keeps its native interface. The local email guard still prevents password-recovery email delivery. Registration copy links to a privacy policy only when a published policy is configured.

## Validation

```powershell
docker compose config --quiet
docker compose ps
docker compose run --rm cli wp eval-file /workspace/verify.php
docker compose run --rm cli wp eval-file /workspace/check-checkout-layout.php
```

The verification script checks the active theme/plugin, locale/currency, required pages, COD-only payments, Vietnam shipping rate, catalogue uniqueness/prices and inventory rules. It does not create orders, reset inventory or require initial stock to remain unchanged after test purchases.

The checkout layout check verifies unique native terms/actions blocks under Totals, absence under Fields, repeat-render safety and unchanged stored page content. It does not execute React or prove sticky scrolling, client-side fallback behavior, keyboard focus or checkout submission; review those in a browser after WooCommerce updates.

Manual checkout verification uses only synthetic contact data:

1. Note the stock for a catalogue SKU in **Products** in Admin.
2. Open its product page, add an available quantity, then open **Cart** and **Checkout**.
3. Enter a synthetic name, `buyer@example.test`, a test Vietnam address and phone; select COD.
4. Submit once. Verify an order-received page, matching line items, 25,000 VND shipping and the correct total.
5. In **WooCommerce > Orders**, check that same order ID, payment method and stock reduction. A later refund/cancellation must follow standard WooCommerce controls; do not reset stock by rerunning the seed.
6. Try exceeding available stock and omitting required checkout fields; verify validation rather than an accepted invalid order.
7. Run `setup.ps1` again and verify that orders, stock and credentials remain unchanged.

A real browser checkout leaves a synthetic order and changes inventory intentionally. Record the order ID when reporting validation; the automated read-only check alone does not prove browser checkout or webhook delivery.

## Stop and restart

```powershell
docker compose stop
docker compose up -d --wait
```

Stopping retains data. Do not use `down -v`, delete volumes, reset the database, run destructive generator commands or run this bootstrap against a shared/production shop without explicit team authorization. This local stack is not hardened or configured for public hosting; domain/HTTPS, secrets, backups, email, updates and WordPress scheduled tasks need a separate deployment decision.

Official references: [WordPress Docker image](https://hub.docker.com/_/wordpress), [Storefront](https://wordpress.org/themes/storefront/), [COD behavior](https://woocommerce.com/document/cash-on-delivery/), [WooCommerce webhooks](https://woocommerce.com/document/webhooks/), [Smooth Generator](https://github.com/woocommerce/wc-smooth-generator).

## Local webhook connection

Start the backend with its opt-in [local receiver configuration](../../backend/README.md#local-woocommerce-webhook-transport-test) on port 8080. In Admin, open **WooCommerce > Settings > Advanced > Webhooks**, or [open the webhook list](http://localhost:8088/wp-admin/admin.php?page=wc-settings&tab=advanced&section=webhooks). Use the existing admin credentials from ignored `.env` privately.

The UI can create a webhook named `FraudGuard local transport test`, status **Active**, topic **Order created**, URL `http://host.docker.internal:8080/api/v1/sandbox/webhooks/woocommerce/<connection UUID>`, identical backend secret, and API version **WP REST API Integration v3**. The save-time unsigned ping proves reachability only. Delivery failures can disable native webhooks; inspect **WooCommerce > Status > Logs > webhooks-delivery** and fix the receiver before reactivating it.

Alternatively, from this directory, configure the same native connection through the CLI:

```powershell
$privateConfig = Get-Content '../../backend/.env' -Raw | ConvertFrom-StringData
$env:MIU_WEBHOOK_SECRET = $privateConfig['sandbox.woocommerce.secret']
$env:MIU_WEBHOOK_URL = 'http://host.docker.internal:8080/api/v1/sandbox/webhooks/woocommerce/' + $privateConfig['sandbox.woocommerce.connection-id']
try {
    docker compose run --rm -T -e MIU_WEBHOOK_SECRET -e MIU_WEBHOOK_URL cli wp eval-file /workspace/connect-webhook.php
} finally {
    Remove-Item Env:MIU_WEBHOOK_SECRET
    Remove-Item Env:MIU_WEBHOOK_URL
}
```

`connect-webhook.php` creates/reuses its saved webhook ID, assigns the existing shop administrator as owner so WooCommerce can serialize orders, and sends the native ping. It pauses the connection if ping fails. It never prints the secret, creates orders or resets stock. Edit this entry in the UI rather than creating an additional connection.

To check signed delivery, supply an existing synthetic order ID (replace `27` for another local store):

```powershell
docker compose run --rm -T cli wp eval-file /workspace/verify-webhook.php 27
```

This replays that order twice with native `WC_Webhook::deliver`, checks HTTP 200 test receipts and verifies that the second response returns the same receipt ID with `duplicate=true`. It does not change orders, stock or payments. It does not prove a new browser checkout triggered the asynchronous queue; record that as a separate test. FraudGuard stores transport metadata only and does not create production transactions or execute Rules. `local-safety.php` permits only this Docker-host endpoint pattern for setup pings and retains the mail guard.
