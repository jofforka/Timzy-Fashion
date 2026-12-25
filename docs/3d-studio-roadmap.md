# Timzy Fashion 3D Studio — release roadmap

## Phase 1: rendering foundation
- Preserve the existing wardrobe and garment geometry.
- Load on demand; show explicit stage messages; time out stalled imports, downloads and parsing.
- Retry from the fitting room while retaining query parameters.
- Provide zoom/reset and keep front/side/back controls.
- Dispose renderer resources and disconnect resize observer on initialization failure.
- Do not expose unsupported neckline options or promise accurate fit.

## Acceptance gate (not yet certified)
1. On iPhone Safari, Android Chrome and desktop Chrome, open Build Your Look and expand the 3D wardrobe. Verify that all garments are visible and no base avatar is exposed unclothed.
2. Select all three builds and each existing top, trousers, footwear and color option. Inspect front, side and back for clipping, and verify save/reopen.
3. Verify zoom bounds, reset, touch rotation, keyboard operation, narrow screens, and collapse/reopen.
4. Throttle or block the library and each model URL independently. Verify the failure message and retry. Restore network and verify recovery. No perpetual loading.
5. Verify checkout, catalogue, material comparison and existing measurement comparison remain usable even when WebGL is disabled.
6. Verify browser console and existing CI checks. A passing static check does not certify rendering.
7. Inspect the existing model source, ownership/license, UV maps, material slots and mesh compatibility before creating or importing new garment assets.

## Subsequent phases
- Original garment library: obtain authorized reference photos and approved patterns; model and validate Senator, Kaftan, Agbada and other merchant-approved garments in Blender, with material slots and optimized GLB exports.
- Customization: merchant-approved fabric swatches, compatible design variants, embroidery and material-specific options; test visual accuracy.
- Fit: tailor-approved sizing and ease rules; compare physical samples; no promise of guaranteed virtual fit.
- Commerce: versioned configuration, server-validated pricing, availability, order records, payment verification and tailor-facing specifications. Preserve current storefront and avoid collecting unnecessary measurement data.
- Professional studio: permission-controlled garment and fabric administration, production workflow and order export.
- Advanced: cloth simulation and sewing patterns only after accuracy and performance validation.

## Cost and scope
Existing infrastructure first. No paid assets, services, real payments or production data changes authorized by this phase. Merchant data and physical sample validation are required before advertising realistic tailoring accuracy.

## Final fitting preview upgrade
- Added existing CC BY 4.0 Agbada model as a distinct selectable style; the source mesh and embroidery are preserved. New sleeves follow the posed arm joints, the original tapered trousers were locally refined, and skin under garments is masked to reduce intersections. Rendered front/side/back fallback uses the same assets and a fabric-only mask to preview illustrative tint on browsers without WebGL.
- Attribution: Innerscene/MakeHuman base mannequin CC0; Agbada by Prostudios CC BY 4.0 (linked in the studio); wool trousers from MakeHuman Pants 01 CC0, adapted; new runtime geometry and rendered images derived from those installed assets. `scripts/render-fitting-previews.py` reproduces the geometry and PNG renders using Blender; WebP assets are derived from those renders. No new paid or remote assets.
- These previews are style illustrations, not cloth simulation or exact merchant product geometry. The displayed fabric reference comes from the actual selected catalogue swatch, not a promise that its physical colour or drape is reproduced. Real measurement-based tailoring needs merchant patterns and physical fit acceptance.
