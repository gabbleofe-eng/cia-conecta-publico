import http from 'node:http';
import {initialState,validateState,upgradeState} from './dist/engine.mjs';
import {readFileSync} from 'node:fs';
import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createClient} from '@supabase/supabase-js';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function cookieCodec(secret){
 const key=createHash('sha256').update(secret).digest();
 return {seal(data){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);const b=Buffer.concat([c.update(JSON.stringify(data)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]).toString('base64url')},open(value){try{if(!value||value.length>8000)return null;const b=Buffer.from(value,'base64url'),d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));const x=JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString());return x.until>Date.now()?x:null}catch{return null}}};
}
function page(title,body){return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Cia Conecta</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#fff;color:#243e46;font:16px system-ui,sans-serif;display:grid;grid-template-columns:1fr 1fr}.brand{background:#164b59;color:white;padding:clamp(28px,6vw,90px);display:flex;flex-direction:column;justify-content:center}.logo{font-size:28px;font-weight:800;margin-bottom:50px}.logo b{display:inline-block;background:#730d2c;padding:9px 15px;border-radius:12px;margin-right:10px}h1{font-size:clamp(28px,3vw,42px);line-height:1.2}p{line-height:1.6}.content{padding:40px 24px;display:flex;align-items:center;justify-content:center}.box{width:100%;max-width:420px}h2{font-size:28px;margin:0 0 10px}label{display:grid;gap:8px;margin:20px 0;font-size:14px}input{border:1px solid #b9cdd3;border-radius:9px;padding:14px;font:inherit;width:100%}button{background:#730d2c;color:white;border:0;border-radius:9px;padding:14px 20px;font:inherit;font-weight:650;cursor:pointer;width:100%}a{color:#164b59;text-underline-offset:3px}.error{padding:14px;border:1px solid #d5a4b4;background:#fff0f4;border-radius:8px;color:#730d2c}.muted{color:#60767d;font-size:14px}.help{margin-top:24px}button:disabled{opacity:.6}@media(max-width:700px){body{grid-template-columns:1fr}.brand{padding:25px}.logo{margin:0}.brand h1,.brand p{display:none}.content{padding:32px 20px}}</style></head><body><section class="brand"><div class="logo"><b>c.</b>cia conecta</div><h1>Um ecossistema.<br>Todas as possibilidades.</h1><p>Seus sistemas de gestão, reunidos em um só lugar.</p></section><main class="content"><div class="box">${body}</div></main></body></html>`}
const login=(error='')=>page('Entrar',`<h2>Boas-vindas</h2><p class="muted">Entre com seu e-mail e senha para acessar seus sistemas.</p>${error?`<p class="error" role="alert">${esc(error)}</p>`:''}<form method="post" action="/auth/login"><label>E-mail<input name="email" type="email" autocomplete="username" required maxlength="254"></label><label>Senha<input name="password" type="password" autocomplete="current-password" required maxlength="256"></label><button>Entrar</button></form><p class="help"><a href="/esqueci-senha">Esqueci minha senha</a></p><p class="muted">Acesso exclusivo para pessoas autorizadas pela administração.</p>`);
const recovery=(message='')=>page('Recuperar acesso',`<h2>Recuperar acesso</h2><p class="muted">Informe seu e-mail para receber as orientações de redefinição.</p>${message?`<p role="status" class="error">${esc(message)}</p>`:''}<form method="post" action="/auth/recover"><label>E-mail<input name="email" type="email" autocomplete="username" required maxlength="254"></label><button>Enviar orientações</button></form><p class="help"><a href="/login">Voltar para entrar</a></p>`);
const newPassword=(message='')=>page('Definir senha',`<h2>Defina sua senha</h2>${message?`<p class="error" role="alert">${esc(message)}</p>`:''}<form method="post" action="/auth/password"><label>Nova senha<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>Confirme a nova senha<input name="confirmation" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><p class="muted">Use pelo menos 8 caracteres.</p><button>Salvar senha</button></form>`);
const callback=page('Validando recuperação',`<h2>Validando seu acesso</h2><p id="status" role="status">Aguarde um instante.</p><script>(async()=>{const p=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'','/recuperar');if(p.get('type')!=='recovery'||!p.get('access_token')||!p.get('refresh_token')){document.getElementById('status').textContent='Este link é inválido ou expirou. Solicite outro em Esqueci minha senha.';return}try{const r=await fetch('/auth/recovery-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({access_token:p.get('access_token'),refresh_token:p.get('refresh_token')})});if(r.ok)location.replace('/nova-senha');else document.getElementById('status').textContent='Link inválido ou expirado. Solicite uma nova recuperação.'}catch{document.getElementById('status').textContent='Não foi possível validar. Tente solicitar um novo link.'}})();</script>`);


const adminPassword=(email,message='')=>page('Administrar acesso',`<h2>Redefinir senha</h2><p class="muted">Conta: ${esc(email)}</p>${message?`<p class="error" role="status">${esc(message)}</p>`:''}<form method="post" action="/administracao/keity"><label>Sua senha de administrador<input name="adminPassword" type="password" autocomplete="current-password" required maxlength="256"></label><label>Nova senha da colaboradora<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>Confirme a nova senha<input name="confirmation" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><p class="muted">Use de 8 a 128 caracteres. A alteração não depende de envio de e-mail.</p><button>Redefinir senha</button></form><p><a href="/">Voltar ao ecossistema</a></p>`);

export function createApp(config,{clientFactory,fetchImpl=fetch}={}){
 const {origin,secret,supabaseUrl,supabaseKey}=config;
 if(!secret||secret.length<32||!origin||!supabaseUrl||!supabaseKey)throw Error('Configuração de autenticação incompleta.');
 const secure=new URL(origin).protocol==='https:',codec=cookieCodec(secret),allowed=new Set(config.allowedEmails.map(x=>x.toLowerCase().trim()));
 if(!allowed.size)throw Error('Lista de acesso vazia.');
 const client=clientFactory||((accessToken)=>createClient(supabaseUrl,supabaseKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'},global:{...(accessToken?{headers:{Authorization:"Bearer "+accessToken}}:{}),fetch:(url,opts)=>fetchImpl(url,{...opts,signal:AbortSignal.timeout(15000)})}}));
 const portal=readFileSync(new URL('./views/portal.html',import.meta.url),'utf8'),price=readFileSync(new URL('./views/precos.html',import.meta.url),'utf8');
 const schedule=readFileSync(new URL('./views/escalas.html',import.meta.url),'utf8');
 const buckets=new Map();
 const limit=key=>{const now=Date.now();for(const [k,v] of buckets)if(v.until<now)buckets.delete(k);const b=buckets.get(key)||{count:0,until:now+15*60*1000};b.count++;buckets.set(key,b);return b.count<=10&&buckets.size<10000};
 const cookies=req=>Object.fromEntries((req.headers.cookie||'').split(';').map(x=>{const i=x.indexOf('=');return i<0?['','']:[x.slice(0,i).trim(),x.slice(i+1)]}));
 const cookie=(name,value,age)=>`${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure?'; Secure':''}`;
 const addCookie=(res,c)=>res.setHeader('Set-Cookie',[...(res.getHeader('Set-Cookie')||[]),c]);
 const setSession=(res,s,name='cia_session',ttl=8*3600)=>addCookie(res,cookie(name,codec.seal({access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at,until:Date.now()+ttl*1000}),ttl));
 const clear=(res,name='cia_session')=>addCookie(res,cookie(name,'',0));
 const send=(res,status,html)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8'});res.end(html)};
 const redirect=(res,to)=>{res.writeHead(303,{Location:to});res.end()};
 async function body(req,maxBytes=16384){let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>maxBytes)throw Error('body_limit')}return req.headers['content-type']?.startsWith('application/json')?JSON.parse(raw):Object.fromEntries(new URLSearchParams(raw))}
 async function user(req,res,name='cia_session'){
  let s=codec.open(cookies(req)[name]);if(!s)return null;const c=client();
  if(s.expires_at*1000<Date.now()+30000){const {data,error}=await c.auth.refreshSession({refresh_token:s.refresh_token});if(error||!data.session){clear(res,name);return null}s={...s,...data.session};setSession(res,s,name,name==='cia_recovery'?600:8*3600)}
  const {data,error}=await c.auth.getUser(s.access_token);const u=data?.user;
  if(error||!u?.email_confirmed_at||!allowed.has(u.email?.toLowerCase())){clear(res,name);return null}return {u,s,c};
 }
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
  try{
   const path=new URL(req.url,origin).pathname;
   if(['POST','PUT','PATCH','DELETE'].includes(req.method)&&req.headers.origin!==origin)return send(res,403,page('Solicitação recusada','<h2>Solicitação recusada</h2><p>Abra este site diretamente para continuar.</p>'));
   if(req.method==='GET'&&path==='/healthz'){res.writeHead(200,{'Content-Type':'application/json'});return res.end('{"status":"ok"}')}
   if(req.method==='GET'&&path==='/login')return send(res,200,login());
   if(req.method==='GET'&&path==='/esqueci-senha')return send(res,200,recovery());
   if(req.method==='GET'&&path==='/recuperar')return send(res,200,callback);
   if(req.method==='POST'&&path==='/auth/login'){
    const b=await body(req),email=String(b.email||'').trim().toLowerCase();
    if(!limit('login:'+email))return send(res,429,login('Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.'));
    if(!allowed.has(email)||typeof b.password!=='string'||b.password.length>256)return send(res,401,login('E-mail ou senha inválidos, ou acesso não autorizado.'));
    const {data,error}=await client().auth.signInWithPassword({email,password:b.password});
    if(error||!data.session||!data.user?.email_confirmed_at||!allowed.has(data.user.email?.toLowerCase()))return send(res,401,login('E-mail ou senha inválidos, ou acesso não autorizado.'));
    setSession(res,data.session);clear(res,'cia_recovery');return redirect(res,'/');
   }
   if(req.method==='POST'&&path==='/auth/recover'){
    const b=await body(req),email=String(b.email||'').trim().toLowerCase();
    if(!limit('recover:'+email))return send(res,429,recovery('Aguarde 15 minutos antes de solicitar novamente.'));
    if(allowed.has(email)){
     const {error}=await client().auth.resetPasswordForEmail(email,{redirectTo:origin+'/recuperar'});
     if(error)return send(res,503,recovery('O envio de e-mail está indisponível. Solicite auxílio à administração.'));
    }
    return send(res,200,recovery('Se o e-mail estiver autorizado, você receberá as orientações. Verifique também a pasta de spam.'));
   }
   if(req.method==='POST'&&path==='/auth/recovery-session'){
    const b=await body(req);if(typeof b.access_token!=='string'||typeof b.refresh_token!=='string')return send(res,400,'Link inválido.');
    const {data,error}=await client().auth.getUser(b.access_token);if(error||!data.user?.email_confirmed_at||!allowed.has(data.user.email?.toLowerCase()))return send(res,401,'Link inválido.');
    // O token é sempre verificado pelo provedor antes de aceitar a recuperação.
    setSession(res,{access_token:b.access_token,refresh_token:b.refresh_token,expires_at:Math.floor(Date.now()/1000)+300},'cia_recovery',600);return send(res,200,'OK');
   }
   if(path==='/nova-senha'||path==='/auth/password'){
    const a=await user(req,res,'cia_recovery');if(!a)return redirect(res,'/esqueci-senha');
    if(req.method==='GET'&&path==='/nova-senha')return send(res,200,newPassword());
    if(req.method==='POST'&&path==='/auth/password'){
     const b=await body(req);if(typeof b.password!=='string'||b.password.length<8||b.password.length>128||b.password!==b.confirmation)return send(res,400,newPassword('As senhas devem ser iguais e ter de 8 a 128 caracteres.'));
     const {error:setError}=await a.c.auth.setSession({access_token:a.s.access_token,refresh_token:a.s.refresh_token});
     if(setError)return send(res,401,newPassword('Este link expirou. Solicite outra recuperação.'));
     const {error}=await a.c.auth.updateUser({password:b.password});if(error)return send(res,400,newPassword('Não foi possível salvar. Use uma senha diferente ou solicite outro link.'));
     await a.c.auth.signOut({scope:'local'});clear(res,'cia_recovery');clear(res);return send(res,200,login('Senha atualizada. Entre com sua nova senha.'));
    }
   }
   const a=await user(req,res);if(!a){if(path==='/api/planner'){res.writeHead(401,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Entre no Cia Conecta para acessar as escalas.'}))}return redirect(res,'/login');}

   if(path==='/api/planner'){
    const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
    try{
     const db=client(a.s.access_token);
     if(req.method==='GET'){
      let r=await db.from('cia_planners').select('data,revision').eq('owner_id',a.u.id).maybeSingle();
      if(r.error)throw r.error;
      if(!r.data){
       const inserted=await db.from('cia_planners').insert({owner_id:a.u.id,data:structuredClone(initialState),revision:1}).select('data,revision').single();
       if(inserted.error?.code==='23505')r=await db.from('cia_planners').select('data,revision').eq('owner_id',a.u.id).single();else r=inserted;
       if(r.error||!r.data)throw Error('load');
      }
      const next=upgradeState(r.data.data);
      if(next!==r.data.data){
       const changed=await db.from('cia_planners').update({data:next,revision:r.data.revision+1,updated_at:new Date().toISOString()}).eq('owner_id',a.u.id).eq('revision',r.data.revision).select('data,revision').maybeSingle();
       if(changed.error)throw changed.error;
       if(changed.data)return json(200,{...changed.data,configurationUpdated:true});
       r=await db.from('cia_planners').select('data,revision').eq('owner_id',a.u.id).single();if(r.error)throw r.error;
      }
      return json(200,{...r.data,configurationUpdated:false});
     }
     if(req.method==='PUT'){
      let b;try{b=await body(req,2*1024*1024);validateState(b.data);if(!Number.isSafeInteger(b.revision)||b.revision<1)throw Error('Versão inválida.')}catch{return json(400,{error:'Dados ou versão inválidos. Recarregue antes de salvar.'})}
      const r=await db.from('cia_planners').update({data:b.data,revision:b.revision+1,updated_at:new Date().toISOString()}).eq('owner_id',a.u.id).eq('revision',b.revision).select('revision').maybeSingle();
      if(r.error)throw r.error;if(!r.data)return json(409,{error:'O planejamento mudou em outra aba. Atualize antes de salvar.'});return json(200,r.data);
     }
     return json(405,{error:'Método não permitido.'});
    }catch{return json(503,{error:'Não foi possível acessar as escalas. Tente novamente em instantes.'})}
   }
   if(req.method==='GET'&&path==='/sistemas/escalas')return send(res,200,schedule);
   if(req.method==='GET'&&['/assets/escalas.js','/assets/escalas.css'].includes(path)){
    res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8'});return res.end(readFileSync(new URL('./dist'+path,import.meta.url)));
   }
   if(path==='/administracao/keity'){
    if(!config.adminUserId||a.u.id!==config.adminUserId||!config.resetEmail)return send(res,403,page('Acesso restrito','<h2>Acesso restrito</h2>'));
    if(req.method==='GET')return send(res,200,adminPassword(config.resetEmail));
    if(req.method!=='POST')return send(res,405,'Método não permitido.');
    if(!limit('admin-reset:'+a.u.id))return send(res,429,adminPassword(config.resetEmail,'Aguarde 15 minutos antes de tentar novamente.'));
    const b=await body(req);
    if(typeof b.password!=='string'||b.password.length<8||b.password.length>128||b.password!==b.confirmation)return send(res,400,adminPassword(config.resetEmail,'As novas senhas devem ser iguais e ter de 8 a 128 caracteres.'));
    if(typeof b.adminPassword!=='string'||!b.adminPassword||b.adminPassword.length>256)return send(res,400,adminPassword(config.resetEmail,'Informe sua senha de administrador.'));
    const reauth=await client().auth.signInWithPassword({email:a.u.email,password:b.adminPassword});
    if(reauth.error||reauth.data?.user?.id!==config.adminUserId||!reauth.data?.session)return send(res,401,adminPassword(config.resetEmail,'Não foi possível confirmar sua senha de administrador.'));
    const response=await fetchImpl(supabaseUrl+'/functions/v1/cia-conecta-keity-password',{method:'POST',headers:{apikey:supabaseKey,Authorization:'Bearer '+reauth.data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({email:config.resetEmail,password:b.password}),signal:AbortSignal.timeout(15000)});
    if(!response.ok)return send(res,503,adminPassword(config.resetEmail,'A redefinição não foi confirmada. Nenhuma nova senha será exibida. Solicite auxílio à administração.'));
    const result=await response.json();
    if(result.success!==true)return send(res,503,adminPassword(config.resetEmail,'Não foi possível confirmar a alteração.'));
    return send(res,200,page('Senha atualizada','<h2>Senha atualizada</h2><p>A nova senha da colaboradora foi salva. Entregue-a por um canal de confiança.</p><p><a href="/">Voltar ao ecossistema</a></p>'));
   }
   if(req.method==='POST'&&path==='/auth/logout'){
    try{await a.c.auth.setSession({access_token:a.s.access_token,refresh_token:a.s.refresh_token});await a.c.auth.signOut({scope:'local'})}finally{clear(res);clear(res,'cia_recovery')}return redirect(res,'/login');
   }
   if(req.method==='GET'&&(path==='/'||path==='/sistemas/precos')){
    const view=path==='/'?portal:price;return send(res,200,(path==='/'&&config.adminUserId===a.u.id?view.replace('</header>','<a href="/administracao/keity">Administrar acesso</a></header>'):view).replaceAll('{{EMAIL}}',esc(a.u.email)).replaceAll('{{USER_ID}}',esc(a.u.id)));
   }
   return send(res,404,page('Página não encontrada','<h2>Página não encontrada</h2><p><a href="/">Voltar ao ecossistema</a></p>'));
  }catch(e){if(!res.headersSent)return send(res,503,page('Tente novamente','<h2>Não foi possível concluir</h2><p>Tente novamente em instantes. Nenhuma senha foi alterada nesta solicitação.</p>'));res.end()}
 };
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||3000);
 const app=createApp({origin:process.env.PUBLIC_ORIGIN||process.env.RENDER_EXTERNAL_URL||`http://127.0.0.1:${port}`,secret:process.env.SESSION_SECRET,supabaseUrl:process.env.SUPABASE_URL,supabaseKey:process.env.SUPABASE_PUBLISHABLE_KEY,adminUserId:process.env.ADMIN_USER_ID,resetEmail:process.env.ADMIN_RESET_EMAIL,allowedEmails:(process.env.ALLOWED_EMAILS||'').split(',').filter(Boolean)});
 const server=http.createServer(app);server.listen(port,'0.0.0.0',()=>console.log('Cia Conecta disponível.'));
 process.on('SIGTERM',()=>{server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),25000).unref()});
}
