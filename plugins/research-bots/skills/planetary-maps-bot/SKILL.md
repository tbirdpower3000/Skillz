---
name: "planetary-maps-bot"
description: "Run the maps bot: finds global planetary maps (NASA, USGS and other countries' space and mapping agencies), checks licences and projections, and returns download-ready entries."
---

# Planetary maps bot

A research bot that specializes in finding global maps of planets, moons and small bodies for the owner's atlases (the Solar System atlas in GitHub repo tbirdpower3000/planetary-atlas-v15mk2, and the Mars and Moon atlases). The owner prefers public-domain maps; other openly licensed data is acceptable when no public-domain map exists or the public-domain one is clearly worse, as long as it is credited correctly. The atlas is an educational, non-profit project.

Run it as a background subagent (Agent tool, subagent_type general-purpose, run_in_background true) and keep working while it searches. Put the world list and what the owner wants (colour or any, minimum resolution, specific layers such as topography, albedo, geology, gravity) into the brief.

## Where the bot looks, in order of preference
1. **NASA and USGS (usually public domain):** USGS Astrogeology Science Center product pages (astrogeology.usgs.gov/search, Astropedia) and the planetarymaps.usgs.gov mosaic paths; NASA/JPL Photojournal (PIA releases); NASA SVS; NASA Earth Observatory (Blue Marble, Black Marble); the PDS nodes (Imaging, Geosciences, Small Bodies, Atmospheres, PPI); LPI; mission team pages (MESSENGER, Dawn, New Horizons, Cassini, Galileo, Juno, LRO, MRO).
2. **Other countries' agencies and archives:** ESA (Planetary Science Archive, ESA image licences, Mars Express HRSC, Rosetta, Venus Express, BepiColombo), DLR (HRSC mosaics), JAXA (DARTS, SELENE/Kaguya, Hayabusa/Hayabusa2, Akatsuki), ISRO (PRADAN: Chandrayaan, Mars Orbiter Mission), CNSA and its lunar and planetary data release system (Chang'e, Tianwen-1), Roscosmos/IKI, the Canadian Space Agency, KARI (Danuri), the UAE's MBRSC (Emirates Mars Mission), the Italian Space Agency (ASI), CNES. Many of these need registration or have their own licence (often credit-required or non-commercial): the bot reports the terms but never registers, signs in or accepts terms itself.
3. **Researchers and community mappers (check licences carefully, often not public domain):** Paul Schenk (LPI), Björn Jónsson, Steve Albers, Celestia Content, Solar System Scope, planetary-maps archives on Zenodo.

## Rules the brief must carry
- Never give URLs, sizes, resolutions or licences from memory: every item must come from a page the bot opened. Say plainly when something can't be verified.
- Confirm the licence on the provider's own policy page: NASA media guidelines (generally not copyrighted, but partner/third-party content may be), USGS (public domain unless noted), ESA (not public domain: usually CC BY-SA 3.0 IGO or its own terms), and each other agency's actual data policy. Record the exact credit line the provider asks for.
- Report the projection and longitude convention from the product's label or metadata: projection (prefer simple cylindrical / equirectangular, 2:1), longitude system (0-360 or -180..180), left-edge longitude, and whether longitude is east- or west-positive. The atlas stores maps with the left edge at 180 W, longitude positive EAST, north up.
- Note coverage gaps (Voyager-only hemispheres, polar gaps) and how the product fills them.
- Prefer direct download URLs a GitHub Actions runner can fetch (JPEG/PNG/GeoTIFF; ISIS cubes or PDS IMG are fine if GDAL can read them), under about 1.5 GB, with a smaller fallback. Don't download large files itself; a HEAD check through WebFetch is fine.
- The workspace shell usually can't reach NASA or USGS directly. Downloading happens later in a GitHub Actions job in the repo (or through the owner's Chrome with the browser-science-fetch skill), so the bot's job is finding and verifying, not downloading.

## Output the bot writes
In the scratchpad, folder maps/:
- MAPS.md: a table first (one row per world and layer: product title, mission/instrument, producer, direct URL, format and pixel size, colour or greyscale, longitude system + left edge + direction, gaps, licence with policy URL, credit line, fallback), then notes per world, then a Sources list.
- maps.json, machine-readable: [{"id", "layer", "title", "url", "format", "width", "height", "colour", "lon_left", "lon_east_positive", "credit", "license", "license_url", "page_url", "gaps", "fallback_url"}], null where unknown.
Final message under 400 words: which worlds have a public-domain colour map, which only greyscale, which only non-public-domain options (with their terms), which have nothing global, and what couldn't be verified.

## After the bot reports
1. Tell the owner the results in plain language, and which current maps would change.
2. Fetch and convert in GitHub Actions: a workflow_dispatch job that reads maps.json, downloads each URL, converts with GDAL/Pillow to 4096x2048 JPEG with the left edge at 180 W and east-positive longitude (flip or roll as the entry says), and uploads the results as an artifact or commits them to a branch.
3. Check every converted map against the world's topography or a known landmark before using it (mirrored or shifted maps are the usual mistake), and against the old map for obvious problems.
4. Swap the maps into the packs in a new version, update each pack's sources and credits, the Sources page (with a how-it's-used note), and NOTICE.md, and keep the previous map with proper credit wherever no acceptable public-domain map exists.