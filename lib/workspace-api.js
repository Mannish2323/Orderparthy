// Server-side owner session and command API. Only the Supabase publishable key is required.
const ACCESS='__Host-op_access', REFRESH='__Host-op_refresh';
const COMMANDS=new Set(['bootstrap','setup','overview','customers','products','orders','customer_save','product_save','order_create','order_detail','order_status','collection_add','catalogue_list','catalogue_detail','catalogue_save','catalogue_publish','catalogue_discard','catalogue_revision','stock_history','media_list','media_reserve','media_retire','media_caption','quantity_history','inventory_adjust','inventory_expire']);
const CONTROL_COMMANDS=new Set(["knowledge_get","knowledge_save","knowledge_publish","automation_get","automation_save","automation_preview"]);
const PLATFORM_COMMANDS=new Set(["admin_overview","admin_businesses","admin_decide"]);
const MFA_COMMANDS=new Set(['mfa_status','mfa_enroll','mfa_verify']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ERRORS=new Set(['confirmed_owner_required','workspace_required','invalid_request','stale_record','request_conflict','confirmation_required','customer_not_found','stale_customer','delivery_contact_required','items_required','duplicate_item','product_unavailable','stale_product','insufficient_stock','order_limit','order_not_found','cancellation_requires_review','invalid_transition','invalid_collection_amount','unknown_action','invalid_catalogue_draft','duplicate_catalogue_field','duplicate_catalogue_variant','catalogue_variant_limit','catalogue_not_found','catalogue_category_required','catalogue_variants_required','catalogue_variant_incomplete','media_conflict','media_not_found','media_group_limit','media_workspace_limit','invalid_quantity_settings','stock_reason_required','stock_below_allocated','invalid_stock_adjustment','stock_adjustment_conflict','selling_unit_locked','automation_limit_below_usage','automation_limit_reached','invalid_order_quantity','quantity_out_of_range','full_payment_required','reservation_expired','platform_access_denied','platform_mfa_required','requirement_not_found','invalid_knowledge','duplicate_knowledge_question','knowledge_incomplete','invalid_automation_settings','automation_event_not_found']);
function json(status,body,cookies=[]){
 const headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 for(const c of cookies)headers.append('Set-Cookie',c);
 return new Response(JSON.stringify(body),{status,headers});
}
export function config(env){
 try{
 const url=new URL(env.SUPABASE_URL);
 if(url.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.SUPABASE_PUBLISHABLE_KEY||''))return null;
 return {url,key:env.SUPABASE_PUBLISHABLE_KEY};
 }catch{return null;}
}
export function cookies(req){
 const map=new Map();
 for(const part of (req.headers.get('cookie')||'').split(';')){
  const i=part.indexOf('=');
  if(i>0){const k=part.slice(0,i).trim(),v=part.slice(i+1).trim();if(!map.has(k)&&/^[A-Za-z0-9_.~-]{1,8192}$/.test(v))map.set(k,v);}
 }
 return map;
}
function cookie(name,value,age){return name+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';}
const cleared=()=>[cookie(ACCESS,'',0),cookie(REFRESH,'',0)];
function sessionCookies(data){
 if(!/^[A-Za-z0-9_.~-]{1,8192}$/.test(data?.access_token||'')||!/^[A-Za-z0-9_.~-]{1,8192}$/.test(data?.refresh_token||''))return null;
 const ttl=Number(data.expires_in);
 return [cookie(ACCESS,data.access_token,Number.isFinite(ttl)?Math.max(1,Math.min(3600,Math.floor(ttl))):3600),cookie(REFRESH,data.refresh_token,604800)];
}
function authError(r,data){
 if(r.status===429)return json(429,{error:'rate_limited'});
 if(r.status>=500)return json(503,{error:'auth_unavailable'});
 if(data?.error_code==='email_not_confirmed'||data?.code==='email_not_confirmed')return json(403,{error:'email_not_confirmed'});
 if(data?.error_code==='email_address_not_authorized'||data?.code==='email_address_not_authorized')return json(403,{error:'email_delivery_restricted'});
 if(data?.error_code==='weak_password'||data?.code==='weak_password')return json(400,{error:'weak_password'});
 if(data?.error_code==='over_email_send_rate_limit'||data?.code==='over_email_send_rate_limit')return json(429,{error:'rate_limited'});
 return json(401,{error:'auth_failed'});
}
export function createWorkspaceHandler({env=process.env,fetchImpl=globalThis.fetch}={}){
 return async function workspace(req){
  if(req.method!=='POST')return new Response(JSON.stringify({error:'method_not_allowed'}),{status:405,headers:{Allow:'POST','Content-Type':'application/json','Cache-Control':'no-store'}});
  // No CORS: cookie-authenticated requests must be same-origin.
  const origin=new URL(req.url).origin;
  if(req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site')return json(403,{error:'origin_not_allowed'});
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return json(415,{error:'json_required'});
  if(Number(req.headers.get('content-length'))>65536)return json(413,{error:'request_too_large'});
  let body;
  try{
   const bytes=await req.arrayBuffer();
   if(bytes.byteLength>65536)return json(413,{error:'request_too_large'});
   body=JSON.parse(new TextDecoder().decode(bytes));
  }catch{return json(400,{error:'invalid_request'});}
  if(!body||Array.isArray(body)||typeof body!=='object'||typeof body.action!=='string')return json(400,{error:'invalid_request'});
  const action=body.action,p=body.payload??{};
  if(!p||Array.isArray(p)||typeof p!=='object')return json(400,{error:'invalid_request'});
  const cfg=config(env);
  if(!cfg)return json(503,{error:'not_configured'});
  const jar=cookies(req),access=jar.get(ACCESS),refresh=jar.get(REFRESH);
  async function upstream(path,data,token,method='POST'){
   const headers={apikey:cfg.key,'Content-Type':'application/json',Accept:'application/json'};
   if(token)headers.Authorization='Bearer '+token;
   const r=await fetchImpl(new URL(path,cfg.url),{method,headers,body:method==='GET'?undefined:JSON.stringify(data),signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
   let result=null;try{result=await r.json();}catch{}
   return {r,result};
  }
  try{
   if(action==='signup'||action==='login'){
    const email=typeof p.email==='string'?p.email.trim().toLowerCase():'';
    const password=typeof p.password==='string'?p.password:'';
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<1||password.length>128||(action==='signup'&&password.length<12))return json(400,{error:'invalid_credentials_input'});
    const redirect=origin+'/';
    const path=action==='signup'?'/auth/v1/signup?redirect_to='+encodeURIComponent(redirect):'/auth/v1/token?grant_type=password';
    const {r,result}=await upstream(path,{email,password});
    if(!r.ok)return authError(r,result);
    const set=sessionCookies(result);
    if(set)return json(200,{authenticated:true},set);
    // A sign-up response can contain an obfuscated user record. Do not expose it.
    if(action==='signup')return json(200,{authenticated:false,confirmation_required:true});
    return json(502,{error:'unexpected_auth_response'});
   }
   if(action==='refresh'){
    if(!refresh)return json(401,{error:'session_required'},cleared());
    const {r,result}=await upstream('/auth/v1/token?grant_type=refresh_token',{refresh_token:refresh});
    if(!r.ok){if(r.status>=500||r.status===429)return authError(r,result);return json(401,{error:'session_required'},cleared());}
    const set=sessionCookies(result);
    return set?json(200,{authenticated:true},set):json(502,{error:'unexpected_auth_response'});
   }
   if(action==='logout'){
    try{
     let token=access;
     if(refresh&&!token){const {r,result}=await upstream('/auth/v1/token?grant_type=refresh_token',{refresh_token:refresh});if(r.ok&&sessionCookies(result))token=result.access_token;}
     if(token){let {r}=await upstream('/auth/v1/logout?scope=local',{},token);if(r.status===401&&refresh&&token===access){const renewed=await upstream('/auth/v1/token?grant_type=refresh_token',{refresh_token:refresh});if(renewed.r.ok&&sessionCookies(renewed.result)){r=(await upstream('/auth/v1/logout?scope=local',{},renewed.result.access_token)).r;}}return json(200,{signed_out:true,provider_revoked:r.ok},cleared());}
    }catch{}
    return json(200,{signed_out:true,provider_revoked:false},cleared());
   }
   if(MFA_COMMANDS.has(action)){
    if(!access)return json(401,{error:'session_required'});
    const user=await upstream('/auth/v1/user',null,access,'GET');
    if(user.r.status===401)return json(401,{error:'session_required'});
    if(!user.r.ok||!UUID.test(user.result?.id||'')||!user.result.email_confirmed_at||user.result.is_anonymous===true)return json(403,{error:'confirmed_owner_required'});
    const factors=Array.isArray(user.result.factors)?user.result.factors.filter(f=>f?.factor_type==='totp'&&UUID.test(f.id||'')&&['verified','unverified'].includes(f.status)).map(f=>({id:f.id,status:f.status})): [];
    if(action==='mfa_status')return json(200,{account_id:user.result.id,factors});
    if(action==='mfa_enroll'){
     if(factors.length)return json(409,{error:'mfa_factor_exists'});
     const {r,result}=await upstream('/auth/v1/factors',{factor_type:'totp',friendly_name:'Orderparthy account',issuer:'Orderparthy'},access);
     if(!r.ok)return r.status===429?json(429,{error:'rate_limited'}):json(503,{error:'mfa_unavailable'});
     if(!UUID.test(result?.id||'')||typeof result?.totp?.secret!=='string'||!/^[A-Z2-7=]{16,128}$/i.test(result.totp.secret))return json(502,{error:'mfa_unavailable'});
     // This is the user's own enrollment secret. Never log, persist or forward it elsewhere.
     return json(200,{factor_id:result.id,manual_key:result.totp.secret});
    }
    if(!UUID.test(p.factor_id||'')||!factors.some(f=>f.id===p.factor_id)||typeof p.code!=='string'||!/^\d{6}$/.test(p.code))return json(400,{error:'invalid_mfa_code'});
    const prefix='/auth/v1/factors/'+p.factor_id;
    const challenged=await upstream(prefix+'/challenge',{},access);
    if(!challenged.r.ok||!UUID.test(challenged.result?.id||''))return json(challenged.r.status===429?429:503,{error:challenged.r.status===429?'rate_limited':'mfa_unavailable'});
    const verified=await upstream(prefix+'/verify',{challenge_id:challenged.result.id,code:p.code},access);
    if(!verified.r.ok)return json(verified.r.status===429?429:400,{error:verified.r.status===429?'rate_limited':'invalid_mfa_code'});
    const set=sessionCookies(verified.result);
    return set?json(200,{verified:true},set):json(502,{error:'mfa_unavailable'});
   }
   const control=CONTROL_COMMANDS.has(action),platform=PLATFORM_COMMANDS.has(action);
   if(!COMMANDS.has(action)&&!control&&!platform)return json(400,{error:'unknown_action'});
   if(!access)return json(401,{error:'session_required'});
   const rpc=platform?'orderparthy_platform_command':control?'orderparthy_control_command':'orderparthy_owner_command';
   const {r,result}=await upstream('/rest/v1/rpc/'+rpc,{a:action,p},access);
   if(r.ok&&result!==null)return json(200,{data:result});
   if(r.status===401||result?.code==='PGRST301'||result?.code==='PGRST303')return json(401,{error:'session_required'});
   if(result?.code==='42501'||r.status===403)return json(403,{error:ERRORS.has(result?.message)?result.message:'access_denied'});
   if(result?.code==='23505')return json(409,{error:'duplicate_record'});
   if(ERRORS.has(result?.message))return json(409,{error:result.message});
   if(result?.code?.startsWith('22')||result?.code?.startsWith('23'))return json(400,{error:'invalid_business_data'});
   return json(503,{error:'workspace_unavailable'});
  }catch{return json(503,{error:'network_unavailable'});}
 };
}
