#!/usr/bin/env bash
# Shared by backup.sh and restore.sh (read with "source"). Needs these environment variables:
# DATABASE_URL, R2_ENDPOINT, R2_BUCKET, and the R2 key as AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is not set}"
: "${R2_ENDPOINT:?R2_ENDPOINT is not set}"
: "${R2_BUCKET:?R2_BUCKET is not set}"

# Neon's "-pooler" address goes through a connection pooler, which pg_dump must not use.
# The same address without "-pooler" reaches the database directly.
DIRECT_DATABASE_URL="${DATABASE_URL/-pooler./.}"

# Cloudflare shows the R2 address with the bucket name at the end; only the part before it is used
R2_ORIGIN="$(echo "$R2_ENDPOINT" | sed -E 's#^(https?://[^/]+).*#\1#')"

# The weekly backups, and the copies saved just before a restore. Tenant files live in "tenancies/",
# so the "Reset database" workflow never touches these.
WEEKLY_FOLDER="backups/weekly"
BEFORE_RESTORE_FOLDER="backups/before-restore"
KEEP_WEEKLY=8
KEEP_BEFORE_RESTORE=3

# A backup file name: krvilla-2026-12-18-2300.dump (the date and time in Dhaka)
BACKUP_NAME_PATTERN='^krvilla-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{4}\.dump$'

new_backup_name() {
  echo "krvilla-$(TZ=Asia/Dhaka date +%Y-%m-%d-%H%M).dump"
}

# Lists the backup names in a folder, oldest first (the date is in the name, so sorting by name works)
list_backups() {
  local folder="$1"
  aws s3api list-objects-v2 --endpoint-url "$R2_ORIGIN" --bucket "$R2_BUCKET" --prefix "$folder/" \
    --query 'Contents[].Key' --output text \
    | tr '\t' '\n' | sed "s#^$folder/##" | { grep -E "$BACKUP_NAME_PATTERN" || true; } | sort
}

upload_backup() {
  local file="$1" folder="$2"
  aws s3 cp "$file" "s3://$R2_BUCKET/$folder/$file" --endpoint-url "$R2_ORIGIN" --only-show-errors
}

download_backup() {
  local folder="$1" name="$2" file="$3"
  aws s3 cp "s3://$R2_BUCKET/$folder/$name" "$file" --endpoint-url "$R2_ORIGIN" --only-show-errors
}

# Deletes the oldest backups in a folder until only the newest "keep" are left
delete_old_backups() {
  local folder="$1" keep="$2"
  local names=()
  mapfile -t names < <(list_backups "$folder")
  local extra=$(( ${#names[@]} - keep ))
  for (( i = 0; i < extra; i++ )); do
    aws s3 rm "s3://$R2_BUCKET/$folder/${names[$i]}" --endpoint-url "$R2_ORIGIN" --only-show-errors
    echo "Deleted old backup: ${names[$i]}"
  done
}

# Saves the whole database to one file. Custom format: compressed, and pg_restore can check it.
# --no-owner / --no-privileges: Neon's role names are left out, so the file restores anywhere.
dump_database() {
  local file="$1"
  pg_dump --format=custom --no-owner --no-privileges --dbname="$DIRECT_DATABASE_URL" --file="$file"
  # Reading the table of contents back proves the file is complete and not damaged
  pg_restore --list "$file" > /dev/null
  echo "Saved $file ($(du -h "$file" | cut -f1))"
}

# How many rows a few main tables have, to compare before and after a restore. Numbers only, never data.
print_row_counts() {
  psql --no-psqlrc --quiet --tuples-only --no-align --dbname="$DIRECT_DATABASE_URL" --command "
    SELECT 'Tenants: ' || (SELECT count(*) FROM \"Tenancy\")
      || ', rent payments: ' || (SELECT count(*) FROM \"RentPayment\")
      || ', bills: ' || (SELECT count(*) FROM \"UtilityBill\")
      || ', admins: ' || (SELECT count(*) FROM \"User\")"
}
