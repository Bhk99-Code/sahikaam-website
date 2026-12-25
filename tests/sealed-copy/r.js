const crypto=require("crypto"),fs=require("fs"),my=require("mysql2/promise"),B="http://127.0.0.1:"+(process.env.PORT||3000),W=process.env.WHATSAPP_ONLY,wait=t=>new Promise(r=>setTimeout(r,t));let bad=0,n=0;
const ok=(t,c)=>{console.log(c?"ok  ":"FAIL",t);if(!c)bad++},file=f=>fs.existsSync(f)?fs.readFileSync(f,"utf8").trim().split("\n").filter(Boolean):[],hm=(k,b)=>crypto.createHmac("sha256",k).update(b).digest("hex");
(async()=>{for(let i=0;i<40;i++){try{await fetch(B+"/privacy");break}catch{await wait(1000)}}
const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0],post=(u,b,h={"content-type":"application/json"})=>fetch(B+u,{method:"POST",headers:h,body:typeof b==="string"?b:JSON.stringify(b),redirect:"manual"});
await post("/api/visit",JSON.stringify({p:"/"}),{"user-agent":"Phone"});await wait(500);ok("new column on the live version's table",(await q("SHOW COLUMNS FROM wa_sales LIKE 'ready_at'")).length==1);
const lead=async(m,wa="hi-2",lang="hi")=>(await (await post("/api/ghar/estimate",{a:{city:"Nagpur",w:30,l:50+(n++%20),floors:2,beds:3,cars:1,balconies:1,extra:1,size:1,wall:1,extras:[]},mobile:m,lang,wa})).json()).lead;
const note=(oid,amount,pid)=>{const b=JSON.stringify({event:"payment.captured",payload:{payment:{entity:{id:pid,order_id:oid,currency:"INR",amount:amount*100}}}});return post("/api/webhooks/razorpay",b,{"x-razorpay-signature":hm("hook",b)})};
const check=(oid,pid)=>post("/api/checkout/verify-guest",{razorpay_order_id:oid,razorpay_payment_id:pid,razorpay_signature:hm("sec",oid+"|"+pid)});
const one=async(m,wa,lang="hi")=>({amount:499,...(await (await post("/api/ghar/order",{lead:await lead(m,wa,lang),name:"Sita",lang})).json())});
const set=async(m,i)=>{const b={lead:await lead(m),name:"Mina",email:`mina${i}@example.com`,lang:"hi"},T=(await (await post("/api/ghar/order-books",{...b,total:1})).json()).offer;return {to:b.email,...(await (await post("/api/ghar/order-books",{...b,total:499+T.price})).json())}};
const books=async i=>({to:`gita${i}@example.com`,...(await (await post("/api/checkout/create-order",{slug:"ghar-banao-sahi",guestContact:`gita${i}@example.com`})).json())});
// the page after payment and Razorpay's notice, twice each, in the same moment
const pay=async(name,o,given)=>{const p="pay_"+o.orderId,t0=Date.now(),r=await Promise.all([check(o.orderId,p),note(o.orderId,o.amount,p),check(o.orderId,p),note(o.orderId,o.amount,p)]),ms=Date.now()-t0;await wait(700);
const row=(await q("SELECT * FROM orders WHERE razorpay_order_id=?",[o.orderId]))[0],g=await q("SELECT product_slug FROM purchases WHERE order_id=?",[row.id]),m=o.to?file("/tmp/mail.log").filter(x=>x.includes(o.to)).length:0;
let rep=200;if(o.token)rep=(await fetch(B+"/api/ghar/report/"+o.id+"?t="+o.token)).status;
ok(`${name}: ${row.amount} paid, books ${g.length}, mails ${m}, report ${o.token?rep:"-"}, ${ms} ms`,r.every(x=>x.status==200)&&row.status=="paid"&&row.razorpay_payment_id==p&&rep==200&&(given?g.length>0&&g.length==new Set(g.map(x=>x.product_slug)).size&&m==1:g.length==0));return row};
const sale=id=>q("SELECT * FROM wa_sales WHERE order_id=?",[id]),wa=()=>file("/tmp/wa.log").map(JSON.parse);
let i=0;for(const mode of ["ok","down","wrong","notable","refuse"]){i++;console.log("-- WhatsApp:",mode);fs.writeFileSync("/tmp/wa_mode",mode);
const a=await one(W.slice(3),"hi-2"),b=await set(W.slice(3),i),c=await books(i);if(mode=="notable")await q("RENAME TABLE wa_sales TO x_sales");const before=wa().length;
const A=await pay("report",a,0),S=await pay("report + 7 books",b,1),K=await pay("only books",c,1);await wait(1500);
if(mode=="notable"){await q("RENAME TABLE x_sales TO wa_sales");continue}
const rows=(await sale(A.id));ok("row for the report only",rows.length==1&&rows[0].url==""&&!(await sale(S.id)).length&&!(await sale(K.id)).length);
const w=wa().slice(before);if(mode=="ok"){ok("one message, to the test number, "+w.map(x=>x.t),w.length==1&&w[0].to==W&&w[0].t=="sk_report_ready"&&w[0].b.includes("media1")&&rows[0].ready_at&&(await q("SELECT * FROM wa_sent WHERE step=4")).length==1);
const v={statuses:[{status:"delivered",biz_opaque_callback_data:w[0].mark}]},say=async v=>{const b=JSON.stringify({entry:[{changes:[{value:v}]}]});return (await post("/api/webhooks/whatsapp",b,{"x-hub-signature-256":"sha256="+hm("y",b)})).status};
await say(v);await say({contacts:[{wa_id:W.slice(1),profile:{name:"Sita"}}],messages:[{id:"m1",from:W.slice(1),timestamp:String(Math.floor(Date.now()/1000)),type:"button",button:{payload:"papers:"+A.id,text:"कागज़ भेजिए"}}]});await wait(4000);
const s=(await sale(A.id))[0],after=wa().slice(before+1);console.log("    after the button:",after.map(x=>x.type).join(" "));ok("button brings the rest, no second template",s.sent_at&&after.length>0&&!after.some(x=>x.t));await q("DELETE FROM wa_chats")}
else ok("nothing went out",w.length==0)}
fs.writeFileSync("/tmp/wa_mode","ok");console.log("-- not for these");const k=wa().length;
for(const [t,o] of [["another number",await one("9000000019","hi-2")],["given without the line",await one("9000000018",null)],["English report",await one(W.slice(3),"en-2","en")]]){const r=await pay(t,o,0);ok("no row",!(await sale(r.id)).length)}
await wait(1500);ok("nothing sent to them",wa().slice(k).every(x=>x.to==W&&x.t!="sk_report_ready"));
console.log("    owner mails:",file("/tmp/mail.log").filter(x=>/WhatsApp/.test(x)).map(x=>x.replace(/^\S+ /,"")).join(" | ")||"none");
const c1="c".repeat(43);await q("INSERT INTO users (id,email,created_at) VALUES ('ad',?,1)",[process.env.ADMIN_EMAILS]);await q("INSERT INTO sessions (token_hash,user_id,expires_at,created_at) VALUES (?,'ad',?,?)",[hm(process.env.APP_SECRET,c1),Date.now()+9e6,Date.now()]);
for(const u of ["/admin/house-leads","/admin/house-leads?show=bought","/admin/orders"]){const r=await fetch(B+u,{headers:{cookie:"sk_session="+c1},redirect:"manual"}),x=(await r.text()).replace(/<!-- -->/g,"");ok(u+" "+r.status+(u.endsWith("leads")?" "+(x.match(/\d+ sent, \d+ delivered, \d+ read/)||["no line"])[0]:""),r.status==200&&(!u.endsWith("leads")||x.includes("1 sent, 1 delivered, 0 read")));if(u.endsWith("leads"))fs.writeFileSync("/tmp/admin.html",x)}
console.log(bad?"REPORT COPY FAILED "+bad:"REPORT COPY ALL OK");await db.end();process.exit(bad?1:0)})().catch(e=>{console.log("STOPPED",e.stack.slice(0,500));process.exit(1)});
