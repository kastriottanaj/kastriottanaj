#!/usr/bin/env bash
#
# The nightly database job: back it up, then delete what /privacy/ says is not
# kept. deploy.sh puts it in the deploy user's crontab.
#
#   deploy/nightly.sh              what cron runs
#   deploy/nightly.sh --dry-run    count what would go; no backup, no deletion
#
# In that order on purpose. If the backup fails the script stops, so nothing is
# ever deleted on a night without a copy of it.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The same environment the service gets: the MailerLite key lives in the env
# file, and the database path in the systemd unit.
ENV_FILE="${ENV_FILE:-/etc/kastriottanaj/env}"
if [[ ! -r "$ENV_FILE" ]]; then
  echo "!! ${ENV_FILE} is not readable — stopping, because without the MailerLite key" \
    "there is no telling who confirmed" >&2
  exit 1
fi
set -a
source "$ENV_FILE"
LEADS_DB_PATH="${LEADS_DB_PATH:-/var/www/kastriottanaj/data/leads.db}"
set +a

if [[ "${1:-}" != "--dry-run" ]]; then
  "${HERE}/backup-leads.sh"
fi

exec node "${HERE}/../scripts/delete-expired.mjs" "$@"
