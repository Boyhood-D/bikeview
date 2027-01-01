# Privacy in BikeView

BikeView has no advertising or audience analytics, and an account is optional. Without one, your records stay in the browser profile you use. With one, a copy is also kept online. Online planning still shares location information.

## On this device

- Local storage holds preferences, the optional name and text of your profile, rider and bike settings, and the workouts you finished (which one, when and how long). IndexedDB holds photos of you and your bikes, saved rides and the ride log. Cache Storage holds the app files.
- Photo resizing, GPX parsing, battery calculations and route matching run locally. Without an account, BikeView does not upload your photos, weight or ride log.
- The five places chosen last are kept in local storage to suggest them again. They can include your home. **Tout effacer** removes them.
- Location access is optional. You can search or tap the map instead. Once allowed, the position is read each time the app opens, to fill in the start and centre the map. Following a ride uses a position watch until stopped. During a ride, its route and your last position on it are kept on the device so it can resume, and are deleted when you finish. The map can request new tiles as you move. Optional spoken turns use the browser's voice service, which may process text remotely.

## With an account

The account is optional. It exists so that you find your records again when you change phones or clear the app. Only what has been sent can come back: the profile shows **Tout est sauvegardé** when nothing is waiting. Large photos are made smaller first.

- **What is kept:** your profile with its picture, weight and level, bikes, photos, saved rides, ride log, finished workouts, road preferences and settings. Recent places, the ride under way and your live position are not copied. A saved ride can show where you live or work.
- **Where:** Cloud Firestore, a service of Google Firebase, in the Zurich region (`europe-west6`). Your email address and password are handled by Firebase Authentication, which may process them outside Switzerland. BikeView never stores the password and cannot read it. See [Firebase’s privacy page](https://firebase.google.com/support/privacy).
- **When:** saving starts once you have confirmed your address through the link sent by email. Until then everything stays on the device.
- **Who can read it:** only your account, through the app. The person who runs BikeView administers the Firebase project and could technically read the records, rides and photos included. Data is encrypted in transit and on Google’s servers, but not end to end.
- **What for:** only to give you your records back. Nothing is sold, published or used for advertising. The address only serves for sign-in, confirmation and password emails.
- **How long:** until you delete it. A record you delete leaves an empty marker, with its random identifier and the date, so your other devices delete it too. It goes with the account. If another device is still signed in when you delete the account, sign out there too: it could send a last record for up to an hour.
- **Sign out** removes the records from the device and keeps them in the account. **Supprimer mon compte** erases the online records, the account and the records on the device. Google can keep technical logs and backups for a limited time under its own terms.
- On the device, a token keeps you signed in. Changing your password ends the other sessions within an hour.

To see, correct or export your records, use the app: **Réglages → Données et confidentialité** makes a copy. For any other request, open an [issue](https://github.com/Boyhood-D/bikeview/issues) without personal details.

## When connected

Your host sees requests for the app files. Each provider below also sees your IP address. Coordinates and searches in request URLs can appear in provider logs.

- Viewing the map reveals the area and zoom level to federal map services. With location allowed, the map opens around you, so these services learn your area, a few kilometres wide, without a tap. It is closer during a ride.
- Calculating from **Ma position** sends that point to the routing server, and rounded to three decimals (about 100 metres) to geo.admin.ch for the name of the municipality. Searches for stations use areas rounded the same way, the first one around the start.
- The emergency page sends nothing. You choose whether to call, copy or share your coordinates. Search text, selected points and areas near the ride go to geo.admin.ch for places, stations, official routes and possible closures.
- When a route needs BikeView’s custom profile, the browser posts [bike.txt](../web/bike.txt) to `https://brouter.de/brouter/profile` once per visit. This public text contains no personal data. The browser reuses the returned ID and can upload again if the service forgets it.
- Planning a loop first sends the outline of possible loops around its start to `api3.geo.admin.ch`, run by swisstopo, to read their heights.
- Planning sends stops, or points around a loop start, the kind of bike and routing preferences to `valhalla1.openstreetmap.de`, run in Germany by the FOSSGIS association, then the line of each kept route to read its surfaces. It logs requests; see its [privacy page](https://www.fossgis.de/datenschutzerklärung). It also receives the site’s origin, as its rules ask.
- When that server does not answer, or a route has to be led around the border, the same data goes to brouter.de. A stop can be your precise position. Custom requests include the ID and two preferences, `profile:quiet` (Voitures, 0 Direct, 1 Calme, 2 Loin des voitures) and `profile:ground` (Revêtement, 0 Peu importe, 1 Goudronné, 2 Chemins). An easy or hard effort adds the cost of climbing or going down (`profile:uphillcost`, `profile:downhillcost`). Standard profiles omit these parameters. Neither choice guarantees the actual traffic or surface. [BRouter's policy](https://brouter.de/privacypolicy.html) describes two weeks of logs including coordinates and another ten days in hosting backups.
- When a route would leave Switzerland, the browser asks again and adds the pieces of national border around it as a line that cannot be crossed. This is public map data.
- Open-Meteo receives route samples rounded to three decimal places with elevations. This can still identify an area. Reopening a saved or imported route online can trigger weather and nearby feature requests.
- The worker never stores these third-party responses. Ordinary browser caching and provider retention depend on their own policies. See [sources and request details](SOURCES.md).

For a sensitive trip, choose a public meeting point and review exports before sharing. GPX tracks can identify a home or workplace.

## Keep or erase a copy

In **Réglages → Données et confidentialité**, **Créer une copie** downloads a JSON file with your profile, bike and rider data, rides, the log and finished workouts. Photos are excluded. Keep the file private. **Restaurer** reads it locally and adds what is missing. Rides and bikes already on the device stay as they are.

**Effacer les lieux récents**, in the same settings, removes only the last places chosen in the search.

**Tout effacer** removes BikeView records and preferences. With an account, it first asks whether to clear this phone only or the account as well. To remove the app cache and permissions too, clear the site's data and reset location access in the browser. This may affect other apps on the same origin. Downloads, shared copies and provider logs are separate. Storage limits, private browsing and browser cleanup can remove local data.
