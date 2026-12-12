import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogueAiHandler,MODEL} from '../lib/catalogue-ai-api.js';
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VERCEL_ENV:'production',ORDERPARTHY_CATALOGUE_AI_ENABLED:'true',ORDERPARTHY_CATALOGUE_AI_MODEL:MODEL,VERCEL_OIDC_TOKEN:'test-token'};
const id='11111111-1111-4111-8111-111111111111',group='22222222-2222-4222-8222-222222222222',media='33333333-3333-4333-8333-333333333333';
const origin='https://orderparthy.vercel.app';
const body={action:'analyze',id,group_id:group,media_id:media,confirmed:true,consent_version:'product-photo-v1'};
// Minimal JPEG structure fixture. Does not constitute a physical photograph.
const jpeg=Uint8Array.from([255,216,255,192,0,11,8,0,2,0,3,1,1,17,0,255,218,0,8,1,1,0,0,63,0,42,255,217]);
const proposal={photo_usable:true,name:'Product',category:'General',description:'Blue surface',observations:[],questions:['Confirm details.']};
const json=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const req=(b=body,{cookie=true,from=origin}={})=>new Request(origin+'/api/catalogue-ai',{method:'POST',headers:{'Content-Type':'application/json',Origin:from,...(cookie?{Cookie:'__Host-op_access=access.test'}:{})},body:JSON.stringify(b)});
function fixture({configuration=env,reserveError=null,eligible=true,photoStatus=200,gatewayStatus=200,result=proposal,finish='stop'}={}){
 const calls=[];let reserved=false;
 const handler=createCatalogueAiHandler({env:configuration,mediaHandler:async request=>{
  calls.push('photo');assert.equal(new URL(request.url).searchParams.get('id'),media);assert.ok(request.headers.get('cookie').includes('access.test'));
  return new Response(photoStatus===200?jpeg:null,{status:photoStatus});
 },fetchImpl:async(url,init)=>{
  const u=new URL(url),p=JSON.parse(init.body);
  if(u.hostname==='example.supabase.co'){
   assert.equal(init.headers.Authorization,'Bearer access.test');assert.equal(u.pathname,'/rest/v1/rpc/orderparthy_ai_command');
   calls.push('rpc:'+p.a);
   if(p.a==='status')return json(200,{eligible,remaining:eligible?3:0});
   assert.equal(p.p.id,id);assert.equal(p.p.group_id,group);assert.equal(p.p.media_id,media);assert.equal(p.p.confirmed,true);
   if(reserveError)return json(reserveError==='ai_not_enabled'?403:400,{message:reserveError});
   if(reserved)return json(400,{message:'ai_request_used'});
   reserved=true;return json(200,{reserved:true,id,remaining:2});
  }
  assert.equal(u.href,'https://ai-gateway.vercel.sh/v1/chat/completions');calls.push('gateway');
  assert.equal(init.headers.Authorization,'Bearer test-token');assert.equal(p.model,MODEL);
  assert.equal(p.max_tokens,1000);assert.equal(p.response_format.type,'json_schema');
  assert.equal(p.providerOptions.gateway.zeroDataRetention,true);
  assert.equal(p.messages[1].content[1].image_url.url,'data:image/jpeg;base64,'+Buffer.from(jpeg).toString('base64'));
  assert.ok(!JSON.stringify(p).includes('access.test'));
  return gatewayStatus===200?json(200,{choices:[{finish_reason:finish,message:{content:JSON.stringify(result)}}]}):json(gatewayStatus,{private:'upstream secret'});
 }});
 return {handler,calls};
}
test('AI is fail-closed on preview or missing platform flag',async()=>{
 for(const configuration of [{...env,VERCEL_ENV:'preview'},{...env,ORDERPARTHY_CATALOGUE_AI_ENABLED:'false'},{...env,VERCEL_OIDC_TOKEN:''}]){
  const {handler,calls}=fixture({configuration});
  assert.deepEqual(await(await handler(req({action:'status'}))).json(),{available:false,reason:'platform_disabled',remaining:0});
  assert.equal((await handler(req())).status,503);assert.equal(calls.length,0);
 }
});
test('authentication, same origin and per-photo consent required before any provider call',async()=>{
 const {handler,calls}=fixture();
 assert.equal((await handler(req(body,{cookie:false}))).status,401);
 assert.equal((await handler(req(body,{from:'https://evil.invalid'}))).status,403);
 assert.equal((await handler(req({...body,confirmed:false}))).status,400);
 assert.equal((await handler(req({...body,media_id:'https://evil.invalid'}))).status,400);
 assert.equal(calls.length,0);
});
test('status respects pilot approval; blocked reservations do not read photos or call model',async()=>{
 const {handler,calls}=fixture({eligible:false,reserveError:'ai_not_enabled'});
 assert.equal((await(await handler(req({action:'status'}))).json()).available,false);
 assert.equal((await handler(req())).status,403);
 assert.deepEqual(calls,['rpc:status','rpc:reserve']);
});
test('successful request reserves once, reads owner photo and returns unverified suggestion',async()=>{
 const {handler,calls}=fixture();
 const r=await handler(req());assert.equal(r.status,200);
 const out=await r.json();assert.deepEqual(out.proposal,proposal);assert.equal(out.source_photo_id,media);assert.equal(out.request_id,id);assert.equal(out.source,'unverified_ai_suggestion');
 assert.deepEqual(calls,['rpc:reserve','photo','gateway']);
 assert.equal((await handler(req())).status,409);assert.equal(calls.filter(x=>x==='gateway').length,1);
});
test('quota and cooldown prevent provider calls',async()=>{
 for(const code of ['ai_quota','ai_cooldown']){
  const {handler,calls}=fixture({reserveError:code});
  assert.equal((await handler(req())).status,429);assert.deepEqual(calls,['rpc:reserve']);
 }
});
test('unreadable photo consumes a reservation but is never sent to model',async()=>{
 const {handler,calls}=fixture({photoStatus:404});
 assert.equal((await handler(req())).status,422);assert.deepEqual(calls,['rpc:reserve','photo']);
});
test('budget, provider failure and invalid output never claim a successful suggestion',async()=>{
 for(const [options,status,error] of [[{gatewayStatus:402},503,'ai_budget_unavailable'],[{gatewayStatus:429},429,'ai_provider_limited'],[{gatewayStatus:500},503,'ai_attempt_failed'],[{finish:'length'},502,'invalid_ai_output'],[{result:{...proposal,stock:99}},502,'invalid_ai_output']]){
  const {handler,calls}=fixture(options);const r=await handler(req());assert.equal(r.status,status);assert.deepEqual(await r.json(),{error});assert.equal(calls.filter(x=>x==='gateway').length,1);
 }
});
