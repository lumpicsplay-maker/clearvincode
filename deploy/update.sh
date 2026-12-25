#!/usr/bin/env bash
# Installs the newest code from the main branch. Run as root, also after changing /etc/clearvincode.env.
# The running site is replaced only after the new version has built, and rolled back if it does not start.
set -euo pipefail
cd /opt/clearvincode
as_app() { systemd-run --quiet --wait --collect --pipe -p User=clearvincode -p EnvironmentFile=/etc/clearvincode.env -p WorkingDirectory="$1" -- "${@:2}"; }

runuser -u clearvincode -- git -C source fetch -q origin main
runuser -u clearvincode -- git -C source reset -q --hard origin/main
NEW="releases/$(date +%Y%m%d-%H%M%S)-$(runuser -u clearvincode -- git -C source rev-parse --short HEAD)"
runuser -u clearvincode -- mkdir "$NEW"
runuser -u clearvincode -- bash -c "git -C source archive HEAD | tar xf - -C '$NEW'"
as_app "/opt/clearvincode/$NEW" npm ci --no-audit --no-fund
as_app "/opt/clearvincode/$NEW" npm run build

OLD="$(readlink current || true)"
# Orders are backed up before every change of version.
[ -z "$OLD" ] || systemctl start clearvincode-backup.service
activate() { ln -sfn "$1" current.new && mv -T current.new current && systemctl restart clearvincode; }
healthy() { for _ in $(seq 20); do curl -fsS -o /dev/null http://127.0.0.1:3000/track 2>/dev/null && return 0; sleep 1; done; return 1; }
activate "$NEW"
if ! healthy; then
  echo "The new version did not start. See: journalctl -u clearvincode -n 50"
  if [ -n "$OLD" ]; then activate "$OLD"; echo "Went back to the previous version."; fi
  exit 1
fi
# Keep the three newest versions.
find releases -mindepth 1 -maxdepth 1 -type d | sort | head -n -3 | xargs -r rm -rf --
echo "Running: $NEW"
