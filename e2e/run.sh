#!/usr/bin/env bash
# Runs one end-to-end suite against a local stand-in for Supabase. Nothing reaches the internet.
# It builds the app with test settings, starts the stand-in on :54321 and the app on :3000,
# runs the suite in headless Chromium, then stops both. Logs and screenshots go in e2e/.run.
#
# Usage: bash e2e/run.sh [shared|customer|dedicated|home|card]
#   SKIP_BUILD=1 bash e2e/run.sh customer   reuses the last test build when only the tests changed
set -u
MODE=${1:-shared}
case "$MODE" in shared | customer | dedicated | home | card) ;; *) echo "usage: bash e2e/run.sh [shared|customer|dedicated|home|card]"; exit 2 ;; esac
# The home suite (home page and NFC cursor) and the card suite (a tap, every button, the dashboard) run on the shared database.
DB_MODE=$MODE
case "$MODE" in home | card) DB_MODE=shared ;; esac

E2E=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$E2E")
RUN=$E2E/.run
mkdir -p "$RUN"

# --- What the run needs -----------------------------------------------------------------------
if [ ! -d "$ROOT/node_modules/next" ]; then
  echo "Run npm install in the project folder first."
  exit 1
fi
if [ ! -d "$E2E/node_modules/@electric-sql/pglite" ]; then
  echo "installing the stand-in's database package (PGlite) into e2e/node_modules..."
  npm ci --prefix "$E2E" --no-audit --no-fund > "$RUN/install.log" 2>&1 || { echo "INSTALL FAILED"; tail -20 "$RUN/install.log"; exit 1; }
fi
if ! (cd "$E2E" && node -e "require.resolve('playwright')") > /dev/null 2>&1; then
  echo "Playwright isn't installed. Install it once with these two commands, then run this again:"
  echo "  npm install --prefix e2e --no-save playwright"
  echo "  npx --prefix e2e playwright install chromium"
  exit 1
fi
for port in 3000 54321 54325; do
  if (echo > "/dev/tcp/localhost/$port") 2> /dev/null; then
    echo "Port $port is already in use. Stop whatever is running there and try again."
    exit 1
  fi
done

# --- Test settings ----------------------------------------------------------------------------
# Test-only keys, made once per checkout and kept in e2e/.run (ignored by git). Only the local
# stand-in accepts them. The build bakes in the browser key, so they stay the same between runs.
NEW_KEYS=0
if [ ! -s "$RUN/keys.env" ]; then
  NEW_KEYS=1
  node -e '
    const crypto = require("crypto");
    const hex = (n) => crypto.randomBytes(n).toString("hex");
    console.log(`MOCK_CP_ANON_KEY=sb_publishable_test_${hex(16)}`);
    console.log(`MOCK_CP_SERVICE_KEY=sb_secret_test_${hex(16)}`);
    console.log(`MOCK_MGMT_TOKEN=sbp_test_${hex(20)}`);
    console.log(`TENANT_SECRETS_KEY=${crypto.randomBytes(32).toString("base64")}`);
  ' > "$RUN/keys.env"
fi
set -a
. "$RUN/keys.env"
set +a

export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321/cp
export NEXT_PUBLIC_SUPABASE_ANON_KEY=$MOCK_CP_ANON_KEY
export SUPABASE_SERVICE_ROLE_KEY=$MOCK_CP_SERVICE_KEY
export SUPABASE_ORG_SLUG=velox-mock-org
export SUPABASE_MANAGEMENT_API_URL=http://localhost:54321
export SUPABASE_PROJECT_URL_TEMPLATE='http://localhost:54321/t/{ref}'
export NEXT_PUBLIC_SITE_URL=http://localhost:3000
export NEXT_TELEMETRY_DISABLED=1
# Email alerts go to the stand-in's own mail server.
export ALERT_SMTP_HOST=localhost ALERT_SMTP_PORT=54325
# Next.js fills in any setting that isn't set from .env files such as .env.local, so every other
# setting the app reads is set here too, empty meaning "not set". Real values never reach the test app.
export NFC_OWNER_USER_ID= SUPABASE_ACCESS_TOKEN= TENANT_DEFAULT_REGION= NEXT_PUBLIC_CARD_BASE_URL= \
  NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL= VERCEL_PROJECT_PRODUCTION_URL= VERCEL= VELOX_PREVIEW_DRAFT_POLICIES=
# One build serves every mode: the app reads the database mode when it runs.
export TENANT_DATABASE_MODE=shared

# --- Build ------------------------------------------------------------------------------------
NEXT="$ROOT/node_modules/next/dist/bin/next"
BUILD_ID=$ROOT/.next/BUILD_ID
# A build made any other way (npm run build, or with older keys) is never reused.
if [ "${SKIP_BUILD:-0}" = 1 ] && [ "$NEW_KEYS" = 0 ] && [ -s "$BUILD_ID" ] && cmp -s "$BUILD_ID" "$RUN/build-id"; then
  echo "reusing the last test build"
else
  echo "building the app with test settings (about 2 minutes)..."
  rm -f "$RUN/build-id"
  (cd "$ROOT" && node "$NEXT" build > "$RUN/build.log" 2>&1) || { echo "BUILD FAILED"; tail -30 "$RUN/build.log"; exit 1; }
  cp "$BUILD_ID" "$RUN/build-id"
fi

# --- Start the stand-in and the app, run the suite, stop both ---------------------------------
MOCK_PID=
APP_PID=
start() { # start <log name> <command...>: in the background, in its own process group where possible
  local log=$1
  shift
  if command -v setsid > /dev/null; then
    setsid "$@" > "$RUN/$log.log" 2>&1 < /dev/null &
  else
    "$@" > "$RUN/$log.log" 2>&1 < /dev/null &
  fi
}
stop() {
  [ -n "$1" ] || return 0
  kill -- -"$1" 2> /dev/null || { pkill -P "$1" 2> /dev/null; kill "$1" 2> /dev/null; }
}
cleanup() {
  stop "$APP_PID"
  stop "$MOCK_PID"
}
trap cleanup EXIT
wait_for() { # wait_for <name> <log name> <curl arguments...>: until it answers 200, up to 90 seconds
  local name=$1 log=$2
  shift 2
  for _ in $(seq 1 90); do
    curl -sf -o /dev/null --max-time 5 "$@" && return 0
    sleep 1
  done
  echo "The $name didn't start. Last lines of e2e/.run/$log.log:"
  tail -20 "$RUN/$log.log"
  exit 1
}

export TENANT_DATABASE_MODE=$DB_MODE
cd "$E2E"
start mock env MOCK_GOOGLE=1 node "$E2E/mock-supabase.mjs" "$ROOT"
MOCK_PID=$!
# The stand-in answers only requests that carry this run's key, which also confirms it took the test keys.
wait_for "Supabase stand-in" mock -H "apikey: $MOCK_CP_ANON_KEY" http://localhost:54321/cp/auth/v1/health
cd "$ROOT"
start app node "$NEXT" start -p 3000
APP_PID=$!
wait_for app app http://localhost:3000/login

echo "suite: $MODE.mjs (database mode: $DB_MODE)"
cd "$E2E"
if command -v timeout > /dev/null; then
  timeout 1500 node "$E2E/$MODE.mjs"
else
  node "$E2E/$MODE.mjs"
fi
