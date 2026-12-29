# Movieee

**Find a movie, see where it streams in India, and decide what to watch next.** Movieee is a Chrome extension and an installable web app built from the same React codebase. No account required.

[**Open Movieee**](https://search-movieee.searchmovie.workers.dev/) · [Refresh an older installation](https://search-movieee.searchmovie.workers.dev/update) · [Privacy](https://search-movieee.searchmovie.workers.dev/privacy.html)

On Android, open the app in Chrome and choose **⋮ → Add to Home screen → Install**. On desktop, [build the Chrome extension](#chrome-extension). Both use the hosted service by default.

## Try it

1. Type `Interstelar` to try typo-tolerant search. Open a result to see ratings, a trailer and streaming options.
2. Tap **AI** in the search bar and try *Hindi thrillers under two hours on Netflix*. Submit with Enter or the magnifier.
3. Mark a movie **Watched**, give it a rating and add a taste note. Open **Library → Watched** for Movie DNA and Movie Wrapped.

## Features

| Where | What you can do |
| --- | --- |
| Search | Browse poster suggestions ranked with Fuse.js. In the extension, select a title on a webpage and search from the right-click menu. |
| Movie details | See runtime, genres, year, IMDb, Rotten Tomatoes and TMDB scores. Open YouTube trailers, JustWatch and the third-party TBCPL directory. |
| Watch now · India | Compare subscription, free, ad-supported, rental and purchase options. Supported provider logos open title searches. Other links open regional watch options. |
| Watch Later | Save movies with watch links or use **Pick for me** to choose randomly from your list. |
| Watched | Move movies between lists, rate out of five, edit watch dates, add personal notes and export or import a JSON backup. |
| Movie DNA | See your top five genres. Each film contributes its star rating as weight, or 3 if unrated. A film can belong to several genres, so percentages can overlap. |
| Movie Wrapped | Review monthly, yearly or all-time activity, total known runtime, average rating, leading genre and director, and top-rated titles. Share or download a 1080 × 1350 PNG. |

The TMDB written-review average uses one rating per author from the first page, with at least three rated reviews. Missing ratings appear as dashes. Older undated movies count toward **All time** until you add a date.

### AI features

| Tool | How it works |
| --- | --- |
| **AI search** | Gemini interprets the request. The Worker checks suggested titles and extracted language, runtime, genre and Indian subscription filters against TMDB. |
| **Recommend for me** | Get suggestions based on a prompt and optional library examples. The client filters out watched films. |
| **Tonight’s Pick** | Get one suggestion for your mood, with a short reason. |
| **Forgot the title?** | Describe a scene or plot to find likely matches. |
| **Ask Movieee** | Ask questions about the selected film and follow up. Spoilers are off by default, with best-effort protection. |
| **Will I like this?** | Compare a movie with your preferences and see a possible drawback. |
| **Watch Together** | Create a two-hour invite link. A friend adds their preferences, and both see the same pick. Keep the panel open or reopen it to see the result. |
| **AI movie personality** | Request a short interpretation of your Movie DNA or Wrapped statistics. Only aggregate statistics are sent for this feature. |

Watch Together matches preferences. It does not synchronise video playback. Anyone with the invite link can see the result, so share it privately.

## Tech stack

| Layer | Tools |
| --- | --- |
| Shared interface | React, TypeScript, Vite, Tailwind CSS, React Icons, Fuse.js |
| Clients | Chrome Manifest V3, web app manifest and service worker |
| Backend | Cloudflare Workers, static assets, Cache API, rate limit bindings and SQLite-backed Durable Objects |
| Movie data | TMDB for titles, artwork, credits and trailers, JustWatch availability via TMDB, OMDb for IMDb and Rotten Tomatoes ratings |
| AI | Google Gemini 3.1 Flash-Lite with structured film suggestions and server-side verification |
| Storage and tests | Chrome local storage, browser local storage, JSON backups, Node.js test runner and jsdom |

The Worker holds provider credentials. Standard title searches bypass Gemini. For AI discovery, Gemini proposes a short list and TMDB verifies candidates. This can miss valid films, and generated explanations can be inaccurate.

## Getting started

Use Node.js 26 and npm. Run commands from the repository root. On Windows, use `npm.cmd` and `npx.cmd` if PowerShell blocks the script wrappers.

```sh
git clone https://github.com/wrexrus/movieSearch.git
cd movieSearch
npm ci
```

### Chrome extension

```sh
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked** and choose `dist/`. Use Chrome 116 or newer. Pin Movieee to open its side panel, which stays open when you switch tabs in the same window. Allow access to the Worker if prompted. No local server or keys are needed.

The build also updates `demo/` with the same live extension. If you already use either folder, reload that entry in Chrome. Changing folders can create a separate library. The footer shows the installed version.

### Offline development

```sh
npm run dev
```

Open the URL Vite prints. This preview uses sample movies with AI disabled. The production PWA caches its interface for offline access. Live search, metadata updates and AI require a connection.

### Local Worker and PWA

For a self-hosted backend, obtain a [TMDB API Read Access Token](https://www.themoviedb.org/settings/api), an [OMDb key](https://www.omdbapi.com/apikey.aspx) and a [Gemini API key](https://aistudio.google.com/apikey). TMDB powers core search. OMDb and Gemini enable their respective features.

Create `.dev.vars` beside `package.json`. Replace these placeholders and omit the `Bearer` prefix from the TMDB token.

```dotenv
TMDB_TOKEN=your_tmdb_read_access_token
OMDB_KEY=your_omdb_key
GEMINI_API_KEY=your_gemini_key
```

```sh
npm run pwa
npm run worker
```

Open [localhost on port 8787](http://127.0.0.1:8787/) in your browser. Build the PWA first because Wrangler serves `web-dist/`. Rebuild after frontend changes and restart the Worker after changing secrets.

To test the extension against this Worker, run `npm run build:local` in another terminal and load `dist-local/` in Chrome.

**Keep secrets out of Git.** The repository ignores `.dev.vars` and `.env*`. Values prefixed with `VITE_` are public and can appear in browser builds.

## Project structure

```text
movieSearch/
├── .github/workflows/      GitHub Actions tests and Cloudflare deployment
├── src/                    Shared React application
│   ├── main.tsx            Search, library state and navigation
│   ├── components/
│   │   ├── Details.tsx     Movie details, ratings and provider links
│   │   ├── MovieAI.tsx     AI tools, conversation and taste notes
│   │   ├── Together.tsx    Invitation and shared pick
│   │   └── Insights.tsx    Movie DNA and Wrapped panels
│   ├── lib/                Search, provider URLs, backups and recap calculations
│   ├── fixtures.ts         Offline sample movies
│   ├── style.css           Side panel and mobile styles
│   ├── sw.js               PWA caching and updates
│   └── types.ts            Movie and library types
├── worker/
│   ├── worker.mjs          API routes, movie data and caching
│   ├── assistant.mjs       Gemini requests, prompts and retries
│   ├── matches.mjs         TMDB candidate and filter checks
│   ├── budget.mjs          Usage limits and AI response cache
│   └── rooms.mjs           Watch Together sessions
├── public/                 Extension icons, background script and shared assets
├── pwa/                    Install manifest and mobile icons
├── tests/                  Offline tests and opt-in live checks
├── scripts/                Deployment verification and Windows beta packaging
├── index.html              Shared HTML entry point
├── vite.config.mjs         Build modes and extension manifest generation
├── wrangler.jsonc          Worker, static assets and Cloudflare bindings
└── package.json            npm scripts and dependencies
```

## Testing and builds

| Command | Result |
| --- | --- |
| `npm test` | Builds `test-popup/` and runs offline UI and Worker tests with fixtures and mocked providers. |
| `npm run build` | Type-checks and builds `dist/` and `demo/` against the hosted API. |
| `npm run demo` | Rebuilds only the live `demo/` folder. |
| `npm run build:local` | Builds `dist-local/` against the local Worker. |
| `npm run pwa` | Builds the installable site in `web-dist/`. |
| `npm run beta` | Builds `beta/` using the HTTPS origin in `.env.beta`. |

<details>
<summary>Optional live integration checks</summary>

Build the relevant client first. These scripts exercise compiled clients with synthetic data. AI checks consume the hosted app’s shared budget.

```sh
node tests/live-check.mjs --demo
node tests/ai-live.mjs --demo
node tests/ai-live.mjs --web --insights
node tests/ai-live.mjs --demo --new
```

The last check uses a PWA guest and requires the deployed PWA to match the local web build. Use `--limits` with the AI script to test the daily cutoff and cached replay. It waits for the per-minute limit to clear.

</details>

## Deployment

### Automatic releases from main

[Movieee CI/CD](.github/workflows/deploy.yml) runs on pushes to `main` and pull requests targeting `main`. It installs the lockfile dependencies with Node 26, runs the offline tests, type-checks and builds the PWA, then validates the Worker with a Wrangler dry run. Pull requests stop here.

After those checks pass on `main`, Wrangler deploys the Worker and `web-dist/` together. The [release check](scripts/verify-deployment.mjs) compares the live homepage, update page, service worker and bundled assets against the build. It also checks the API's response to an empty search without using provider credits. The unpacked Chrome extension still needs a local rebuild and reload.

**One-time setup for this repository**

1. Follow [Cloudflare's GitHub Actions guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) to create an **Edit Cloudflare Workers** API token scoped to the account hosting `search-movieee`. Copy the [Cloudflare account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/).
2. Under **Settings → Secrets and variables → Actions**, create two [repository secrets](https://github.com/wrexrus/movieSearch/settings/secrets/actions) named `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The account ID can also be an Actions repository variable. Store the token as a secret. TMDB, OMDb and Gemini credentials stay on the Worker.
3. Enable GitHub Actions for the repository and push the workflow to `main`. Follow the [workflow runs](https://github.com/wrexrus/movieSearch/actions/workflows/deploy.yml). Use **Run workflow** on `main` to redeploy without a new commit. Avoid enabling a second Cloudflare Git build for the same Worker.

If a deployment credential is missing, check the repository-level names and start a fresh run on `main` after saving them. This workflow does not reference a GitHub environment.

If checks fail before deployment, the live version stays unchanged. A failed **Verify live PWA and API** step happens after upload and does not roll back the deployment. Check the live site and Cloudflare deployment history before retrying.

### Manual deployment or a fork

For a fork, update the target origin in `scripts/verify-deployment.mjs` before enabling deployment credentials.

For a separate Cloudflare deployment, choose a unique Worker name in [wrangler.jsonc](wrangler.jsonc), review the bindings and sign in to the intended Cloudflare account. Local secrets are not deployed automatically.

```sh
npm run pwa
npx wrangler login
npx wrangler secret put TMDB_TOKEN
npx wrangler secret put OMDB_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

The PWA calls its own origin. To point the extension at a different deployment, set `VITE_API_URL` to its public HTTPS origin in `.env.production` and rebuild. Update the invite integration test origin and packaging host check if maintaining a fork.

For the existing beta, create `.env.beta` with `VITE_API_URL=https://search-movieee.searchmovie.workers.dev`. Run `npm run beta` for the unpacked build. To create a distribution archive on Windows, run `.\scripts\package-beta.ps1` in PowerShell. Generated builds and archives stay out of Git.

## Privacy and usage limits

- **Local library.** The extension and PWA store separate libraries. Export and import JSON to transfer them. Imports keep existing entries. Backups include personal notes.
- **Optional personalisation.** AI tools are for adults. Opting in can send up to five watched examples and three Watch Later titles with ratings and notes. Avoid sensitive details. Read the [privacy notice](public/privacy.html).
- **AI budget.** Each installation can receive five successful generations per Pacific day. The shared app budget is 400 generation attempts, including retries. These are application settings, separate from Google’s quotas. A random local ID identifies each installation.
- **Caching and recovery.** Eligible first-turn answers can be reused for an hour within the same installation and day. Personalised answers and follow-ups bypass this cache. A temporary failure can trigger one retry. Failed generations release the personal credit.
- **Attribution.** This product uses the TMDB API but is not endorsed or certified by TMDB. Availability data comes from JustWatch via TMDB. Ratings come from OMDb. Review provider terms before redistributing data.
