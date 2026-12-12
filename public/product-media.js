// Owner-only photo references, separate from approved facts and live SKU data.
export const MAX_SOURCE_BYTES=20*1024*1024;
export const MAX_PHOTO_BYTES=2*1024*1024;
export const MAX_PHOTO_EDGE=1800;
export const PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
export function photoDimensions(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>40000000)throw Error('Choose a valid image of at most 40 megapixels.');
 const scale=Math.min(1,MAX_PHOTO_EDGE/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function validatePhoto(file){
 if(!file||!PHOTO_TYPES.includes(file.type)||!file.size||file.size>MAX_SOURCE_BYTES)throw Error('Choose a JPEG, PNG or WebP photo of at most 20 MB.');
}
export async function normalizePhoto(file){
 validatePhoto(file);
 if(typeof createImageBitmap!=='function')throw Error('This browser cannot prepare photos. Try a current browser.');
 let bitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw Error('This photo cannot be decoded. Choose another image.');}
 try{
  const dims=photoDimensions(bitmap.width,bitmap.height),canvas=document.createElement('canvas');
  canvas.width=dims.width;canvas.height=dims.height;
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Image preparation is unavailable.');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,dims.width,dims.height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,dims.width,dims.height);
  for(const quality of [0.94,0.9,0.85,0.8]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob?.type==='image/jpeg'&&blob.size>0&&blob.size<=MAX_PHOTO_BYTES)return blob;
  }
  throw Error('The prepared image still exceeds 2 MB. Crop it or choose a smaller photo.');
 }finally{bitmap.close();}
}
export function createProductMedia(h){
 const {node,txt,button,heading,panel,form,submitButton,empty,input,check,val,dateTime,showNotice,cmd,run,markView,view,requestMedia,openGroup}=h;
 const fileInput=(multiple=false)=>node('input',{type:'file',accept:PHOTO_TYPES.join(','),multiple,required:true});
 const nameOf=(f,i)=>f.name||'Photo '+(i+1);
 function picker(label,multiple=false){
  const el=fileInput(multiple);
  return {el,wrap:node('label',{class:'field'},label,el,txt('small','JPEG, PNG or WebP · original file up to 20 MB'))};
 }
 async function transfer(groupId,file,id=crypto.randomUUID(),reserved=false){
  const image=await normalizePhoto(file);
  if(!reserved)await cmd('media_reserve',{id,group_id:groupId,caption:''});
  await requestMedia('upload',id,image);
 }
 function photoCard(groupId,photo){
  const isStored=photo.object_exists&&!photo.retired;
  const status=photo.retired?'Removal pending':isStored?'Stored · private reference':'Upload incomplete';
  const preview=node('div',{class:'photo-preview'});
  if(isStored){
   const image=node('img',{src:'/api/media?id='+encodeURIComponent(photo.id),alt:photo.caption||'Product reference photo',loading:'lazy',decoding:'async'});
   image.addEventListener('error',()=>preview.replaceChildren(txt('p','Preview unavailable. Refresh photos or remove the file.','muted')));
   preview.append(image);
  }else preview.append(txt('p',photo.retired?'File cleanup needs retry.':'No stored image yet. Retry or remove the reservation.','muted'));
  const parts=[preview,txt('strong',status),txt('small',dateTime(photo.created_at),'muted')];
  if(!photo.retired){
   const caption=input('Photo label / caption',{maxLength:160,value:photo.caption||'',placeholder:'e.g. Front view / blue colour'});
   parts.push(form(async()=>{await cmd('media_caption',{id:photo.id,caption:val(caption)});await open(groupId);showNotice('Photo caption saved.','success');},caption.wrap,submitButton('Save caption')));
   if(!isStored){
    const retry=picker('Choose the image again');
    parts.push(form(async()=>{
     try{await transfer(groupId,retry.el.files[0],photo.id,true);await open(groupId);showNotice('Photo uploaded.','success');}
     catch(e){await open(groupId);throw e;}
    },retry.wrap,submitButton('Retry this upload')));
   }
   const confirmed=check(isStored?'Remove this private photo and its stored file.':'Remove this unfinished photo reservation.',true);
   parts.push(form(async()=>{
    await cmd('media_retire',{id:photo.id,confirmed:confirmed.el.checked});
    try{await requestMedia('delete',photo.id);await open(groupId);showNotice('Photo removed.','success');}
    catch(e){await open(groupId);throw e;}
   },confirmed.wrap,node('button',{type:'submit',class:'danger'},'Remove photo')));
  }else parts.push(button('Retry file cleanup',()=>run(async()=>{await requestMedia('delete',photo.id);await open(groupId);showNotice('File cleanup completed.','success');})));
  return node('article',{class:'photo-card'},parts);
 }
 async function open(groupId){
  markView('products');
  const data=await cmd('media_list',{group_id:groupId});
  const rows=data.rows,remaining=Math.max(0,data.group_limit-rows.length);
  const choose=picker('Select product photos',true);
  const count=txt('p','No files selected.','muted');
  choose.el.addEventListener('change',()=>{count.textContent=choose.el.files.length+' selected · '+remaining+' available slots';});
  const uploadForm=form(async()=>{
   const files=Array.from(choose.el.files||[]);
   if(!files.length||files.length>remaining)throw Error('Select between 1 and '+remaining+' photos.');
   files.forEach(validatePhoto);
   let ok=0,failures=[];
   for(const [i,file] of files.entries()){
    showNotice('Preparing photo '+(i+1)+' of '+files.length+'…');
    try{await transfer(groupId,file);ok++;}
    catch(e){if(e.code==='session_required')throw e;failures.push(nameOf(file,i).slice(0,100)+': '+(e.message||'Upload not confirmed.'));}
   }
   await open(groupId);
   showNotice(ok+' of '+files.length+' uploads confirmed. '+(failures.length?'Review remaining slots or retry. '+failures.join(' | '):'Photos are private references.'),failures.length?'error':'success');
  },choose.wrap,count,submitButton('Upload selected photos'));
  view.replaceChildren(button('← Product group',()=>run(()=>openGroup(groupId)),'secondary back'),
   heading('Product photos','Private visual references for this saved product group.',[button('Refresh photos',()=>run(()=>open(groupId)))]),
   panel(txt('h2',rows.length+' / '+data.group_limit+' photo slots'),txt('p','A saved product group can hold up to 8 photos; each business can hold up to 80 slots. Pending uploads and pending cleanup also count.','muted'),
    txt('p','Photos are converted in your browser into still JPEG copies, with the longest side up to 1800 px and a 2 MB file limit. Transparent backgrounds become white; originals are not stored.','fine'),
    remaining?uploadForm:txt('p','No free slots. Remove an unused photo or complete pending cleanup.','muted')),
   panel(txt('h2','Photo library'),rows.length?node('div',{class:'photo-grid'},rows.map(p=>photoCard(groupId,p))):empty('No product photos yet','Upload a front view, alternate angle or detail reference.')),
   panel(txt('h2','Verification and AI'),txt('p','These are owner-uploaded reference images, not verified product facts. Photo changes do not publish product metadata, change stock, or affect accepted orders. AI analysis, image matching and customer-facing photo delivery are not connected.','muted')));
 }
 return {open};
}
