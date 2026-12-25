// stands in for Razorpay inside the sealed copy, which has no internet. A link counts as paid once /tmp/paid_<id> exists.
const fs=require("fs"),real=globalThis.fetch;
globalThis.fetch=async(u,o)=>{u=String(u?.url??u);
if(u.startsWith("https://api.resend.com")){const b=JSON.parse(o.body);fs.appendFileSync("/tmp/mail.log",JSON.stringify([].concat(b.to))+" "+b.subject+"\n");return Response.json({})}
if(u.startsWith("http://pdf/"))return new Response("%PDF-1.4 made");
if(u.startsWith("https://graph.facebook.com/")){const m=fs.existsSync("/tmp/wa_mode")?fs.readFileSync("/tmp/wa_mode","utf8"):"ok";if(m==="down")throw new TypeError("fetch failed");if(m==="wrong")throw 5;
if(u.endsWith("/media"))return Response.json({id:"media1"});if(!u.endsWith("/messages"))return Response.json({display_phone_number:"+91 11111 11111"});
if(m==="refuse")return Response.json({error:{code:132001}},{status:404});const b=JSON.parse(o.body);fs.appendFileSync("/tmp/wa.log",JSON.stringify({to:b.to,type:b.type,t:b.template?.name,mark:b.biz_opaque_callback_data,b:JSON.stringify(b.template?.components||"")})+"\n");return Response.json({messages:[{id:"wamid."+Math.random()}]})}
if(!u.startsWith("https://api.razorpay.com/"))return real(u,o);const p=u.split("/v1/")[1],id=p.split("/")[1],F="/tmp/link_"+id;
if(p==="orders"){return Response.json({id:"order_"+Math.random().toString(36).slice(2,12),amount:JSON.parse(o.body).amount})}
if(p==="payment_links"){const b=JSON.parse(o.body),i="plink_"+Math.random().toString(36).slice(2,12);fs.writeFileSync("/tmp/link_"+i,JSON.stringify(b));return Response.json({id:i,short_url:"https://rzp.io/rzp/"+i,status:"created"})}
if(p.startsWith("payment_links/")){const b=JSON.parse(fs.readFileSync(F)),paid=fs.existsSync("/tmp/paid_"+id);return Response.json({id,status:paid?"paid":"created",currency:"INR",short_url:"https://rzp.io/rzp/"+id,payments:paid?[{payment_id:"pay_"+id,status:"captured",amount:b.amount}]:null})}
return Response.json({items:[]})};
