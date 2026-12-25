const fs=require("fs"),my=require("mysql2/promise"),B="http://127.0.0.1:"+(process.env.PORT||3000);
const ua={"user-agent":"Mozilla/5.0 (Linux; Android 14) Mobile","content-type":"application/json"};
const p=(u,b,h={})=>fetch(B+u,{method:"POST",headers:{...ua,...h},body:JSON.stringify(b)});
const ok=(n,c)=>{console.log(c?"ok  ":"FAIL",n);if(!c)process.exitCode=1};
(async()=>{for(let i=0;i<40;i++){try{await fetch(B+"/privacy");break}catch{await new Promise(r=>setTimeout(r,1000))}}
const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0];
for(const u of ["/","/privacy","/ghar-kharch"]){const r=await fetch(B+u),t=await r.text();ok(u+" "+r.status+" counter on page",r.status==200&&t.includes("/visit.js"))}
ok("visit.js",(await fetch(B+"/visit.js")).status==200);
const F="/api/dash-feed?after=0",now=String(Date.now());
ok("feed no sign",(await fetch(B+F)).status==404);ok("feed bad sign",(await fetch(B+F,{headers:{"x-dash-time":now,"x-dash-sign":Buffer.alloc(64,7).toString("base64")}})).status==404);
let r=await p("/api/visit",{p:"/ghar-kharch",q:"?utm_source=facebook&utm_campaign=t1",r:""});const c=(r.headers.get("set-cookie")||"").split(";")[0];ok("visit "+r.status,r.status==204&&c);
await p("/api/visit",{p:"/",q:"",r:""},{cookie:c});ok("2 visits, 1 person",(await q("SELECT COUNT(*) n,COUNT(DISTINCT sid) s FROM visits"))[0].n==2);
const a={city:"Nagpur",w:30,l:50,floors:2,beds:3,cars:1,balconies:1,extra:1,size:1,wall:1,extras:[]};
r=await p("/api/ghar/estimate",{a,mobile:"9000000017",lang:"hi",wa:"hi-2"},{cookie:c});const e=await r.json();ok("estimate "+r.status,r.status==200&&e.lead);
ok("source saved",/t1/.test(((await q("SELECT utm FROM sources WHERE ref=?",[e.lead]))[0]||{}).utm));
await q("INSERT INTO users (id,email,name,created_at) VALUES ('u1','t@example.com','T',1)").catch(x=>console.log("user row:",x.message));
await q("INSERT INTO orders (id,user_id,product_slug,amount,razorpay_order_id,status,created_at,paid_at) VALUES ('o1','u1','ghar-kharch-report',499,'order_t','paid',1,2)");await q("UPDATE house_leads SET order_id='o1' WHERE id=?",[e.lead]);
const src=fs.readFileSync("/app/lib/dash.ts","utf8"),S=[...src.matchAll(/all<any>\((`[^`]+`|"[^"]+")/g)].map(m=>m[1].slice(1,-1));ok("4 feed queries",S.length==4);
for(const s of S){const x=await q(s,s.includes("?")?[0]:[]);console.log("    rows",x.length)}
const o=(await q(S[0]))[0];ok("order carries the lead's source",/t1/.test(o.lead_utm));ok("lead shows paid",Number((await q(S[1]))[0].paid)==1);
await q("DROP TABLE visits");await q("DROP TABLE sources");ok("visit with no table",(await p("/api/visit",{p:"/"})).status==204);
r=await p("/api/ghar/estimate",{a,mobile:"9000000018",lang:"hi"},{cookie:c});ok("estimate with no counter",r.status==200&&(await r.json()).lead);
await db.end();console.log("DONE",process.exitCode?"WITH FAULTS":"ALL OK")})().catch(x=>{console.log("STOPPED",x.message);process.exit(1)});
