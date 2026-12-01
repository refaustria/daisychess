#!/usr/bin/env bash
# Build and (re)deploy the second, independent DaisyChess instance on https://c.referee.at
# (ADR-026, deploy/README.md "Second instance: c.referee.at").
#
#   web     apps/web built with DAISYCHESS_APP_HOST=c.referee.at (lichess client id; CSP host of
#           `vite preview`) and published to /var/www/c.referee.at through deploy/deploy-web.sh
#   server  systemd unit daisychess-referee (127.0.0.1:8590, ROLE=standalone) from
#           deploy/daisychess-referee.service, own ACCESS_TOKEN in apps/server/.env.referee
#           (generated on the first run, mode 600, never printed), own data /var/lib/daisychess-referee
#   nginx   (only with --nginx) deploy/nginx/c.referee.at.conf -> sites-available/c.referee.at and
#           deploy/nginx/daisychess-common.conf -> conf.d/, `nginx -t`, reload; restored on failure
#
# Puzzle data and endgame tables are not copied: the vhost reads them from play's web root
# (deploy/deploy-puzzles.sh and deploy/deploy-endgames.sh publish them for both instances).
#
# Usage: deploy/deploy-referee.sh [--no-web] [--no-server] [--build-server] [--nginx]
#   --no-web        skip the web build and publish
#   --no-server     skip the unit install/restart
#   --build-server  rebuild apps/server + engine-core first (default: use the existing
#                   apps/server/dist, i.e. the code daisychess-server runs; built if missing)
#   --nginx         also install the two nginx files (needs the c.referee.at certificate lineage)
set -euo pipefail

usage() { sed -n '2,/^set -euo/p' "$0" | sed -e '$d' -e 's/^# \{0,1\}//'; }

HOST_NAME=c.referee.at
WEB_ROOT=/var/www/c.referee.at
UNIT=daisychess-referee
PORT=8590
HEALTH_URL="http://127.0.0.1:${PORT}/health/detail"

DO_WEB=1
DO_SERVER=1
BUILD_SERVER=0
DO_NGINX=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-web) DO_WEB=0 ;;
    --no-server) DO_SERVER=0 ;;
    --build-server) BUILD_SERVER=1 ;;
    --nginx) DO_NGINX=1 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "error: unknown argument $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"
ENV_FILE="$REPO_ROOT/apps/server/.env.referee"

# --- web ------------------------------------------------------------------------------------------
if [[ $DO_WEB == 1 ]]; then
  if [[ ! -d "$WEB_ROOT" ]]; then
    sudo install -d -o "$(id -un)" -g "$(id -gn)" -m 755 "$WEB_ROOT"
  fi
  # PLAY_SIGNING_SHA256 is play's (Android App Links); never write assetlinks.json here.
  env -u PLAY_SIGNING_SHA256 DAISYCHESS_APP_HOST="$HOST_NAME" WEB_ROOT="$WEB_ROOT" \
    SITE_URL="https://${HOST_NAME}/" bash deploy/deploy-web.sh
  # The app-link association files name play.daisychess.org's apps; this host claims no app links.
  rm -rf "${WEB_ROOT:?}/.well-known"
  if ! grep -q "\"${HOST_NAME}\"" -r "$WEB_ROOT/assets" --include='*.js'; then
    echo "error: the published build does not carry the lichess client id ${HOST_NAME}" >&2
    exit 1
  fi
fi

