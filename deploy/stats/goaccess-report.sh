#!/usr/bin/env bash
# Generates the static GoAccess traffic reports served (basic auth) at https://daisychess.org/stats/.
# Runs hourly from daisychess-stats.timer as the system user daisychess-stats (group adm reads the
# 0640 www-data:adm nginx logs). No GoAccess database is kept (no --persist/--restore), so a report
# never holds more than the 14 days of rotated logs. See deploy/README.md "Traffic stats".
#
# Usage: goaccess-report.sh [LOG_DIR [OUT_DIR]]   (defaults: /var/log/nginx, /var/www/daisychess-stats)
set -euo pipefail

LOG_DIR="${1:-/var/log/nginx}"
OUT_DIR="${2:-/var/www/daisychess-stats}"
# Optional country database (geoip-update.sh); reports work without it.
GEOIP_DB="${GEOIP_DB:-/var/lib/daisychess-stats/dbip-country-lite.mmdb}"
VISITORS_PY="${VISITORS_PY:-$(dirname "$(readlink -f "$0")")/visitors.py}"
USAGE_PY="${USAGE_PY:-$(dirname "$(readlink -f "$0")")/usage.py}"
# Own IPs left out of usage.html: one per line in this optional file (see deploy/README.md).
EXCLUDE_IPS_FILE="${EXCLUDE_IPS_FILE:-/etc/daisychess-stats/exclude-ips}"

# nginx log_format `daisychess` (deploy/nginx/daisychess-common.conf):
#   1.2.3.4 [30/Oct/2026:00:31:40 +0100] "GET /index.html HTTP/1.1" 200 5438 rt=0.000 urt=- origin="-" ua="…"
# %h host, %d:%t date:time (%^] skips the zone), %m %U %H request, %s status, %b bytes, %T request
# time (rt=), %^ skips urt= ("-" or "0.010, 0.002" after a retry) and the Origin, %R puts the referrer
# origin (ref=, scheme + host only) in the referrer slot (panel "Referring sites"), %u user agent.
# App versus web (the Origin header) is reported by usage.html. Since GoAccess cannot take an optional
# field and counts non-matching lines as invalid, emit_logs rewrites older lines without ref= to ref="-".
LOG_FORMAT='%h [%d:%t %^] "%m %U %H" %s %b rt=%T urt=%^ origin="%^" ref="%R" ua="%u"'
DATE_FORMAT='%d/%b/%Y'
TIME_FORMAT='%H:%M:%S'

# site -> "title|description"
SITES=(
  "daisychess.org|Website visitors"
  "play.daisychess.org|Web app and API"
  "hub.daisychess.org|Hub: apps and community nodes"
  "c.referee.at|Second instance c.referee.at (ADR-026)"
)

mkdir -p "$OUT_DIR"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

# All available logs of one site, oldest first is not required (GoAccess sorts by timestamp).
emit_logs() {
  local site="$1" f
  for f in "$LOG_DIR/$site.access.log" "$LOG_DIR/$site.access.log".*; do
    [ -f "$f" ] || continue
    case "$f" in
      *.gz) zcat -- "$f" ;;
      *) cat -- "$f" ;;
    esac
  done | normalize_ref
}

# Old log lines (before ref= was logged) get ref="-"; lines that already have it pass unchanged.
# The ua field is last and may contain anything, so only the part before ` ua="` is inspected.
normalize_ref() {
  # The first expression also collapses "urt=0.010, 0.002" (retries, contains spaces) to "urt=-" so the
  # skipped field is always one token.
  sed -E -e 's/ urt=[^"]* origin="/ urt=- origin="/' \
    -e '/ origin="[^"]*" ref="/! s/( origin="[^"]*") ua="/\1 ref="-" ua="/'
}

geo_args=()
if [ -f "$GEOIP_DB" ]; then
  geo_args=(--geoip-database="$GEOIP_DB")
fi

generated="$(date '+%Y-%m-%d %H:%M %Z')"
links=""

for entry in "${SITES[@]}"; do
  site="${entry%%|*}"
  desc="${entry#*|}"
  out="$tmp_dir/$site.html"
  # `|| true`: an unreadable/rotated-away file between the glob and the read must not abort the run.
  emit_logs "$site" >"$tmp_dir/$site.log" 2>/dev/null || true
  if [ ! -s "$tmp_dir/$site.log" ]; then
    echo "no logs for $site, skipping" >&2
    continue
  fi
  # Crawlers are NOT ignored: the Browsers panel then shows them as their own "Crawlers" category and
  # the totals are complete; visitors.html separates bots from likely humans.
  # Reports embed their own JS/CSS (no external resources). --no-query-string: the logs hold none
  # anyway. --no-progress/--no-global-config keep the run quiet and independent of /etc/goaccess.
  goaccess "$tmp_dir/$site.log" \
    --log-format="$LOG_FORMAT" --date-format="$DATE_FORMAT" --time-format="$TIME_FORMAT" \
    "${geo_args[@]}" --real-os --no-query-string --no-progress --no-global-config \
    --html-report-title="DaisyChess stats - $site" \
    -o "$out"
  chmod 0644 "$out"
  mv -f "$out" "$OUT_DIR/$site.html"
  rm -f "$tmp_dir/$site.log"
  links+="      <li><a href=\"$site.html\">$site</a> - $desc</li>"$'\n'
done

# Per-IP classification (crawler / scanner / likely human / unknown) with country. A failure here must
# not lose the GoAccess reports.
if python3 "$VISITORS_PY" --log-dir "$LOG_DIR" --out "$tmp_dir/visitors.html" --mmdb "$GEOIP_DB" \
    --generated "$generated"; then
  chmod 0644 "$tmp_dir/visitors.html"
  mv -f "$tmp_dir/visitors.html" "$OUT_DIR/visitors.html"
  links+="      <li><a href=\"visitors.html\">Visitors</a> - every IP with country and class (crawler, scanner, likely human, unknown)</li>"$'\n'
else
  echo "visitors.py failed, keeping the previous visitors.html" >&2
fi

# Active browsers, returning visitors and feature use (play.daisychess.org logs). Same failure rule.
if python3 "$USAGE_PY" --log-dir "$LOG_DIR" --out "$tmp_dir/usage.html" --mmdb "$GEOIP_DB" \
    --exclude-file "$EXCLUDE_IPS_FILE" --generated "$generated"; then
  chmod 0644 "$tmp_dir/usage.html"
  mv -f "$tmp_dir/usage.html" "$OUT_DIR/usage.html"
  links+="      <li><a href=\"usage.html\">Usage</a> - daily active browsers, returning visitors, which features are used</li>"$'\n'
else
  echo "usage.py failed, keeping the previous usage.html" >&2
fi

cat >"$tmp_dir/index.html" <<HTML
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>DaisyChess stats</title>
  <style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem}</style>
</head>
<body>
  <h1>DaisyChess stats</h1>
  <ul>
${links}  </ul>
  <p>The GoAccess reports include crawlers (see the "Crawlers" browser category). The Visitors page separates
  crawlers, scanners and likely humans per IP, which is the better estimate of real people.</p>
  <p>Generated $generated from the last 14 days of access logs.</p>
  <p><small>IP geolocation by <a href="https://db-ip.com">DB-IP</a> (IP to Country Lite, CC BY 4.0).</small></p>
</body>
</html>
HTML
chmod 0644 "$tmp_dir/index.html"
mv -f "$tmp_dir/index.html" "$OUT_DIR/index.html"
