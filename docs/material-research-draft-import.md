# Timzy sourcing-only material research batch

Twelve candidate material **types**, not stocked SKUs. No new product is published, no prices or stock are set, no actual supplier relationship is implied. The owner must compare samples and enter commercial details. Existing material records are never updated by this operation; matching material names, aliases, SKUs or IDs are skipped.

The admin-only button "Prepare unique material research drafts" is manual and create-only. It validates all twelve entries, verifies hosted reference image availability, checks the owner session, queries existing product IDs/names, and reads candidate document IDs again inside a Firestore transaction. It never changes existing images, descriptions, prices, quantities, stock, or statuses. Re-running is safe: the same IDs are skipped. All entries are Draft, which the existing Firestore owner-only rules keep private. This source patch does not write to production; an authorized owner/reviewer must operate the admin. No access rules change.

The images are original photographed material examples from individually licensed Wikimedia Commons files; each image is orientation-normalized, resized without cropping, encoded WebP with no recolouring. Each output retains the original licence and credit. All source and output SHA-256 hashes, dimensions, file sizes, author names and exact source URLs are in `data/material-research.draft.json`. Credit and the "not actual Timzy stock" disclosure are stored in draft descriptions as well as imageSource. Replace with real approved Timzy inventory photos before publication; if retaining a reference photo, keep its attribution and unambiguous disclosure. These are only sourcing candidates, not proof of availability.

Supplier research examples, not image licensing or confirmed Timzy suppliers:
- https://mamadelta.com.ng/fabrics — Ankara and Aso Oke local material categories.
- https://mensfabric.com.ng/collection/wool-suiting/ — provider advertises suiting, guipure lace, cotton shirting, linen, etc.
- https://verifiedfabrics.com/shop/brocade/brocade/ — brocade material category.
Atiku was not imported because no exact commercially reusable fabric photograph was found. Supplier photographs are not bundled.

```sh
node --test tests/material-research-import.test.cjs
```

## Owner-reviewed existing catalogue repair
The separate repair action updates four exact existing Draft products to Published as enquiry-only (Nigerian Wax, Adire, LUXURY WOOL, JONKOSO) and two empty descriptions (Alabamu and TR Superfine). Exact guarded fields and reference-photo credits are in data/material-catalogue-repair.json. Price, stock, units and variants are never changed. The Nigerian Wax reference replaces the fallback image; Ankara is skipped by alias in draft import. Adire uses the licensed reference from Olaniyan Olushola (CC BY-SA 4.0). The images are references, not confirmed inventory. High Target and Hollandis are addressed by the separate sample-pending repair below. The unnamed Draft Material stays private pending exact identification. The owner may run the repair only after verifying all image URLs. Any mismatched record is skipped and reported.

## Sourcing expansion
The six additional material families are velvet, corduroy, chambray, charmeuse satin, organza and denim. All were visually checked against the Commons file descriptions, and their CC BY, CC BY-SA or CC0 licence metadata verified individually. The references are not Timzy supplier photos. No exact brand, fibre percentage, stock, price or shade is promised. Existing six manifest rows are retained unchanged; re-import skips the unchanged first-round records and any equivalent materials. Nigerian Wax is an Ankara alias and is never duplicated.

## Named sample-pending materials and educational reference links
High Target and Hollandis may be published only as enquiry-only when their original names, descriptions, blank commerce fields and gallery still match the authoritatively inspected legacy records. They receive a neutral Timzy sample-pending notice rather than a misleading fabric photograph. The externally linked Phoenix Hitarget design gallery and Wellborn Fabrics Hollandais category are for reference only; Timzy stock, maker, print, colour, unit and price are not asserted. The source pages retain all rights to their own media; no third-party photo/video files are copied, hosted or embedded. Vlisco expressly reserves commercial copying and embedding rights: https://vlisco.com/pages/copyright. Wellborn reserves copying rights: https://wellbornfabrics.com.ng/tos/. The unknown Draft Material is not touched.

Educational reference page links are explicit type demonstrations only, separately labelled as external and not actual Timzy sample footage. Adire-Batik (ABORISADEADETONA) and the jacquard loom (Remko de Keijzer) are CC BY-SA 4.0; the other museum/supplier/tutorial links are outbound page links, not media licenses. New candidates remain Draft and their educational links appear only if later published after owner review. No video/audio files downloaded or embedded.
