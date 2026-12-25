const crypto=require("crypto"),fs=require("fs"),my=require("mysql2/promise"),B="http://127.0.0.1:"+(process.env.PORT||3000),wait=t=>new Promise(r=>setTimeout(r,t));let bad=0;
const ok=(n,c)=>{console.log(c?"ok  ":"FAIL",n);if(!c)bad++};
(async()=>{for(let i=0;i<40;i++){try{await fetch(B+"/privacy");break}catch{await wait(1000)}}
const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0],J={"content-type":"application/json"},post=(u,b,h=J)=>fetch(B+u,{method:"POST",headers:h,body:typeof b==="string"?b:JSON.stringify(b),redirect:"manual"});
const a={city:"Nagpur",w:30,l:50,floors:2,beds:3,cars:1,balconies:1,extra:1,size:1,wall:1,extras:[]};let n=20;const lead=async()=>(await (await post("/api/ghar/estimate",{a,mobile:"90000000"+n++,lang:"hi",wa:"hi-2"})).json()).lead;
const row=async id=>(await q("SELECT * FROM orders WHERE id=?",[id]))[0],back=(o,t=o.token,p="?p=long&")=>fetch(B+"/ghar-back/"+o.id+"/"+t+p+"razorpay_payment_id=x",{redirect:"manual"});
const note=(amount,oid="order_unknown")=>{const b=JSON.stringify({event:"payment.captured",payload:{payment:{entity:{id:"pw",order_id:oid,currency:"INR",amount}}}});return post("/api/webhooks/razorpay",b,{"x-razorpay-signature":crypto.createHmac("sha256","hook").update(b).digest("hex")})};
ok("new table",(await q("SHOW COLUMNS FROM pay_steps")).length==7);
for(const p of ["/ghar-kharch","/ghar-kharch-report","/ghar/landing.js","/visit.js","/privacy","/admin/orders"]){const r=await fetch(B+p,{redirect:"manual"});ok(p+" "+r.status,r.status==(p[1]=="a"?307:200))}
let L=await lead(),o=await (await post("/api/ghar/order",{lead:L,name:"Sita",lang:"hi",page:true,long:true})).json();ok("page order",/^https:\/\/rzp\.io/.test(o.url)&&o.orderId.startsWith("plink_")&&o.amount==499);
let o2=await (await post("/api/ghar/order",{lead:L,name:"Sita",lang:"hi",page:true})).json();ok("again: same page",o2.id==o.id&&o2.url==o.url);
let w=await (await post("/api/ghar/order",{lead:L,name:"Sita",lang:"hi"})).json();ok("window order is another one",w.orderId.startsWith("order_")&&!w.url&&w.id!=o.id);
ok("notes",(await Promise.all(["asked","shown","closed"].map(s=>post("/api/ghar/pay-step",{id:o.id,t:o.token,s,d:"at 9876543210"})))).every(r=>r.status==204)&&(await q("SELECT * FROM pay_steps WHERE order_id=?",[o.id])).length==3);
await post("/api/ghar/pay-step",{id:o.id,t:"0".repeat(40),s:"asked"});ok("note without the code",(await q("SELECT COUNT(*) c FROM pay_steps"))[0].c==3);
const many=await Promise.all(Array.from({length:8},()=>fetch(B+"/api/ghar/order?id="+o.id+"&t="+o.token)));ok("8 questions at once "+many.map(r=>r.status),many.every(r=>r.status==200));
let r=await back(o);ok("back unpaid",r.status==303&&r.headers.get("location")=="https://sahikaam.com/ghar-kharch-report"&&r.headers.get("set-cookie").startsWith("ghar_back=wait."));
r=await back(o,"0".repeat(40));ok("back with a wrong code",r.status==303&&!r.headers.get("set-cookie"));await note(49900);await wait(500);ok("notice for an unpaid page",(await row(o.id)).status=="created");
r=await fetch(B+"/api/ghar/report/"+o.id+"?t="+o.token);ok("report closed "+r.status,r.status==402);
fs.writeFileSync("/tmp/paid_"+o.orderId,"");const all=await Promise.all([back(o),note(49900),back(o,o.token,"?"),note(49900)]);await wait(500);ok("paid, all at once",(await row(o.id)).status=="paid"&&all[0].headers.get("set-cookie").startsWith("ghar_back=paid.")&&all[2].headers.get("location")=="https://sahikaam.com/ghar-kharch");
r=await fetch(B+"/api/ghar/report/"+o.id+"?t="+o.token);ok("report open "+r.status,r.status==200&&(r.headers.get("content-type")||"").length>3);
r=await post("/api/checkout/verify-guest",{razorpay_order_id:w.orderId,razorpay_payment_id:"p1",razorpay_signature:crypto.createHmac("sha256","sec").update(w.orderId+"|p1").digest("hex")});ok("window payment "+r.status,r.status==200&&(await row(w.id)).status=="paid");
L=await lead();o=await (await post("/api/ghar/order",{lead:L,name:"Gita",lang:"hi",page:true})).json();fs.writeFileSync("/tmp/paid_"+o.orderId,"");await note(49900);await wait(800);ok("never came back: the notice settles it",(await row(o.id)).status=="paid");
L=await lead();const T=(await (await post("/api/ghar/order-books",{lead:L,name:"Mina",email:"mina@example.com",lang:"hi",total:1,page:true})).json()).offer;
if(T){o=await (await post("/api/ghar/order-books",{lead:L,name:"Mina",email:"mina@example.com",lang:"hi",total:499+T.price,page:true})).json();fs.writeFileSync("/tmp/paid_"+o.orderId,"");await Promise.all([back(o),note(o.amount*100),back(o),note(o.amount*100)]);await wait(500);const g=await q("SELECT product_slug FROM purchases WHERE order_id=?",[o.id]);ok("books given once: "+g.length,(await row(o.id)).status=="paid"&&g.length==new Set(g.map(x=>x.product_slug)).size&&g.length>0)}else ok("books offer",false);
console.log(bad?"PAGE COPY FAILED "+bad:"PAGE COPY ALL OK");await db.end();process.exit(bad?1:0)})().catch(e=>{console.log("FAIL",e.message);process.exit(1)});
