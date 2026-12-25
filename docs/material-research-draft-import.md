# Timzy sourcing-only material research batch

Six candidate material **types**, not stocked SKUs. No new product is published, no prices or stock are set, no actual supplier relationship is implied. The owner must compare samples and enter commercial details. Existing material records are never updated by this operation; matching material names, aliases, SKUs or IDs are skipped.

The admin-only button "Prepare six material research drafts" is manual and create-only. It validates all six entries, verifies hosted reference image availability, checks the owner session, queries existing product IDs/names, and reads candidate document IDs again inside a Firestore transaction. It never changes existing images, descriptions, prices, quantities, stock, or statuses. Re-running is safe: the same IDs are skipped. All entries are Draft, which the existing Firestore owner-only rules keep private. This source patch does not write to production; an authorized owner/reviewer must operate the admin. No access rules change.

The images are original photographed material examples from individually licensed Wikimedia Commons files; each image is orientation-normalized, resized without cropping, encoded WebP with no recolouring. Each output retains the original licence and credit. All source and output SHA-256 hashes, dimensions, file sizes, author names and exact source URLs are in `data/material-research.draft.json`. Credit and the "not actual Timzy stock" disclosure are stored in draft descriptions as well as imageSource. Replace with real approved Timzy inventory photos before publication; if retaining a reference photo, keep its attribution and unambiguous disclosure. These are only sourcing candidates, not proof of availability.

Supplier research examples, not image licensing or confirmed Timzy suppliers:
- https://mamadelta.com.ng/fabrics — Ankara and Aso Oke local material categories.
- https://mensfabric.com.ng/collection/wool-suiting/ — provider advertises suiting, guipure lace, cotton shirting, linen, etc.
- https://verifiedfabrics.com/shop/brocade/brocade/ — brocade material category.
Atiku was not imported because no exact commercially reusable fabric photograph was found. Supplier photographs are not bundled.

```sh
node --test tests/material-research-import.test.cjs
```
