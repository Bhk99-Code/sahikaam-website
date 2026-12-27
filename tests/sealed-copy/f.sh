#!/bin/bash
# bash f.sh <live image> <new image>: held-back WhatsApp messages on MySQL 8.4 with a fake Meta, no internet, made-up people.
D=$(cd $(dirname $0); pwd)
docker network create --internal skf >/dev/null
docker run -d --rm --name skf-db --network skf --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=t -e MYSQL_DATABASE=t mysql:8.4 >/dev/null
for i in $(seq 60); do docker exec skf-db mysql -h127.0.0.1 -uroot -pt -e 'select 1' t >/dev/null 2>&1 && break; sleep 2; done
web() { docker run -d --rm --name skf-web --network skf -v /data/sahikaam/private-storage/ghar:/ghar:ro -v $D/rz.js:/rz.js:ro -v $D/clock.js:/clock.js:ro -e NODE_OPTIONS="--require /clock.js" -e GHAR_DIR=/ghar -e DATABASE_URL=mysql://root:t@skf-db:3306/t -e APP_SECRET=$(printf 'a%.0s' {1..64}) \
  -e ADMIN_EMAILS=a@example.com -e NEXT_PUBLIC_SITE_URL=https://sahikaam.com -e NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_x -e RAZORPAY_KEY_SECRET=sec -e RAZORPAY_WEBHOOK_SECRET=hook -e RESEND_API_KEY=k -e REPORT_PDF_URL=http://pdf -e WHATSAPP_TOKEN=x -e WHATSAPP_PHONE_ID=111 -e WHATSAPP_APP_SECRET=y -e WHATSAPP_CHAT=1 -e WHATSAPP_FOLLOWUP=1 -e WHATSAPP_ONLY=$2 $1 >/dev/null; sleep 8; }
t() { docker exec -i -e NODE_OPTIONS= -e PART=$1 skf-web node - < $D/f.js; }
web $1 +919000000017; t fill; docker stop skf-web >/dev/null; sleep 2
web $2 +919000000017; t shut; docker stop skf-web >/dev/null; sleep 2
web $2 ""; t open; docker logs skf-web 2>&1 | grep -i "error\|wa follow\|whatsapp" | cut -c1-140 | sort | uniq -c | head -8
docker stop skf-web skf-db >/dev/null; docker network rm skf
