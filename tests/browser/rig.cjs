const { chromium } = require('playwright'); const fs=require('fs'); const {createHmac}=require('crypto');
const R=process.env.SITE||require('path').resolve(__dirname,'../..'); let n=0;
const load=f=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(R+'/'+f,'utf8')+'\n//'+(++n)).toString('base64'));
function kv(){const map=new Map(),w=[];return{map,w,get:async(k,t)=>{const v=map.has(k)?map.get(k):null;return t==='json'&&v?JSON.parse(v):v},put:async(k,v)=>{w.push(k);map.set(k,String(v))},delete:async k=>{map.delete(k)},list:async({prefix})=>({keys:[...map.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})}}
exports.rig=async(opt={})=>{
 const ai=(await load('ai-worker.js')).default,srv=(await load('leaderboard-worker.js')).default,pay=(await load('pay-worker.js')).default;
 const DB=kv(),RL=kv(),OWNER='owner phrase here',TOK='token-secret-token-secret',GRANT='grant-secret-grant';
 const senv={DB,PEPPER:'p',AI_TOKEN_SECRET:TOK,GRANT_SECRET:GRANT,OWNER_PASS:OWNER,CERT_SECRET:'c',MAIL_KEY:'k',MAIL_FROM:'a@b.c',...(opt.senv||{})},aenv={RL,GEMINI_API_KEY:'k',AI_TOKEN_SECRET:TOK,OWNER_PASS:OWNER},penv={STRIPE_SECRET_KEY:'rk_test_abc',STRIPE_WEBHOOK_SECRET:'whsec',GRANT_URL:'https://novaclip-server.eskondori-pt.workers.dev',GRANT_SECRET:GRANT,PORTAL_LINK:'https://billing.stripe.com/p/login/test_x'};
 const mails=[],google=[],stripe=[];let session=null;const real=globalThis.fetch;
 globalThis.fetch=async(u,i)=>{u=String(u&&u.url||u);if(u.includes('api.resend.com')){mails.push(JSON.parse(i.body));return new Response('{}')}if(u.includes('generativelanguage')){google.push(JSON.parse(i.body));return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{"steps":[]} hello from the model'}]},finishReason:'STOP'}]}))}
  if(u.includes('api.stripe.com')){if(i&&i.method==='POST'){stripe.push(new URLSearchParams(i.body));return new Response(JSON.stringify({id:'cs_test_1',url:'https://checkout.stripe.com/pay/x'}))}return new Response(JSON.stringify(session))}
  if(u.startsWith(penv.GRANT_URL))return srv.fetch(new Request(u,i),senv,{});return real(u,i)};
 const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
 const newCtx=async(o={})=>{const ctx=await b.newContext({viewport:{width:1280,height:850},serviceWorkers:'block',...o});const log=[];
  await ctx.route('**/*',async r=>{const q=r.request(),u=new URL(q.url());
   if(u.hostname==='novaclip.org'){let f=R+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname));if(!fs.existsSync(f)&&fs.existsSync(f+'.html'))f+='.html';if(fs.existsSync(f)&&fs.statSync(f).isFile()){const e=f.split('.').pop();return r.fulfill({path:f,contentType:{html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',json:'application/json'}[e]})}return r.fulfill({status:404,body:'nope'})}
   log.push({m:q.method(),u:q.url(),b:q.postData()});
   const w=u.hostname.startsWith('novaclip-ai')?[ai,aenv]:u.hostname.startsWith('novaclip-server')?[srv,senv]:u.hostname.startsWith('novaclip-pay')?[pay,penv]:null;
   if(!w)return u.hostname==='localhost'&&process.env.LOCAL?r.continue():r.abort();
   const h={...(await q.allHeaders()),'cf-connecting-ip':o.ip||'5.5.5.5'};delete h['content-length'];if(!h.origin)h.origin='https://novaclip.org';
   try{const res=await w[0].fetch(new Request(q.url(),{method:q.method(),headers:h,body:q.postData()||undefined}),w[1],{});const hh=Object.fromEntries(res.headers);return r.fulfill({status:res.status,headers:hh,body:Buffer.from(await res.arrayBuffer())})}catch(e){console.log('rig',e.message);return r.abort()}});
  ctx.log=log;return ctx};
 const hook=(type,object)=>{const raw=JSON.stringify({id:'evt_'+(++n),type,created:Math.floor(Date.now()/1000),data:{object}}),t=Math.floor(Date.now()/1000);return pay.fetch(new Request('https://p/webhook',{method:'POST',body:raw,headers:{'stripe-signature':'t='+t+',v1='+createHmac('sha256','whsec').update(t+'.'+raw).digest('hex')}}),penv,{})};
 return{mails,b,newCtx,DB,RL,google,stripe,hook,setSession:s=>session=s,OWNER,senv,srv,aenv}};
