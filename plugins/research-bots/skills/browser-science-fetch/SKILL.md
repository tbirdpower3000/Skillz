---
name: "browser-science-fetch"
description: "Use when planetary or science data (NASA Mars Trek WMTS, ArcGIS tiles, PDS, ESA PSA, Zenodo, journal supplements) is needed but the sandbox shell can't reach it. Fetch inside a Chrome tab, export downloads the user attaches."
---

# Fetch science data through the browser

Load the chrome-browser skill first. Load the Chrome tools in one ToolSearch call, including javascript_tool. Work in a tab inside your own tab group.

## 1. Find the endpoint
- Mars Trek layers: in a trek.nasa.gov tab, query `/mars/TrekServices/ws/index/eq/searchItems?key=...` for the layer name. Polar layers use the `/polar/` index. Then fetch `/tiles/Mars/EQ|NP|SP/<layer>/1.0.0/WMTSCapabilities.xml` for the tile URL template, tile size and matrix sizes.
- ArcGIS MapServer: `<service>?f=json` gives `tileInfo` (origin, levels with resolutions, tile size). Many Mars services are "TilesOnly", so there is no export endpoint.
- Polar stereographic WMTS can have a 2×1 matrix at level 0 with data only in the left square.
- PDS or PSA: read the label for record layout and scaling. Use `fetch(url,{headers:{Range:'bytes=a-b'}})` to read only the rows needed.
- Zenodo: `/api/records/<id>` lists files. Unzip in the page by parsing the zip central directory and decompressing each entry with `DecompressionStream('deflate-raw')`.

## 2. Fetch and composite in the page
- Fetch from the data host's own origin, so the requests are same-origin and cross-site blocking doesn't apply. Run about 8 requests at a time, and count failed tiles.
- Draw tiles onto a canvas with `createImageBitmap`. Compute tile column and row from the origin and resolution, and the pixel offset of each tile inside the target box.
- Apply a per-image percentile stretch (about 1–99%), ignoring empty or transparent pixels. Record the clip values.
- Before exporting, show the canvas fixed in the page and take a zoomed screenshot to eyeball it.

## 3. Export as a download
- `canvas.toBlob(cb,'image/jpeg',0.8)` or `new Blob([JSON.stringify(x)])`, then `URL.createObjectURL`, then click an `<a download>` element.
- Uploads get resized to about 2,500 px on the long side. Keep images at 2,560 px or less, pack several regions into one atlas, and read the real size of the attachment before using it.
- Send numeric data (elevations, lists, traces) as compact JSON, never as an image. Round coordinates to 0.01° and keep a `source` citation field.
- Ask the user to attach the file(s), then check the size and dimensions.

## 4. Verify georeferencing
- Record the north-west corner, degrees per pixel, size, longitude convention and projection for each image.
- Check orientation against an independent layer. For example, correlate a polar image ring with the equirectangular map at several latitudes to confirm the rotation and handedness.
- Spot-check one or two landmarks before embedding.

## 5. Embed
- Embed images as base64 data URIs in a `<script>const NAME="data:image/jpeg;base64,..."</script>` block before the scripts that use them. Watch the total page size: artifacts are capped at 16 MB.
- Add a Sources entry with the citation, layer name and processing steps.