# --- server ---------------------------------------------------------------------------------------
if [[ $DO_SERVER == 1 ]]; then
  if [[ $BUILD_SERVER == 1 || ! -f apps/server/dist/index.js ]]; then
    pnpm install --frozen-lockfile
    pnpm --filter @daisychess/engine-core build
    pnpm --filter @daisychess/server build
    pnpm fetch-engines   # idempotent, checksum-verified
    pnpm build-lc0       # skipped when the pinned build is present
  fi
  [[ -f apps/server/dist/index.js ]] || { echo "error: apps/server/dist/index.js missing" >&2; exit 1; }

  # Own access token: generated once, kept across deploys. Never echoed.
  if [[ ! -f "$ENV_FILE" ]]; then
    (
      umask 077
      {
        echo "# c.referee.at instance (daisychess-referee.service, ADR-026). Git-ignored. Do not commit."
        echo "ACCESS_TOKEN=$(openssl rand -hex 16)"
      } >"$ENV_FILE"
    )
    echo "Generated a new ACCESS_TOKEN in $ENV_FILE"
  fi
  chmod 600 "$ENV_FILE"
  grep -q '^ACCESS_TOKEN=.\+' "$ENV_FILE" || { echo "error: $ENV_FILE has no ACCESS_TOKEN" >&2; exit 1; }

  if ss -ltnH "sport = :${PORT}" | grep -q . && ! systemctl is-active --quiet "$UNIT"; then
    echo "error: port ${PORT} is taken by something other than ${UNIT}" >&2
    exit 1
  fi
  sudo install -m 0644 deploy/journald@daisychess.conf /etc/systemd/journald@daisychess.conf
  sudo install -m 644 deploy/daisychess-referee.service "/etc/systemd/system/${UNIT}.service"
  sudo systemctl daemon-reload
  sudo systemctl enable "$UNIT"
  sudo systemctl restart "$UNIT"

  healthy=0
  for _ in $(seq 1 20); do
    if body="$(curl -fs "$HEALTH_URL")"; then
      echo "$body"
      healthy=1
      break
    fi
    sleep 0.5
  done
  if [[ $healthy == 0 ]]; then
    echo "error: ${HEALTH_URL} not healthy after 10 s" >&2
    sudo journalctl --namespace=daisychess -u "$UNIT" -n 30 --no-pager >&2 || true
    exit 1
  fi
  echo "Deployed ${UNIT}"
fi

# --- nginx ----------------------------------------------------------------------------------------
if [[ $DO_NGINX == 1 ]]; then
  sudo test -f "/etc/letsencrypt/live/${HOST_NAME}/fullchain.pem" || {
    echo "error: no certificate lineage /etc/letsencrypt/live/${HOST_NAME}/ (deploy/README.md)" >&2
    exit 1
  }
  node scripts/check-csp.mjs >/dev/null
  backup="$(mktemp -d "${TMPDIR:-/tmp}/daisychess-referee-nginx.XXXXXX")"
  sudo cp -a /etc/nginx/conf.d/daisychess-common.conf "$backup/" 2>/dev/null || true
  sudo cp -a "/etc/nginx/sites-available/${HOST_NAME}" "$backup/" 2>/dev/null || true
  sudo install -m 644 deploy/nginx/daisychess-common.conf /etc/nginx/conf.d/daisychess-common.conf
  sudo install -m 644 deploy/nginx/c.referee.at.conf "/etc/nginx/sites-available/${HOST_NAME}"
  sudo ln -sfn "/etc/nginx/sites-available/${HOST_NAME}" "/etc/nginx/sites-enabled/${HOST_NAME}"
  if ! sudo nginx -t; then
    echo "error: nginx -t failed; restoring the previous files" >&2
    if sudo test -f "$backup/daisychess-common.conf"; then
      sudo cp -a "$backup/daisychess-common.conf" /etc/nginx/conf.d/daisychess-common.conf
    fi
    if sudo test -f "$backup/${HOST_NAME}"; then
      sudo cp -a "$backup/${HOST_NAME}" "/etc/nginx/sites-available/${HOST_NAME}"
    else
      sudo rm -f "/etc/nginx/sites-enabled/${HOST_NAME}" "/etc/nginx/sites-available/${HOST_NAME}"
    fi
    sudo rm -rf "$backup"
    exit 1
  fi
  sudo rm -rf "$backup"
  sudo systemctl reload nginx
  echo "nginx: ${HOST_NAME} installed and reloaded"
fi

echo "Done: https://${HOST_NAME}/ (smoke: DAISYCHESS_TOKEN=… node deploy/ws-smoke.mjs wss://${HOST_NAME}/ws)"
