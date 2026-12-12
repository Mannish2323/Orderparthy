import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceHandler} from '../lib/workspace-api.js';
import {PHASES} from '../public/phase-register.js';
const origin='https://orderparthy.vercel.app';
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const id='11111111-1111-4111-8111-111111111111',factor='22222222-2222-4222-8222-222222222222',challenge='33333333-3333-4333-8333-333333333333';
const response=(status,data)=>Response.json(data,{status});
const req=(action,payload={},cookie=true)=>new Request(origin+'/api/workspace',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:'__Host-op_access=access.test'}:{})},body:JSON.stringify({action,payload})});
test('platform and control commands route only to dedicated RPCs with user access token',async()=>{
 const calls=[];
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  assert.equal(init.headers.Authorization,'Bearer access.test');calls.push(url.pathname);
  const body=JSON.parse(init.body);
  if(body.a==='admin_overview')return response(403,{code:'42501',message:'platform_mfa_required'});
  return response(200,{execution_enabled:false});
 }});
 assert.equal((await handler(req('admin_overview',{},false))).status,401);
 assert.equal((await handler(req('admin_overview'))).status,403);
 assert.equal((await(await handler(req('automation_get'))).json()).data.execution_enabled,false);
 assert.deepEqual(calls,['/rest/v1/rpc/orderparthy_platform_command','/rest/v1/rpc/orderparthy_control_command']);
 assert.equal((await handler(req('admin_grant_role',{user_id:id}))).status,400);
});
test('MFA status returns only own factor ids/status, not upstream secrets',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  assert.equal(url.pathname,'/auth/v1/user');assert.equal(init.method,'GET');
  return response(200,{id,email_confirmed_at:'2026-12-12T00:00:00Z',factors:[{id:factor,factor_type:'totp',status:'verified',secret:'never-return'}],private:'hidden'});
 }});
 assert.deepEqual(await(await handler(req('mfa_status'))).json(),{account_id:id,factors:[{id:factor,status:'verified'}]});
});
test('own authenticator enrollment returns manual key only, no token or arbitrary provider data',async()=>{
 const calls=[];
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  calls.push(url.pathname);
  if(url.pathname.endsWith('/user'))return response(200,{id,email_confirmed_at:'confirmed',factors:[]});
  assert.equal(JSON.parse(init.body).factor_type,'totp');return response(200,{id:factor,totp:{secret:'ABCDEFGHIJKLMNOP234567',qr_code:'ignored'},token:'ignored'});
 }});
 const r=await handler(req('mfa_enroll'));assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{factor_id:factor,manual_key:'ABCDEFGHIJKLMNOP234567'});
 assert.deepEqual(calls,['/auth/v1/user','/auth/v1/factors']);
 assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('MFA verify challenges only owned factor, rotates HttpOnly session without exposing JWT',async()=>{
 const calls=[];
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  calls.push(url.pathname);
  if(url.pathname.endsWith('/user'))return response(200,{id,email_confirmed_at:'confirmed',factors:[{id:factor,factor_type:'totp',status:'verified'}]});
  if(url.pathname.endsWith('/challenge'))return response(200,{id:challenge});
  assert.deepEqual(JSON.parse(init.body),{challenge_id:challenge,code:'123456'});
  return response(200,{access_token:'mfa.access',refresh_token:'mfa.refresh',expires_in:3600});
 }});
 assert.equal((await handler(req('mfa_verify',{factor_id:id,code:'123456'}))).status,400);
 const r=await handler(req('mfa_verify',{factor_id:factor,code:'123456'}));assert.deepEqual(await r.json(),{verified:true});
 assert.ok(r.headers.getSetCookie().every(x=>x.includes('HttpOnly')&&x.includes('Secure')));
 assert.equal(calls.filter(x=>x.endsWith('/challenge')).length,1);
});
test('phase register has unique ids, real exit gates and no claim of completed automation',()=>{
 assert.equal(PHASES.length,17);assert.equal(new Set(PHASES.map(x=>x.id)).size,17);assert.ok(PHASES.every(x=>x.exit.length>10));
 assert.equal(PHASES.find(x=>x.id==='P07').status,'started');
});
