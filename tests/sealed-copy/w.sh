#!/bin/bash
# bash w.sh <live image> <new image>: the passes, on a sealed copy: MySQL 8.4, no internet, made-up people, a copy of the live products.json.
D=$(cd $(dirname $0); pwd); S=$(mktemp -d); cp /data/sahikaam/private-storage/products.json /data/sahikaam/private-storage/coupons.json $S/; chmod 755 $S; chmod 644 $S/*.json
docker network create --internal sktry >/dev/null
docker run -d --rm --name sktry-db --network sktry --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=t -e MYSQL_DATABASE=t mysql:8.4 >/dev/null
for i in $(seq 60); do docker exec sktry-db mysql -h127.0.0.1 -uroot -pt -e 'select 1' t >/dev/null 2>&1 && break; sleep 2; done
web() { docker run -d --rm --name sktry-web --network sktry -v $S:/st:ro -v /data/sahikaam/private-storage/ghar:/ghar:ro -v $D/rz.js:/rz.js:ro -e NODE_OPTIONS="--require /rz.js" -e GHAR_DIR=/ghar -e PRODUCTS_FILE=/st/products.json -e COUPONS_FILE=/st/coupons.json -e PASSES_FILE=/st/passes.json \
  -e DATABASE_URL=mysql://root:t@sktry-db:3306/t -e APP_SECRET=$(printf 'a%.0s' {1..64}) -e ADMIN_EMAILS=a@example.com -e NEXT_PUBLIC_SITE_URL=https://sahikaam.com -e NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_x -e RAZORPAY_KEY_SECRET=sec -e RAZORPAY_WEBHOOK_SECRET=hook -e RESEND_API_KEY=k -e REPORT_PDF_URL=http://pdf $1 >/dev/null; sleep 8; }
t() { docker exec -i -e NODE_OPTIONS= -e PART=$1 sktry-web node - < $D/w.js; }
web $1; t old; docker stop sktry-web >/dev/null; sleep 2
web $2; t off
sh $D/passes.sh $S/passes.json year | tail -1; sleep 1; t year
sh $D/passes.sh $S/passes.json month >/dev/null; sleep 1; t month
sh $D/passes.sh $S/passes.json off >/dev/null; sleep 1; t hidden
docker logs sktry-web 2>&1 | grep -i "error" | cut -c1-160 | sort | uniq -c | head -8
docker stop sktry-web >/dev/null; sleep 2; web $1; t back
docker stop sktry-web sktry-db >/dev/null; docker network rm sktry; rm -rf "$S"
