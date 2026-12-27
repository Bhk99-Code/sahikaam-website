// Live site: each way to pay for a pass makes a payment of the right amount. Made-up buyer, nothing is paid; the subscription and link are ended and the rows taken out (clean.js takes the rest).
const my=require("mysql2/promise"),B="https://sahikaam.com",M="9000000017",E="jaanch@example.com";let bad=0;const ok=(t,c)=>{console.log(c?"ok  ":"FAIL",t);if(!c)bad++};
const auth="Basic "+Buffer.from(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID+":"+process.env.RAZORPAY_KEY_SECRET).toString("base64");
const rz=async(m,at,b)=>{const r=await fetch("https://api.razorpay.com/v1"+at,{method:m,headers:{Authorization:auth,...(b?{"Content-Type":"application/json"}:{})},body:b&&JSON.stringify(b)});return {http:r.status,...(await r.json().catch(()=>({})))}};
const buy=async(plan,shown,more={})=>{const r=await fetch(B+"/api/pass/order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({plan,name:"Jaanch",mobile:M,email:E,shown,lang:"en",...more})});return {http:r.status,...(await r.json().catch(()=>({})))}};
(async()=>{const db=await my.createConnection(process.env.DATABASE_URL),q=async(s,a)=>(await db.query(s,a))[0];
const n=async()=>(await q("SELECT COUNT(*) c FROM purchases"))[0].c,before=await n();
let r=await buy("year",2999);ok("old price is refused "+r.http+" "+r.amount,r.http==409&&r.amount==1999);
r=await buy("year",1999);let o=await rz("GET","/orders/"+r.order_id);ok("year window "+o.amount/100+" "+o.status,o.amount==199900&&o.status=="created");
r=await buy("year",1999,{page:true});ok("year page "+r.http,/^https:\/\/rzp\.io\//.test(r.url||""));
r=await buy("month",499);const sub=r.subscription_id;let s=await rz("GET","/subscriptions/"+sub),p=await rz("GET","/plans/"+s.plan_id),a=await rz("GET","/invoices?subscription_id="+sub);
ok("month window "+s.status+", then "+(p.item||{}).amount/100+" from "+new Date(s.start_at*1000).toISOString().slice(0,10)+", first "+((a.items||[])[0]||{}).amount/100,s.status=="created"&&p.item.amount==119900);
r=await buy("month",499,{page:true});ok("month page "+r.http,/^https:\/\/rzp\.io\//.test(r.url||""));
ok("no access without payment",await n()==before);
const u=(await q("SELECT id FROM users WHERE email=?",[E])).map(x=>x.id);
for(const x of await q("SELECT razorpay_order_id k FROM orders WHERE user_id IN (?) AND status='created'",[u.length?u:["-"]])){if(/^sub_/.test(x.k)){const c=await rz("POST","/subscriptions/"+x.k+"/cancel",{cancel_at_cycle_end:false});ok("subscription ended "+c.status,c.status=="cancelled")}if(/^plink_/.test(x.k)){const c=await rz("POST","/payment_links/"+x.k+"/cancel");ok("link ended "+c.status,c.status=="cancelled")}}
const d=await q("DELETE FROM pass_subs WHERE user_id IN (?) AND first_paid_at IS NULL",[u.length?u:["-"]]);console.log("pass rows removed",d.affectedRows);
console.log(bad?"PASS LIVE FAILED "+bad:"PASS LIVE OK");await db.end()})().catch(e=>{console.log("STOPPED",e.message);process.exit(1)});
