import test from 'node:test';
import assert from 'node:assert/strict';
import {createMediaHandler,jpegInfo,MAX_PHOTO_BYTES} from '../lib/product-media-api.js';
const id='12345678-1234-4234-8234-123456789012';
const path='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/'+id+'.jpg';
const origin='https://orderparthy.vercel.app';
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
// Minimal marker-structure fixture, not an actual decoded photograph.
const jpeg=Uint8Array.from([255,216,255,192,0,11,8,0,2,0,3,1,1,17,0,255,218,0,8,1,1,0,0,63,0,42,255,217]);
const response=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
function request(action='read',{cookie=true,body,site='same-origin',from=origin,photoId=id,method}={}){
 const headers={'Sec-Fetch-Site':site};
 if(cookie)headers.Cookie='__Host-op_access=access.test';
 if(action!=='read')headers.Origin=from;
 if(body)headers['Content-Type']='image/jpeg';
 return new Request(origin+'/api/media?action='+action+'&id='+photoId,{method:method||(action==='read'?'GET':'POST'),headers,body});
}
function fixture({retired=false,exists=false,bytes=jpeg,missing=false,invalidPath=false,failDelete=false,failUpload=false}={}){
 const calls=[];
 const handler=createMediaHandler({env,fetchImpl:async(url,init)=>{
  calls.push({path:url.pathname,method:init.method});
  assert.equal(init.headers.Authorization,'Bearer access.test');
  assert.equal(init.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);
  if(url.pathname.endsWith('/rpc/orderparthy_owner_command')){
   assert.deepEqual(JSON.parse(init.body),{a:'media_slot',p:{id}});
   if(missing)return response(400,{code:'22023',message:'media_not_found'});
   return response(200,{id,object_path:invalidPath?'../arbitrary':path,retired,object_exists:exists});
  }
  if(init.method==='GET'){
   assert.equal(url.pathname,'/storage/v1/object/op-product-media/'+path);
   return new Response(bytes,{status:200,headers:{'Content-Type':'image/jpeg'}});
  }
  if(init.method==='POST'){
   assert.equal(url.pathname,'/storage/v1/object/op-product-media/'+path);
   assert.equal(init.headers['x-upsert'],'false');
   if(failUpload)return response(503,{message:'private upstream details'});
   bytes=init.body;exists=true;return response(200,{Key:path});
  }
  if(init.method==='DELETE'){
   assert.equal(url.pathname,'/storage/v1/object/op-product-media');
   assert.deepEqual(JSON.parse(init.body),{prefixes:[path]});
   if(failDelete)return response(503,{message:'private upstream details'});
   exists=false;return response(200,[]);
  }
  throw Error('unexpected call');
 }});
 return {handler,calls};
}
test('JPEG marker validation requires bounded dimensions, scan and exact final marker',()=>{
 assert.deepEqual(jpegInfo(jpeg),{width:3,height:2});
 assert.equal(jpegInfo(Uint8Array.from([255,216,255,217])),null);
 const huge=jpeg.slice();huge[9]=255;huge[10]=255;assert.equal(jpegInfo(huge),null);
 assert.equal(jpegInfo(jpeg.slice(0,-2)),null);
 assert.equal(jpegInfo(Uint8Array.from([...jpeg,0])),null);
 assert.equal(jpegInfo(new Uint8Array(MAX_PHOTO_BYTES+1)),null);
});
test('unauthenticated, cross-origin and malformed photo requests fail before provider calls',async()=>{
 const {handler,calls}=fixture();
 assert.equal((await handler(request('read',{cookie:false}))).status,401);
 assert.equal((await handler(request('upload',{from:'https://evil.invalid',body:jpeg}))).status,403);
 assert.equal((await handler(request('read',{site:'cross-site'}))).status,403);
 assert.equal((await handler(request('read',{photoId:'../secret'}))).status,400);
 assert.equal((await handler(request('delete',{method:'GET'}))).status,405);
 assert.equal(calls.length,0);
});
test('missing owner slot or malformed provider path never reads storage',async()=>{
 for(const options of [{missing:true},{invalidPath:true}]){
  const {handler,calls}=fixture(options);
  assert.equal((await handler(request())).status,options.missing?404:503);
  assert.equal(calls.length,1);
 }
});
test('upload validates body before storage and rejects oversized bytes',async()=>{
 const {handler,calls}=fixture();
 assert.equal((await handler(request('upload',{body:Uint8Array.of(1,2,3)}))).status,422);
 assert.equal((await handler(request('upload',{body:new Uint8Array(MAX_PHOTO_BYTES+1)}))).status,413);
 assert.ok(calls.every(c=>c.path.includes('/rpc/')));
});
test('reserved photo uploads without overwrite and confirms storage existence',async()=>{
 const {handler,calls}=fixture();
 const r=await handler(request('upload',{body:jpeg}));
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{uploaded:true,width:3,height:2});
 assert.equal(calls.length,3);
 const read=await handler(request());
 assert.equal(read.headers.get('Content-Type'),'image/jpeg');
 assert.equal(read.headers.get('Cache-Control'),'private, no-store');
 assert.equal(read.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
 assert.deepEqual(new Uint8Array(await read.arrayBuffer()),jpeg);
});
test('same photo retry is idempotent; different bytes cannot replace existing object',async()=>{
 const {handler,calls}=fixture({exists:true});
 assert.deepEqual(await(await handler(request('upload',{body:jpeg}))).json(),{uploaded:true,replayed:true,width:3,height:2});
 const different=jpeg.slice();different[25]=43;
 assert.equal((await handler(request('upload',{body:different}))).status,409);
 assert.ok(!calls.some(c=>c.path.includes('/storage/')&&c.method==='POST'));
});
test('retired and incomplete slots cannot be displayed; malformed stored data is not served',async()=>{
 for(const options of [{retired:true,exists:true},{exists:false},{exists:true,bytes:Uint8Array.of(1,2,3)}]){
  const {handler}=fixture(options);assert.equal((await handler(request())).status,options.retired||!options.exists?404:422);
 }
});
test('delete requires retirement and confirms actual removal; retry is safe',async()=>{
 const live=fixture({exists:true});
 assert.equal((await live.handler(request('delete'))).status,409);
 const retired=fixture({retired:true,exists:true});
 assert.deepEqual(await(await retired.handler(request('delete'))).json(),{removed:true});
 assert.deepEqual(await(await retired.handler(request('delete'))).json(),{removed:true});
 assert.equal(retired.calls.filter(c=>c.method==='DELETE').length,1);
});
test('storage failures are sanitized and do not claim successful transfer',async()=>{
 const up=fixture({failUpload:true});
 const down=fixture({retired:true,exists:true,failDelete:true});
 assert.deepEqual(await(await up.handler(request('upload',{body:jpeg}))).json(),{error:'media_upload_uncertain'});
 assert.deepEqual(await(await down.handler(request('delete'))).json(),{error:'media_cleanup_pending'});
});
