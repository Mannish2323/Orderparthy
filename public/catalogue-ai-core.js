import {publishIssues,suggestedFields} from './catalogue-core.js';
export const VISIBLE_FIELDS=Object.freeze(['Visible colour','Visible pattern','Visible shape','Visible design','Visible packaging']);
const clean=v=>typeof v==='string'?v.trim():'';
const has=(obj,key)=>Object.hasOwn(obj,key);
function exactKeys(obj,keys){return !!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>has(obj,k));}
function textValue(v,max,nullable=true){
 if(v===null&&nullable)return null;
 if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error('invalid_ai_output');
 return v.trim();
}
// A model response is a suggestion, not independently verified product data.
export function validateProposal(raw){
 if(!exactKeys(raw,['photo_usable','name','category','description','observations','questions'])||typeof raw.photo_usable!=='boolean'||!Array.isArray(raw.observations)||raw.observations.length>VISIBLE_FIELDS.length||!Array.isArray(raw.questions)||raw.questions.length>8)throw Error('invalid_ai_output');
 const name=textValue(raw.name,160),category=textValue(raw.category,120),description=textValue(raw.description,1000);
 const seen=new Set();
 const observations=raw.observations.map(x=>{
  if(!exactKeys(x,['label','value','evidence'])||!VISIBLE_FIELDS.includes(x.label)||seen.has(x.label))throw Error('invalid_ai_output');
  seen.add(x.label);
  return {label:x.label,value:textValue(x.value,300,false),evidence:textValue(x.evidence,240,false)};
 });
 const questions=raw.questions.map(x=>textValue(x,220,false));
 if(!raw.photo_usable&&(name!==null||category!==null||description!==null||observations.length))throw Error('invalid_ai_output');
 return {photo_usable:raw.photo_usable,name,category,description,observations,questions};
}
export function readiness(data,photoCount=0){
 const draft=data.group.draft||{metadata:data.published.metadata,new_variants:[]};
 const m=draft.metadata,required=publishIssues(draft,data.variants.length),questions=[];
 if(!clean(m.description))questions.push('Add a confirmed product description.');
 if(!clean(m.brand))questions.push('Confirm brand or leave it unknown / not applicable.');
 for(const x of m.specifications||[])if(!clean(x.value))questions.push('Confirm '+x.label+' or leave unknown.');
 for(const x of suggestedFields(m.template,m.specifications||[]))questions.push('Consider whether '+x.label+' is applicable.');
 for(const x of m.faqs||[])if(!clean(x.answer))questions.push('Confirm an answer to: '+x.question);
 if(!photoCount)questions.push('Add a product-only reference photo if useful.');
 return {required,questions,mode:data.group.draft?'saved draft':'published information'};
}
// Apply only explicitly selected items into the editable draft, never directly save/publish.
// Preserve existing non-empty fields and every SKU. Name replacement is separate and explicit.
export function applyProposal(initial,raw,selection=[]){
 const p=validateProposal(raw),chosen=new Set(selection);
 if(!p.photo_usable)return structuredClone(initial);
 const draft=structuredClone(initial),m=draft.metadata;
 if(chosen.has('name')&&p.name)m.name=p.name;
 for(const key of ['category','description'])if(chosen.has(key)&&!clean(m[key])&&p[key])m[key]=p[key];
 for(const x of p.observations){
  if(!chosen.has('observation:'+x.label))continue;
  const existing=m.specifications.find(f=>clean(f.label).toLowerCase()===x.label.toLowerCase());
  if(existing){if(!clean(existing.value))existing.value=x.value;}
  else if(m.specifications.length<30)m.specifications.push({label:x.label,value:x.value});
 }
 return draft;
}
