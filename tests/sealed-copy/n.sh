#!/bin/bash
# bash n.sh <live image> <new image>: the new price, with orders made at the old one. Real MySQL 8.4, no internet, made-up people.
D=$(cd $(dirname $0); pwd)
docker network create --internal sktry >/dev/null
docker run -d --rm --name sktry-db --network sktry --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=t -e MYSQL_DATABASE=t mysql:8.4 >/dev/null
for i in $(seq 60); do docker exec sktry-db mysql -h127.0.0.1 -uroot -pt -e 'select 1' t >/dev/null 2>&1 && break; sleep 2; done
web() { docker run -d --rm --name sktry-web --network sktry -v /data/sahikaam/private-storage/ghar:/ghar:ro -v $D/rz.js:/rz.js:ro -e NODE_OPTIONS="--require /rz.js" -e GHAR_DIR=/ghar -e DATABASE_URL=mysql://root:t@sktry-db:3306/t -e APP_SECRET=$(printf 'a%.0s' {1..64}) \
  -e ADMIN_EMAILS=a@example.com -e NEXT_PUBLIC_SITE_URL=https://sahikaam.com -e NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_x -e RAZORPAY_KEY_SECRET=sec -e RAZORPAY_WEBHOOK_SECRET=hook -e RESEND_API_KEY=k -e REPORT_PDF_URL=http://pdf -e WHATSAPP_TOKEN=x -e WHATSAPP_PHONE_ID=111 -e WHATSAPP_APP_SECRET=y -e WHATSAPP_CHAT=1 -e WHATSAPP_FOLLOWUP=1 -e WHATSAPP_ONLY=+919000000017 $1 >/dev/null; sleep 8; }
web $1; docker exec -i -e NODE_OPTIONS= -e PART=old sktry-web node - < $D/n.js
docker stop sktry-web >/dev/null; sleep 2
web $2; docker exec -i -e NODE_OPTIONS= sktry-web node - < $D/n.js; docker logs sktry-web 2>&1 | grep -i "error\|whatsapp" | cut -c1-140 | sort | uniq -c | head -8
docker stop sktry-web sktry-db >/dev/null; docker network rm sktry
