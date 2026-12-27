#!/bin/bash
# bash switch.sh <old tag> <new tag> <not before HH:MM IST>: waits until nobody is due a WhatsApp message, backs up, switches the image, checks, goes back by itself if the site does not answer.
cd /data/sahikaam || exit 1
O=$1; N=$2; C=sahikaam-web; R=$(cd $(dirname $0); pwd); ist() { TZ=Asia/Kolkata date +%H:%M; }
run() { docker exec -i -e NODE_OPTIONS= $C node - < $R/$1.js 2>&1 | cut -c1-260; }
due() { docker exec -i -e NODE_OPTIONS= $C node - <<'J'
const m=require("mysql2/promise");(async()=>{const d=await m.createConnection(process.env.DATABASE_URL);const r=(await d.query("SELECT COUNT(*) c FROM wa_chain WHERE ended IS NULL AND next_at < ?",[Date.now()+300000]))[0][0].c;console.log(r);await d.end()})().catch(()=>console.log("ERR"));
J
}
while [[ $(ist) < $3 ]]; do sleep 20; done
for i in $(seq 180); do n=$(due); [[ "$n" =~ ^[01]$ ]] && break; sleep 20; done
[[ "$n" =~ ^[01]$ ]] || { echo "STILL $n DUE, NOT SWITCHED $(ist)"; exit 1; }
sed -n 16p docker-compose.yml | grep -q "sahikaam-website:$O-px08375" || { echo "ANOTHER VERSION IS LIVE, NOT SWITCHED"; exit 1; }
run sent; h=$(sha256sum app.env | cut -c1-12)
b=backups/before-$N-$(date +%F-%H%M); mkdir -p $b; chmod 700 $b; cp -p app.env docker-compose.yml private-storage/products.json $b/
docker exec sahikaam-db sh -c 'exec mysqldump --single-transaction --all-databases -uroot -p"$MYSQL_ROOT_PASSWORD"' 2>/dev/null | gzip > $b/db.sql.gz
zcat $b/db.sql.gz | tail -1 | grep -q "Dump completed" || { echo "NO BACKUP, NOT SWITCHED"; exit 1; }
echo "BACKUP $b $(ist)"
up() { docker compose up -d --no-deps $C >/dev/null 2>&1; for i in $(seq 60); do [ "$(curl -s -m 5 -o /dev/null -w '%{http_code}' https://sahikaam.com/api/ghar/estimate)$(curl -s -m 5 -o /dev/null -w '%{http_code}' https://sahikaam.com/)" = 200200 ] && return 0; sleep 1; done; return 1; }
sed -i "16s/$O-px08375/$N-px08375/" docker-compose.yml
if up && run live-check | tee /tmp/live-check.log | tail -1 | grep -q "ALL OK"; then echo "LIVE $N $(ist)"; else sed -i "16s/$N-px08375/$O-px08375/" docker-compose.yml; up; echo "WENT BACK TO $O $(ist)"; tail -8 /tmp/live-check.log; fi
run clean | tail -1; run look | tail -1; sleep 40; run sent
echo "errors in the log: $(docker logs $C 2>&1 | grep -ic error)"; [ "$(sha256sum app.env | cut -c1-12)" = $h ] && echo "settings unchanged"; docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | grep "^$C "; echo DONE
