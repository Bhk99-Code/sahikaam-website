const my=require("mysql2/promise"),B="https://sahikaam.com",M="9000000017",E="jaanch@example.com";let bad=0;const ok=(t,c)=>{console.log(c?"ok  ":"FAIL",t);if(!c)bad++};
(async()=>{const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0],post=async(u,b)=>{const r=await fetch(B+u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)});return {http:r.status,...(await r.json().catch(()=>({})))}};
const L=()=>q("SELECT id,order_id FROM house_leads WHERE mobile LIKE ?",["%"+M]),U=()=>q("SELECT id FROM users WHERE phone LIKE ? OR email=?",["%"+M,E]);
if((await L()).length||(await U()).length){console.log("rows there before, stopped",(await L()).length,(await U()).length);process.exit(1)}
const a={city:"Nagpur",w:30,l:50,floors:2,beds:3,cars:1,balconies:1,extra:1,size:1,wall:0,extras:[]};
try{const z=await post("/api/ghar/estimate",{a});ok("before the number no figure",z.ok&&!("low" in z));const e=await post("/api/ghar/estimate",{a,mobile:M,lang:"hi"});ok("budget "+Math.round(e.low)+" to "+Math.round(e.high)+", counts "+JSON.stringify(e.counts),e.lead&&e.counts.cement==834);
for(const [n,u,x,v] of [["full","/api/ghar/order",{},199],["full, own page","/api/ghar/order",{page:true},199],["short","/api/ghar/order-short",{},99],["short, own page","/api/ghar/order-short",{page:true},99],["with books","/api/ghar/order-books",{email:E,name:"Jaanch",total:1198},1198]]){const o=await post(u,{lead:e.lead,name:"",lang:"hi",...x}),r=o.id&&(await q("SELECT amount,status FROM orders WHERE id=?",[o.id]))[0];
ok(n+": "+o.http+" "+o.amount+(o.url?" "+new URL(o.url).host:""),r&&Number(r.amount)==v&&r.status=="created"&&!!o.url==!!x.page);const g=await fetch(B+"/api/ghar/report/"+o.id+"?t="+o.token);ok("  its report is closed until paid "+g.status,g.status==402)}
for(const [p,must,not] of [["/ghar-kharch",["डिटेल्ड रिपोर्ट पाने के लिए","₹199","₹99","q_name","demobox"],["₹499","1,498","p_name"]],["/ghar-kharch-report",["₹1,198","q_name"],["₹499","1,498","p_name"]],["/",["₹199"],["Full report · ₹499"]],["/sample",["og:image","ढाँचा","बिजली"],["पुट्टी और पेंट","आपके घर का पूरा खर्च"]],["/api/ghar/sample",["ढाँचा","बिजली"],["पुट्टी और पेंट"]]]){const t=(await (await fetch(B+p+"?v="+Date.now())).text()).replace(/<!-- -->/g,"");ok(p,must.every(x=>t.includes(x))&&!not.some(x=>t.includes(x)))}
}catch(x){console.log("STOPPED",x.message);bad++}
// take the made-up rows out again
const l=await L(),us=(await U()).map(x=>x.id),os=(await q("SELECT id FROM orders WHERE user_id IN (?)",[us.length?us:["-"]])).map(x=>x.id),paid=(await q("SELECT COUNT(*) c FROM orders WHERE id IN (?) AND status<>'created'",[os.length?os:["-"]]))[0].c;
if(paid>0||us.length>2||l.length>8){console.log("not removed, look first",paid,us.length,l.length)}else{
const T=await q("SELECT TABLE_NAME t,COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME IN ('order_id','user_id')");let gone=[];
if(os.length)for(const x of T.filter(x=>x.c=="order_id"&&!["house_leads"].includes(x.t))){const r=await q("DELETE FROM ?? WHERE order_id IN (?)",[x.t,os]);if(r.affectedRows)gone.push(x.t+" "+r.affectedRows)}
if(l.length){const r=await q("DELETE FROM house_leads WHERE id IN (?)",[l.map(x=>x.id)]);gone.push("leads "+r.affectedRows)}
if(os.length){const r=await q("DELETE FROM orders WHERE id IN (?)",[os]);gone.push("orders "+r.affectedRows)}
if(us.length){const r=await q("DELETE FROM users WHERE id IN (?)",[us]);gone.push("users "+r.affectedRows)}console.log("removed:",gone.join(", "))}
console.log(bad?"LIVE FAILED "+bad:"LIVE ALL OK");await db.end()})().catch(e=>{console.log("STOPPED",e.message);process.exit(1)});
