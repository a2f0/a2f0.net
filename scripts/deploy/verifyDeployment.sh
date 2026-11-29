#!/usr/bin/env bash
# Smoke-test a tier's public hosts. Each must answer its root page with a 200,
# not a redirect or an error. Production pages must stay indexable, and
# staging must keep every response out of search with
# X-Robots-Tag: noindex, nofollow (docs/deployment.md#search-indexing).
# It reads only headers: the guard checks each page's robots meta tag before
# publishing. Read-only: it needs no credentials.
#
# Usage: scripts/deploy/verifyDeployment.sh [prod|staging]   (prod by default)

set -euo pipefail

usage='Usage: scripts/deploy/verifyDeployment.sh [prod|staging]'
if [[ $# -gt 1 ]]; then
  echo "$usage" >&2
  exit 2
fi
tier="${1:-prod}"
case "$tier" in
  prod)
    urls=(
      https://resume.a2f0.net/
      https://a2f0.net/
      https://demo.a2f0.net/
      https://drive.a2f0.net/
    )
    ;;
  staging) urls=(https://staging.a2f0.net/) ;;
  -h | --help)
    echo "$usage"
    exit 0
    ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac

# curl retries refused connections, timeouts, 408, 429 and 5xx answers, and
# dumps every attempt's headers; only the last response counts.
curl_args=(--silent --show-error --connect-timeout 10 --max-time 30
  --retry 5 --retry-delay 3 --retry-connrefused
  --dump-header - --output /dev/null)

failures=0
for url in "${urls[@]}"; do
  if ! response="$(curl "${curl_args[@]}" "$url")"; then
    echo "FAIL: $url did not respond." >&2
    failures=$((failures + 1))
    continue
  fi
  headers="$(tr -d '\r' <<<"$response" |
    awk '/^HTTP\// { block = "" } { block = block $0 "\n" } END { printf "%s", block }')"
  status="$(awk 'NR == 1 { print $2 }' <<<"$headers")"
  robots="$(grep -i '^x-robots-tag:' <<<"$headers" || true)"

  if [[ "$status" != 200 ]]; then
    echo "FAIL: $url answered ${status:-nothing}, not 200." >&2
    failures=$((failures + 1))
  elif [[ "$tier" == staging ]] &&
    ! { grep -iq noindex <<<"$robots" && grep -iq nofollow <<<"$robots"; }; then
    echo "FAIL: $url lacks X-Robots-Tag: noindex, nofollow." >&2
    failures=$((failures + 1))
  elif [[ "$tier" == prod ]] && grep -iq noindex <<<"$robots"; then
    echo "FAIL: $url asks to be left out of search." >&2
    failures=$((failures + 1))
  else
    echo "PASS: $url"
  fi
done

if [[ "$failures" -gt 0 ]]; then
  echo "$failures of ${#urls[@]} $tier hosts failed verification." >&2
  exit 1
fi
echo "All ${#urls[@]} $tier hosts passed verification."
