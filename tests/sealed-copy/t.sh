#!/bin/bash
# sealed throwaway copy: own network without internet, own empty database
IMG=$1; D=$(dirname $0)
docker network create --internal sktry >/dev/null
docker run -d --rm --name sktry-db --network sktry --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=t -e MYSQL_DATABASE=t mysql:8.4 >/dev/null
for i in $(seq 60); do docker exec sktry-db mysql -h127.0.0.1 -uroot -pt -e 'select 1' t >/dev/null 2>&1 && break; sleep 2; done
docker run -d --rm --name sktry-web --network sktry -v /data/sahikaam/private-storage/ghar:/ghar:ro -e GHAR_DIR=/ghar -e DATABASE_URL=mysql://root:t@sktry-db:3306/t -e APP_SECRET=$(printf 'a%.0s' {1..64}) -e ADMIN_EMAILS=a@example.com -e NEXT_PUBLIC_SITE_URL=https://sahikaam.com $IMG >/dev/null
sleep 8; docker exec -i sktry-web node - < $D/t.js; docker logs sktry-web 2>&1 | grep -i error | cut -c1-160 | sort | uniq -c | head -8
docker stop sktry-web sktry-db >/dev/null; docker network rm sktry
