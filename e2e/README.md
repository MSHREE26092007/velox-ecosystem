# End-to-end tests

These tests use the whole app the way people do, in a headless Chromium browser: they sign up, edit cards, tap
cards on a phone-sized screen, order from the card shop and use the owner console. Supabase is replaced by a local
stand-in (`mock-supabase.mjs`) that runs each project as a real Postgres database (PGlite) with this repository's
own migrations, so row level security and grants are enforced by Postgres itself. Nothing reaches the internet,
and no Supabase project or real key is needed.

## Run a suite

From the project folder, after `npm install`:

```bash
bash e2e/run.sh shared
```

Each run builds the app with test settings, starts the stand-in on port 54321 and the app on port 3000, runs the
suite and stops both. Every step prints `ok` or `FAIL`, and the run ends with a count such as `46 passed, 0 failed`.
The command exits with an error if any step fails or the browser reports a page error.

The build takes about 2 minutes. To run another suite on the same build, add `SKIP_BUILD=1`:

```bash
SKIP_BUILD=1 bash e2e/run.sh customer
```

| Suite | Database mode | What it walks through |
| --- | --- | --- |
| `shared.mjs` | One shared database (the default) | Sign-up, card editing, the founder directory, a visitor tapping a card on a phone, leads, wallets and the POS screen, card stats, data export, isolation between members, the owner console, password reset (also from another browser), Google sign-in, founder-only encoding, customer and revoked-session access checks, assignment of pre-written cards, buyer profiles and the card shop with UPI, Contact us and the support inbox, links and Direct link mode, entry check-in |
| `customer.mjs` | Members' own databases | The owner connecting a member's own Supabase project, setup and update SQL, key changes, storage checks, moving a member to the shared database, owner actions that overlap, the support access log, the owner's own card going live without a member database |
| `dedicated.mjs` | A separate database per member, created by Velox | Connecting Supabase on the setup page, a database created for each member, isolation between member databases, recovery from a lost response, storing a member's keys again, password reset, Google sign-in |
| `home.mjs` | One shared database | The home page, its 3D stage and still phone, the 3D workflows under its texts and their still pictures, the sound of the 3D taps, and the NFC cursor |

`workflow-stills.mjs` is not a test: it remakes the still pictures in `public/home/` from the 3D workflows. Run it
after changing one of them, with the site running: `node e2e/workflow-stills.mjs http://localhost:3000`.

## What it needs

- Node.js 22 and npm
- Playwright with Chromium. If it isn't installed, `run.sh` says so and shows the two commands to install it.
- Ports 3000 and 54321 free

The first run installs the stand-in's one package, PGlite, into `e2e/node_modules`, at the version pinned in
`e2e/package-lock.json`.

## Good to know

- The first run makes test-only keys and keeps them in `e2e/.run/keys.env`. Only the local stand-in accepts them.
  Git ignores `e2e/.run/`, which also holds the logs and screenshots of each run.
- The runner sets every setting the app reads, so values in a `.env.local` file never reach the test app.
- A run replaces the app's build folder (`.next`) with a test build. Run `npm run build` again before `npm start`.
  `SKIP_BUILD=1` reuses only a build that the runner made itself.
- `CHROMIUM_PATH=/path/to/chromium` makes the suites use an installed Chromium when Playwright's own browser
  download doesn't match it.

While working on the home page, `ONLY='buyer|clear of' SKIP_BUILD=1 bash e2e/run.sh home` runs only the steps whose names match.
