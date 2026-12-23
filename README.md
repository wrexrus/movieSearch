# Search your fav movieee!

Chrome Manifest V3 popup for movies in India. Built with React, TypeScript, Vite, Tailwind, Fuse.js and a Cloudflare Worker.

## Try it

The demo and dist folders have already been built locally. In chrome://extensions enable Developer mode, select Load unpacked and choose the demo directory. Pin the extension. Try Interstelar, Dune or 3 Idiots. The demo uses six titles and illustrative data. Links open real websites.

## Live setup

1. Sign in at https://www.themoviedb.org/settings/api and apply for developer access for a personal non-commercial project. Copy the API Read Access Token without a Bearer prefix.
2. At https://www.omdbapi.com/apikey.aspx request a free key and follow the activation email.
3. Fill in TMDB_TOKEN and OMDB_KEY in .dev.vars beside package.json. If missing, copy .dev.vars.example first. Never use VITE_ for a credential.
4. In PowerShell in this folder run `npm.cmd run worker`. Keep it running at 127.0.0.1 on port 8787. Restart after changing secrets.
5. Disable the demo. Load unpacked again with dist. For an existing installation, reload the extension after rebuilding.

## Development

Use a recent Node.js release (tested on Node 26). On a fresh checkout run `npm ci`. Run `npm run build` for dist, `npm test` to rebuild demo and run offline tests, or `npm run dev` for the sample UI in a regular tab. Vite generates the manifest. Only the Worker origin needs host permission.

Search starts after two characters and a 300 ms pause. Fuse ranks API hits, shorter-query fallback matches and titles seen since the popup opened. Typo recovery depends on candidate coverage. A selection sends the TMDB ID for India availability and IMDb lookup. OMDb receives the IMDb ID. The Worker can cache searches for an hour and details for six hours. No browsing history access.

The Rotten Tomatoes link searches by title. TMDB supplies a regional watch page instead of individual playback URLs. tbcpl.lol is a directory. Missing ratings appear as dashes.

## Friends beta

On a fresh checkout, create .env.beta with the single public setting `VITE_API_URL=https://search-movieee.searchmovie.workers.dev`. For local backend development create .dev.vars with separate TMDB_TOKEN and OMDB_KEY lines if the example file is missing. Both files are locally ignored.

Use `npm test`, then run `.\package-beta.ps1` from PowerShell. The script builds beta/ using .env.beta, verifies the host and file list, and archives the extension with INSTALL.txt in release/. Run `node live-check.mjs --beta` for live integration checks. Share only the ZIP. The beta omits the third-party directory. Regular builds still use the local Worker by default.

Cloudflare hosts search-movieee. Production secrets are set separately from local credentials. Deploy backend changes with `npx wrangler deploy` from the authenticated account. To rotate a key, use `npx wrangler secret put TMDB_TOKEN` or `npx wrangler secret put OMDB_KEY`. Never put credentials in VITE_ variables. To stop the public service, disable the workers.dev route under Workers & Pages → search-movieee → Settings → Domains & Routes. Update wrangler.jsonc before redeploying.

Cache misses are limited per IP per Cloudflare location to 60 searches and 12 movie requests per minute. These limits do not enforce a global daily quota or restrict use to invited friends. Monitor usage in the Cloudflare dashboard and the OMDb account. Keep testing non-commercial, confirm provider redistribution rights before wider release and review the privacy notice before publishing to the store.
