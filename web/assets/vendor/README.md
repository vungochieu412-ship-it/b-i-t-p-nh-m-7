# Viewer dependency

- Component: Google model-viewer, version 3.5.0.
- Upstream: https://github.com/google/model-viewer/tree/v3.5.0
- Download: https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js
- License: Apache-2.0; full text in `model-viewer-LICENSE.txt`. Existing upstream license notices remain in the downloaded bundle.
- Loaded lazily by `assets/js/preda-3d-showroom.js`, only when a model passes the basic GLB checks. HTTP previews use this local bundle; direct `file:` previews use the pinned upstream CDN module because browsers restrict local module loading.
- This bundle is a renderer, not a source of accurate product models.

The separate verification asset at `scratch/3d-verification/MaterialsVariantsShoe.glb` is **Materials Variants Shoe**, © 2021 Shopify, distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source: [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe). Downloaded without modification; used solely to test the viewer and never registered as a PREDA KICKS product. No endorsement by Shopify or Khronos is implied.

The derivative at `assets/models/drafts/blender-preview.glb` and its source `blender/PREDA_WEB_PREVIEW.blend` were imported/exported through Blender 5.2.3 for the web-preview workflow. They retain the same Shopify CC BY 4.0 attribution, with provenance in `assets/models/drafts/README.md` and visible attribution beside the preview button. These are not approved catalog products.
