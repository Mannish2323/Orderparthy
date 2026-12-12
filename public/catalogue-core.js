import {minor} from './workspace-core.js';
// These are editable prompts, not inferred facts or mandatory industry compliance fields.
export const TEMPLATES=Object.freeze({
 general:[],clothing:['Fabric','Fit','Care instructions','Size chart'],food:['Ingredients','Allergens','Net quantity','Shelf life','Storage instructions'],
 electronics:['Model','Specifications','Compatibility','Warranty'],cosmetics:['Ingredients','Shade','Expiry','Usage instructions'],
 jewellery:['Material','Weight','Purity','Dimensions'],furniture:['Material','Dimensions','Assembly','Care instructions'],
 art:['Medium','Dimensions','Edition','Care instructions'],custom_gifts:['Personalisation options','Preparation time','Packaging'],
 wholesale:['Pack size','Minimum order quantity','Bulk pricing terms']
});
const clean=v=>String(v??'').trim();
const opt=v=>clean(v)||null;
export function suggestedFields(template,existing=[]){
 const known=new Set(existing.map(x=>clean(x.label).toLowerCase()));
 return (TEMPLATES[template]||[]).filter(label=>!known.has(label.toLowerCase())).map(label=>({label,value:null}));
}
export function parseStock(value){
 const v=clean(value);
 if(!v)return null;
 if(!/^\d{1,7}$/.test(v)||Number(v)>1000000)throw Error('Enter stock as a whole number between 0 and 1,000,000.');
 return Number(v);
}
export function parseDraftPrice(value){
 if(!clean(value))return null;
 const amount=minor(value);
 if(amount<1)throw Error('Enter a positive unit price or leave it unknown.');
 return amount;
}
export function normalizePairs(rows,key,value){
 const result=[],seen=new Set();
 for(const r of rows){
  const label=clean(r[key]),answer=opt(r[value]);
  if(!label&&!answer)continue;
  if(!label)throw Error('Each information field needs a label or question.');
  const match=label.toLowerCase();
  if(seen.has(match))throw Error('Duplicate field: '+label);
  seen.add(match);result.push({[key]:label,[value]:answer});
 }
 if(result.length>30)throw Error('Up to 30 fields or FAQs are supported.');
 return result;
}
export function draftPayload({metadata,variants}){
 const name=clean(metadata.name);
 if(!name)throw Error('Enter the product group name.');
 if(!Object.hasOwn(TEMPLATES,metadata.template))throw Error('Choose a supported field template.');
 if(variants.length>20)throw Error('Up to 20 new variants can be saved in one draft.');
 const skuSet=new Set(),ids=new Set();
 const new_variants=variants.map(v=>{
  const sku=opt(v.sku)?.toUpperCase()||null;
  if(sku&&skuSet.has(sku))throw Error('Duplicate SKU: '+sku);
  if(ids.has(v.id))throw Error('Duplicate variant identity.');
  ids.add(v.id);if(sku)skuSet.add(sku);
  return {id:v.id,sku,variant:opt(v.variant),unit_price_minor:parseDraftPrice(v.price),available_stock:parseStock(v.stock)};
 });
 return {metadata:{name,category:opt(metadata.category),subcategory:opt(metadata.subcategory),brand:opt(metadata.brand),description:opt(metadata.description),keywords:opt(metadata.keywords),template:metadata.template,specifications:normalizePairs(metadata.specifications,'label','value'),faqs:normalizePairs(metadata.faqs,'question','answer')},new_variants};
}
export function publishIssues(draft,existing=0){
 if(!draft)return ['No saved draft to review.'];
 const issues=[];
 if(!clean(draft.metadata.category))issues.push('Add a business/product category.');
 if(existing+draft.new_variants.length===0)issues.push('Add at least one sellable SKU.');
 if(existing+draft.new_variants.length>50)issues.push('A group can contain up to 50 SKUs.');
 for(const [i,v] of draft.new_variants.entries()){
  const label=v.sku||'New SKU '+(i+1);
  if(!v.sku)issues.push(label+': SKU is missing.');
  if(v.unit_price_minor==null||v.unit_price_minor<=0)issues.push(label+': price is missing.');
  if(v.available_stock==null)issues.push(label+': available stock is unknown.');
 }
 return issues;
}
