<p align="center"><img src="web/icons/icon.svg" width="96" alt=""></p>
<h1 align="center">BikeView Switzerland</h1>
<p align="center"><a href="#get-started">Get started</a> · <a href="docs/MODEL.md">Range model</a> · <a href="docs/PRIVACY.md">Privacy</a> · <a href="CHANGELOG.md">Release notes</a></p>

## Overview

**BikeView Switzerland is in beta.** Plan rides in Switzerland for free, in French, German, Italian or English. An account is optional. Skip the opening questionnaire and tour to go straight to the map.

**[Open BikeView](https://boyhood-d.github.io/bikeview/)** · add it to your home screen to use it like an app.

<p align="center"><img src="docs/images/ride.jpg" width="280" alt="A loop from Bern with its slope, climb, time, battery and weather"> <img src="docs/images/follow.jpg" width="280" alt="Following a ride, with another route, the way back and the emergency page at hand"></p>

## Highlights

- **Trajet** — Plan a loop or link stops. Choose traffic and surface preferences. Read surface changes by colour and dash pattern, then check weather, stations and closures.
- **Your range, your way** — Count the weather or only the bike, and set the charge you leave with. See the best moments to leave.
- **Balades** — Save a ride, import a GPX track or export one to take along.
- **Progrès** — Log rides and try timed home workouts.
- **Profil** — Add a name, a few words and a photo if you like, and see your distance, climb and latest rides. Nothing is published. Save regular bikes and 25 or 45 km/h e-bikes. Choose from 48 Bosch drive versions, riding modes and batteries, including PowerMore 250.
- **Réglages** — Choose the plan or swisstopo’s satellite photos, light or dark, text size, language, road wishes and animations. Everything sits behind the gear in the menu.
- **Optional account** — Sign up with an email address and your profile, bikes, photos, rides and settings are saved by themselves. Change phones or clear the app, sign in, and everything is back. Delete the account and its copy whenever you want. See [what is kept and where](docs/PRIVACY.md#with-an-account).
- **In your pocket** — Look at the route, put the phone away, take it out again. BikeView finds your place on the line and shows the next three turns. Ask for another route or the way back at any time, and find the Swiss emergency numbers with your coordinates.

## Get started

The app is online at [boyhood-d.github.io/bikeview](https://boyhood-d.github.io/bikeview/). To run it yourself, from the project directory with Node.js 22 or newer, run

```sh
node scripts/serve.mjs
```

Open [BikeView locally](http://127.0.0.1:4174/). Set `PORT` to choose another port. You can also use `npm start`. No install or build step is needed.

On a browser that supports installation, use its install or home screen command. Service workers need HTTPS or a loopback address. Give the first online visit time to finish downloading the app, then close all BikeView tabs and reopen it.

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

Run `node --test` or `npm test`. To redraw the PNG icons from `icon.svg`, run `node scripts/icons.mjs <path of Chrome>`. After changing anything in `web/`, run `npm run files` and test again. This refreshes the worker version and the SHA-256 list in `web/files.json`.

To host your own copy with accounts, create a Firebase project with email and password sign-in and a Firestore database, authorise your domain in Authentication, publish `firestore.rules`, and replace the three values at the top of `web/cloud.js` and the Firestore address in the content security policy of `web/index.html`.

Serve `web/` unchanged. The worker checks each file before installing a complete update. Existing tabs keep their version until closed. The Pages workflow validates the site before deploying from main when Pages is configured.

## Credits and license

Built by Boyhood in the same family as [RailView](https://github.com/Boyhood-D/railview). [MIT](LICENSE) for BikeView. The routing profile adapts BRouter’s trekking profile ([MIT](https://github.com/abrensch/brouter/blob/master/LICENSE), © 2019 BRouter contributors). MapLibre GL JS, swisstopo, SwitzerlandMobility, BRouter, © OpenStreetMap contributors, Open-Meteo and Firebase have their own [licences and terms](docs/SOURCES.md).
