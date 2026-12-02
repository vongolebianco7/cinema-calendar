#!/usr/bin/env bash
# Install Playwright browsers (and system deps) without letting a slow apt
# mirror stall the whole job. Usage:
#   PLAYWRIGHT_CMD="npx playwright" bash scripts/playwright-install.sh chromium webkit
# Defaults to "npx playwright" and to chromium+webkit.
set -euo pipefail

read -r -a pw <<< "${PLAYWRIGHT_CMD:-npx playwright}"
browsers=("$@")
[ "${#browsers[@]}" -gt 0 ] || browsers=(chromium webkit)

# Fail fast on a stalled mirror instead of waiting minutes per file, and retry.
printf '%s\n' 'Acquire::http::Timeout "20";' 'Acquire::https::Timeout "20";' 'Acquire::Retries "3";' \
  | sudo tee /etc/apt/apt.conf.d/99cinelva-timeouts >/dev/null

attempts="${PLAYWRIGHT_INSTALL_ATTEMPTS:-3}"
limit="${PLAYWRIGHT_INSTALL_TIMEOUT:-300s}"
for attempt in $(seq 1 "$attempts"); do
  if timeout --signal=TERM --kill-after=10s "$limit" "${pw[@]}" install --with-deps "${browsers[@]}"; then
    exit 0
  fi
  echo "Playwright install attempt ${attempt}/${attempts} failed or exceeded ${limit}; retrying." >&2
  sudo apt-get clean || true
done
echo "Playwright install failed after ${attempts} attempts." >&2
exit 1
