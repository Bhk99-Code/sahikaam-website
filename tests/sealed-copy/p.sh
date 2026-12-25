#!/bin/bash
# bash p.sh <live image> <new image>: the live version makes the database first, then the new one upgrades it. Own network without internet.
D=$(dirname $0)
docker network create --internal sktry >/dev/null
docker run -d --rm --name sktry-db --network sktry --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=t -e MYSQL_DATABASE=t mysql:8.4 >/dev/null
for i in $(seq 60); do docker exec sktry-db mysql -h127.0.0.1 -uroot -pt -e 'select 1' t >/dev/null 2>&1 && break; sleep 2; done
web() { docker run -d --rm --name sktry-web --network sktry -v /data/sahikaam/private-storage/ghar:/ghar:ro -e GHAR_DIR=/ghar -e DATABASE_URL=mysql://root:t@sktry-db:3306/t -e APP_SECRET=$(printf 'a%.0s' {1..64}) \
  -e ADMIN_EMAILS=a@example.com -e NEXT_PUBLIC_SITE_URL=https://sahikaam.com -e WHATSAPP_TOKEN=x -e WHATSAPP_PHONE_ID=111 -e WHATSAPP_APP_SECRET=y -e WHATSAPP_CHAT=1 -e WHATSAPP_FOLLOWUP=1 -e WHATSAPP_ONLY=+919000000017 -e WHATSAPP_FIRST_MINUTES=0 $1 >/dev/null; sleep 8; }
web $1; docker exec sktry-web node -e 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/api/visit",{method:"POST",headers:{"user-agent":"Phone"},body:JSON.stringify({p:"/"})}).then(r=>console.log("live version",r.status))'
docker stop sktry-web >/dev/null; sleep 2
web $2; docker exec -i sktry-web node - < $D/p.js; docker logs sktry-web 2>&1 | grep -i "error\|wa " | cut -c1-140 | sort | uniq -c | head -12
docker stop sktry-web sktry-db >/dev/null; docker network rm sktry
