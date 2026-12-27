// Read only, counts only. docker exec -i sahikaam-web node - < broadcast-count.js
const m=require("mysql2/promise"),e=process.env,t=s=>String(s||"").replace(/\D/g,"").slice(-10);
(async()=>{const d=await m.createConnection(e.DATABASE_URL),q=async s=>new Set((await d.query(s))[0].map(r=>t(r.m)).filter(Boolean));
const all=await q("SELECT mobile m FROM house_leads"),line=await q("SELECT mobile m FROM house_leads WHERE wa_line IS NOT NULL AND lang='hi' AND parent_id IS NULL AND (source IS NULL OR source NOT IN ('again','whatsapp'))"),paid=await q("SELECT l.mobile m FROM house_leads l JOIN orders o ON o.id=l.order_id WHERE o.status='paid'"),stop=await q("SELECT who m FROM wa_stops"),named=await q("SELECT mobile m FROM house_leads WHERE name IS NOT NULL AND name<>''");
const c={all:all.size,no_line:0,bought:0,stopped:0,odd:0,LIST:0,with_name:0};
for(const x of all)if(!line.has(x))c.no_line++;else if(paid.has(x))c.bought++;else if(stop.has(x))c.stopped++;else if(!/^[6-9]\d{9}$/.test(x)||/^(\d)\1{9}$|^9876543210$/.test(x))c.odd++;else{c.LIST++;if(named.has(x))c.with_name++}
console.log(JSON.stringify(c));await d.end()})().catch(x=>console.log("ERR",String(x.message).slice(0,80)));
