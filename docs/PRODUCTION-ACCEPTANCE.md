# Timzy Fashion final acceptance and zero-cost cutover

## Operating model
The public catalogue and enquiry workflow remain live, with 100-yard sourcing defaults per material or distinct variant. A sourcing allowance is **not** verified physical stock. Actual product photographs, merchant pricing and product claims are supplied by the owner. The checkout prepares a WhatsApp draft; it does not automatically collect payment or reserve stock. Never use a fabricated price or receipt.

## Owner workspace
- Pricing & stock: staged independent variety prices, regular/discount prices, actual stock or sourcing quantities; review then save. Bulk changes do not change product status, tags or reference badges.
- Products: owner verifies exact samples and photos, selling units, prices and quantities before removing reference / warehouse sourcing indicators.
- Orders: private manual register, enquiry through completed/cancelled, with separately checked payment references. No payment or inventory/sales side effect. Confirmed stock sales are recorded separately, once.
- Customers: summaries derived from loaded private order records; a matching phone is deduplicated, a name alone is not.
- Reports: downloads of catalogue, loaded finance and private order records. Totals and exports are limited to loaded records. Store customer exports only on approved devices; redact before sharing.

## Required production access
The Firebase project is `timzy-fashion-os`. Use the existing authorized project owner and **Spark** billing. Never use more-permissive rules to fix a permission error. Review the repository's `firestore.rules` diff and emulator tests, back up the existing rules, then publish the verified owner-only rules from Firebase Console. The private `shopOrders` path must deny anonymous, staff and investor use. The `orders` payment collection remains read-only for owner and write-denied. Verify live Orders loads, without creating fake customer or sale records. If real operational acceptance is required, the owner should record a legitimate enquiry and confirm it; do not submit a live payment test without explicit amount and provider approval.

## Cloudflare Pages cutover (free static hosting)
1. Prepare a Pages project in the business's authorized Cloudflare account and connect only the Timzy Fashion repository. Production branch: main (or repository's confirmed default). Framework: None. Build command: `node scripts/build-static.cjs`. Output directory: `dist`. Do not attach billing or purchase add-ons.
2. Verify preview URL first: catalogue counts, selected product photos, Adire choice, price enquiry, bag and authenticated admin. Add preview domain as a Firebase Auth authorized domain if required; keep existing origin until successful cutover.
3. Save a full copy of existing authoritative DNS records (especially mail/MX/TXT/SPF/DKIM, subdomains and domain verification) and nameservers. For the apex domain, Cloudflare Pages requires the zone's nameservers to be configured. Import existing records and verify **before** any nameserver change.
4. Configure custom domain timzyfashion.store in Pages, preserve HTTPS and existing mail/service records, and wait for verified active TLS. Verify apex, www redirect if applicable, mobile pages, login and Firestore access. Keep previous hosting available until successful acceptance. No domain transfer needed.
5. Revert the specific DNS changes using the saved zone settings if HTTPS, login or catalogue fails. Do not remove the old host until new hosting and rollback have been verified.
6. Maintain source on GitHub. Use the free plan only and monitor quotas. GitHub Pages is not suitable as permanent hosting for an e-commerce business; keep the existing domain live until verified migration, not as permanent infrastructure.

## Final acceptance checklist
- Confirm catalogue record counts, no duplicate excluded products; owner enters approved prices and genuine warehouse samples.
- Chrome Android and Safari on an actual iPhone: 320–430px layout, orientation, keyboard, images, variants, bag and WhatsApp draft; do not send a synthetic order.
- Owner-only orders, reports and customers; staff and investor cannot read them. Test one genuine enquiry → quote → manual payment reference → completion with merchant participation. Avoid double sales or stock deduction.
- Owner confirms store policy wording, pickup locations, delivery and bespoke terms; order-specific terms are confirmed before payment.
- Verify Spark quota usage and public queries. Browser browse-to-product cache is short lived; selected product and checkout always use a fresh server read. Do not add paid services automatically.
- Export catalogue and loaded records regularly to approved secure storage. These exports are not a full Firestore managed backup/restore. Keep manual backups of data, repo release tag/commit and DNS. Never export credentials or authorization tokens.
