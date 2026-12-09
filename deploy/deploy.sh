#!/usr/bin/env bash
#
# Deploy: pull, install, build, restart. Run as the deploy user on the server.
#
#   sudo -u deploy /var/www/kastriottanaj/current/deploy/deploy.sh
#
# The build runs here rather than in CI on purpose: the box is ARM64, and
# building on the same architecture that runs it removes a whole class of
# "works on the runner" failures.

set -euo pipefail

APP_ROOT="/var/www/kastriottanaj/current"
BRANCH="${DEPLOY_BRANCH:-main}"
SERVICE="kastriottanaj"

log() { printf "\n\033[1m==> %s\033[0m\n" "$*"; }

# Retry a network step. Every caller is idempotent, so a transient failure
# should cost a pause, not the whole deploy.
#
# The fetch earned this on 2026-09-02: GitHub intermittently answers the
# anonymous `git-upload-pack` POST from this box with 401 — about half the time
# — and `git fetch` then dies with "could not read Username for
# 'https://github.com'". It is not this repo (a public repo clones the same way
# from here) and not the protocol version; it is GitHub throttling anonymous
# git traffic from this IP. Retrying gets through within a few attempts.
#
# origin is `git@github.com:...` now, and an authenticated fetch is not
# throttled that way, so this should never fire for that reason again. It stays
# as a backstop for the ordinary network blip.
retry() {
  local -i attempt=1 max=5
  until "$@"; do
    if (( attempt >= max )); then
      echo "!! '$*' failed ${max}x — giving up"
      return 1
    fi
    echo "  attempt ${attempt}/${max} failed — retrying in $(( attempt * 5 ))s"
    sleep $(( attempt * 5 ))
    (( attempt++ ))
  done
}

rollback() {
  echo "!! deployment failed — rolling back to ${PREVIOUS:0:8}"
  # Handle each stage explicitly: a second failure must stop recovery and
  # report it, never recurse into rollback or claim the old release is live.
  if ! {
    git reset --hard "$PREVIOUS" &&
    npm ci --no-audit --no-fund &&
    npm run build &&
    npm run check:csp &&
    sudo systemctl restart "$SERVICE" &&
    sleep 2 &&
    systemctl is-active --quiet "$SERVICE"
  }; then
    echo "!! rollback failed — manual recovery required. Check: journalctl -u ${SERVICE} -n 50" >&2
    exit 1
  fi
  echo "!! rolled back. Check: journalctl -u ${SERVICE} -n 50"
  exit 1
}

cd "$APP_ROOT"

# Load before changing the checkout or dependencies so an early failure can
# rebuild the previous release with the same production environment.
# PUBLIC_* vars are baked into the HTML, so they must be present at build time.
# Test readability, not just existence: the file is root:deploy 640, and a bare
# -f check passes for a file this user cannot actually open.
if [[ -r /etc/kastriottanaj/env ]]; then
  set -a
  source /etc/kastriottanaj/env
  set +a
else
  echo "  note: /etc/kastriottanaj/env not readable — building without PUBLIC_* vars"
fi

log "Fetching ${BRANCH}"
retry git fetch --prune origin
PREVIOUS="$(git rev-parse HEAD)"
git reset --hard "origin/${BRANCH}" || rollback
echo "  ${PREVIOUS:0:8} -> $(git rev-parse --short HEAD)"

log "Dependencies"
npm ci --no-audit --no-fund || rollback

log "Building"
npm run build || rollback

# The server's PUBLIC_* values can add scripts that the CI build never saw.
log "Checking production CSP"
npm run check:csp || rollback

log "Restarting ${SERVICE}"
sudo systemctl restart "$SERVICE" || rollback

# Give it a moment, then prove it actually came up.
sleep 2
if ! systemctl is-active --quiet "$SERVICE"; then
  rollback
fi

log "Health check"
CODE="$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:4321/api/subscribe \
  -H 'Accept: application/json' -H 'Origin: http://127.0.0.1:4321' || true)"
