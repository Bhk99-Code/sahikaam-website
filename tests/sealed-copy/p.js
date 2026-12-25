// The new WhatsApp code on real MySQL 8.4, no internet, made-up people. It fills an empty throwaway database only.
const crypto=require("crypto"),fs=require("fs"),my=require("mysql2/promise"),B="http://127.0.0.1:"+(process.env.PORT||3000),W=process.env.WHATSAPP_ONLY,wait=t=>new Promise(r=>setTimeout(r,t));
const ok=(n,c)=>{console.log(c?"ok  ":"FAIL",n);if(!c)process.exitCode=1};let k=0;
(async()=>{for(let i=0;i<40;i++){try{await fetch(B+"/privacy");break}catch{await wait(1000)}}
const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0],st=async()=>{const r=await q("SELECT state FROM wa_chats WHERE who=?",[W]);return r[0]?JSON.parse(r[0].state):null};
const hook=async(v,sec=process.env.WHATSAPP_APP_SECRET)=>{const b=JSON.stringify({entry:[{changes:[{value:v}]}]});return (await fetch(B+"/api/webhooks/whatsapp",{method:"POST",body:b,headers:{"x-hub-signature-256":"sha256="+crypto.createHmac("sha256",sec).update(b).digest("hex")}})).status};
const say=(text,more={},from=W)=>hook({contacts:[{wa_id:from.slice(1),profile:{name:"Ramesh Verma 🙏"}}],messages:[{id:"m"+(++k),from:from.slice(1),timestamp:String(Math.floor(Date.now()/1000)),type:"text",text:{body:text},...more}]});
let r=await fetch(B+"/ghar-pay/namuna",{redirect:"manual"});ok("ghar-pay/namuna "+r.status,r.status==302&&r.headers.get("location").endsWith("/ghar-kharch"));
const a={city:"Nagpur",w:30,l:50,floors:2,beds:3,cars:1,balconies:1,extra:1,size:1,wall:1,extras:[]};
const est=async(m)=>(await (await fetch(B+"/api/ghar/estimate",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({a,mobile:m,lang:"hi",wa:"hi-2"})})).json()).lead;
const L=await est(W),O=await est("9000000019");await wait(500);ok("two leads, two waiting",L&&O&&(await q("SELECT * FROM wa_chain WHERE ended IS NULL")).length==2);
ok("upgraded tables",(await q("SHOW COLUMNS FROM house_leads LIKE 'work'")).length==1&&(await q("SHOW INDEX FROM wa_sent WHERE Key_name='wa_sent_mobile'")).length==2);
ok("bad signature",(await hook({},"x"))==401);
ok("Hi",(await say("Hi"))==200);let s=await st();ok("their house known, nothing asked",s.lead==L&&!s.q&&s.pname=="Ramesh Verma");
ok("other number ignored",(await say("Hi",{},"+919000000019"))==200&&(await q("SELECT * FROM wa_chats")).length==1);
await say("",{type:"interactive",interactive:{type:"button_reply",button_reply:{id:"report",title:"x"}}});ok("report pressed, no payment service: chat lives",Boolean(await st()));
await wait(33000);const c=await q("SELECT mobile,step,ended FROM wa_chain ORDER BY mobile");console.log("    chain",JSON.stringify(c.map(x=>[x.mobile.slice(-2),x.step,x.ended])));ok("clock ran, other number got nothing",c.find(x=>x.mobile.endsWith("19")).ended=="test"&&(await q("SELECT * FROM wa_sent WHERE mobile LIKE '%19'")).length==0);
await q("DELETE FROM wa_sent");await q("INSERT INTO wa_sent (id,who,mobile,lead_id,step,wamid,sent_at) VALUES ('AAAAAAAAAAAAAAA1',?,?,?,1,'w1',?),('AAAAAAAAAAAAAAA2',?,?,?,2,'w2',?)",[W,W,L,Date.now()-9e6,W,W,L,Date.now()]);
await hook({statuses:[{status:"delivered",biz_opaque_callback_data:"AAAAAAAAAAAAAAA1"},{status:"read",biz_opaque_callback_data:"AAAAAAAAAAAAAAA1"}]});
await wait(50);await say("theka de diya",{context:{id:"w2"}});const w=await q("SELECT * FROM wa_sent ORDER BY id");ok("delivered, read, reply noted",w[0].delivered_at&&w[0].read_at&&w[1].talk_at);ok("answer kept: given",(await q("SELECT work FROM house_leads WHERE id=?",[L]))[0].work=="given");
r=await fetch(B+"/ghar-pay/AAAAAAAAAAAAAAA1");const t=await r.text();ok("pay page "+r.status,r.status==200&&t.includes("499")&&!t.includes(W.slice(3)));ok("not opened by looking",!(await q("SELECT opened_at FROM wa_sent WHERE id='AAAAAAAAAAAAAAA1'"))[0].opened_at);
r=await fetch(B+"/ghar-pay/AAAAAAAAAAAAAAA1",{method:"POST",headers:{accept:"application/json"}});ok("press without payment service "+r.status,r.status==503&&(await q("SELECT opened_at FROM wa_sent WHERE id='AAAAAAAAAAAAAAA1'"))[0].opened_at);
// a sale, paid without a word in 24 h: page after payment, then one word wakes the report
await q("INSERT IGNORE INTO users (id,phone,name,created_at) VALUES ('u1',?,NULL,1)",[W]);await q("INSERT INTO orders (id,user_id,product_slug,amount,razorpay_order_id,status,created_at,paid_at) VALUES ('o1','u1','ghar-kharch-report',499,'plink_t','paid',?,?)",[Date.now(),Date.now()]);
await q("UPDATE house_leads SET order_id='o1',report_html='<html lang=\"hi\"><body><!--who--></body></html>' WHERE id=?",[L]);await q("INSERT INTO wa_sales (order_id,who,url,expires_at,created_at,next_at) VALUES ('o1',?,'https://x.test',?,?,NULL)",[W,Date.now()+9e6,Date.now()]);
const tok=crypto.createHmac("sha256",process.env.APP_SECRET);r=await fetch(B+"/ghar-paid/o1/bad");ok("paid page needs its code "+r.status,r.status==403);
await say("मेरी रिपोर्ट भेजिए");await wait(300);const sale=(await q("SELECT * FROM wa_sales"))[0];ok("a word wakes the paid report",sale.next_at!=null);
await say("",{type:"interactive",interactive:{type:"button_reply",button_reply:{id:"rname:o1",title:"x"}}});await say("Suresh");const h=(await q("SELECT name,report_html FROM house_leads WHERE id=?",[L]))[0];ok("name put on the report",h.name=="Suresh"&&h.report_html.includes("<b>Suresh</b>"));
await say("STOP");ok("stop kept",(await q("SELECT * FROM wa_stops")).length==1);
// admin page, signed in with a made-up owner
await q("INSERT INTO users (id,email,created_at) VALUES ('ad',?,1)",[process.env.ADMIN_EMAILS]);const c1="c".repeat(43);await q("INSERT INTO sessions (token_hash,user_id,expires_at,created_at) VALUES (?,'ad',?,?)",[crypto.createHmac("sha256",process.env.APP_SECRET).update(c1).digest("hex"),Date.now()+9e6,Date.now()]);
for(const u of ["/admin/house-leads","/admin/house-leads?show=bought","/admin/house-leads?show=not"]){r=await fetch(B+u,{headers:{cookie:"sk_session="+c1},redirect:"manual"});const x=await r.text();ok(u+" "+r.status,r.status==200&&x.includes("WhatsApp messages")&&x.includes("Opened payment"));if(u.endsWith("leads"))ok("work shown",x.includes("Contract already given"))}
r=await fetch(B+"/admin/house-leads",{redirect:"manual"});ok("signed out "+r.status,r.status!=200);
await db.end();console.log("PAY DONE",process.exitCode?"WITH FAULTS":"ALL OK")})().catch(x=>{console.log("STOPPED",x.stack.slice(0,400));process.exit(1)});
