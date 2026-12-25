#!/usr/bin/env bash
# Creates an administrator or resets their password. Run as root: bash admin.sh you@example.com
set -euo pipefail
[ -n "${1:-}" ] || { echo "Usage: bash admin.sh you@example.com"; exit 1; }
read -rsp "Password (at least 12 characters): " ADMIN_PASSWORD; echo
export ADMIN_PASSWORD
systemd-run --quiet --wait --collect --pipe -p User=clearvincode -p EnvironmentFile=/etc/clearvincode.env -E ADMIN_PASSWORD \
  -p WorkingDirectory=/opt/clearvincode/current -- npm run -s admin:create -- "$1"
