import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createApp,cookieCodec} from './server.mjs';
import {initialState} from './dist/engine.mjs';
const user={id:'11111111-1111-4111-8111-111111111111',email:'tester@example.com',email_confirmed_at:'2026-01-01'};
const session={access_token:'valid-token',refresh_token:'valid-refresh',expires_at:Math.floor(Date.now()/1000)+3600};
async function setup(t,options={}){
 let calls=0;
 const c={auth:{signInWithPassword:async b=>{calls++;return b.password==='correct-test-password'?{data:{session,user},error:null}:{data:{},error:new Error('bad')}},getUser:async token=>token==='valid-token'?{data:{user},error:null}:{data:{},error:new Error('bad')},refreshSession:async()=>({data:{session},error:null}),updateUser:async()=>({error:null}),setSession:async()=>({error:null}),signOut:async()=>({error:null}),resetPasswordForEmail:async()=>({error:null})}};
 const config={origin:'https://portal.example',secret:'test-secret-not-for-production-123456789',supabaseUrl:'https://example.supabase.co',supabaseKey:'test-key',allowedEmails:['tester@example.com'],...options.config};
 const server=http.createServer(createApp(config,{clientFactory:token=>{if(options.onToken)options.onToken(token);return {...c,...(options.db?{from:()=>options.db()}:{} )}},fetchImpl:options.fetchImpl}));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const request=(path,options={})=>fetch('http://127.0.0.1:'+server.address().port+path,{redirect:'manual',...options});
 const login=async()=>{const r=await request('/auth/login',{method:'POST',headers:{origin:config.origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email:user.email,password:'correct-test-password'})});return{r,cookie:r.headers.getSetCookie()[0].split(';')[0]}};
 return{request,login,calls:()=>calls,config};
}
test('anonymous users cannot read portal, price or source files',async t=>{const {request}=await setup(t);for(const path of ['/','/sistemas/precos','/views/precos.html','/../server.mjs']){const r=await request(path);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/login');assert.doesNotMatch(await r.text(),/Calculadora|const defaults/)}assert.equal((await request('/healthz')).status,200)});
test('login rejects cross-origin requests and unapproved emails',async t=>{const s=await setup(t);const post=(origin,email)=>s.request('/auth/login',{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email,password:'correct-test-password'})});assert.equal((await post('https://evil.example',user.email)).status,403);assert.equal((await post(s.config.origin,'unapproved@example.com')).status,401);assert.equal(s.calls(),0)});
test('approved login provides protected routes and secure cookie',async t=>{const s=await setup(t),{r,cookie}=await s.login();assert.equal(r.status,303);assert.match(r.headers.getSetCookie()[0],/HttpOnly/);assert.match(r.headers.getSetCookie()[0],/Secure/);assert.match(r.headers.getSetCookie()[0],/SameSite=Lax/);assert.doesNotMatch(cookie,/valid-token|valid-refresh/);const p=await s.request('/sistemas/precos',{headers:{cookie}});assert.equal(p.status,200);assert.match(await p.text(),/Calculadora de preços/);const h=await s.request('/',{headers:{cookie}});const html=await h.text();assert.match(html,/\/sistemas\/precos/);assert.doesNotMatch(html,/\{\{USER_ID\}\}|\{\{EMAIL\}\}/);assert.equal(h.headers.get('cache-control'),'no-store')});
test('forged and expired cookies are rejected',async t=>{const s=await setup(t);for(const value of ['invalid',cookieCodec(s.config.secret).seal({...session,until:Date.now()-1})])assert.equal((await s.request('/',{headers:{cookie:'cia_session='+value}})).status,303)});
test('logout clears browser credentials',async t=>{const s=await setup(t),{cookie}=await s.login();const r=await s.request('/auth/logout',{method:'POST',headers:{cookie,origin:s.config.origin}});assert.equal(r.status,303);assert.match(r.headers.getSetCookie()[0],/Max-Age=0/)});
test('recovery token must be verified by provider',async t=>{const s=await setup(t);const r=await s.request('/auth/recovery-session',{method:'POST',headers:{origin:s.config.origin,'content-type':'application/json'},body:JSON.stringify({access_token:'forged',refresh_token:'forged'})});assert.equal(r.status,401);assert.equal(r.headers.get('set-cookie'),null)});

test('auth pages preserve same-origin form metadata without leaking cross-site referrers',async t=>{const s=await setup(t);for(const path of ['/login','/esqueci-senha']){const r=await s.request(path);assert.equal(r.headers.get('referrer-policy'),'same-origin')}const r=await s.request('/auth/recover',{method:'POST',headers:{origin:'null','content-type':'application/x-www-form-urlencoded'},body:'email=tester%40example.com'});assert.equal(r.status,403)});

test('password recovery accepts eight characters and rejects seven or mismatched confirmation',async t=>{
 const s=await setup(t),cookie='cia_recovery='+cookieCodec(s.config.secret).seal({...session,until:Date.now()+600000});
 const screen=await s.request('/nova-senha',{headers:{cookie}});
 const html=await screen.text();assert.match(html,/minlength="8"/);assert.match(html,/pelo menos 8 caracteres/);assert.doesNotMatch(html,/minlength="12"/);
 const submit=(password,confirmation=password)=>s.request('/auth/password',{method:'POST',headers:{cookie,origin:s.config.origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password,confirmation})});
 assert.equal((await submit('Abcd12!')).status,400);
 assert.equal((await submit('Abcd123!','Different123!')).status,400);
 const ok=await submit('Abcd123!');assert.equal(ok.status,200);assert.match(await ok.text(),/Senha atualizada/);
});

