const my=require("mysql2/promise"),B="https://sahikaam.com",M="9000000017",E="jaanch@example.com";let bad=0;const ok=(t,c)=>{console.log(c?"ok  ":"FAIL",t);if(!c)bad++};
(async()=>{const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0],post=async(u,b)=>{const r=await fetch(B+u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)});return {http:r.status,...(await r.json().catch(()=>({})))}};
const L=()=>q("SELECT id,order_id FROM house_leads WHERE mobile LIKE ?",["%"+M]),U=()=>q("SELECT id FROM users WHERE phone LIKE ? OR email=?",["%"+M,E]);
// take the made-up rows out again
const l=await L(),us=(await U()).map(x=>x.id),os=(await q("SELECT id FROM orders WHERE user_id IN (?)",[us.length?us:["-"]])).map(x=>x.id),paid=(await q("SELECT COUNT(*) c FROM orders WHERE id IN (?) AND status<>'created'",[os.length?os:["-"]]))[0].c;
if(paid>0||us.length>2||l.length>8){console.log("not removed, look first",paid,us.length,l.length)}else{
const T=await q("SELECT TABLE_NAME t,COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME IN ('order_id','user_id')");let gone=[];
if(os.length)for(const x of T.filter(x=>x.c=="order_id"&&!["house_leads"].includes(x.t))){const r=await q("DELETE FROM ?? WHERE order_id IN (?)",[x.t,os]);if(r.affectedRows)gone.push(x.t+" "+r.affectedRows)}
if(l.length){const r=await q("DELETE FROM house_leads WHERE id IN (?)",[l.map(x=>x.id)]);gone.push("leads "+r.affectedRows)}
if(os.length){const r=await q("DELETE FROM orders WHERE id IN (?)",[os]);gone.push("orders "+r.affectedRows)}
if(us.length){const r=await q("DELETE FROM users WHERE id IN (?)",[us]);gone.push("users "+r.affectedRows)}console.log("removed:",gone.join(", "))}
console.log(bad?"CLEAN FAILED "+bad:"CLEAN OK");await db.end()})().catch(e=>{console.log("STOPPED",e.message);process.exit(1)});
