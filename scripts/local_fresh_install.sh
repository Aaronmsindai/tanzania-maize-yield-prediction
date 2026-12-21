#!/usr/bin/env bash
# Local empty-database install. This script refuses hosted connection strings.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="${1:-agricredit_empty_install}"

if [[ "${DB_NAME}" == *"supabase.co"* || "${DB_NAME}" == *"postgres://"* || "${DB_NAME}" == *"postgresql://"* ]]; then
  echo "Refusing a hosted connection string. Pass a local database name only." >&2
  exit 1
fi

sudo -u postgres dropdb --if-exists "${DB_NAME}"
sudo -u postgres createdb "${DB_NAME}"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "${DB_NAME}" -f "${ROOT}/supabase/bootstrap/local_auth_stub.sql" >/dev/null

for migration in "${ROOT}"/supabase/migrations/*.sql; do
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d "${DB_NAME}" -f "${migration}" >/dev/null
done

echo "Local fresh install completed for ${DB_NAME}."
echo "Do not use this script against AgriCredit Pro Testing or the original hosted project."
