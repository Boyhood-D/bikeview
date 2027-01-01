# Sources and licences

The app makes requests directly from the browser. Each server can see the IP address and ordinary request headers. The [privacy guide](PRIVACY.md) explains what stays on the device.

## Online services

| Provider and terms | Use | What leaves the device |
| --- | --- | --- |
| [BRouter](https://brouter.de/brouter-web/) · [MIT engine](https://github.com/abrensch/brouter) · [public server policy](https://brouter.de/privacypolicy.html) | Routes, elevation, surface tags and turns at `brouter.de/brouter` | Coordinates to five decimals, routing profile, output options and, for loops, direction and target size. A loop search may send several requests. |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · ODbL | Road network used by BRouter | No direct request to OpenStreetMap. BRouter also credits [CGIAR-CSI SRTM](https://srtm.csi.cgiar.org/) for elevation. Its separate data terms apply. |
| [swisstopo](https://www.geo.admin.ch/fr/conditions-utilisation-geoservices) · federal geoservice terms and attribution | [Light base map](https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json), including local colour adjustments in dark mode | Style, sprites, glyphs and visible tile coordinates at `vectortiles.geo.admin.ch`, `vectortiles0.geo.admin.ch`, `vectortiles1.geo.admin.ch`, `vectortiles2.geo.admin.ch`, `vectortiles3.geo.admin.ch` and `vectortiles4.geo.admin.ch`. |
| [geo.admin.ch API](https://docs.geo.admin.ch/) · same service terms, individual layer rights apply | Place search, swisstopo municipal boundaries, Federal Office of Transport stops and cycling layers | `api3.geo.admin.ch` receives search text, selected points, nearby rectangles or route bounds, layer IDs and language. |
| [SwitzerlandMobility](https://schweizmobil.ch/fr/la-suisse-a-velo) and FEDRO via [federal geoservices](https://www.geo.admin.ch/fr/conditions-utilisation-geoservices) | Cycling routes, closures and diversions for cycling and mountain biking | `wmts.geo.admin.ch` receives visible cycling tile coordinates. The API above receives point or area queries. No direct call to SwitzerlandMobility. |
| [Open-Meteo](https://open-meteo.com/) · [free service terms](https://open-meteo.com/en/terms), non-commercial use, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) data | Forecasts of the [MeteoSwiss ICON-CH models](https://open-meteo.com/en/docs/meteoswiss-api), or the best other model beyond five days, matched locally to expected passage times, clothing suggestions and wind estimates | `api.open-meteo.com/v1/forecast` receives sampled coordinates rounded to three decimals, elevations, requested fields, forecast length and Europe/Zurich time zone. |

Service access does not grant redistribution rights to every map layer. Check the provider's terms before reusing data. The offline shell excludes all these services.

## Software and browser services

- [MapLibre GL JS](https://maplibre.org/) renders the map. Its modules, worker and stylesheet ship locally under the [BSD 3-Clause licence](../web/vendor/maplibre-LICENSE.txt). No CDN or MapLibre account is involved.
- [Fredoka](https://github.com/hafontia/Fredoka-One), the typeface of titles and figures, ships locally under the [SIL Open Font License 1.1](../web/vendor/fredoka-LICENSE.txt).
- The cat and the icons are original drawings of this project, under its MIT licence.
- [Geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) supplies position with permission. Optional [speech synthesis](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) receives turn instructions. Device and browser provider terms apply.
- The local server serves static files. If deployed to [GitHub Pages](https://docs.github.com/en/pages), page and asset requests are subject to [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## Rules, exercise and estimates

These are references. BikeView sends no requests to them during calculations. Following a link opens the publisher's site. The publishers retain rights to their material.

- The Swiss Council for Accident Prevention (BPA/BFU) covers [cycle lighting](https://www.bfu.ch/fr/conseils/faire-du-velo) and [electric vehicle rules](https://www.bfu.ch/media/3scho5yy/3-278_factsheet_mm_e-langsamverkehr_fr.pdf), including lights, age, licences, helmets, heavy cargo bikes and cycle path access. [FEDRO](https://www.astra.admin.ch/dam/astra/fr/dokumente/langsamverkehr/faktenblatt_e-mtb_nr_162_2023.pdf.download.pdf/FicheInformation_VTTe_Nr._162_2023.pdf) describes assistance categories. Check current signs and restrictions locally.
- Bosch eBike Systems publishes the [riding modes](https://www.bosch-ebike.com/en/products/riding-modes/bes2) and their maximum support, the support of older [Active and Performance Line units](https://www.bosch-ebike.com/fileadmin/EBC/Service/Downloads/Bedienungsanleitungen/MY2020/Bosch-eBike-DriveUnit_Active-Active-Plus_Performance_BDU3xx_MY20_WEU_oReg.pdf) and the [battery sizes](https://www.bosch-ebike.com/en/products/batteries/powertube-compacttube). Names belong to Bosch. BikeView is not affiliated with Bosch.
- [WHO physical activity](https://www.who.int/initiatives/behealthy/physical-activity) and [NHS strength and flexibility](https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/) inform the exercise suggestions. BikeView chooses its own sessions, timings and progression. They have no clinical validation.
- [NIST standard gravity](https://physics.nist.gov/cgi-bin/cuu/Value?gn=) and [NASA drag equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) inform the [model](MODEL.md). BikeView's coefficients, clothing thresholds and range margins are assumptions. The equations run locally.
