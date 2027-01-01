# Security

Only the latest release is maintained. Please check it before reporting an issue.

Use GitHub's private vulnerability reporting option under Security if enabled. Otherwise ask the maintainer for a private contact in a public issue without disclosing the vulnerability. Include the revision, browser, steps, expected result and impact privately. Replace real tracks, photos and backup data with synthetic examples.

## Hosting and updates

- Serve only `web/` over HTTPS on a trusted origin. The loopback server is for development. Other applications on the same origin can access browser storage. The public site shares `boyhood-d.github.io` with RailView, by the same author: a flaw in one could reach the data of the other. A domain of its own would separate them.
- GitHub Pages sends no custom headers, so `frame-ancestors` is not available. `theme.js` hides the page inside a frame instead.
- Keep scripts local and preserve the content security policy. Treat imported files and service responses as untrusted. Never place secrets in this static site.
- Review vendored MapLibre updates, including the worker, CSS and licence. Dependabot covers GitHub Actions. Review pinned revisions before merging.
- Regenerate the file list and run the tests before publishing. Deploy files unchanged. Hashes detect inconsistent downloads. An attacker controlling the host could replace the worker too.
- Allow existing tabs to close for an update. If a stale installation persists, export local records before clearing site data.
