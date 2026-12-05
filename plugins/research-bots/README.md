# research-bots

Research and design bots: hand-control research, planetary maps, browser science data fetching, fractal symmetry design and a feature-building dev bot.

Part of the `tbird-plugins` marketplace.

## Skills

- `hand-control-research-bot`: Run the hand-control research bot: finds novel ways to make webcam hand control (MediaPipe, browser) more accurate, steadier, less tiring and more forgiving, and maps the best ideas onto the atlas ...
- `planetary-maps-bot`: Run the maps bot: finds global planetary maps (NASA, USGS and other countries' space and mapping agencies), checks licences and projections, and returns download-ready entries.
- `browser-science-fetch`: Use when planetary or science data (NASA Mars Trek WMTS, ArcGIS tiles, PDS, ESA PSA, Zenodo, journal supplements) is needed but the sandbox shell can't reach it.
- `fractal-symmetry-design-bot`: Run the fractal-symmetry design bot: reviews or plans a coding/design project (repos, GitHub Pages, WebGL visuals) so it follows the self-similar cell structure and shared symmetry/recursion engines.
- `builder-dev-bot`: Run the builder dev bot: turns the user's plain-language description of what a feature should do into industry-standard, tested, documented code, guided by the classic computer-science books.

## Install

```
/plugin marketplace add tbirdpower3000/skillz
/plugin install research-bots@tbird-plugins
```

Installed as a plugin, skills are namespaced, for example `/research-bots:hand-control-research-bot`.
