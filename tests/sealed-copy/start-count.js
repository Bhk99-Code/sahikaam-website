// Read only, prints counts only, no number and no text of a customer. docker exec -i sahikaam-web node - < start-count.js
const m=require("mysql2/promise"),e=process.env,H=36e5,D=24*H,n=Date.now(),t10=s=>String(s||"").replace(/\D/g,"").slice(-10);
(async()=>{const d=await m.createConnection(e.DATABASE_URL),q=async(s,p=[])=>(await d.query(s,p))[0],set=async(s,p)=>new Set((await q(s,p)).map(r=>r.m));
const base="wa_line IS NOT NULL AND lang='hi' AND parent_id IS NULL AND (source IS NULL OR source NOT IN ('again','whatsapp')) AND created_at>?";
const all=[...await set("SELECT DISTINCT mobile m FROM house_leads WHERE mobile<>''")],line=await set("SELECT DISTINCT mobile m FROM house_leads WHERE "+base,[n-14*D]);
const paid=await set("SELECT DISTINCT l.mobile m FROM house_leads l JOIN orders o ON o.id=l.order_id WHERE o.status='paid' AND o.product_slug='ghar-kharch-report'"),stop=await set("SELECT who m FROM wa_stops"),wrote=await set("SELECT who m FROM wa_chats"),sent=await set("SELECT DISTINCT mobile m FROM wa_sent"),own=await set("SELECT mobile m FROM lead_calls WHERE own_at IS NOT NULL"),open=await set("SELECT mobile m FROM wa_chain WHERE ended IS NOT NULL AND ended<>'test' OR ended IS NULL");
const c={everybody:all.length,with_line:line.size,bought:0,stopped:0,wrote:0,sent:0,own_phone:0,chain_open_or_done:0,false_number:0,WILL_GET:0};
for(const x of line){const k=paid.has(x)?"bought":stop.has(x)?"stopped":wrote.has(x)?"wrote":sent.has(x)?"sent":own.has(x)?"own_phone":open.has(x)?"chain_open_or_done":/^(\d)\1{9}$|^9876543210$/.test(t10(x))?"false_number":"WILL_GET";c[k]++}
c.new_today=Number((await q("SELECT COUNT(DISTINCT mobile) c FROM house_leads WHERE "+base,[n-D]))[0].c);
c.bought_other=(await q("SELECT COUNT(DISTINCT l.mobile) c FROM house_leads l JOIN orders o ON o.id=l.order_id WHERE o.status='paid' AND o.product_slug<>'ghar-kharch-report'"))[0].c;
c.sent24=(await q("SELECT COUNT(DISTINCT who) c FROM wa_sent WHERE sent_at>?",[n-D]))[0].c;
console.log(JSON.stringify(c));await d.end();
const u=e.WHATSAPP_FORWARD_URL;console.log("forward",u||"none","follow",e.WHATSAPP_FOLLOWUP,"only",e.WHATSAPP_ONLY?"set":"-");
if(u){const r=await fetch(u,{method:"POST",headers:{"content-type":"application/json"},body:"{}"}).catch(()=>0);console.log("desk answers unsigned with",r&&r.status)}
})().catch(x=>console.log("ERR",String(x.message).slice(0,80)));