test('administrative password reset denies ordinary and anonymous users',async t=>{
 const s=await setup(t),{cookie}=await s.login();
 assert.equal((await s.request('/administracao/keity')).status,303);
 assert.equal((await s.request('/administracao/keity',{headers:{cookie}})).status,403);
});
test('owner reset requires own password, matching target password and provider confirmation',async t=>{
 const sent=[];
 const s=await setup(t,{config:{adminUserId:user.id,resetEmail:'colleague@example.com'},fetchImpl:async(url,opts)=>{sent.push({url,opts});return Response.json({success:true})}});
 const {cookie}=await s.login();
 const get=await s.request('/administracao/keity',{headers:{cookie}});
 assert.equal(get.status,200);assert.match(await get.text(),/colleague@example.com/);
 const post=(fields,origin=s.config.origin)=>s.request('/administracao/keity',{method:'POST',headers:{cookie,origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields)});
 assert.equal((await post({password:'Abcd123!',confirmation:'Abcd123!',adminPassword:'correct-test-password'},'https://evil.example')).status,403);
 assert.equal((await post({password:'short',confirmation:'short',adminPassword:'correct-test-password'})).status,400);
 assert.equal((await post({password:'Abcd123!',confirmation:'Different123!',adminPassword:'correct-test-password'})).status,400);
 assert.equal((await post({password:'Abcd123!',confirmation:'Abcd123!',adminPassword:'wrong'})).status,401);
 assert.equal(sent.length,0);
 const result=await post({password:'Abcd123!',confirmation:'Abcd123!',adminPassword:'correct-test-password'});
 assert.equal(result.status,200);const html=await result.text();assert.match(html,/Senha atualizada/);assert.doesNotMatch(html,/Abcd123!/);
 assert.equal(sent.length,1);assert.equal(JSON.parse(sent[0].opts.body).email,'colleague@example.com');assert.equal(JSON.parse(sent[0].opts.body).password,'Abcd123!');
});

test('same portal session opens protected schedule and its assets without another login',async t=>{
 const s=await setup(t),{cookie}=await s.login();
 for(const path of ['/sistemas/escalas','/assets/escalas.js','/assets/escalas.css']){
  const anonymous=await s.request(path);assert.equal(anonymous.status,303);assert.equal(anonymous.headers.get('location'),'/login');
  const allowed=await s.request(path,{headers:{cookie}});assert.equal(allowed.status,200);assert.equal(allowed.headers.get('cache-control'),'no-store');
 }
 const portal=await s.request('/',{headers:{cookie}});assert.match(await portal.text(),/\/sistemas\/escalas/);
 const anonApi=await s.request('/api/planner');assert.equal(anonApi.status,401);assert.match(anonApi.headers.get('content-type'),/json/);
 const cross=await s.request('/api/planner',{method:'PUT',headers:{cookie,origin:'https://evil.example'},body:'{}'});assert.equal(cross.status,403);
});
test('planner uses verified user token, saves revisions and rejects stale or invalid changes',async t=>{
 let saved={data:structuredClone(initialState),revision:1};const owners=[],tokens=[];
 function db(){let update=null;const filters={};const q={select(){return q},eq(k,v){filters[k]=v;if(k==='owner_id')owners.push(v);return q},update(v){update=v;return q},async maybeSingle(){if(update){if(filters.revision!==saved.revision)return {data:null,error:null};saved={data:update.data,revision:update.revision}}return {data:structuredClone(saved),error:null}}};return q}
 const s=await setup(t,{db,onToken:v=>{if(v)tokens.push(v)}}),{cookie}=await s.login();
 const loaded=await s.request('/api/planner',{headers:{cookie}});assert.equal(loaded.status,200);assert.equal((await loaded.json()).revision,1);
 const put=(data,revision)=>s.request('/api/planner',{method:'PUT',headers:{cookie,origin:s.config.origin,'content-type':'application/json'},body:JSON.stringify({data,revision})});
 assert.equal((await put({},1)).status,400);
 const changed=structuredClone(initialState);changed.employees[0].name='Updated tester';
 const result=await put(changed,1);assert.equal(result.status,200);assert.equal((await result.json()).revision,2);
 assert.equal((await put(changed,1)).status,409);
 const reloaded=await s.request('/api/planner',{headers:{cookie}});assert.equal((await reloaded.json()).data.employees[0].name,'Updated tester');
 assert.ok(owners.every(id=>id===user.id));assert.ok(tokens.length>=3);assert.ok(tokens.every(v=>v==='valid-token'));
});
