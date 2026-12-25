// stands in for Razorpay inside the sealed copy, which has no internet. A link counts as paid once /tmp/paid_<id> exists.
const fs=require("fs"),real=globalThis.fetch;
globalThis.fetch=async(u,o)=>{u=String(u?.url??u);if(!u.startsWith("https://api.razorpay.com/"))return real(u,o);const p=u.split("/v1/")[1],id=p.split("/")[1],F="/tmp/link_"+id;
if(p==="orders"){return Response.json({id:"order_"+Math.random().toString(36).slice(2,12),amount:JSON.parse(o.body).amount})}
if(p==="payment_links"){const b=JSON.parse(o.body),i="plink_"+Math.random().toString(36).slice(2,12);fs.writeFileSync("/tmp/link_"+i,JSON.stringify(b));return Response.json({id:i,short_url:"https://rzp.io/rzp/"+i,status:"created"})}
if(p.startsWith("payment_links/")){const b=JSON.parse(fs.readFileSync(F)),paid=fs.existsSync("/tmp/paid_"+id);return Response.json({id,status:paid?"paid":"created",currency:"INR",short_url:"https://rzp.io/rzp/"+id,payments:paid?[{payment_id:"pay_"+id,status:"captured",amount:b.amount}]:null})}
return Response.json({items:[]})};