# 400 is the healthy answer to an empty POST — it means the route is alive and validating.
if [[ "$CODE" == "400" || "$CODE" == "429" ]]; then
  echo "  API responding (HTTP ${CODE})"
else
  echo "!! unexpected API response: HTTP ${CODE}"
  rollback
fi

log "Nightly job"
# deploy/nightly.sh backs the database up, then deletes what /privacy/ says is
# not kept. It goes in this user's own crontab because the sudoers rule stops at
# the service, so /etc/cron.d is out of reach.
#
# The release is live and healthy by now, so nothing here rolls it back. A
# failure is printed instead, and so is the end of the log: this is the one place
# anybody would notice that the job had stopped running.
NIGHTLY_LOG="${APP_ROOT%/current}/data/nightly.log"
NIGHTLY_LINE="40 3 * * * ${APP_ROOT}/deploy/nightly.sh >> ${NIGHTLY_LOG} 2>&1"

schedule_nightly() {
  local current
  # `crontab -l` also fails when there is no crontab yet. Any other failure stops
  # here: carrying on from an empty read would erase whatever else is in it.
  if ! current="$(crontab -l 2>&1)"; then
    if [[ "$current" != *"no crontab for"* ]]; then
      echo "  crontab -l: ${current}"
      return 1
    fi
    current=""
  fi

  if grep -qxF "$NIGHTLY_LINE" <<<"$current"; then return 0; fi

  # Replace an earlier version of the line, and keep everybody else's.
  {
    if [[ -n "$current" ]]; then grep -vF "/deploy/nightly.sh" <<<"$current" || true; fi
    echo "$NIGHTLY_LINE"
  } | crontab -
}

if schedule_nightly; then
  echo "  scheduled: ${NIGHTLY_LINE%% >>*}"
else
  echo "!! could not schedule deploy/nightly.sh — no backup and no clean-up until this is fixed."
  echo "   Add this line with 'crontab -e' as this user:"
  echo "     ${NIGHTLY_LINE}"
fi

if [[ -r "$NIGHTLY_LOG" ]]; then
  echo "  last run:"
  tail -n 2 "$NIGHTLY_LOG" | sed 's/^/    /' || true
else
  echo "  it has not run yet"
fi

log "Caddy config"
# This only reports; it never installs. The deploy user's sudoers rule is three
# exact systemctl commands for this service (setup-server.sh), and widening it
# to rewrite /etc/caddy would let anyone who reaches CI re-point the site.
#
# Reporting is the part that was missing: deploy/Caddyfile is installed by
# setup-server.sh at provisioning and by nothing afterwards, so an edit to it
# rides along in the checkout and quietly never takes effect. That silently
# dropped two changes before it was noticed on 2026-08-31.
CADDY_LIVE="/etc/caddy/Caddyfile"
CADDY_REPO="${APP_ROOT}/deploy/Caddyfile"
if [[ ! -r "$CADDY_LIVE" ]]; then
  echo "  note: ${CADDY_LIVE} not readable — skipping drift check"
elif diff -q "$CADDY_LIVE" "$CADDY_REPO" >/dev/null; then
  echo "  matches deploy/Caddyfile"
else
  echo "!! ${CADDY_LIVE} DIFFERS from deploy/Caddyfile — the repo version is NOT live."
  # `|| true`: diff exits 1 when the files differ, which is the whole reason we
  # are in this branch — and under `set -euo pipefail` that killed the script
  # here, so the instructions below never printed and a deploy that had already
  # succeeded reported failure.
  diff "$CADDY_LIVE" "$CADDY_REPO" | sed 's/^/     /' || true
  echo
  echo "   Install it as root:"
  echo "     cp -a ${CADDY_LIVE} ${CADDY_LIVE}.bak.\$(date +%Y%m%d-%H%M%S)"
  echo "     install -m 644 ${CADDY_REPO} ${CADDY_LIVE}"
  echo "     caddy validate --config ${CADDY_LIVE} --adapter caddyfile && systemctl reload caddy"
fi

log "Deployed $(git rev-parse --short HEAD)"
