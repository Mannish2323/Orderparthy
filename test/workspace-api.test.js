import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceHandler} from '../lib/workspace-api.js';
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_testing'};
const origin='https://orderparthy.vercel.app';
const req=(action,payload={},options={})=>new Request(origin+'/api/workspace',{method:'POST',headers:{origin,'Content-Type':'application/json',...options},body:JSON.stringify({action,payload})});
const stub=(status,data)=>new Response(JSON.stringify(data),{status});
test('requires same-origin JSON and rejects GET',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:()=>{throw Error('must not fetch');}});
 assert.equal((await handler(req('login',{}, {origin:'https://evil.invalid'}))).status,403);
 assert.equal((await handler(new Request(origin+'/api/workspace'))).status,405);
 assert.equal((await handler(req('login',{}, {'Content-Type':'text/plain'}))).status,415);
});
test('business actions require an access cookie',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:()=>{throw Error('must not fetch');}});
 assert.equal((await handler(req('orders'))).status,401);
});
test('login uses only configured auth endpoint and never returns tokens to JS',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  assert.equal(url.href,'https://example.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(init.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(JSON.parse(init.body).email,'owner@example.invalid');
  return stub(200,{access_token:'access.test',refresh_token:'refresh.test',expires_in:3600,user:{email:'owner@example.invalid'}});
 }});
 const res=await handler(req('login',{email:'owner@example.invalid',password:'a-long-password'}));
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{authenticated:true});
 const set=res.headers.getSetCookie();assert.equal(set.length,2);
 assert.ok(set.every(x=>x.includes('HttpOnly')&&x.includes('Secure')&&x.includes('SameSite=Lax')));
});
test('invalid login credentials get an actionable error without returning provider details',async()=>{
 for(const field of ['error_code','code']){
  const handler=createWorkspaceHandler({env,fetchImpl:async()=>stub(400,{[field]:'invalid_credentials',message:'private provider details'})});
  const res=await handler(req('login',{email:'owner@example.invalid',password:'typed-password'}));
  assert.equal(res.status,401);
  assert.deepEqual(await res.json(),{error:'invalid_credentials'});
 }
});
test('signup pending confirmation does not expose provider user or fake a session',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:async()=>stub(200,{id:'user',email:'owner@example.invalid'})});
 const res=await handler(req('signup',{email:'owner@example.invalid',password:'a-long-password'}));
 assert.deepEqual(await res.json(),{authenticated:false,confirmation_required:true});
 assert.equal(res.headers.getSetCookie().length,0);
});
test('business command sends authenticated JWT and only the named RPC',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  assert.equal(url.pathname,'/rest/v1/rpc/orderparthy_owner_command');
  assert.equal(init.headers.Authorization,'Bearer access.test');
  assert.deepEqual(JSON.parse(init.body),{a:'orders',p:{q:'x'}});
  return stub(200,{rows:[]});
 }});
 const res=await handler(req('orders',{q:'x'},{cookie:'__Host-op_access=access.test'}));
 assert.deepEqual(await res.json(),{data:{rows:[]}});
});
test('unknown actions never reach upstream',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:()=>{throw Error('must not fetch');}});
 assert.equal((await handler(req('admin',{},{cookie:'__Host-op_access=access.test'}))).status,400);
});
test('expired auth and conflicts map to safe errors',async()=>{
 const a=createWorkspaceHandler({env,fetchImpl:async()=>stub(401,{message:'private details',code:'PGRST301'})});
 const b=createWorkspaceHandler({env,fetchImpl:async()=>stub(400,{message:'insufficient_stock',code:'22023'})});
 const request=()=>req('order_create',{}, {cookie:'__Host-op_access=access.test'});
 assert.deepEqual(await(await a(request())).json(),{error:'session_required'});
 assert.deepEqual(await(await b(request())).json(),{error:'insufficient_stock'});
});
test('refresh rotates both cookies and signout clears them',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:async(url)=>url.pathname.endsWith('logout')?new Response(null,{status:204}):stub(200,{access_token:'new.access',refresh_token:'new.refresh',expires_in:3600})});
 const r=await handler(req('refresh',{},{cookie:'__Host-op_refresh=old.refresh'}));
 assert.ok(r.headers.getSetCookie().some(x=>x.startsWith('__Host-op_refresh=new.refresh')));
 const l=await handler(req('logout',{},{cookie:'__Host-op_access=access.test'}));
 assert.equal((await l.json()).provider_revoked,true);
 assert.ok(l.headers.getSetCookie().every(x=>x.includes('Max-Age=0')));
});
test('invalid configuration and upstream exception cannot disclose provider data',async()=>{
 const a=createWorkspaceHandler({env:{},fetchImpl:()=>{throw Error('private');}});
 assert.deepEqual(await(await a(req('bootstrap'))).json(),{error:'not_configured'});
 const b=createWorkspaceHandler({env,fetchImpl:()=>{throw Error('private');}});
 assert.deepEqual(await(await b(req('bootstrap',{},{cookie:'__Host-op_access=access.test'}))).json(),{error:'network_unavailable'});
});

