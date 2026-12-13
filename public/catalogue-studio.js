import {applyProposal} from './catalogue-ai-core.js';
import {TEMPLATES,suggestedFields,draftPayload,publishIssues} from './catalogue-core.js';
import {stockSnapshot,availableQuantity} from './inventory-core.js';
export function createCatalogueStudio(h){
 const {node,txt,button,primary,heading,panel,form,submitButton,empty,input,area,select,check,val,grid,detail,table,money,dateTime,showNotice,cmd,run,markView,view,listSKUs,editSKU,openPhotos,openIntelligence}=h;
 const groupLabel=g=>g.published_revision==null?'Draft only':g.draft?'Changes pending':'Published';
 const fmt=v=>v==null||v===''?'Unknown / not provided':v;
 const badge=(label,kind='')=>txt('span',label,'pill '+kind);
 const back=()=>button('← Product groups',()=>run(()=>list()),'secondary back');
 const pairTable=(rows,a,b,labels)=>rows?.length?table(labels,rows.map(x=>[x[a],fmt(x[b])])):txt('p','No information recorded.','muted');
 const pager=(offset,step,more,fn)=>{const prev=button('Previous',()=>run(()=>fn(Math.max(0,offset-step))));prev.disabled=offset===0;const next=button('Next',()=>run(()=>fn(offset+step)));next.disabled=!more;return node('div',{class:'pager'},prev,txt('span','Page '+(Math.floor(offset/step)+1),'muted'),next);};
 function metaPanel(m,title){
  return panel(txt('h2',title),detail([['Product group',m.name],['Category',fmt(m.category)],['Subcategory',fmt(m.subcategory)],['Brand',fmt(m.brand)],['Field template',m.template.replaceAll('_',' ')],['Search keywords',fmt(m.keywords)]]),node('hr',{class:'divider'}),txt('h3','Description'),txt('p',fmt(m.description),'catalogue-copy'),txt('h3','Specifications'),pairTable(m.specifications,'label','value',['Field','Recorded value']),txt('h3','Product FAQs'),pairTable(m.faqs,'question','answer',['Question','Recorded answer']));
 }
 function liveVariants(rows){
  return rows.length?table(['SKU / order label','Variant','Live unit price','Quantity','Status','Action'],rows.map(v=>{
   const s=stockSnapshot(v),state=!v.active?'Inactive':s.available===0?'Out of stock':s.lowStock?'Low stock':'Available';
   return [node('div',{},txt('strong',v.sku),txt('small',v.name)),v.variant||'Standard',money(v.unit_price_minor)+' / '+s.unit,node('div',{},txt('strong',s.available+' available'),txt('small',s.onHand+' physical · '+s.reserved+' held · '+s.committed+' paid allocation'),txt('small',s.sold==null?'Sold units unavailable':s.sold+' units sold'),txt('small',availableQuantity(v,'automation')+' available to automation')),node('div',{class:'stock-badges'},badge(state,!v.active?'':s.available===0?'cancelled':s.lowStock?'preparing':'completed'),v.active&&s.available>0&&s.automationLimit!==null&&availableQuantity(v,'automation')===0?badge('Automation limit reached','preparing'):null),button('Manage SKU',()=>run(()=>editSKU(v)))];
  })):empty('No published SKUs','New variants become available to owner-entered orders only after publication.');
 }
 function proposedVariants(rows){
  return rows.length?table(['SKU','Variant','Proposed unit price','Proposed initial stock'],rows.map(v=>[
   fmt(v.sku),fmt(v.variant),v.unit_price_minor==null?'Unknown':money(v.unit_price_minor),v.available_stock==null?'Unknown':v.available_stock
  ])):txt('p','No new SKUs in this draft. Existing prices and stock are managed separately.','muted');
 }
 async function list({q='',filter='all',offset=0}={}){
  markView('products');
  const data=await cmd('catalogue_list',{q,status:filter,offset}),rows=data.rows.slice(0,25);
  const search=input('Search groups',{type:'search',value:q,maxLength:100,placeholder:'Name, category or keyword'});
  const status=select('Publication state',[['all','All groups'],['draft','Draft only'],['pending','Changes pending'],['published','Published']],filter);
  const f=node('form',{class:'toolbar',on:{submit:e=>{e.preventDefault();run(()=>list({q:val(search),filter:status.el.value}));}}},search.wrap,status.wrap,submitButton('Search'));
  view.replaceChildren(heading('Catalogue Studio','Prepare product information, review exact values and publish sellable variants.',[primary('+ New product draft',()=>run(()=>editDraft())),button('Manage all SKUs',()=>run(listSKUs))]),
   panel(node('div',{class:'catalogue-workflow'},node('div',{},txt('strong','1. Prepare'),txt('small','Enter known details; leave unknown values blank.')),node('div',{},txt('strong','2. Review'),txt('small','Check saved specifications, FAQs and proposed variants.')),node('div',{},txt('strong','3. Publish'),txt('small','Explicit approval enables new SKUs for orders.')))),
   panel(f,rows.length?table(['Product group','Category','Publication state','SKUs','Updated','Action'],rows.map(g=>[
    node('div',{},txt('strong',g.name),g.published_name&&g.published_name!==g.name?txt('small','Published: '+g.published_name):null),
    g.category||'Not provided',badge(g.status==='draft'?'Draft only':g.status==='pending'?'Changes pending':'Published',g.status==='published'?'completed':g.status==='pending'?'preparing':''),
    String(g.variant_count)+' live · '+g.draft_variant_count+' proposed',dateTime(g.updated_at),button('Open',()=>run(()=>open(g.id)))
   ])):empty('No matching product groups','Create a draft using a product name. Existing standalone SKUs are available in Manage all SKUs.',primary('Create draft',()=>run(()=>editDraft()))),
   pager(offset,25,data.rows.length>25,next=>list({q,filter,offset:next}))),
   panel(txt('h2','AI import readiness'),txt('p','Open a saved product group for private photos and Catalogue Intelligence. Rule-based readiness is available; AI photo suggestions require an approved and enabled pilot. Bulk imports and customer image matching are not connected.','muted')));
 }
 async function open(id,historyOffset=0){return show(await cmd('catalogue_detail',{id,offset:historyOffset}));}
 function show(data){
  markView('products');
  const {group:g,published,variants,history}=data;
  const d=g.draft, title=d?.metadata.name||published.metadata.name;
  const parts=[back(),heading(title,'Product group · '+groupLabel(g),[primary(d?'Edit draft':'Create revision',()=>run(()=>editDraft(data))),button('Product photos',()=>run(()=>openPhotos(g.id))),button('Catalogue Intelligence',()=>run(()=>openIntelligence(g.id))),button('All SKUs',()=>run(listSKUs))])];
  if(published){
   parts.push(panel(txt('p','PUBLISHED / OWNER APPROVED','eyebrow'),txt('h2','Revision '+published.revision),txt('p','Approved '+dateTime(published.approved_at)+'. Unknown fields remain unknown. This is internal catalogue publication, not a public storefront.','muted')));
   parts.push(metaPanel(published.metadata,'Current published information'));
  }
  parts.push(panel(txt('h2','Live sellable variants'),txt('p','Current prices, names, labels and stock are authoritative SKU records. Editing group information does not silently rename or change an existing SKU.','muted'),liveVariants(variants)));
  if(d){
   const issues=publishIssues(d,variants.length);
   parts.push(panel(txt('p','SAVED DRAFT / NOT APPROVED','eyebrow'),txt('h2','Review draft version '+g.version),txt('p','Only the saved version below can be published. Existing published information and stock stay unchanged until a valid action is completed.','muted')));
   parts.push(metaPanel(d.metadata,'Proposed product information'));
   parts.push(panel(txt('h2','Proposed new SKUs'),proposedVariants(d.new_variants)));
   if(issues.length)parts.push(panel(txt('h2','Before publishing'),node('ul',{class:'catalogue-issues'},issues.map(s=>txt('li',s))),button('Edit missing details',()=>run(()=>editDraft(data)))));
   else{
    const review=check('I have reviewed this exact saved draft. Known facts, SKU codes, prices and initial stock are correct. Unknown values must not be treated as facts.',true);
    parts.push(panel(txt('h2','Approve and publish'),txt('p','Publication creates the proposed new SKU records atomically. Existing SKUs retain their own current operational values.','muted'),form(async()=>{const result=await cmd('catalogue_publish',{id:g.id,expected_version:g.version,confirmed:review.el.checked});show(result);showNotice('Approved catalogue revision '+result.published.revision+' published.','success');},review.wrap,submitButton('Publish reviewed version'))));
   }
   if(published){
    const discard=check('Discard these unpublished changes; keep the last published revision.',true);
    parts.push(panel(txt('h2','Discard pending changes'),form(async()=>{const result=await cmd('catalogue_discard',{id:g.id,expected_version:g.version,confirmed:discard.el.checked});show(result);showNotice('Pending draft discarded. Published information remains.','success');},discard.wrap,node('button',{type:'submit',class:'danger'},'Discard draft'))));
   }
  }
  if(history.length){
   parts.push(panel(txt('h2','Approval history'),table(['Revision','Approved at','Action'],history.slice(0,20).map(r=>['Revision '+r.revision,dateTime(r.approved_at),button('View version',()=>run(()=>revision(g.id,r.revision)))])),pager(data.history_offset||0,20,history.length>20,next=>open(g.id,next))));
  }
  view.replaceChildren(...parts);
 }
 async function revision(id,rev){
  const r=await cmd('catalogue_revision',{id,revision:rev});markView('products');
  view.replaceChildren(button('← Current group',()=>run(()=>open(id)),'secondary back'),heading('Approved revision '+r.revision,'Historical snapshot · '+dateTime(r.approved_at)),metaPanel(r.metadata,'Approved product information'),panel(txt('h2','SKUs added in this revision'),txt('p','Initial approved values only — not current inventory or prices.','muted'),proposedVariants(r.added_variants)));
 }
 async function editDraft(data=null,ai=null){
  markView('products');const g=data?.group,id=g?.id||crypto.randomUUID();
  let initial=g?.draft||{metadata:data?.published?.metadata||{name:'',category:'',template:'general',specifications:[],faqs:[]},new_variants:[]};
  if(ai)initial=applyProposal(initial,ai.proposal,ai.selection);
  const m=initial.metadata;
  const name=input('Product group name',{required:true,maxLength:160,value:m.name||'',placeholder:'e.g. Classic cotton shirt'});
  const category=input('Product category',{maxLength:120,value:m.category||'',placeholder:'Any product category'},'Required before publication. Free-text category; not limited to the templates.');
  const subcategory=input('Subcategory (optional)',{maxLength:120,value:m.subcategory||''});
  const brand=input('Brand (optional)',{maxLength:120,value:m.brand||''});
  const template=select('Specification template',Object.keys(TEMPLATES).map(k=>[k,k.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase())]),m.template||'general');
  const description=area('Description (optional)',{maxLength:4000,value:m.description||''},'Only record known information. Do not infer materials, allergens or claims.');
  const keywords=input('Alternative names / search keywords (optional)',{maxLength:1000,value:m.keywords||''});
  const specs=[],faqs=[],vars=[];
  const specBox=node('div',{class:'catalogue-rows'}),faqBox=node('div',{class:'catalogue-rows'}),variantBox=node('div',{class:'catalogue-rows'});
  function addPair(which,item={}){
   const isSpec=which==='spec', arr=isSpec?specs:faqs, box=isSpec?specBox:faqBox;
   if(arr.length>=30){showNotice('Up to 30 fields are supported.','error');return;}
   const key=input(isSpec?'Field label':'Question',{maxLength:isSpec?80:200,value:isSpec?(item.label||''):(item.question||'')});
   const value=area(isSpec?'Known value (optional)':'Known answer (optional)',{maxLength:isSpec?500:1000,value:isSpec?(item.value||''):(item.answer||'')},'Blank means unknown.');
   const row={key,value,el:null};
   row.el=node('div',{class:'catalogue-edit-row'},key.wrap,value.wrap,button('Remove '+(isSpec?'field':'FAQ'),()=>{arr.splice(arr.indexOf(row),1);row.el.remove();}));
   arr.push(row);box.append(row.el);
  }
  function addVariant(v={}){
   if(vars.length>=20){showNotice('Up to 20 new SKUs per draft.','error');return;}
   const sku=input('SKU (optional in draft)',{maxLength:64,value:v.sku||''});
   const variant=input('Variant label',{maxLength:120,value:v.variant||'',placeholder:'e.g. Blue / M'});
   const price=input('Unit price (INR)',{inputMode:'decimal',value:v.unit_price_minor==null?'':(v.unit_price_minor/100).toFixed(2)},'Blank = unknown; positive amount required to publish.');
   const stock=input('Initial available stock',{type:'number',min:0,max:1000000,step:1,value:v.available_stock??''},'Blank = unknown, 0 = no stock.');
   const row={id:v.id||crypto.randomUUID(),sku,variant,price,stock,el:null};
   row.el=node('div',{class:'catalogue-edit-row'},grid(sku.wrap,variant.wrap),grid(price.wrap,stock.wrap),button('Remove proposed SKU',()=>{vars.splice(vars.indexOf(row),1);row.el.remove();}));
   vars.push(row);variantBox.append(row.el);
  }
  for(const x of m.specifications||[])addPair('spec',x);
  for(const x of m.faqs||[])addPair('faq',x);
  for(const x of initial.new_variants||[])addVariant(x);
  const apply=()=>{const newFields=suggestedFields(template.el.value,specs.map(x=>({label:val(x.key)})));for(const s of newFields)addPair('spec',s);showNotice(newFields.length?'Suggested field labels added. Fill known values only.':'No additional template fields.');};
  const f=form(async()=>{
   const draft=draftPayload({metadata:{name:val(name),category:val(category),subcategory:val(subcategory),brand:val(brand),description:val(description),keywords:val(keywords),template:template.el.value,specifications:specs.map(x=>({label:val(x.key),value:val(x.value)})),faqs:faqs.map(x=>({question:val(x.key),answer:val(x.value)}))},variants:vars.map(v=>({id:v.id,sku:val(v.sku),variant:val(v.variant),price:val(v.price),stock:val(v.stock)}))});
   const result=await cmd('catalogue_save',{id,expected_version:g?.version||0,draft});show(result);showNotice('Draft saved. Review the exact saved values before publishing.','success');
  },txt('h2','1. Product identity'),name.wrap,grid(category.wrap,subcategory.wrap),grid(brand.wrap,template.wrap),description.wrap,keywords.wrap,
  node('hr',{class:'divider'}),txt('h2','2. Product knowledge'),txt('p','Templates suggest labels, not facts. Add custom fields for any industry.','muted'),node('div',{class:'actions'},button('Add suggested fields',apply),button('+ Custom field',()=>addPair('spec'))),specBox,txt('h3','Frequently asked questions'),button('+ Add FAQ',()=>addPair('faq')),faqBox,
  node('hr',{class:'divider'}),txt('h2','3. New sellable SKUs'),txt('p','One SKU per sellable variant. Existing SKUs are not copied into drafts: manage live values from the group page.','muted'),data?.variants.length?txt('p',data.variants.length+' existing SKU(s) will remain unchanged.','fine'):null,button('+ Add proposed SKU',()=>addVariant()),variantBox,
  node('hr',{class:'divider'}),txt('p','Saving a draft never activates new SKUs or changes existing stock.','fine'),node('div',{class:'actions'},submitButton('Save draft for review'),button('Cancel',()=>run(()=>g?open(g.id):list()))));
  view.replaceChildren(back(),heading(g?'Edit product draft':'New product draft','Start with a name. Complete the information when you know it.'),...(ai?[panel(txt('p','UNSAVED / SELECTED AI SUGGESTIONS','eyebrow'),txt('p','Review and correct the prefilled values. Save this draft, then explicitly approve publication. No AI output is automatically published.','muted'))]:[]),panel(f));
 }
 async function stockHistory(product,offset=0){
  markView('products');const r=await cmd('stock_history',{product_id:product.id,offset}),rows=r.rows.slice(0,50);
  view.replaceChildren(button('← Manage SKU',()=>run(async()=>{await listSKUs();}),'secondary back'),heading('Inventory history',product.sku+' · '+product.name),panel(txt('p','Actual recorded balance changes. Order and cancellation causes are not inferred; compare the relevant order activity.','muted'),rows.length?table(['Time','Event','Before','After','Change'],rows.map(x=>[dateTime(x.created_at),x.kind.replaceAll('_',' '),x.before_stock==null?'—':x.before_stock,x.after_stock,x.before_stock==null?'Initial':String(x.after_stock-x.before_stock)])):empty('No stock events','The audit starts at migration or SKU creation.'),pager(offset,50,r.rows.length>50,next=>stockHistory(product,next))));
 }
 return {list,open,editDraft,stockHistory};
}
