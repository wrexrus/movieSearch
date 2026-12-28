# Search your fav movieee!

Chrome Manifest V3 popup for movies in India. Built with React, TypeScript, Vite, Tailwind, Fuse.js and a Cloudflare Worker.

## Live setup

Run `npm run build` to update both live folders. In chrome://extensions enable Developer mode and load dist unpacked for a new install. If you already loaded demo or dist, reload that same entry to retain your library. Allow access to the Cloudflare Worker if prompted. Run `node live-check.mjs --demo` to verify demo.

## Optional local Worker testing

1. Sign in at https://www.themoviedb.org/settings/api and apply for developer access for a personal non-commercial project. Copy the API Read Access Token without a Bearer prefix.
2. At https://www.omdbapi.com/apikey.aspx request a free key and follow the activation email.
3. Create .dev.vars beside package.json. Put TMDB_TOKEN, OMDB_KEY and GEMINI_API_KEY on separate lines in NAME=value format. Never use VITE_ for a credential.
4. In PowerShell in this folder run `npm.cmd run worker`. Keep it running at 127.0.0.1 on port 8787. Restart after changing secrets.
5. Run `npm run build:local` in another terminal and load dist-local for testing.

## Development

Use a recent Node.js release (tested on Node 26). On a fresh checkout run `npm ci`. Run `npm run build` for dist and demo, `npm test` to rebuild test-popup and run offline tests, or `npm run dev` for the sample UI in a regular tab. Vite generates the manifest. Only the Worker origin needs host permission.

Search starts after two characters and a 300 ms pause. Fuse ranks API hits, shorter-query fallback matches and titles seen since the popup opened. Typo recovery depends on candidate coverage. A selection sends the TMDB ID for India availability and IMDb lookup. OMDb receives the IMDb ID. The Worker can cache searches for an hour and details for six hours. No browsing history access.

The Rotten Tomatoes link searches by title. TMDB supplies a regional watch page instead of individual playback URLs. tbcpl.lol is a directory. Missing ratings appear as dashes.

## Friends beta

On a fresh checkout, create .env.beta with the single public setting `VITE_API_URL=https://search-movieee.searchmovie.workers.dev`. Both .env.beta and .dev.vars are locally ignored.

Use `npm test`, then run `.\package-beta.ps1` from PowerShell. The script builds beta/ using .env.beta, verifies the host and file list, and archives the extension with INSTALL.txt in release/. Run `node live-check.mjs --beta` for live integration checks. Share only the ZIP. The beta includes the TBCPL directory link. Regular builds use Cloudflare by default.

Cloudflare hosts search-movieee. Production secrets are set separately from local credentials. Deploy backend changes with `npx wrangler deploy` from the authenticated account. To rotate a key, use `npx wrangler secret put TMDB_TOKEN` or `npx wrangler secret put OMDB_KEY`. Never put credentials in VITE_ variables. To stop the public service, disable the workers.dev route under Workers & Pages → search-movieee → Settings → Domains & Routes. Update wrangler.jsonc before redeploying.

Cache misses are limited per IP per Cloudflare location to 60 searches and 12 movie requests per minute. These limits do not enforce a global daily quota or restrict use to invited friends. Monitor usage in the Cloudflare dashboard and the OMDb account. Keep testing non-commercial, confirm provider redistribution rights before wider release and review the privacy notice before publishing to the store.


Mobile app: npm run pwa builds web-dist. Run this before wrangler dev or wrangler deploy. Cloudflare serves the PWA and /api/* on the same origin. Install via Add to Home screen in Chrome on Android. Transfer libraries manually via JSON.

## Movieee AI

The PWA, dist and unpacked beta use POST /api/ai with Google Gemini 3.1 Flash-Lite from the Cloudflare Worker. Set GEMINI_API_KEY in .dev.vars for development and use npx wrangler secret put GEMINI_API_KEY for production. Only test-popup uses offline fixtures. Run npm test for mock tests. After building, node ai-live.mjs and node ai-live.mjs --web each consume four live Gemini calls with a synthetic profile.

The model proposes films. TMDB checks title and release year, then the client removes watched titles from recommendations. Opening a film loads its current India options. AI mode is best effort, including spoiler avoidance. Each panel starts with personalisation off. Opting in sends up to five watched taste examples and three Watch Later examples. Chat includes limited context from the last exchange. Library exports include notes.

AI allows 5 successful AI responses per browser installation and 400 across the app per Pacific day. The DAILY SQLite Durable Object reserves a personal slot for 90 seconds, commits successful results and counts each generation attempt against the shared budget, including at most one transient retry. POST /api/ai with mode usage retrieves counts. First-turn non-personal answers are cached per installation for one hour within the same day. Uninstalling or clearing storage can reset the installation ID. Existing burst limits are 5 per IP and 20 shared per minute per Cloudflare location. Provider quotas and other API clients are independent.



Run `node ai-live.mjs --demo` against the compiled demo with isolated test storage and live APIs. Add `--limits` for a fifth attempt, a 65-second pause, daily rejection and cached replay. Use `--quota-only` to test those limits separately with five movie clues. Each run consumes shared AI budget.

Version 0.7.0 adds AI mode in the search bar. Choose AI before typing to skip ordinary title lookups. Press Enter or the magnifier to submit. Tonight’s Pick supports optional library context. Watch Together creates a two-hour link. Share it privately. Keep Watch Together open or reopen it to see the shared pick. Only the guest submits a generation. Run node ai-live.mjs --demo --new or node ai-live.mjs --web --new to check these flows with live requests.

## Movie DNA and Movie Wrapped

Open Library > Watched. Insights use only the current watched list, with one entry per film. Dates default to the local day a title is marked watched. Edit them on the shelf. Older undated films are included in All time. Movie DNA weights genres by personal stars (unrated = 3) divided by the total weight of films with genres. Genres overlap. Wrapped ranks genres and directors by film count, breaking ties alphabetically. Viewing time sums known runtimes. A card includes the leading titles and ratings. Optional AI summaries send only aggregates. Run node ai-live.mjs --demo --insights or node ai-live.mjs --web --insights to check live enrichment and Gemini.
