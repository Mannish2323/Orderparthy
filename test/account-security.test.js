import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import test from 'node:test';
import {createWorkspaceHandler} from '../lib/workspace-api.js';

const origin='https://orderparthy.vercel.app', email='test@example.invalid', id=randomUUID(), first=randomUUID(), second=randomUUID();
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const factor=(id,status='verified')=>({id,status,factor_type:'totp',secret:'not-returned'});
const user=(...factors)=>({id,email_confirmed_at:'confirmed',factors});
const jwt=(method='recovery',age=1)=>'header.'+Buffer.from(JSON.stringify({
 sub:id,amr:[{method,timestamp:Math.floor(Date.now()/1000)-age}]
})).toString('base64url')+'.signature';
const tokens={access_token:'new.session',refresh_token:'private',expires_in:3600};
const recovery='__Host-op_recovery='+jwt();
const code='123456',password='synthetic-check-only';
function mock(responses){
 const calls=[];
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,opts)=>{
  calls.push({url,method:opts.method,token:opts.headers.Authorization,data:opts.body&&JSON.parse(opts.body)});
  const [status,body]=responses.shift();
  return status===204?new Response(null,{status}):Response.json(body,{status});
 }});
 return {calls,send:async(action,payload={},cookie='__Host-op_access=ordinary')=>{
  const res=await handler(new Request(origin+'/api/workspace',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',cookie},body:JSON.stringify({action,payload})}));
  return {status:res.status,body:await res.json(),cookies:res.headers.getSetCookie()};
 }};
}

test('email recovery binds S256 to the initiating browser, strips provider fields and ignores caller redirects',async()=>{
 const {calls,send}=mock([[200,{id,secret:'hidden'}],[200,{...tokens,access_token:jwt(),user:user(factor(first),factor(second,'unverified'))}]]);
 const sent=await send('forgot_password',{email,redirect_to:'https://example.invalid/'},'');
 assert.deepEqual(sent.body,{requested:true});
 const cookie=sent.cookies[0].split(';')[0],verifier=cookie.split('=')[1];
 assert.match(sent.cookies[0],/^__Host-op_pkce=.*Secure; HttpOnly; SameSite=Lax/);
 assert.equal(calls[0].url.searchParams.get('redirect_to'),origin+'/');
 assert.deepEqual(calls[0].data,{email,code_challenge_method:'s256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
 const auth_code=randomUUID();
 assert.equal((await send('recovery_exchange',{code:auth_code},'')).status,400);
 assert.equal((await send('recovery_exchange',{code:'invalid'},cookie)).status,400);
 const session=await send('recovery_exchange',{code:auth_code},cookie);
 assert.deepEqual(calls[1].data,{auth_code,code_verifier:verifier});
 assert.deepEqual(session.body,{factors:[{id:first,status:'verified'}]});
 assert.ok(session.cookies.every(c=>!c.includes('private')&&!c.includes('op_access')));
 assert.match(session.cookies[1],/Max-Age=600; Secure; HttpOnly/);
});
test('resend accepts only signup and handles absent accounts, mail restrictions and throttling safely',async()=>{
 const {calls,send}=mock([[404,{error_code:'user_not_found'}],[200,{id}],[403,{error_code:'email_address_not_authorized'}],[429,{}]]);
 assert.equal((await send('resend_confirmation',{email:'bad'})).status,400);
 for(let i=0;i<2;i++)assert.deepEqual((await send('resend_confirmation',{type:'invite',email})).body,{requested:true});
 assert.deepEqual(calls[0].data,{email,type:'signup'});
 assert.equal((await send('forgot_password',{email})).body.error,'email_delivery_restricted');
 assert.equal((await send('forgot_password',{email})).body.error,'rate_limited');
});
test('ordinary sessions and expired recovery proofs cannot update a password',async()=>{
 const {calls,send}=mock([[200,user()],[200,user()],[200,user()]]);
 for(const token of ['',jwt('password'),jwt('recovery',610)]){
  const r=await send('reset_password',{password},token?'__Host-op_recovery='+token:undefined);
  assert.equal(r.body.error,'invalid_recovery_link');
 }
 assert.equal((await send('reset_password',{password:'short'},recovery)).body.error,'weak_password');
 assert.ok(calls.every(c=>c.method==='GET'));
});
test('reset requires an owned, verified factor, changes only password and revokes globally',async()=>{
 const profile=[200,user(factor(first),factor(second,'unverified'))];
 const {calls,send}=mock([profile,profile,[200,{id:randomUUID()}],[200,tokens],[200,user()],[204]]);
 assert.equal((await send('reset_password',{password,code,factor_id:second},recovery)).body.error,'invalid_mfa_code');
 const result=await send('reset_password',{password,code,factor_id:first,role:'founder'},recovery);
 assert.deepEqual(result.body,{changed:true,provider_revoked:true});
 assert.equal(calls[4].method,'PUT');assert.deepEqual(calls[4].data,{password});
 assert.equal(calls[4].token,'Bearer new.session');
 assert.equal(calls[5].url.searchParams.get('scope'),'global');
 assert.equal(result.cookies.length,4);assert.ok(result.cookies.every(c=>c.includes('Max-Age=0')));
});
test('password success is preserved if global logout cannot be confirmed',async()=>{
 const {send}=mock([[200,user()],[200,user()],[503,{}]]);
 assert.deepEqual((await send('reset_password',{password},recovery)).body,{changed:true,provider_revoked:false});
});
test('restart can only replace an owned pending key',async()=>{
 const {calls,send}=mock([[200,user(factor(first))],[200,user(factor(second,'unverified'))],[204],[200,{id:first,totp:{secret:'ABCDEFGHIJKLMNOP234567'}}]]);
 assert.equal((await send('mfa_restart',{target_id:first})).status,409);
 assert.equal((await send('mfa_restart',{target_id:second})).body.factor_id,first);
 assert.deepEqual(calls.map(c=>c.method),['GET','GET','DELETE','POST']);
 assert.equal(calls[2].url.pathname,'/auth/v1/factors/'+second);
});
test('removal protects last authenticator, forbids self-proof, rotates on proof from backup',async()=>{
 const profile=[200,user(factor(first),factor(second))];
 const {calls,send}=mock([[200,user(factor(first))],profile,profile,[200,{id:randomUUID()}],[200,tokens],[204]]);
 const payload={target_id:first,code,factor_id:second};
 assert.equal((await send('mfa_remove',payload)).status,409);
 assert.equal((await send('mfa_remove',{...payload,factor_id:first})).status,409);
 const done=await send('mfa_remove',payload);
 assert.deepEqual(done.body,{removed:true});assert.equal(done.cookies.length,2);
 assert.equal(calls.at(-1).token,'Bearer new.session');assert.equal(calls.at(-1).method,'DELETE');
 assert.equal(calls.at(-1).url.pathname,'/auth/v1/factors/'+first);
});
test('challenge errors never cause factor deletion, and exact MFA errors reach the client',async()=>{
 const {calls,send}=mock([[200,user(factor(first),factor(second))],[429,{}],[403,{code:'42501',message:'recent_mfa_required'}],[403,{code:'42501',message:'mfa_required'}],[403,{code:'42501',message:'session_required'}]]);
 assert.equal((await send('mfa_remove',{target_id:first,code,factor_id:second})).status,429);
 assert.equal(calls.length,2);
 assert.equal((await send('admin_decide')).body.error,'recent_mfa_required');
 assert.equal((await send('bootstrap')).body.error,'mfa_required');
 assert.equal((await send('bootstrap')).status,401);
});
