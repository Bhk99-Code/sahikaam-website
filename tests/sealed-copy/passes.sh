#!/bin/sh
# Switches of the passes without signing in to the admin. Writes passes.json beside products.json; the site reads it at the next page, no restart.
#   sh passes.sh FILE year      yearly pass on sale, monthly hidden, 7-day offer starts NOW (its end: 23:59:59 Indian time, 7 days on)
#   sh passes.sh FILE month     show the monthly pass too (touches nothing else)
#   sh passes.sh FILE nomonth   hide the monthly pass (running ones go on)
#   sh passes.sh FILE off       both hidden, All Access again as products.json has it
#   sh passes.sh FILE show
# "year" is refused when an offer end already stands in the file, so that a second run cannot start the 7 days again.
set -eu
F=$1; P=$(dirname "$F")/products.json
[ -f "$P" ] || { echo "no products.json beside $F: wrong folder"; exit 1; }
put() { cat > "$F.tmp"; chown --reference="$P" "$F.tmp" 2>/dev/null || true; chmod --reference="$P" "$F.tmp"; mv "$F.tmp" "$F"; }
flip() { [ -f "$F" ] || { echo "no $F yet"; exit 1; }; grep -q "\"$1\": \(true\|false\)" "$F" || { echo "no $1 in $F"; exit 1; }; sed "s/\"$1\": \(true\|false\)/\"$1\": $2/" "$F" | put; }
case $2 in
  year) if [ -f "$F" ] && grep -q '"offerUntil": [0-9]' "$F"; then echo "the offer was already started:"; cat "$F"; exit 1; fi
    END=$(date -d "$(TZ=Asia/Kolkata date -d '+7 days' +%F) 23:59:59 +0530" +%s)000
    printf '{\n  "on": true,\n  "month": false,\n  "wa": false,\n  "first": 499,\n  "monthly": 1199,\n  "year": 2999,\n  "offer": 1999,\n  "offerUntil": %s\n}\n' "$END" | put ;;
  month) flip month true ;; nomonth) flip month false ;; off) flip on false ;; show) ;;
  *) echo "year, month, nomonth, off or show"; exit 1 ;;
esac
cat "$F"; U=$(sed -n 's/.*"offerUntil": \([0-9]*\)000.*/\1/p' "$F"); [ -z "$U" ] || TZ=Asia/Kolkata date -d "@$U" '+offer ends %d %b %Y %H:%M:%S IST'
