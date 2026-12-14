#!/usr/bin/env bash
# Run by the "Restore database" workflow. Replaces ALL data in the live database with one backup.
# Before it changes anything, it saves the database as it is now to backups/before-restore/,
# so restoring the wrong backup can be undone by restoring that copy.
#
# BACKUP is "latest", the name of a weekly backup (krvilla-2026-12-18-2300.dump),
# or a copy saved before an earlier restore (before-restore/krvilla-2026-12-20-1015.dump).
set -euo pipefail
source "$(dirname "$0")/common.sh"

: "${BACKUP:?BACKUP is not set}"

show_backups() {
  echo "Weekly backups, oldest first:"
  list_backups "$WEEKLY_FOLDER" | sed 's/^/  /'
  echo "Copies saved before a restore (type before-restore/ and the name):"
  list_backups "$BEFORE_RESTORE_FOLDER" | sed 's/^/  /'
}

# 1. Find the backup
if [ "$BACKUP" = "latest" ]; then
  folder="$WEEKLY_FOLDER"
  name="$(list_backups "$WEEKLY_FOLDER" | tail -n 1)"
elif [[ "$BACKUP" == before-restore/* ]]; then
  folder="$BEFORE_RESTORE_FOLDER"
  name="${BACKUP#before-restore/}"
else
  folder="$WEEKLY_FOLDER"
  name="$BACKUP"
fi

if [ -z "$name" ] || ! [[ "$name" =~ $BACKUP_NAME_PATTERN ]] || ! list_backups "$folder" | grep -qxF "$name"; then
  echo "Nothing was changed. This backup was not found: $BACKUP"
  show_backups
  exit 1
fi

# Saved under its own local name, so the copy made in step 2 can never overwrite it
download_backup "$folder" "$name" backup-to-restore.dump
pg_restore --list backup-to-restore.dump > /dev/null
echo "Backup to restore: $folder/$name"

# 2. Save the database as it is now
echo "Now: $(print_row_counts)"
safety_copy="$(new_backup_name)"
dump_database "$safety_copy"
upload_backup "$safety_copy" "$BEFORE_RESTORE_FOLDER"
echo "The database as it was is saved as before-restore/$safety_copy"
delete_old_backups "$BEFORE_RESTORE_FOLDER" "$KEEP_BEFORE_RESTORE"

# 3. Restore. Everything runs in one transaction: the old tables are dropped and the backup's tables
# are made and filled. If any line fails, nothing at all changes.
# Errors go to a file, not the public log, because an error can quote a row of tenant data.
if ! {
  echo "DROP SCHEMA IF EXISTS public CASCADE;"
  echo "CREATE SCHEMA public;"
  pg_restore --no-owner --no-privileges --file=- backup-to-restore.dump
} | psql --no-psqlrc --single-transaction --set ON_ERROR_STOP=1 --quiet \
  --dbname="$DIRECT_DATABASE_URL" --file=- > /dev/null 2> restore-errors.log; then
  echo "The restore failed and was rolled back. Nothing changed in the database."
  # Only the first error line, with quoted values and key values taken out
  grep -m 1 "ERROR:" restore-errors.log | sed -E 's/"[^"]*"/"…"/g; s/\([^)]*\)/(…)/g' | cut -c 1-200 || true
  exit 1
fi

echo "Restored. $(print_row_counts)"

# 4. A backup older than the newest migration has an older table layout than the code expects
migrations_in_database="$(psql --no-psqlrc --tuples-only --no-align --dbname="$DIRECT_DATABASE_URL" \
  --command 'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL')"
migrations_in_code="$(find prisma/migrations -mindepth 1 -maxdepth 1 -type d | wc -l)"
if [ "$migrations_in_database" -lt "$migrations_in_code" ]; then
  message="This backup is older than the newest migration ($migrations_in_database of $migrations_in_code). Run the \"Apply migrations\" workflow now."
else
  message="The table layout matches the code. Nothing else to do."
fi
echo "$message"

{
  echo "### Restored \`$folder/$name\`"
  echo "The database as it was before is saved as \`before-restore/$safety_copy\`."
  echo "$message"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
