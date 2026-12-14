#!/usr/bin/env bash
# Run by the "Back up database" workflow. Saves the whole database to R2 and keeps the newest 8 backups.
set -euo pipefail
source "$(dirname "$0")/common.sh"

name="$(new_backup_name)"
dump_database "$name"
upload_backup "$name" "$WEEKLY_FOLDER"
echo "Uploaded to $WEEKLY_FOLDER/$name"

delete_old_backups "$WEEKLY_FOLDER" "$KEEP_WEEKLY"

echo "Backups kept, oldest first:"
list_backups "$WEEKLY_FOLDER" | sed 's/^/  /'

{
  echo "### Backup saved: \`$name\`"
  echo "Kept backups (newest $KEEP_WEEKLY):"
  list_backups "$WEEKLY_FOLDER" | sed 's/^/- /'
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
