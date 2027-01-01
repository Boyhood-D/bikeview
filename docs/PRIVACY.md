# Privacy in BikeView

BikeView has no account, advertising or audience analytics. It stores your records in the browser profile you use. Online planning still shares location information.

## On this device

- Local storage holds preferences, the optional name and text of your profile, rider and bike settings. IndexedDB holds photos of you and your bikes, saved rides and the ride log. Cache Storage holds the app files.
- Photo resizing, GPX parsing, battery calculations and route matching run locally. BikeView does not upload your backup, photos, weight or ride log.
- The five places chosen last are kept in local storage to suggest them again. They can include your home. **Tout effacer** removes them.
- Location access is optional. You can search or tap the map instead. Once allowed, the position is read each time the app opens, to fill in the start and centre the map. Following a ride uses a position watch until stopped. During a ride, its route and your last position on it are kept on the device so it can resume, and are deleted when you finish. The map can request new tiles as you move. Optional spoken turns use the browser's voice service, which may process text remotely.

## When connected

Your host sees requests for the app files. Each provider below also sees your IP address. Coordinates and searches in request URLs can appear in provider logs.

- Viewing the map reveals the area and zoom level to federal map services. With location allowed, the map opens around you, so these services learn your area, a few kilometres wide, without a tap. It is closer during a ride.
- Calculating from **Ma position** sends that point to the routing server, and rounded to three decimals (about 100 metres) to geo.admin.ch for the name of the municipality. Searches for stations use areas rounded the same way, the first one around the start.
- The emergency page sends nothing. You choose whether to call, copy or share your coordinates. Search text, selected points and areas near the ride go to geo.admin.ch for places, stations, official routes and possible closures.
- When a route needs BikeView’s custom profile, the browser posts [bike.txt](../web/bike.txt) to `https://brouter.de/brouter/profile` once per visit. This public text contains no personal data. The browser reuses the returned ID and can upload again if the service forgets it.
- Planning sends stops, or points around a loop start, the kind of bike and routing preferences to `valhalla1.openstreetmap.de`, run in Germany by the FOSSGIS association, then the line of each kept route to read its surfaces. It logs requests; see its [privacy page](https://www.fossgis.de/datenschutzerklärung). It also receives the site’s origin, as its rules ask.
- When that server does not answer, or a route has to be led around the border, the same data goes to brouter.de. A stop can be your precise position. Custom requests include the ID and two preferences, `profile:quiet` (Voitures, 0 Direct, 1 Calme, 2 Loin des voitures) and `profile:ground` (Revêtement, 0 Peu importe, 1 Goudronné, 2 Chemins). Standard profiles omit these parameters. Neither choice guarantees the actual traffic or surface. [BRouter's policy](https://brouter.de/privacypolicy.html) describes two weeks of logs including coordinates and another ten days in hosting backups.
- When a route would leave Switzerland, the browser asks again and adds the pieces of national border around it as a line that cannot be crossed. This is public map data.
- Open-Meteo receives route samples rounded to three decimal places with elevations. This can still identify an area. Reopening a saved or imported route online can trigger weather and nearby feature requests.
- The worker never stores these third-party responses. Ordinary browser caching and provider retention depend on their own policies. See [sources and request details](SOURCES.md).

For a sensitive trip, choose a public meeting point and review exports before sharing. GPX tracks can identify a home or workplace.

## Keep or erase a copy

In **Réglages → Mes données**, **Créer une copie** downloads a JSON file with your profile, bike and rider data, rides and the log. Photos are excluded. Keep the file private. **Restaurer** reads it locally and adds what is missing. Rides and bikes already on the device stay as they are.

**Tout effacer** removes BikeView records and preferences. To remove the app cache and permissions too, clear the site's data and reset location access in the browser. This may affect other apps on the same origin. Downloads, shared copies and provider logs are separate. Storage limits, private browsing and browser cleanup can remove local data.
