import {readiness,validateProposal} from './catalogue-ai-core.js';
export function createCatalogueIntelligence(h){
 const {node,txt,button,heading,panel,form,submitButton,empty,check,select,detail,showNotice,cmd,run,markView,view,requestAi,openGroup,openPhotos,editDraft}=h;
 const clean=v=>typeof v==='string'&&v.trim();
 const back=id=>button('← Product group',()=>run(()=>openGroup(id)),'secondary back');
 const bullets=(items,otherwise)=>items.length?node('ul',{class:'catalogue-issues'},items.map(x=>txt('li',x))):txt('p',otherwise,'muted');
 const image=(id,caption)=>node('img',{src:'/api/media?id='+encodeURIComponent(id),alt:caption||'Selected product reference photo',loading:'lazy',decoding:'async'});
 async function open(id){
  markView('products');
  const [data,media]=await Promise.all([cmd('catalogue_detail',{id}),cmd('media_list',{group_id:id})]);
  const photos=media.rows.filter(x=>x.object_exists&&!x.retired);
  const review=readiness(data,photos.length);
  let status;
  try{status=await requestAi('status');}catch(e){if(e.code==='session_required')throw e;status={available:false,reason:'status_unavailable',remaining:0};}
  const m=data.group.draft?.metadata||data.published.metadata;
  const content=[back(id),heading('Catalogue Intelligence',m.name+' · Owner review and AI pilot',[button('Product photos',()=>run(()=>openPhotos(id)))]),
   panel(txt('p','DATA READINESS / RULE-BASED','eyebrow'),txt('h2','Review '+review.mode),
    txt('p','These checks use saved fields, not AI. Missing values are not guessed and optional questions are not publication blockers.','muted'),
    txt('h3','Publication requirements'),bullets(review.required,'No missing required fields detected in the saved metadata and proposed SKUs.'),
    txt('h3','Information to confirm'),bullets(review.questions,'No additional field prompts from the selected template.'),
    button(data.group.draft?'Edit saved draft':'Create editable revision',()=>run(()=>editDraft(data))))];
  if(!status.available){
   content.push(panel(txt('p','AI IMAGE ANALYSIS / PILOT','eyebrow'),txt('h2','Live AI is not enabled'),txt('p',status.reason==='pilot_not_enabled'?'This workspace has not been approved for the AI pilot.':status.reason==='status_unavailable'?'AI readiness could not be verified.':'Platform AI activation and provider spending controls are pending.','muted'),txt('p','Manual review and publication remain available. No photo has been sent to an AI provider.','fine')));
  }else if(!photos.length){
   content.push(panel(txt('h2','Analyze a product photo'),empty('No stored photos','Upload a product-only photo before requesting AI suggestions.',button('Manage photos',()=>run(()=>openPhotos(id))))));
  }else{
   const choice=select('Product reference photo',photos.map((p,i)=>[p.id,(p.caption||'Photo '+(i+1))]),photos[0].id);
   const preview=node('div',{class:'photo-preview ai-photo-preview'});
   const consent=check('I have permission to share this product-only photo with Vercel AI Gateway and its model provider. It does not contain people, private records, customer details or payment information. I understand AI suggestions may be inaccurate and an attempt may incur provider usage.',true);
   const update=()=>{consent.el.checked=false;const p=photos.find(x=>x.id===choice.el.value);preview.replaceChildren(image(p.id,p.caption));};
   choice.el.addEventListener('change',update);update();
   if(status.remaining>0){
    content.push(panel(txt('p','AI IMAGE ANALYSIS / RESTRICTED PILOT','eyebrow'),txt('h2','Prepare suggestions'),txt('p',status.remaining+' of 3 attempts remain in your rolling 24-hour window. A platform-wide limit and cooldown also apply. Failed attempts may count.','muted'),
     form(async()=>{
      const photo=photos.find(x=>x.id===choice.el.value);if(!photo||!consent.el.checked)throw Error('Choose a photo and confirm sharing.');
      const requestId=crypto.randomUUID();showNotice('Analyzing the selected product photo…');
      consent.el.checked=false;
      const result=await requestAi('analyze',{id:requestId,group_id:id,media_id:photo.id,confirmed:true,consent_version:'product-photo-v1'});
      if(result.source!=='unverified_ai_suggestion'||result.source_photo_id!==photo.id||result.request_id!==requestId)throw Error('The AI response could not be matched to this photo.');
      showProposal(data,photo,result);showNotice('AI suggestions received. Review before copying any value.','info');
     },choice.wrap,preview,consent.wrap,submitButton('Analyze selected photo')),
     txt('p','The assistant receives only the selected image and a fixed analysis instruction. No live price, stock, order or customer records are sent.','fine')));
   }else content.push(panel(txt('h2','Daily AI allowance reached'),txt('p','Manual catalogue review remains available. No additional image analysis can be requested in the current allowance window.','muted')));
  }
  view.replaceChildren(...content);
 }
 function showProposal(data,photo,result){
  const p=validateProposal(result.proposal),id=data.group.id,m=data.group.draft?.metadata||data.published.metadata,selected=[];
  const parts=[button('← Review and analyze',()=>run(()=>open(id)),'secondary back'),heading('Review AI suggestions','Not verified · Not saved · Not published'),
   panel(txt('p','SOURCE / AI IMAGE SUGGESTIONS','eyebrow'),node('div',{class:'photo-preview ai-photo-preview'},image(photo.id,photo.caption)),detail([['Source photo',photo.caption||photo.id],['Model',result.model],['Request ID',result.request_id],['Attempts remaining',result.remaining]]),txt('p','The original photo is the reference, not proof of hidden attributes. Select only values you have independently confirmed.','muted'))];
  const options=[];
  function candidate(key,label,value,evidence,eligible=true){
   if(!value)return;
   const c=check(label,false,false);c.el.disabled=!eligible;
   if(eligible)selected.push({key,el:c.el});
   options.push(node('div',{class:'catalogue-edit-row'},txt('h3',label),txt('p',value,'catalogue-copy'),evidence?txt('p','AI evidence: '+evidence,'fine'):null,eligible?c.wrap:txt('p','Existing confirmed/draft value is retained. Review manually if it needs correction.','fine')));
  }
  if(p.photo_usable){
   candidate('name','Replace product group name',p.name,null,true);
   candidate('category','Use proposed category',p.category,null,!clean(m.category));
   candidate('description','Use proposed description',p.description,null,!clean(m.description));
   for(const x of p.observations){
    const existing=(m.specifications||[]).find(f=>String(f.label).trim().toLowerCase()===x.label.toLowerCase());
    candidate('observation:'+x.label,'Use '+x.label.toLowerCase(),x.value,x.evidence,!existing||!clean(existing.value));
   }
   const confirmed=check('I checked the selected values against the actual product. Copy them into an editable draft only.',true);
   if(selected.length)parts.push(panel(txt('h2','Select values to copy'),form(async()=>{
    const keys=selected.filter(x=>x.el.checked).map(x=>x.key);
    if(!keys.length||!confirmed.el.checked)throw Error('Select and confirm at least one suggestion.');
    await editDraft(data,{proposal:p,selection:keys});showNotice('Selected suggestions copied into the unsaved editor. Review, save, and approve separately.','info');
   },options,confirmed.wrap,submitButton('Copy selected values into editor'))));
   else parts.push(panel(txt('h2','AI suggestions'),options.length?options:txt('p','No values suggested.','muted')));
  }else parts.push(panel(txt('h2','Photo not suitable for a listing'),txt('p','The model did not provide listing fields. Use another product-only image or enter details manually.','muted')));
  parts.push(panel(txt('h2','Questions for the owner'),bullets(p.questions,'No additional questions returned.'),txt('p','AI never changes price, stock, SKU, variants, billing or order data. Suggestion text is temporary until you deliberately save the draft.','fine')));
  view.replaceChildren(...parts);
 }
 return {open};
}
