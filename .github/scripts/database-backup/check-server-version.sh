#!/usr/bin/env bash
# Stops early, before anything is saved or changed, if Neon runs another PostgreSQL version than PG_MAJOR.
set -euo pipefail
source "$(dirname "$0")/common.sh"

server_version_number="$(psql --no-psqlrc --tuples-only --no-align --dbname="$DIRECT_DATABASE_URL" --command "SHOW server_version_num")"
server_major=$(( server_version_number / 10000 ))
if [ "$server_major" != "$PG_MAJOR" ]; then
  echo "Neon runs PostgreSQL $server_major, but this workflow uses $PG_MAJOR."
  echo "Change PG_MAJOR to $server_major in the backup and restore workflow files."
  exit 1
fi
echo "Neon runs PostgreSQL $server_major. The tools match."
