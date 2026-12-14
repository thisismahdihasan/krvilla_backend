#!/usr/bin/env bash
# Installs pg_dump, pg_restore and psql of the same major version as the Neon database.
# A newer pg_dump writes settings an older server does not know, and an older pg_dump refuses
# a newer server, so the versions must match. PG_MAJOR is set in the workflow file.
set -euo pipefail

: "${PG_MAJOR:?PG_MAJOR is not set}"

# The PostgreSQL project's own package list has every version for this Ubuntu
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \
  | sudo tee /etc/apt/sources.list.d/pgdg.list > /dev/null
sudo apt-get update -qq
sudo apt-get install -y -qq "postgresql-client-${PG_MAJOR}" > /dev/null

# Later steps use exactly this version
echo "/usr/lib/postgresql/${PG_MAJOR}/bin" >> "$GITHUB_PATH"
echo "Installed PostgreSQL ${PG_MAJOR} tools."
