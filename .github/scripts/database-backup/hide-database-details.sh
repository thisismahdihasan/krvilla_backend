#!/usr/bin/env bash
# The repository is public, so its Actions logs are public too. GitHub already hides DATABASE_URL as a
# whole, but an error can print one part of it (the server name, the user). This hides every part.
set -euo pipefail

python3 - <<'PY'
import os
from urllib.parse import urlsplit

address = urlsplit(os.environ["DATABASE_URL"])
parts = [address.hostname, address.username, address.password, address.path.lstrip("/")]
if address.hostname:
    parts.append(address.hostname.replace("-pooler.", "."))
for part in parts:
    if part:
        print(f"::add-mask::{part}")
PY
