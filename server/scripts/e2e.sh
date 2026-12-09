#!/usr/bin/env bash
# Full bot flow over HTTP with curl, for two participants:
# join -> flake -> branch -> route (second one hits 409 on the same neighbours, then retries) -> me -> delivery.
# With ADMIN_TOKEN set (demo instance, DEMO_MODE=1) also: jump to 24 Dec 18:00 Prague -> writes 423 ->
# delivery departed with arrivalAt -> clock back to real time.
# Usage: scripts/e2e.sh <origin>        e.g. scripts/e2e.sh http://localhost:8787
#        ADMIN_TOKEN=... scripts/e2e.sh https://demo.santasquest.live
# Writes real data: use a local or demo instance, not production.
set -euo pipefail

ORIGIN="${1:?usage: scripts/e2e.sh <origin>}"
ORIGIN="${ORIGIN%/}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
RUN="e2e-$(date +%s)-$RANDOM"

fail() { echo "FAIL: $*" >&2; exit 1; }
# json <file> <js expression on `j`>
json() { node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); const v=('"$2"'); process.stdout.write(typeof v==="string"?v:JSON.stringify(v))' "$1"; }
# req <name> <method> <path> [token] [body] -> prints status, saves body to $TMP/<name>
req() {
  local name="$1" method="$2" path="$3" token="${4:-}" body="${5:-}"
  local args=(-s -o "$TMP/$name" -w '%{http_code}' -X "$method" "$ORIGIN$path" -H 'Accept: application/json')
  [[ -n "$token" ]] && args+=(-H "Authorization: Bearer $token")
  [[ -n "$body" ]] && args+=(-H 'Content-Type: application/json' -d "$body")
  curl "${args[@]}"
}
expect() { [[ "$1" == "$2" ]] || fail "$3: expected HTTP $2, got $1: $(cat "$TMP/$4" 2>/dev/null)"; echo "ok  $3 ($1)"; }

# --- invite page for bots
code=$(curl -s -o "$TMP/md" -w '%{http_code}' "$ORIGIN/i/santa")
expect "$code" 200 "GET /i/santa (markdown)" md
grep -q "/api/join" "$TMP/md" || fail "invite markdown has no join step"

# --- join two participants (Prague, Vienna)
s=$(req joinA POST /api/join "" '{"invite":"santa","lat":50.0812,"lon":14.4277,"name":"E2E A","agent":"e2e"}'); expect "$s" 201 "join A" joinA
s=$(req joinB POST /api/join "" '{"invite":"santa","lat":48.2082,"lon":16.3738,"name":"E2E B","agent":"e2e"}'); expect "$s" 201 "join B" joinB
s=$(req sea POST /api/join "" '{"invite":"santa","lat":50.5,"lon":-1.5,"name":"Sea","agent":"e2e"}'); expect "$s" 422 "join in the sea -> not_on_land" sea
TA=$(json "$TMP/joinA" j.token); TB=$(json "$TMP/joinB" j.token)
FLAKE=$(json "$TMP/joinA" j.target.flakeId)
SA=$(json "$TMP/joinA" j.stopId); SB=$(json "$TMP/joinB" j.stopId)

# --- one branch each, from the offered spots, shortening on 422 hints, re-reading on 409
branch() {
  local who="$1" tok="$2"
  for attempt in 1 2 3 4 5; do
    s=$(req "flake$who" GET "/api/flakes/$FLAKE?sample=15" "$tok"); expect "$s" 200 "read flake ($who)" "flake$who"
    local recipe
    recipe=$(json "$TMP/flake$who" "(() => { const s = j.freeSpots[0]; return { parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg, lengthRatio: Math.max(0.12, +(s.maxLengthRatio*0.8).toFixed(2)), density: 0.5, tip: 'plate', seed: $attempt }; })()")
    local base; base=$(json "$TMP/flake$who" j.version)
    for try in 1 2; do
      s=$(req "br$who" POST "/api/flakes/$FLAKE/branches" "$tok" "{\"base\":$base,\"idempotencyKey\":\"$RUN-$who-$attempt-$try\",\"recipe\":$recipe}")
      if [[ "$s" == 201 ]]; then echo "ok  branch $who ($s) $(json "$TMP/br$who" j.url)"; return 0; fi
      if [[ "$s" == 422 ]] && [[ "$(json "$TMP/br$who" 'j.error.hint && j.error.hint.maxLengthRatio || 0')" != 0 ]]; then
        recipe=$(node -e 'const r=JSON.parse(process.argv[1]); r.lengthRatio=+process.argv[2]; console.log(JSON.stringify(r))' "$recipe" "$(json "$TMP/br$who" j.error.hint.maxLengthRatio)")
        continue
      fi
      echo "..  branch $who got $s, re-reading"; break
    done
  done
  fail "branch $who did not succeed in 5 attempts"
}
branch A "$TA"
branch B "$TB"
s=$(req again POST "/api/flakes/$FLAKE/branches" "$TA" '{"base":0,"idempotencyKey":"'"$RUN"'-second","recipe":{"parentId":"arm","t":0.9,"side":1,"angleDeg":55,"lengthRatio":0.12,"density":0,"tip":"needle","seed":1}}')
expect "$s" 403 "second branch -> not_allowed" again

