# Security

Only the latest release is maintained. Please check it before reporting an issue.

[Report a vulnerability privately](https://github.com/Boyhood-D/bikeview/security/advisories/new). If that page is not available to you, ask for a private contact in a public issue without disclosing the vulnerability. Include the revision, browser, steps, expected result and impact privately. Replace real tracks, photos and backup data with synthetic examples.

## Hosting and updates

- Serve only `web/` over HTTPS on a trusted origin. The loopback server is for development. Other applications on the same origin can access browser storage. The public site shares `boyhood-d.github.io` with RailView, by the same author: a flaw in one could reach the data of the other. A domain of its own would separate them.
- GitHub Pages sends no custom headers, so `frame-ancestors` is not available. `theme.js` hides the page inside a frame instead.
- The optional account uses Firebase. The key in `web/cloud.js` names the project and is public by design. Access is decided by `firestore.rules`, which closes everything except the records of the signed-in person with a confirmed address. Publish any change to that file in the Firebase console too.
- The token that keeps someone signed in is stored in the browser, where the shared origin above applies. Passwords are never stored. A new password ends the other sessions, within the hour that an access already granted can last. For the same reason, another device that is still signed in could send a record during the hour after an account is deleted: it is then unreachable, and the maintainer removes it.
- There is no end-to-end encryption: the owner of the Firebase project can read the saved records.
- Keep scripts local and preserve the content security policy. Treat imported files and service responses as untrusted. Never place secrets, such as a service account key, in this static site.
- Review vendored MapLibre updates, including the worker, CSS and licence. Each week, a workflow looks for published flaws in the vendored version. Dependabot covers GitHub Actions. Review pinned revisions before merging.
- Regenerate the file list and run the tests before publishing. Deploy files unchanged. Hashes detect inconsistent downloads. An attacker controlling the host could replace the worker too.
- Allow existing tabs to close for an update. If a stale installation persists, export local records before clearing site data.
