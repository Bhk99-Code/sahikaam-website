// Read only: paid orders with sum and time, and whether the saved report is there. No names, numbers or links.
const m=require("mysql2/promise"),e=process.env;(async()=>{const d=await m.createConnection(e.DATABASE_URL),q=async(s,a)=>(await d.query(s,a))[0];
for(const o of await q("SELECT o.id,o.created_at,o.product_slug,o.amount,l.lang,LENGTH(l.report_html) len FROM orders o LEFT JOIN house_leads l ON l.order_id=o.id WHERE o.status='paid' ORDER BY o.created_at"))
console.log(new Date(Number(o.created_at)+198e5).toISOString().slice(5,16),o.product_slug,o.amount,"report saved:",o.len||0,"| purchases",(await q("SELECT COUNT(*) c FROM purchases WHERE order_id=?",[o.id]))[0].c);await d.end()})().catch(x=>console.log("ERR",String(x.message).slice(0,160)));