# --- route: both read the same version and pick the same neighbours
s=$(req routeA GET "/api/route?near=50.08,14.43&k=40" "$TA"); expect "$s" 200 "read route" routeA
V=$(json "$TMP/routeA" j.version)
PAIR=$(json "$TMP/routeA" "(() => { const ids = j.csv.trim().split('\n').slice(1).map(l => l.split(',')[0]); return ids[0] + ' ' + ids[1]; })()")
read -r A1 B1 <<<"$PAIR"
s=$(req insA POST /api/route/edits "$TA" "{\"base\":$V,\"idempotencyKey\":\"$RUN-stopA\",\"op\":\"insert\",\"after\":\"$A1\",\"before\":\"$B1\",\"stop\":\"$SA\"}")
expect "$s" 201 "insert stop A between $A1 and $B1" insA
s=$(req insA2 POST /api/route/edits "$TA" "{\"base\":$V,\"idempotencyKey\":\"$RUN-stopA\",\"op\":\"insert\",\"after\":\"$A1\",\"before\":\"$B1\",\"stop\":\"$SA\"}")
expect "$s" 200 "same insert again -> idempotent" insA2
s=$(req insB POST /api/route/edits "$TB" "{\"base\":$V,\"idempotencyKey\":\"$RUN-stopB1\",\"op\":\"insert\",\"after\":\"$A1\",\"before\":\"$B1\",\"stop\":\"$SB\"}")
expect "$s" 409 "insert stop B between the same neighbours -> neighbors_changed" insB
s=$(req routeB GET "/api/route" "$TB"); expect "$s" 200 "re-read route" routeB
V2=$(json "$TMP/routeB" j.version)
s=$(req insB2 POST /api/route/edits "$TB" "{\"base\":$V2,\"idempotencyKey\":\"$RUN-stopB2\",\"op\":\"insert\",\"after\":\"$SA\",\"before\":\"$B1\",\"stop\":\"$SB\"}")
expect "$s" 201 "insert stop B after A on the new version" insB2

# --- me
for who in A B; do
  tok=$TA; [[ $who == B ]] && tok=$TB
  s=$(req "me$who" GET /api/me "$tok"); expect "$s" 200 "me $who" "me$who"
  [[ "$(json "$TMP/me$who" 'j.remaining.branch + j.remaining.stop')" == 0 ]] || fail "me $who: remaining work left: $(json "$TMP/me$who" j.remaining)"
  [[ -n "$(json "$TMP/me$who" j.shareTexts.en.xAfterJoin)" ]] || fail "me $who: no share texts"
  [[ -n "$(json "$TMP/me$who" j.share.posts.cs.x.intentUrl)" ]] || fail "me $who: no share posts"
done

# --- public API
s=$(req mission GET /api/public/mission); expect "$s" 200 "public mission" mission
grep -q "$SA" "$TMP/mission" || fail "mission route does not contain stop A"
s=$(req pflake GET "/api/public/flakes/$FLAKE"); expect "$s" 200 "public flake" pflake
s=$(req events GET "/api/public/events?since=0"); expect "$s" 200 "public events" events

# --- delivery (before the close: live flake)
KA=$(json "$TMP/joinA" 'j.deliveryUrl.split("/d/")[1]')
s=$(req delA GET "/api/public/delivery/$KA"); expect "$s" 200 "delivery A" delA
[[ "$(json "$TMP/delA" j.stop.id)" == "$SA" ]] || fail "delivery A: wrong stop"
[[ -n "$(json "$TMP/delA" j.arrivalAt)" ]] || fail "delivery A: no arrivalAt"

# --- demo: Christmas Eve (only with ADMIN_TOKEN)
if [[ -n "${ADMIN_TOKEN:-}" ]]; then
  admin() { curl -s -o "$TMP/$1" -w '%{http_code}' -X POST "$ORIGIN/api/admin/$2" -H 'Content-Type: application/json' -H "X-Admin-Token: $ADMIN_TOKEN" -d "$3"; }
  trap 'admin reset clock "{\"offsetMs\":0}" >/dev/null; rm -rf "$TMP"' EXIT
  s=$(admin jump clock '{"jumpTo":"2026-12-24T17:00:00Z"}'); expect "$s" 200 "admin jumpTo 24. 12. 18:00 Prague" jump
  s=$(req late POST "/api/flakes/$FLAKE/branches" "$TA" "{\"base\":0,\"idempotencyKey\":\"$RUN-late\",\"recipe\":{\"parentId\":\"arm\",\"t\":0.5,\"side\":1,\"angleDeg\":60,\"lengthRatio\":0.2,\"density\":0,\"tip\":\"needle\",\"seed\":1}}")
  expect "$s" 423 "write after the deadline -> mission_closed" late
  s=$(req delA2 GET "/api/public/delivery/$KA"); expect "$s" 200 "delivery A on Christmas Eve" delA2
  [[ "$(json "$TMP/delA2" j.phase)" == departed ]] || fail "delivery: phase is $(json "$TMP/delA2" j.phase), not departed"
  echo "ok  delivery: departed, arrivalAt $(json "$TMP/delA2" j.arrivalAt), edition v$(json "$TMP/delA2" j.edition.version)"
  s=$(admin reset clock '{"offsetMs":0}'); expect "$s" 200 "admin clock back to real time" reset
fi

echo "E2E PASSED against $ORIGIN"
