# WME Singapore Overlays
 
A userscript for the Waze Map Editor (WME) that puts Singapore's reference maps in one **Singapore Overlays** tab. Show **OneMap** (the Singapore Land Authority's national map), **OpenStreetMap**, or both as see-through comparison layers.
 
It replaces the separate *WME OneMap Overlay* and *WME OSM Overlay* scripts and carries over their settings.
 
> [!IMPORTANT]
> - **OpenStreetMap** is licensed under the [ODbL](https://www.openstreetmap.org/copyright), which isn't compatible with the Waze map.
> - **OneMap** is published under the [Singapore Open Data Licence](https://www.onemap.gov.sg/legal/opendatalicence.html), which requires visible credit wherever its data is used. The Waze map doesn't credit OneMap, so copying from it isn't covered until Waze approves OneMap as a source.
>
> Use the layer to *notice* a difference, such as a missing road, a mismatched name or an outdated junction. Then confirm it with WME's own satellite imagery, Street View, a visit, or a source your community has approved.
 
This is not an official Waze, SLA or OpenStreetMap tool, and it comes as-is.
 
## Install
 
1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox) or [Violentmonkey](https://violentmonkey.github.io/).
2. **Chrome only:** open `chrome://extensions`, click **Details** on Tampermonkey and turn on **Allow User Scripts**. If you don't see that toggle, turn on **Developer mode** at the top right instead. Without this, Chrome won't run the script and won't tell you why.
3. Open [`wme-singapore-overlays.user.js`](../../raw/main/wme-singapore-overlays.user.js) and click **Install** when your userscript manager asks.
 
### Moving from the old scripts
 
If you used *WME OneMap Overlay* or *WME OSM Overlay*:
 
1. Install this script.
2. Turn the old ones **off** in Tampermonkey. Until you do, the Singapore Overlays tab shows a reminder, because running both gives you duplicate layers.
 
Your opacity, OneMap colour and which maps were on are carried over automatically. **Draw above roads & places** starts off; turn it on again per map if you want it. The old scripts' settings are left in place, so you can switch back if you need to.
 
## Usage
 
Open [waze.com/editor](https://www.waze.com/editor) and go to the **Singapore Overlays** tab in the scripts sidebar.
 
The tab shows a card for each map, **OneMap** and **OpenStreetMap**, with all of its settings visible.
 
- **On/off:** each card has its own switch at the top. Turn on either map, both, or neither.
- **Layers menu:** the same switches are in WME's **Layers** menu as **SG · OneMap** and **SG · OpenStreetMap**, kept in sync with the cards.
 
Each map keeps its own settings:
 
| Setting | What it does |
|---|---|
| **Opacity** | How see-through the map is. |
| **Draw above roads & places** | Off by default. Puts the map on top of WME's own layers instead of between them and the satellite imagery. |
| **Lines only** *(OneMap)* | Hides the map's background and recolours its roads, outlines and labels, so differences stand out. Pick a preset colour or your own; the crossed circle restores the original colours. |
| **Line up** | Shifts the map 1 m per click (↑ ↓ ← →; ⟲ resets). It only moves this map, never WME's roads. |
 
OneMap covers Singapore only, from zoom 11 in. Past zoom 19, both maps stretch their most detailed tiles, so the layer never disappears.
 
## Why there's a "Line up" control
 
Both maps use WME's own projection, so their tiles line up exactly with WME's grid. What can be off is the **map data itself**:
 
- **OpenStreetMap** in Singapore was largely traced by volunteers from aerial imagery. Aerial imagery is rarely perfectly aligned, and the error varies from area to area. So OSM can sit a few metres off, by different amounts in different places.
- **OneMap** is SLA's surveyed national map and is the better reference for position.
 
If a map looks shifted where you're working, line it up against WME's imagery. The shift is saved for each map separately.
 
## What it connects to
 
Map tiles are the only thing the script loads:
 
- `www.onemap.gov.sg` while OneMap is on
- `tile.openstreetmap.org` while OSM is on
- nothing at all while both are off
 
More detail:
- It uses the browser's normal image loading. There are no `fetch` or XHR calls, no analytics and no remote code.
- It runs with `@grant none`, with no `@connect`, `@require` or update URL.
- It doesn't read your edits, account or cookies, and it never changes the map. The only thing it stores is its own settings, in your browser's `localStorage`.
 
The tile servers see your IP address, which tiles your browser loads, and that the requests come from waze.com.
 
## OpenStreetMap's tile rules
 
The OSM layer follows the OSMF [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/):
- **Attribution:** shown on the map whenever OSM is on.
- **Referer:** every tile request sends one (your page's origin only).
- **Light use:** tiles load only for what's on screen. There's no prefetching or bulk download.
 
If OSM tiles say **"Referer is required"** or **"Access blocked"**, a privacy extension is probably stripping the Referer. Add an exception for `tile.openstreetmap.org`.
 
Found a mistake on OSM? Fix it on OpenStreetMap: [openstreetmap.org/fixthemap](https://www.openstreetmap.org/fixthemap). The licence rule works both ways, so don't copy from Waze into OSM either.
 
## Data and licences
 
- OneMap: map data © [OneMap](https://www.onemap.gov.sg/), Singapore Land Authority, [Singapore Open Data Licence](https://www.onemap.gov.sg/legal/opendatalicence.html).
- OpenStreetMap: map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database Licence.
 
Commercial maps aren't included. Their terms generally don't allow their maps to be shown inside other tools.
 
## Credits
 
This script is based on **[WME NLSC Overlay](https://github.com/lati0s/wme-nlsc-overlay)** by [lati0s](https://github.com/lati0s) and Waze Community Taiwan ([Greasy Fork](https://greasyfork.org/en/scripts/579472-wme-nlsc-overlay)), which does the same job for Taiwan's NLSC maps. The overall design follows theirs: the sidebar tab and controls, Layers menu sync, and placing the overlay between satellite imagery and the road layers. Several of those pieces were adapted from their code. Many thanks to them for working it out first and publishing it under MIT.
 
Portions adapted from WME NLSC Overlay, MIT License, Copyright (c) 2026 Waze Community Taiwan.
 
## License
 
The script's code is [MIT](LICENSE). That covers only the code; each map's data stays under its own licence.
 
