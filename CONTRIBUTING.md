# Contributing

Use Node.js 22 or newer. Check the page with `npm start`, which serves `web/` at http://127.0.0.1:4174 (set `PORT` to change it). After a change in `web/`, run `npm run files`, then `npm test`. The site has no build step and no dependency.

- Write each text in French first, then add the three other languages in `web/words.js`. A test checks that none is missing.
- For a change to routes, range or weather, say where the data comes from and how you checked the result.
- Never add a real address, track or photo to an issue, a test or a pull request.

Report a security problem privately, as explained in [SECURITY.md](SECURITY.md).
