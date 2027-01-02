# Timzy Fashion production readiness

This release modernizes the owner workspace and mobile shopping experience without changing existing live catalogue data. It stays on GitHub Pages and Firebase Spark, with WhatsApp enquiries and manual payment confirmation. No paid integrations or new billing services are required.

- Products: search, publication/review filters, compact cards and grouped motif/colour counts; imports and legacy repair tools are owner-only and collapsed in a dedicated workspace.
- Drafts: no catalogue seed or repair task is run during deployment. New materials with unconfirmed price, stock or reference photos remain private.
- Manual order register: separate owner-only shopOrders collection, latest 100 records per query. Record a WhatsApp enquiry and manually verified payment reference; no automatic payment, receipt, stock deduction, sale or investor record. Do not enter bank details, body measurements or private addresses here.
- Deploy firestore.rules to the existing Firebase project only after reviewing its current deployed rules for unrelated changes. Verify an owner can open the order register and unauthorized roles cannot. If rules are not yet deployed, the UI blocks order entry instead of silently losing information.
- Merchant launch gate: confirm each fabric's actual stock, unit/price, variant photos and reference image accuracy; resolve price conflicts; confirm delivery and returns, contact and pickup details; verify manual payment procedure. Do not infer availability from an illustration.
- Physical-device acceptance: check iPhone Safari and Android Chrome, slow connection, WhatsApp hand-off and 3D rendering. Virtual previews are illustrative, not a fit guarantee.
- No live customer/payment transactions or inventory changes are required for release verification. Use emulator for synthetic transactions.