test('catalogue uses the same authenticated RPC and safe publication errors',async()=>{
 const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
  assert.equal(url.pathname,'/rest/v1/rpc/orderparthy_owner_command');
  assert.equal(init.headers.Authorization,'Bearer access.test');
  assert.deepEqual(JSON.parse(init.body),{a:'catalogue_publish',p:{id:'group',expected_version:2,confirmed:true}});
  return stub(400,{message:'catalogue_variant_incomplete',code:'22023'});
 }});
 const response=await handler(req('catalogue_publish',{id:'group',expected_version:2,confirmed:true},{cookie:'__Host-op_access=access.test'}));
 assert.equal(response.status,409);assert.deepEqual(await response.json(),{error:'catalogue_variant_incomplete'});
});

test('quantity reads, expiry and adjustments require the owner session and preserve retry fields',async()=>{
 const commands=[
  ['quantity_history',{product_id:'sku-id',offset:50}],
  ['inventory_expire',{}],
  ['inventory_adjust',{id:'retry-id',product_id:'sku-id',version:7,delta:-2,reason:'Damaged stock inspected'}],
 ];
 for(const [action,payload] of commands){
  let calls=0;
  const handler=createWorkspaceHandler({env,fetchImpl:async(url,init)=>{
   calls++;
   assert.equal(url.pathname,'/rest/v1/rpc/orderparthy_owner_command');
   assert.equal(init.headers.Authorization,'Bearer access.test');
   assert.deepEqual(JSON.parse(init.body),{a:action,p:payload});
   return stub(200,{ok:true});
  }});
  assert.equal((await handler(req(action,payload))).status,401);
  assert.equal(calls,0);
  assert.equal((await handler(req(action,payload,{cookie:'__Host-op_access=access.test'}))).status,200);
  assert.equal(calls,1);
 }
});

test('quantity and payment conflicts expose only the approved error code',async()=>{
 for(const message of ['quantity_out_of_range','automation_limit_reached','stock_below_allocated','full_payment_required','reservation_expired','stock_adjustment_conflict']){
  const handler=createWorkspaceHandler({env,fetchImpl:async()=>stub(400,{code:'22023',message,details:'private customer and SQL details',hint:'private provider hint'})});
  const response=await handler(req('order_create',{}, {cookie:'__Host-op_access=access.test'}));
  assert.equal(response.status,409);
  assert.deepEqual(await response.json(),{error:message});
 }
 const handler=createWorkspaceHandler({env,fetchImpl:async()=>stub(400,{code:'23514',message:'secret constraint details',details:'private row'})});
 const response=await handler(req('inventory_adjust',{}, {cookie:'__Host-op_access=access.test'}));
 assert.equal(response.status,400);
 assert.deepEqual(await response.json(),{error:'invalid_business_data'});
});
