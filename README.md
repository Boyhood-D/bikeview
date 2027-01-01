<p align="center"><img src="docs/readme/banner.png" alt="BikeView: bike rides in Switzerland, made for your bike and the weather"></p>

<p align="center">
<a href="https://github.com/Boyhood-D/bikeview/releases"><img src="https://img.shields.io/github/v/release/Boyhood-D/bikeview?include_prereleases&style=flat-square&labelColor=15332a&color=1c6a4c&label=release" alt="Latest release"></a>
<a href="https://github.com/Boyhood-D/bikeview/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Boyhood-D/bikeview/validate.yml?branch=main&style=flat-square&labelColor=15332a&label=tests" alt="Tests"></a>
<img src="https://img.shields.io/badge/platform-Browser-1c6a4c?style=flat-square&labelColor=15332a" alt="Platform: browser">
<img src="https://img.shields.io/badge/built%20with-JavaScript-1c6a4c?style=flat-square&labelColor=15332a" alt="Built with JavaScript">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1c6a4c?style=flat-square&labelColor=15332a" alt="MIT license"></a>
</p>

<p align="center"><a href="https://boyhood-d.github.io/bikeview/"><strong>Open in your browser</strong></a> · <a href="CHANGELOG.md">Release notes</a> · <a href="docs/PRIVACY.md">Privacy</a> · <a href="https://github.com/Boyhood-D/bikeview/issues">Report an issue</a></p>

## Overview

**BikeView Switzerland is a free planner for bike rides in Switzerland.** Ask for a loop or a way from A to B, see whether your battery will last in the weather of the day, and follow the route from your pocket. It runs in any modern browser, in French, German, Italian and English, with an optional account. BikeView is in beta.

<p align="center"><img src="docs/readme/ride.jpg" width="260" alt="Three loops from Bern to choose from, with the distance, climb and time of the chosen one"> <img src="docs/readme/follow.jpg" width="260" alt="Following a ride: the next turn, what is left, the climb and the arrival time"> <img src="docs/readme/progress.jpg" width="260" alt="The week: minutes of endurance, days of strength and the plan of each day"></p>

## Highlights

| Plan | Ride |
| --- | --- |
| Loops by distance or time, or a route with stops | The next turn, what is left and your arrival time, phone in your pocket |
| Easy, medium or hard: flat loops for a calm ride, or hills, and how steep each one is | The metres still to climb before the end |
| Calm roads, direct or away from traffic, and the surface you like | Your place on the line is found again when you look |
| Slope and surface by colour and dash pattern | Another route or the way back at any time |
| Battery range from your bike, your weight, the slope and the wind | Swiss emergency numbers with your coordinates |
| MeteoSwiss forecast at the hour you pass, and the best moments to leave | The next station ahead and closures of official routes |
| Plan or satellite map, with the official cycling routes | Slope or surface on the line while you ride |

| Your bike | Your rides |
| --- | --- |
| E-bikes at 25 or 45 km/h, or no motor | Save a ride, import or export a GPX track |
| 48 Bosch drive versions, with their modes and batteries | A week to follow: minutes of endurance and days of strength |
| A range that learns from the battery you really used | 26 guided workouts, with strength and abs beside the bike, each movement shown by the cat |
| A profile with a photo of yours or one of 24 cats and bicycles | Light or dark, calm or lively: animations follow your device |

**Optional account.** Sign up with an email address and your profile, bikes, photos, rides and settings are saved by themselves. Change phones, sign in, and everything is back. Delete the account and its copy whenever you want. See [what is kept and where](docs/PRIVACY.md#with-an-account).

## Get started

- **Online:** [open BikeView](https://boyhood-d.github.io/bikeview/). There is nothing to install. On a phone, **Add to Home Screen** gives it its own icon. After a first visit, the app and your saved rides also open without a connection.
- **On your computer:** with Node.js 22 or newer, run `npm start` and open [127.0.0.1:4174](http://127.0.0.1:4174/). There is no install or build step.

## How it works

Valhalla finds a route, with BRouter as a backup. BikeView combines each stretch’s slope and surface, rider and bike with the MeteoSwiss forecast for the place and time of each passage, including whether the wind comes from ahead, the side or behind. The reserve warning uses the higher consumption estimate. Recording actual battery use can refine later estimates. The [model notes](docs/MODEL.md) explain the assumptions in French.

Records are always written on the device first. With an account, [cloud.js](web/cloud.js) then sends what changed to Firebase, as soon as there is a connection. It uses plain requests, without the Firebase library. The [rules](firestore.rules) let each confirmed person read and write their own records only.

The app and saved rides can open offline while browser storage lasts. Maps, searches, new routes, forecasts and closure checks need a connection. Opening a saved ride online can trigger new lookups. Read [what gets sent](docs/PRIVACY.md) before choosing a private address.

## Good to know

- Keep a battery reserve and a way home. Wind, temperature, terrain and battery condition can change the result.
- Planned routes stay in Switzerland, with a margin of 40 metres for roads that run along the border. Imported GPX tracks are kept as they are.
- Routing can miss restrictions, particularly for fast e-bikes. Closure reports cover selected official routes. Follow signs and stop somewhere safe to read the screen.
- A web app stops while the phone is locked. It gives no spoken turns from a pocket and finds your place again when you unlock. For spoken turns, keep the screen on in the settings. Exercise suggestions are general information.
- Public services can be slow or unavailable. Without an account, back up rides before clearing browser data. With one, wait until **Tout est sauvegardé** shows in the profile.

## Development

JavaScript · MapLibre GL · Node.js 22 or later

```sh
npm start    # serves web/ at http://127.0.0.1:4174
npm test
```

See the [contribution guide](CONTRIBUTING.md). To redraw the PNG icons from `icon.svg`, run `node scripts/icons.mjs <path of Chrome>`. After changing anything in `web/`, run `npm run files` and test again. This refreshes the worker version and the SHA-256 list in `web/files.json`.

To host your own copy with accounts, create a Firebase project with email and password sign-in and a Firestore database, authorise your domain in Authentication, publish `firestore.rules`, and replace the three values at the top of `web/cloud.js` and the Firestore address in the content security policy of `web/index.html`.

Serve `web/` unchanged. The worker checks each file before installing a complete update. Existing tabs keep their version until closed. The Pages workflow validates the site before deploying from main when Pages is configured.

## Credits and license

Built by Boyhood in the same family as [RailView](https://github.com/Boyhood-D/railview). [MIT](LICENSE) for BikeView. The routing profile adapts BRouter’s trekking profile ([MIT](https://github.com/abrensch/brouter/blob/master/LICENSE), © 2019 BRouter contributors). MapLibre GL JS, swisstopo, SwitzerlandMobility, BRouter, © OpenStreetMap contributors, Open-Meteo and Firebase have their own [licences and terms](docs/SOURCES.md).

---

<p align="center"><sub>Made by <a href="https://github.com/Boyhood-D"><strong>Boyhood</strong></a> · Passionate about technology and new solutions<br><a href="https://github.com/Boyhood-D/railview">RailView Switzerland</a> · <a href="https://github.com/Boyhood-D/bikeview">BikeView Switzerland</a> · <a href="https://github.com/Boyhood-D/Airview">Airview</a> · <a href="https://github.com/Boyhood-D/Boyhood-Project-public">All projects</a></sub></p>
