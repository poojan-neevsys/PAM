#!/bin/sh
# Copies the database from the read-only share to local disk, checks the copy, and starts PAM on it.
# SQLite never runs on the share. Changes made in PAM last until the container restarts.
set -eu

# Without the real database PAM would fill an empty one with demo data, so it does not start.
for f in pam.db pam.db.sha256; do
  if [ ! -r "/seed/$f" ]; then echo "PAM did not start: /seed/$f is missing. Run prepare-pam-data.ps1." >&2; exit 1; fi
done

rm -f /data/pam.db /data/pam.db-journal /data/pam.db-wal /data/pam.db-shm
cp /seed/pam.db /data/pam.db
cp /seed/pam.db.sha256 /data/pam.db.sha256
if ! (cd /data && sha256sum -c --status pam.db.sha256); then
  echo "PAM did not start: the database copy does not match pam.db.sha256 (an upload may be running)." >&2; exit 1
fi
chmod 600 /data/pam.db
mkdir -p /data/intake /data/decisions
echo "Database copied to local disk ($(stat -c %s /data/pam.db) bytes)."
# Test deployments: fresh dates on some open payment requests, in this local copy only. PAM starts even if this fails.
if [ "${PAM_REFRESH_TEST_REQUESTS:-}" = "true" ]; then
  node --no-warnings refresh-test-requests.cjs /data/pam.db || echo "The test payment requests were not refreshed (see the message above)." >&2
fi
exec node --no-warnings dist/server.js
