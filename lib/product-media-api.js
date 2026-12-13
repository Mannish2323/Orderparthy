// Private owner photo I/O. No service role, signed public URL, or arbitrary object path.
import {config,cookies} from './workspace-api.js';
export const MAX_PHOTO_BYTES=2097152;
export const MAX_PHOTO_EDGE=1800;
const BUCKET='op-product-media';
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const validId=id=>typeof id==='string'&&new RegExp('^'+UUID+'$').test(id);
const validPath=(path,id)=>typeof path==='string'&&new RegExp('^'+UUID+'/'+UUID+'/'+id+'\\.jpg$').test(path);
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const error=(status,code)=>json(status,{error:code});
class TooLarge extends Error{}
async function boundedBytes(response){
 const len=response.headers.get('content-length');
 if(len!==null&&Number(len)>MAX_PHOTO_BYTES)throw new TooLarge();
 if(!response.body)return new Uint8Array();
 const reader=response.body.getReader(),chunks=[];let n=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX_PHOTO_BYTES){await reader.cancel();throw new TooLarge();}chunks.push(value);}
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(n);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength;}return bytes;
}
// Structural JPEG checks, not a complete image decoder or malware scanner.
// Require supported 8-bit SOF, scan headers, bounds, and final EOI with no trailing bytes.
export function jpegInfo(b){
 if(!(b instanceof Uint8Array)||b.length<20||b.length>MAX_PHOTO_BYTES||b[0]!==255||b[1]!==216)return null;
 let pos=2,w=0,h=0,components=0,scans=0,segments=0;
 const u16=i=>(b[i]<<8)|b[i+1];
 while(pos<b.length&&++segments<=1024){
  if(b[pos++]!==255)return null;
  while(pos<b.length&&b[pos]===255)pos++;
  if(pos>=b.length)return null;
  const m=b[pos++];
  if(m===217)return pos===b.length&&w&&h&&scans?{width:w,height:h}:null;
  if(m===0||m===216||m===1||(m>=208&&m<=215)||pos+2>b.length)return null;
  const len=u16(pos),end=pos+len;
  if(len<2||end>b.length)return null;
  if(m===192||m===193||m===194){
   if(w||len<11||b[pos+2]!==8)return null;
   h=u16(pos+3);w=u16(pos+5);components=b[pos+7];
   if(!w||!h||w>MAX_PHOTO_EDGE||h>MAX_PHOTO_EDGE||![1,3].includes(components)||len!==8+3*components)return null;
  }else if(m>=192&&m<=207&&![196,200,204].includes(m))return null;
  if(m===218){
   if(!w||len<8||++scans>64)return null;
   const n=b[pos+2];
   if(n<1||n>components||len!==6+2*n)return null;
   pos=end;let markerFound=false;
   while(pos<b.length){
    if(b[pos]!==255){pos++;continue;}
    const start=pos;while(pos<b.length&&b[pos]===255)pos++;
    if(pos>=b.length)return null;
    const next=b[pos];if(next===0||(next>=208&&next<=215)){pos++;continue;}
    pos=start;markerFound=true;break;
   }
   if(!markerFound)return null;
  }else pos=end;
 }
 return null;
}
const sameBytes=(a,b)=>a.length===b.length&&Buffer.from(a).equals(Buffer.from(b));
export function createMediaHandler({env=process.env,fetchImpl=globalThis.fetch}={}){
 return async function media(req){
  const url=new URL(req.url),id=url.searchParams.get('id'),action=url.searchParams.get('action')||'read';
  if(!validId(id)||!['read','upload','delete'].includes(action))return error(400,'invalid_request');
  if(req.method!==(action==='read'?'GET':'POST'))return new Response(null,{status:405,headers:{...headers,Allow:action==='read'?'GET':'POST'}});
  if(req.headers.get('sec-fetch-site')==='cross-site'||(action!=='read'&&req.headers.get('origin')!==url.origin)||(req.headers.has('origin')&&req.headers.get('origin')!==url.origin))return error(403,'origin_not_allowed');
  const cfg=config(env),access=cookies(req).get('__Host-op_access');
  if(!cfg)return error(503,'not_configured');
  if(!access)return error(401,'session_required');
  const auth={apikey:cfg.key,Authorization:'Bearer '+access};
  async function call(path,method='GET',body,extra={}){
   return fetchImpl(new URL(path,cfg.url),{method,headers:{...auth,...extra},body,signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
  }
  async function slot(){
   const r=await call('/rest/v1/rpc/orderparthy_owner_command','POST',JSON.stringify({a:'media_slot',p:{id}}),{'Content-Type':'application/json',Accept:'application/json'});
   if(r.status===401)return {error:error(401,'session_required')};
   if(!r.ok){const data=await r.json().catch(()=>null);
    if(data?.message==='session_required')return {error:error(401,'session_required')};
    if(data?.message==='mfa_required')return {error:error(403,'mfa_required')};
    return {error:data?.code==='42501'?error(403,'access_denied'):data?.message==='media_not_found'?error(404,'media_not_found'):error(503,'media_unavailable')};}
   const value=await r.json();
   if(value?.id!==id||!validPath(value.object_path,id)||typeof value.retired!=='boolean'||typeof value.object_exists!=='boolean')return {error:error(503,'media_unavailable')};
   return value;
  }
  async function storedBytes(path){
   const r=await call('/storage/v1/object/'+BUCKET+'/'+path);
   if(r.status===401)return {error:error(401,'session_required')};
   if(!r.ok)return {error:error(503,'media_unavailable')};
   const bytes=await boundedBytes(r);
   if(!jpegInfo(bytes))return {error:error(422,'invalid_photo')};
   return {bytes};
  }
  try{
   const s=await slot();if(s.error)return s.error;
   if(action==='read'){
    if(s.retired||!s.object_exists)return error(404,'media_not_found');
    const stored=await storedBytes(s.object_path);if(stored.error)return stored.error;
    return new Response(stored.bytes,{status:200,headers:{...headers,'Content-Type':'image/jpeg','Content-Disposition':'inline; filename="product-photo.jpg"'}});
   }
   if(action==='delete'){
    if(!s.retired)return error(409,'media_confirmation_required');
    if(!s.object_exists)return json(200,{removed:true});
    const r=await call('/storage/v1/object/'+BUCKET,'DELETE',JSON.stringify({prefixes:[s.object_path]}),{'Content-Type':'application/json'});
    if(r.status===401)return error(401,'session_required');
    if(!r.ok)return error(503,'media_cleanup_pending');
    const after=await slot();if(after.error)return after.error;
    return after.object_exists?error(503,'media_cleanup_pending'):json(200,{removed:true});
   }
   if(s.retired)return error(409,'media_conflict');
   if((req.headers.get('content-type')||'').toLowerCase()!=='image/jpeg')return error(415,'invalid_photo');
   const bytes=await boundedBytes(req);
   const info=jpegInfo(bytes);if(!info)return error(422,'invalid_photo');
   if(s.object_exists){
    const old=await storedBytes(s.object_path);if(old.error)return old.error;
    return sameBytes(old.bytes,bytes)?json(200,{uploaded:true,replayed:true,...info}):error(409,'media_conflict');
   }
   const r=await call('/storage/v1/object/'+BUCKET+'/'+s.object_path,'POST',bytes,{'Content-Type':'image/jpeg','x-upsert':'false','Cache-Control':'no-store'});
   if(r.status===401)return error(401,'session_required');
   if(!r.ok)return error(503,'media_upload_uncertain');
   const after=await slot();if(after.error)return after.error;
   if(after.retired)return error(409,'media_cleanup_pending');
   return after.object_exists?json(200,{uploaded:true,...info}):error(503,'media_upload_uncertain');
  }catch(e){return e instanceof TooLarge?error(413,'photo_too_large'):error(503,action==='delete'?'media_cleanup_pending':action==='upload'?'media_upload_uncertain':'media_unavailable');}
 };
}
