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
if(p==="plans"){return Response.json({id:"plan_"+Math.random().toString(36).slice(2,12)})}
if(p==="subscriptions"){const b=JSON.parse(o.body),i="sub_"+Math.random().toString(36).slice(2,12);if(!b.plan_id||!b.addons?.[0]?.item?.amount||!(b.start_at>Date.now()/1000))return Response.json({error:{description:"bad"}},{status:400});fs.writeFileSync("/tmp/sub_"+i,JSON.stringify({...b,id:i,status:"created",short_url:"https://rzp.io/rzp/"+i,ended_at:null}));return Response.json(JSON.parse(fs.readFileSync("/tmp/sub_"+i)))}
if(p.startsWith("subscriptions/")){const f="/tmp/sub_"+id,b=JSON.parse(fs.readFileSync(f));if(p.endsWith("/cancel")){b.status="cancelled";b.ended_at=Math.floor(Date.now()/1000);fs.writeFileSync(f,JSON.stringify(b))}else if(fs.existsSync("/tmp/subpaid_"+id)&&b.status==="created")b.status="authenticated";return Response.json(b)}
if(p.startsWith("invoices")){const i=new URL(u).searchParams.get("subscription_id"),f="/tmp/subpaid_"+i;return Response.json({items:fs.existsSync(f)?[{id:"inv_"+i,status:"paid",amount:JSON.parse(fs.readFileSync("/tmp/sub_"+i)).addons[0].item.amount,currency:"INR",order_id:"order_"+i,payment_id:"pay_"+i,paid_at:Math.floor(Date.now()/1000),billing_end:null,line_items:[{type:"addon"}]}]:[]})}
return Response.json({items:[]})};
