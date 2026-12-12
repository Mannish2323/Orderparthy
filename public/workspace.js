import {createAutomation} from './automation.js';
import {createOwnerControls} from './owner-controls.js';
import {fetchJson,requestErrorText} from './workspace-request.js';
import {createCatalogueIntelligence} from './catalogue-intelligence.js';
import {createProductMedia} from './product-media.js';
import {createCatalogueStudio} from './catalogue-studio.js';
import {money,minor,orderRef,readable,nextStage,nextAction,orderTotal} from './workspace-core.js';

const $=id=>document.getElementById(id);
const entry=$('entry'),entryPanel=$('entry-panel'),app=$('app'),view=$('view'),notice=$('notice');
let workspace=null,busy=false,current='overview',refreshInFlight=null;
const labels={session_required:'Please sign in to continue.',confirmed_owner_required:'Confirm your email before creating or accessing a workspace.',email_not_confirmed:'Confirm your email and then sign in.',email_delivery_restricted:'Email delivery is restricted for this early-access project. Contact the project owner.',auth_failed:'Sign-in or registration failed. Check your email, password and confirmation.',rate_limited:'Too many requests. Try again after the provider rate limit resets.',weak_password:'Choose a stronger password.',invalid_credentials_input:'Enter a valid email and password (at least 12 characters for a new account).',not_configured:'This environment is not configured for real business data.',stale_record:'This record changed. Refresh before editing again.',stale_customer:'Customer details changed. Reopen the order and review them.',stale_product:'Price or stock changed. Reopen the order and confirm the current details.',insufficient_stock:'Not enough available stock. Review quantities.',product_unavailable:'This product is no longer available.',customer_not_found:'The customer is unavailable.',duplicate_record:'A SKU or payment reference is already recorded.',invalid_collection_amount:'Collection exceeds the outstanding balance or the order is cancelled.',cancellation_requires_review:'Only unpaid, unstarted orders can be cancelled in this release.',invalid_transition:'This order cannot move to that stage.',request_conflict:'This request ID already has a different record. Check the list before starting a new record.',delivery_contact_required:'Delivery requires a customer phone or email.',confirmation_required:'Review and confirm before submitting.',invalid_business_data:'Some values are invalid. Review the fields and try again.',order_not_found:'Order not found in your workspace.',network_unavailable:'Connection interrupted. Retry the same request or check your records before starting another one.',workspace_unavailable:'The workspace is temporarily unavailable. Your records may still be saved; check before submitting again.',auth_unavailable:'Authentication service is temporarily unavailable.'};
function node(tag,props={},...children){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){
  if(v===undefined||v===null||v===false)continue;
  if(k==='class')n.className=v;
  else if(k==='on')for(const [event,fn] of Object.entries(v))n.addEventListener(event,fn);
  else if(k in n&& !k.startsWith('aria-') && k!=='role')n[k]=v;
  else n.setAttribute(k,v===true?'':String(v));
 }
 for(const child of children.flat(Infinity))if(child!==null&&child!==undefined)n.append(child instanceof Node?child:document.createTextNode(String(child)));
 return n;
}
const txt=(tag,text,cls)=>node(tag,{class:cls},text);
const button=(text,fn,cls='secondary')=>node('button',{type:'button',class:cls,on:{click:fn}},text);
const primary=(text,fn)=>button(text,fn,'');
const heading=(title,subtitle,actions=[])=>node('header',{class:'heading'},node('div',{},txt('h1',title),txt('p',subtitle)),node('div',{class:'actions'},actions));
const panel=(...items)=>node('section',{class:'panel'},items);
const form=(submit,...children)=>node('form',{class:'form',on:{submit:e=>{e.preventDefault();run(submit,{errorTarget:e.currentTarget});}}},children);
const submitButton=text=>node('button',{type:'submit'},text);
const empty=(title,desc,action)=>node('div',{class:'empty'},txt('h3',title),txt('p',desc),action);
const showNotice=(message='',kind='info')=>{notice.hidden=!message;notice.className='notice '+kind;notice.textContent=message;};
const input=(label,options={},hint='')=>{
 const el=node('input',options);
 return {el,wrap:node('label',{class:'field'},label,el,hint?txt('small',hint):null)};
};
const area=(label,options={},hint='')=>{const el=node('textarea',options);return {el,wrap:node('label',{class:'field'},label,el,hint?txt('small',hint):null)};};
const select=(label,choices,value)=>{const el=node('select',{},choices.map(v=>node('option',{value:Array.isArray(v)?v[0]:v},Array.isArray(v)?v[1]:readable(v))));if(value!==undefined)el.value=value;return {el,wrap:node('label',{class:'field'},label,el)};};
const check=(label,required=false,checked=false)=>{const el=node('input',{type:'checkbox',required,checked});return {el,wrap:node('label',{class:'check'},el,txt('span',label))};};
const val=f=>f.el.value.trim();
const grid=(...children)=>node('div',{class:'form-grid'},children);
const detail=(fields)=>node('dl',{class:'details'},fields.map(([label,value])=>node('div',{},txt('dt',label),txt('dd',value===null||value===undefined||value===''?'Not recorded':value))));
const status=o=>txt('span',readable(o.status),'pill '+o.status);
const dateTime=v=>v?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(v)):'Not recorded';
const paymentState=o=>o.status==='cancelled'?'Cancelled':o.received_minor===o.total_minor?'Paid':o.received_minor>0?'Partially collected':'Unpaid';
const lookupError=e=>requestErrorText(e,labels);
Object.assign(labels,{invalid_catalogue_draft:'Review the catalogue fields and limits.',duplicate_catalogue_field:'A field label or FAQ is duplicated.',duplicate_catalogue_variant:'A proposed SKU is duplicated.',catalogue_variant_limit:'Use at most 20 new SKUs per draft and 50 per group.',catalogue_not_found:'Product group or revision not found.',catalogue_category_required:'Add a category before publishing.',catalogue_variants_required:'Add a sellable SKU before publishing.',catalogue_variant_incomplete:'Enter a unique SKU, positive price and known stock for each new variant.'});
Object.assign(labels,{media_conflict:'This photo slot is already used or retired. Refresh the library.',media_not_found:'Photo not found in your business.',media_group_limit:'This product group already has eight photo slots.',media_workspace_limit:'Your business has reached its 80-slot photo limit.',media_unavailable:'Photo access is temporarily unavailable.',media_upload_uncertain:'Upload not confirmed. Refresh the library before retrying the same slot.',media_cleanup_pending:'File removal is pending. Refresh and retry cleanup.',media_confirmation_required:'Confirm removal first.',invalid_photo:'The prepared file is not a supported JPEG.',photo_too_large:'The prepared photo exceeds 2 MB.'});
Object.assign(labels,{ai_disabled:'Live AI is not enabled for this deployment.',ai_not_enabled:'This business is not approved for AI analysis.',ai_consent_required:'Confirm permission to share the selected photo.',ai_cooldown:'Wait at least 60 seconds between attempts.',ai_quota:'The workspace or platform AI allowance is exhausted.',ai_request_used:'This request was already reserved. Do not retry automatically.',ai_photo_unavailable:'The selected stored photo could not be read. The reserved attempt may count.',ai_budget_unavailable:'The AI provider has insufficient credits or budget. Ask the platform owner.',ai_provider_limited:'The AI provider has rate-limited this request. The reserved attempt may count.',invalid_ai_output:'AI returned an incomplete or unsupported suggestion. No catalogue fields changed.',ai_attempt_failed:'AI analysis was not confirmed. The reserved attempt may count. Check readiness before trying again.',ai_unavailable:'AI readiness is temporarily unavailable.'});
Object.assign(labels,{invalid_request:'Review the request and try again.',origin_not_allowed:'This request was blocked. Reload the official Orderparthy page and sign in again.',json_required:'The request format was not accepted. Reload the page.',request_too_large:'This request is too large. Reduce the amount of data and try again.',access_denied:'Your account does not have access to this record or action.',workspace_required:'Create a business workspace before continuing.',unexpected_auth_response:'Sign-in could not be confirmed. Try again or contact the project owner.',request_timeout:'The request timed out. Check whether any changes were saved before retrying.',media_confirmation_required:'Confirm removal first.',unknown_action:'This screen may be outdated. Reload the page and try again.'});
Object.assign(labels,{invalid_quantity_settings:'Check the physical stock, unit and quantity settings.',stock_reason_required:'Enter a reason for this physical stock adjustment.',stock_below_allocated:'Physical stock cannot be lower than reserved and committed stock.',selling_unit_locked:'The selling unit cannot change when stock or order history exists.',automation_limit_below_usage:'The automation limit cannot be below already allocated or used units.',automation_limit_reached:'The automation quantity allowance is exhausted.',quantity_out_of_range:'Quantity does not match the SKU minimum, maximum or step.',full_payment_required:'The current checkout requires full outstanding payment before work. COD and partial collection are not supported in this release.',reservation_expired:'The stock reservation has expired. Refresh the order before making another commitment.',invalid_knowledge:'Review business knowledge fields and their limits.',duplicate_knowledge_question:'Each question must be unique.',knowledge_incomplete:'Complete or remove unanswered entries before publishing.',invalid_automation_settings:'Only manual or assisted dry-run rules are supported.',automation_event_not_found:'This order event is not available in your workspace.'});
Object.assign(labels,{engine_unavailable:'Automation needs a working database connection and the latest migration. Your manual workspace is still available.',feature_locked:'This feature needs founder approval, an active provider or owner consent.',takeover_required:'Take over this conversation before replying.',invalid_automation_settings:'Review operating hours, rules and numeric limits.'});
function failure(code){const e=Error(Object.hasOwn(labels,code)?labels[code]:'Request failed. Please reload the page or try again.');e.code=code;return e;}
async function request(action,payload={}){
 return fetchJson(action.startsWith('engine_')?'/api/automation':'/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,payload})},{makeError:failure,fallback:'workspace_unavailable',timeoutMs:22000});
}
async function cmd(action,payload={}){
 try{return (await request(action,payload)).data;}
 catch(e){if(e.code!=='session_required')throw e;if(!refreshInFlight)refreshInFlight=request('refresh').finally(()=>{refreshInFlight=null;});await refreshInFlight;return (await request(action,payload)).data;}
}
async function requestMedia(action,id,blob){
 const attempt=()=>fetchJson('/api/media?action='+encodeURIComponent(action)+'&id='+encodeURIComponent(id),{method:'POST',credentials:'same-origin',cache:'no-store',headers:blob?{'Content-Type':'image/jpeg'}:{},body:blob},{makeError:failure,fallback:'media_unavailable',timeoutMs:40000});
 try{return await attempt();}
 catch(e){if(e.code!=='session_required')throw e;if(!refreshInFlight)refreshInFlight=request('refresh').finally(()=>{refreshInFlight=null;});await refreshInFlight;return attempt();}
}
async function requestAi(action,payload={}){
 const attempt=()=>fetchJson('/api/catalogue-ai',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,...payload})},{makeError:failure,fallback:'ai_unavailable',timeoutMs:70000});
 try{return await attempt();}
 catch(e){if(action!=='status'||e.code!=='session_required')throw e;if(!refreshInFlight)refreshInFlight=request('refresh').finally(()=>{refreshInFlight=null;});await refreshInFlight;return attempt();}
}
function focusFeedback(el){
 if(!el||!el.isConnected||document.getElementById('brand-intro')?.open)return;
 el.focus({preventScroll:true});
 el.scrollIntoView({block:'nearest',behavior:'instant'});
}
function displayFailure(error,errorTarget){
 const message=lookupError(error);
 if(errorTarget?.isConnected){
  const local=node('div',{class:'form-feedback',role:'alert',tabIndex:-1},message);
  errorTarget.prepend(local);focusFeedback(local);
 }else{
  showNotice(message,'error');focusFeedback(notice);
 }
}
async function run(fn,{quiet=false,errorTarget=null}={}){
 if(busy)return;
 busy=true;if(!quiet)showNotice();
 for(const error of document.querySelectorAll('.form-feedback'))error.remove();
 const buttons=[...document.querySelectorAll('button')].filter(b=>!b.disabled&&!b.closest('#brand-intro'));
 for(const b of buttons)b.disabled=true;
 const busyArea=entry.hidden?view:entryPanel;busyArea.setAttribute('aria-busy','true');
 try{await fn();}
 catch(e){
  if(e.code==='session_required'){workspace=null;renderAuth('login');}
  displayFailure(e,errorTarget);
 }finally{
  busy=false;busyArea.setAttribute('aria-busy','false');
  for(const b of buttons)if(b.isConnected)b.disabled=false;
 }
}
function renderAuth(mode='login'){
 entry.hidden=false;app.hidden=true;entryPanel.setAttribute('aria-busy','false');view.replaceChildren();
 const signup=mode==='signup';
 const email=input('Email address',{type:'email',required:true,maxLength:254,autocomplete:'email',placeholder:'you@business.com'});
 const password=input('Password',{type:'password',required:true,minLength:signup?12:1,maxLength:128,autocomplete:signup?'new-password':'current-password'},signup?'At least 12 characters.':'');
 const tabs=node('div',{class:'tabs'},button('Sign in',()=>{showNotice();renderAuth('login');},signup?'secondary':''),button('Create account',()=>{showNotice();renderAuth('signup');},signup?'':'secondary'));
 entryPanel.replaceChildren(txt('p','OWNER ACCESS','eyebrow'),txt('h2',signup?'Create your account':'Welcome back'),txt('p',signup?'Start with a verified email and set up your business.':'Sign in to your private business workspace.','muted'),tabs,
 form(async()=>{
  const res=await request(mode,{email:val(email),password:password.el.value});
  password.el.value='';
  if(res.authenticated){await boot();return;}
  renderAuth('login');showNotice('Registration submitted. If a confirmation email is delivered, confirm your address and then sign in. Early-access email delivery may be restricted.','success');
 },email.wrap,password.wrap,submitButton(signup?'Create account':'Sign in')),
 node('hr',{class:'divider'}),txt('p','Early access: signup email delivery is subject to the project’s authentication email configuration. No public merchant onboarding or bot activation is promised yet.','fine'));
}
function renderSetup(){
 entry.hidden=false;app.hidden=true;entryPanel.setAttribute('aria-busy','false');
 const name=input('Business name',{required:true,maxLength:120,autocomplete:'organization'});
 const owner=input('Owner name',{required:true,maxLength:120,autocomplete:'name'});
 const category=input('Business category',{required:true,maxLength:80,placeholder:'e.g. Food, Fashion, Art, Retail, Services'},'Any category can be recorded. This release supports manual product orders.');
 entryPanel.replaceChildren(txt('p','STEP 01 / BUSINESS SETUP','eyebrow'),txt('h2','Create your workspace'),txt('p','Your records are private to your verified owner account. One business workspace per account is supported at present.','muted'),
 form(async()=>{const res=await cmd('setup',{name:val(name),owner_name:val(owner),category:val(category)});workspace=res.workspace;await openWorkspace();showNotice('Workspace created. Add your customers and catalogue to start.','success');},name.wrap,owner.wrap,category.wrap,submitButton('Create business workspace')),
 button('Sign out',()=>run(signout)));
}
async function boot(){
 try{const res=await cmd('bootstrap');workspace=res.workspace;if(!workspace){renderSetup();return;}await openWorkspace();}
 catch(e){if(e.code==='session_required'){renderAuth();return;}throw e;}
}
async function openWorkspace(){
 entry.hidden=true;app.hidden=false;$('business-name').textContent=workspace.name;$('business-category').textContent=workspace.category;await navigate('overview');
}
async function signout(){const r=await request('logout');workspace=null;renderAuth();showNotice(r.provider_revoked?'Signed out.':'Signed out of this browser. Remote session revocation was not confirmed.','info');}
function markView(name){current=name;for(const b of $('navigation').querySelectorAll('button')){if(b.dataset.view===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}}
async function navigate(name){
 markView(name);
 view.replaceChildren(panel(txt('p','Loading workspace…','muted')));
 try{
  if(name==='overview')return await overview();
  if(name==='orders')return await list('orders');
  if(name==='customers')return await list('customers');
  if(name==='products')return await catalogueStudio.list();
  if(name==='knowledge')return await ownerControls.knowledge();
  if(name==='automation'){
   try{return await automation.studio();}
   catch(e){
    if(e.code!=='engine_unavailable')throw e;
    await ownerControls.automation();
    showNotice('Execution controls are unavailable. Showing the original order previews. Check the worker connection and migration.','error');
    return;
   }
  }
  if(name==='inbox')return await automation.inbox();
  if(name==='settings')return settings();
 }catch(e){
  if(e.code!=='session_required'){
   view.replaceChildren(panel(txt('h2','This section could not load'),txt('p','Your saved records have not been replaced. Try opening the section again.','muted'),node('div',{class:'actions'},primary('Retry section',()=>run(()=>navigate(name))),...(name!=='overview'?[button('Back to overview',()=>run(()=>navigate('overview')))]:[]))));
  }
  throw e;
 }
}
function table(heads,rows){
 return node('div',{class:'table-wrap',tabIndex:0,role:'region','aria-label':'Record table'},node('table',{},node('thead',{},node('tr',{},heads.map(h=>node('th',{scope:'col'},h)))),node('tbody',{},rows.map(row=>node('tr',{},row.map(cell=>node('td',{},cell)))))));
}
function orderRows(rows){
 return table(['Order / items','Customer','Work status','Total / due','Due date','Next action'],rows.map(o=>[
 node('div',{},button(orderRef(o.order_number),()=>run(()=>orderDetail(o.id)),'link-button'),txt('small',o.item_summary),txt('small',o.allocation_channel==='automation'?'Chat automation':readable(o.source))),
 node('div',{},txt('strong',o.customer_name),txt('small',o.customer_phone||o.customer_email||'No contact recorded')),
 node('div',{},status(o),txt('small',paymentState(o))),
 node('div',{class:'numeric'},txt('strong',money(o.total_minor)),txt('small',o.status==='cancelled'?'No amount due':money(o.total_minor-o.received_minor)+' due')),
 o.due_on||'Not set',nextAction(o)
 ]));
}
async function overview(){
 const [s,recent,engine]=await Promise.all([cmd('overview'),cmd('orders',{offset:0,q:'',status:'all'}),cmd('engine_get').catch(()=>null)]);
 const kpi=(label,value,desc)=>node('article',{class:'kpi'},txt('small',label),txt('strong',value),txt('span',desc));
 view.replaceChildren(heading('Overview','All-time business records · Asia/Kolkata', [primary('+ New order',()=>run(newOrder))]),
 node('div',{class:'kpis'},
 kpi('Booked order value',money(s.booked_minor),'Accepted, non-cancelled orders'),
 kpi('Recorded collections',money(s.collected_minor),'Manual and verified collections'),
 kpi('Outstanding amount',money(s.outstanding_minor),'Non-cancelled orders'),
 kpi('Open orders',s.open,'Accepted through dispatched'),
 kpi('Completed orders',s.completed,'Work completed'),
 kpi('Cancelled orders',s.cancelled,'Unpaid orders cancelled')),
 panel(txt('h2','Your next steps'),txt('p','Customers: '+s.customers+' · Active catalogue items: '+s.products+' · Non-cancelled orders: '+s.orders,'muted'),
 node('div',{class:'actions'},button('Add customer',()=>run(()=>editCustomer())),button('Add product draft',()=>run(()=>catalogueStudio.editDraft())),button('All orders',()=>run(()=>navigate('orders'))))),
 panel(txt('h2','Recent orders'),recent.rows.length?orderRows(recent.rows.slice(0,5)):empty('No orders yet','Add a customer and an available product to create the first order.',primary('Create an order',()=>run(newOrder)))),
 panel(txt('h2','Customer conversations'),engine?txt('p',engine.counts.review+' awaiting approval · '+engine.counts.failures+' exceptions · '+engine.counts.human+' human takeovers','muted'):null,node('div',{class:'actions'},button('Open inbox',()=>run(()=>automation.inbox())),button('Approvals and exceptions',()=>run(()=>automation.studio('review'))),button('Quotes and bookings',()=>run(()=>automation.studio('records'))))));
}
const kindTitle={orders:'Orders',customers:'Customers',products:'Sellable SKUs'};
async function list(kind,{q='',offset=0,filter='all'}={}){
 markView(kind);
 const result=await cmd(kind,{q,offset,status:filter}),rows=result.rows.slice(0,50),more=result.rows.length>50;
 const search=input('Search '+kindTitle[kind].toLowerCase(),{type:'search',maxLength:100,value:q,placeholder:kind==='orders'?'Order ID, customer or item':'Name or reference'});
 const statusFilter=select('Order status',['all','accepted','preparing','ready','dispatched','completed','cancelled'],filter);
 const reload=()=>list(kind,{q:val(search),filter:statusFilter.el.value,offset:0});
 const searchForm=node('form',{class:'toolbar',on:{submit:e=>{e.preventDefault();run(reload);}}},search.wrap,kind==='orders'?statusFilter.wrap:null,submitButton('Search'));
 const add=kind==='orders'?()=>newOrder():kind==='customers'?()=>editCustomer():()=>editProduct();
 const label=kind==='orders'?'New order':kind==='customers'?'Add customer':'Add standalone SKU';
 let records;
 if(kind==='orders')records=rows.length?orderRows(rows):empty('No matching orders','Try a different search or create your first order.');
 if(kind==='customers')records=rows.length?table(['Customer','Contact','Address','Action'],rows.map(c=>[txt('strong',c.name),node('div',{},c.phone||'No phone',txt('small',c.email||'No email')),c.address||'Not recorded',button('Edit',()=>run(()=>editCustomer(c)))])):empty('No matching customers','Add a customer to record their order.');
 if(kind==='products')records=rows.length?table(['Product / SKU','Variant','Unit price','Available stock','Status','Action'],rows.map(p=>[node('div',{},txt('strong',p.name),txt('small',p.sku)),p.variant||'—',money(p.unit_price_minor),p.available_stock,txt('span',p.active?'Active':'Inactive','pill'),button('Edit',()=>run(()=>editProduct(p)))])):empty('No matching products','Add a product and its available stock.');
 const prev=button('Previous',()=>run(()=>list(kind,{q,filter,offset:Math.max(0,offset-50)})));prev.disabled=offset===0;
 const next=button('Next',()=>run(()=>list(kind,{q,filter,offset:offset+50})));next.disabled=!more;
 view.replaceChildren(heading(kindTitle[kind],kind==='orders'?'All accepted orders and their operational state.':kind==='customers'?'Customer records are separate from channel identities.':'One SKU per sellable product or variant. Stock is available stock, excluding accepted orders.',[...(kind==='products'?[button('Product groups',()=>run(()=>catalogueStudio.list()))]:[]),primary('+ '+label,()=>run(add))]),panel(searchForm,records,node('div',{class:'pager'},prev,txt('span',rows.length?String(offset+1)+'–'+String(offset+rows.length)+' records shown':'0 records','muted'),next)));
}
async function editCustomer(c){
 const id=c?.id||crypto.randomUUID();
 const name=input('Customer name',{required:true,maxLength:120,value:c?.name||''});
 const phone=input('Phone (optional)',{type:'tel',maxLength:40,value:c?.phone||''});
 const email=input('Email (optional)',{type:'email',maxLength:254,value:c?.email||''});
 const address=area('Address (optional)',{maxLength:1500,value:c?.address||''});
 view.replaceChildren(heading(c?'Edit customer':'Add customer','Only collect information necessary for business fulfilment.'),panel(form(async()=>{await cmd('customer_save',{id,name:val(name),phone:val(phone),email:val(email),address:val(address),...(c?{version:c.version}:{})});await list('customers');showNotice('Customer saved.','success');},name.wrap,grid(phone.wrap,email.wrap),address.wrap,node('div',{class:'actions'},submitButton('Save customer'),button('Cancel',()=>run(()=>list('customers')))))));
}
async function editProduct(p){
 const id=p?.id||crypto.randomUUID();
 const sku=input('SKU / product code',{required:true,maxLength:64,value:p?.sku||''});
 const name=input('Product name',{required:true,maxLength:160,value:p?.name||''});
 const variant=input('Variant (optional)',{maxLength:120,value:p?.variant||'',placeholder:'Size / colour / pack'});
 const price=input('Unit price (INR)',{required:true,inputMode:'decimal',value:p?(p.unit_price_minor/100).toFixed(2):'',placeholder:'299.00'});
 const num=(label,value,min,max,hint='')=>input(label,{type:'number',required:true,min,max,step:1,value},hint);
 const stock=num('Physical stock on hand',p?.on_hand_qty??p?.available_stock??0,0,Math.max(1000000,p?.on_hand_qty||0),'Includes currently reserved and committed stock.');
 const unit=input('Selling unit',{required:true,maxLength:24,value:p?.selling_unit||'piece'},'Whole units only. An existing unit with stock or order history cannot change.');
 const min=num('Minimum order quantity',p?.min_order_qty??1,1,1000),max=num('Maximum order quantity',p?.max_order_qty??1000,1,1000),step=num('Quantity step',p?.quantity_step??1,1,1000),threshold=num('Low stock threshold',p?.low_stock_threshold??5,0,1000000);
 const cap=input('Automation allocation limit (optional)',{type:'number',min:0,max:1000000,step:1,value:p?.automation_limit??''},'Blank = no additional SKU cap; 0 = no automation allocation. Applies to automation orders.');
 const reason=input('Stock adjustment reason',{maxLength:300},'Required when changing existing physical stock.');
 const active=check('Product is available for new orders',false,p?.active??true);
 view.replaceChildren(heading(p?'Manage SKU':'Add standalone SKU','Physical inventory and order quantity rules.',[...(p?[button('Inventory history',()=>run(()=>catalogueStudio.stockHistory(p))),button('Quantity audit',()=>run(()=>quantityHistory(p)))]:[]),button('Product groups',()=>run(()=>catalogueStudio.list()))]),
 ...(p?[panel(txt('h2','Current quantity balances'),detail([['Physical on hand',p.on_hand_qty],['Available',p.available_stock],['Reserved',p.reserved_qty],['Committed',p.committed_qty],['Units sold',p.units_sold],['Automation available',p.automation_available_qty]]))]:[]),
 panel(form(async()=>{const amount=minor(val(price));if(amount<1)throw Error('Price must be greater than zero.');const physical=Number(val(stock));if(p&&physical!==p.on_hand_qty&&!val(reason))throw Error('Enter a reason for the stock change.');await cmd('product_save',{id,sku:val(sku),name:val(name),variant:val(variant),unit_price_minor:amount,on_hand_qty:physical,selling_unit:val(unit),min_order_qty:Number(val(min)),max_order_qty:Number(val(max)),quantity_step:Number(val(step)),low_stock_threshold:Number(val(threshold)),automation_limit:val(cap)===''?null:Number(val(cap)),stock_reason:val(reason),active:active.el.checked,...(p?{version:p.version}:{})});await list('products');showNotice('SKU and quantity settings saved.','success');},grid(sku.wrap,name.wrap),variant.wrap,grid(price.wrap,stock.wrap),unit.wrap,grid(min.wrap,max.wrap),grid(step.wrap,threshold.wrap),cap.wrap,...(p?[reason.wrap]:[]),active.wrap,node('div',{class:'actions'},submitButton('Save product'),button('Cancel',()=>run(()=>list('products')))))));
}
async function quantityHistory(p,offset=0){
 const r=await cmd('quantity_history',{product_id:p.id,offset});
 const prev=button('Previous',()=>run(()=>quantityHistory(p,Math.max(0,offset-50))));prev.disabled=offset===0;
 const next=button('Next',()=>run(()=>quantityHistory(p,offset+50)));next.disabled=r.rows.length<=50;
 view.replaceChildren(button('← Sellable SKUs',()=>run(()=>list('products')),'secondary back'),heading('Quantity audit',p.sku+' · '+p.name),
 panel(r.rows.length?table(['Time','Event / reason','Physical','Reserved','Committed','Available'],r.rows.slice(0,50).map(x=>[dateTime(x.created_at),node('div',{},txt('strong',readable(x.kind)),txt('small',x.reason||'Not recorded')),x.after_on_hand_qty,x.after_reserved_qty,x.after_committed_qty,x.after_available_stock])):empty('No quantity events','Audit begins at migration or SKU creation.'),node('div',{class:'pager'},prev,next)));
}
async function newOrder(){
 markView('orders');const id=crypto.randomUUID(),items=new Map();let customer=null;
 const address=area('Delivery address',{maxLength:1500},'Required for local delivery or shipping.');
 const fulfilment=select('Fulfilment',['pickup','local_delivery','shipping'],'pickup');
 const source=select('Order source',['walk_in','phone','manual_chat','other'],'manual_chat');
 const payment=select('Agreed payment method',['cash','upi_manual','bank_transfer'],'cash');
 const due=input('Promised date (optional)',{type:'date'});
 const fee=input('Delivery fee (INR)',{value:'0',inputMode:'decimal',required:true});
 const notes=area('Order notes / instructions',{maxLength:2000});
 const confirmed=check('I have confirmed the selected items, exact prices, fulfilment details and total with the customer.',true,false);
 const selected=node('div',{class:'selected'},'No customer selected');
 const lineBox=node('div',{class:'card-list'});
 const totals=node('div',{class:'total-box'});
 const customerResults=node('div',{class:'card-list'}),productResults=node('div',{class:'card-list'});
 const cSearch=input('Find customer',{type:'search',maxLength:100,placeholder:'Name, phone or email'});
 const pSearch=input('Find catalogue item',{type:'search',maxLength:100,placeholder:'Name, SKU or variant'});
 const refreshTotals=()=>{
  confirmed.el.checked=false;
  try{
   const f=fulfilment.el.value==='pickup'?0:minor(val(fee));
   const lines=[...items.values()];const total=orderTotal(lines,f);
   totals.replaceChildren(node('div',{class:'total-row'},'Items subtotal',money(total-f)),node('div',{class:'total-row'},'Delivery fee',money(f)),node('div',{class:'total-row final'},'Order total',money(total)));
  }catch{totals.replaceChildren(txt('p',items.size?'Check quantity, fee and available stock.':'Add at least one product to calculate the total.','muted'));}
 };
 function displayLines(){
  lineBox.replaceChildren();
  for(const p of items.values()){
   const qty=input('Qty',{type:'number',min:p.min_order_qty??1,max:Math.min(p.max_order_qty??1000,p.available_stock),step:p.quantity_step??1,required:true,value:p.quantity});
   qty.el.addEventListener('input',()=>{p.quantity=Number(val(qty));refreshTotals();});
   lineBox.append(node('div',{class:'order-line'},node('div',{},txt('strong',p.name+' · '+p.sku),txt('small',(p.variant||'Standard')+' · '+money(p.unit_price_minor)+' / unit · '+p.available_stock+' available')),qty.wrap,button('Remove',()=>{items.delete(p.id);displayLines();refreshTotals();})));
  }
  if(!items.size)lineBox.append(txt('p','No items selected.','muted'));
  refreshTotals();
 }
 function pagerFor(offset,more,fn){const p=button('Previous',()=>run(()=>fn(Math.max(0,offset-50))));p.disabled=offset===0;const n=button('Next',()=>run(()=>fn(offset+50)));n.disabled=!more;return node('div',{class:'pager'},p,n);}
 async function findCustomers(offset=0){
  const r=await cmd('customers',{q:val(cSearch),offset});
  customerResults.replaceChildren(...r.rows.slice(0,50).map(c=>node('div',{class:'pick-row'},node('div',{},txt('strong',c.name),txt('small',c.phone||c.email||'No contact')),button('Select',()=>{customer=c;selected.replaceChildren(txt('strong',c.name),txt('p',c.phone||c.email||'No contact recorded','muted'));address.el.value=c.address||'';confirmed.el.checked=false;}))),...(r.rows.length?[]:[txt('p','No customer found. Add a customer from the Customers page.','muted')]),pagerFor(offset,r.rows.length>50,findCustomers));
 }
 async function findProducts(offset=0){
  const r=await cmd('products',{q:val(pSearch),offset});
  productResults.replaceChildren(...r.rows.slice(0,50).map(p=>{
   const add=button('Add',()=>{if(items.has(p.id)){showNotice('This SKU is already in the order. Change the quantity instead.');return;}if(items.size>=50){showNotice('This release supports up to 50 order lines.','error');return;}items.set(p.id,{...p,quantity:p.min_order_qty??1});displayLines();});add.disabled=!p.active||p.available_stock<(p.min_order_qty??1);
   return node('div',{class:'pick-row'},node('div',{},txt('strong',p.name+' · '+p.sku),txt('small',(p.variant||'Standard')+' · '+money(p.unit_price_minor)+' · '+p.available_stock+' available · '+(p.selling_unit||'piece')+' · min '+(p.min_order_qty??1)+(p.active?'':' · Inactive'))),add);
  }),...(r.rows.length?[]:[txt('p','No products found. Add catalogue items first.','muted')]),pagerFor(offset,r.rows.length>50,findProducts));
 }
 for(const [f,find] of [[cSearch,findCustomers],[pSearch,findProducts]])f.el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run(()=>find());}});
 function fulfilmentChanged(){const pickup=fulfilment.el.value==='pickup';address.wrap.hidden=pickup;address.el.required=!pickup;fee.wrap.hidden=pickup;if(pickup)fee.el.value='0';refreshTotals();}
 fulfilment.el.addEventListener('change',fulfilmentChanged);fee.el.addEventListener('input',refreshTotals);
 for(const f of [address,source,payment,due,notes])f.el.addEventListener('change',()=>confirmed.el.checked=false);
 const orderForm=form(async()=>{
  if(!customer)throw Error('Select a customer before saving.');
  if(!confirmed.el.checked)throw Error('Confirm the order details first.');
  const pickup=fulfilment.el.value==='pickup';
  const lines=[...items.values()];
  const f=pickup?0:minor(val(fee));orderTotal(lines,f);
  const p={id,customer_id:customer.id,customer_version:customer.version,source:source.el.value,fulfilment:fulfilment.el.value,delivery_address:pickup?'':val(address),due_on:val(due),notes:val(notes),payment_preference:payment.el.value,delivery_fee_minor:f,confirmed:true,items:lines.map(x=>({product_id:x.id,version:x.version,unit_price_minor:x.unit_price_minor,quantity:x.quantity}))};
  const result=await cmd('order_create',p);await orderDetail(result.id);showNotice(orderRef(result.order_number)+' saved. Check the reservation deadline and collect the full balance.','success');
 },txt('h2','1. Customer'),node('div',{class:'toolbar'},cSearch.wrap,button('Search customers',()=>run(()=>findCustomers()))),customerResults,selected,node('hr',{class:'divider'}),txt('h2','2. Products'),node('div',{class:'toolbar'},pSearch.wrap,button('Search products',()=>run(()=>findProducts()))),productResults,lineBox,node('hr',{class:'divider'}),txt('h2','3. Fulfilment and payment'),grid(source.wrap,fulfilment.wrap),address.wrap,grid(payment.wrap,due.wrap),fee.wrap,notes.wrap,totals,confirmed.wrap,txt('p','Stock is reserved for 15 minutes pending full payment. Only owner-recorded cash, UPI or bank transfer is supported; no COD or partial payment for new orders. The server releases expired unpaid holds when owner operations run. Payment preference is not proof of receipt.','fine'),node('div',{class:'actions'},submitButton('Accept and save order'),button('Back to orders',()=>run(()=>list('orders')))));
 view.replaceChildren(heading('New order','Create a confirmed manual order using approved catalogue prices.'),panel(orderForm));
 fulfilmentChanged();displayLines();
 await Promise.all([findCustomers(),findProducts()]);
}
async function orderDetail(id){
 markView('orders');const d=await cmd('order_detail',{order_id:id}),o=d.order;
 const stage=nextStage(o);
 const statusActions=[];
 if(stage)statusActions.push(primary(nextAction(o),()=>run(async()=>{await cmd('order_status',{order_id:id,expected_status:o.status,status:stage});await orderDetail(id);showNotice('Order status updated.','success');})));
 const cancellation=[];
 if(o.status==='accepted'&&o.received_minor===0){
  const reason=input('Cancellation reason',{required:true,maxLength:300});
  const confirmed=check('Confirm cancellation and release reserved sellable stock.',true);
  cancellation.push(panel(txt('h2','Cancel unstarted order'),form(async()=>{await cmd('order_status',{order_id:id,expected_status:o.status,status:'cancelled',reason:val(reason)});await orderDetail(id);showNotice('Order cancelled and available stock restored.','success');},reason.wrap,confirmed.wrap,node('button',{type:'submit',class:'danger'},'Cancel order'))));
 }
 const collect=[];
 if(o.status!=='cancelled'&&o.received_minor<o.total_minor){
  const payId=crypto.randomUUID();
  const amount=o.total_minor-o.received_minor;
  const method=select('Actual collection method',['cash','upi_manual','bank_transfer'],o.payment_preference==='upi_manual'?'upi_manual':o.payment_preference==='bank_transfer'?'bank_transfer':'cash');
  const ref=input('Transaction / collection reference',{maxLength:160},'Required for UPI and bank transfer. Do not record a screenshot as proof.');
  const confirm=check('I confirm the amount was actually collected and I have checked the relevant cash or transaction record.',true);
  const updateRef=()=>{ref.el.required=method.el.value!=='cash';};method.el.addEventListener('change',updateRef);updateRef();
  collect.push(panel(txt('h2','Record collection'),txt('p','Full outstanding balance: '+money(amount)+'. Manual owner confirmation only; not gateway verified.','muted'),
  form(async()=>{await cmd('collection_add',{id:payId,order_id:id,amount_minor:amount,method:method.el.value,reference:val(ref),confirmed:confirm.el.checked});await orderDetail(id);showNotice('Collection recorded.','success');},method.wrap,ref.wrap,confirm.wrap,submitButton('Record full collection'))));
 }
 const events=d.events.map(e=>node('li',{},txt('strong',readable(e.action)),txt('p',e.action==='collection_recorded'?money(e.details.amount_minor)+(e.details.evidence==='provider_verified'?' · Provider verified':' · Owner confirmed'):e.action==='status_changed'?readable(e.details.from)+' → '+readable(e.details.to)+(e.details.reason?' · '+e.details.reason:''):e.details.source==='customer_confirmed'?'Customer confirmed quote':'Order accepted by owner','muted'),node('time',{dateTime:e.created_at},dateTime(e.created_at))));
 view.replaceChildren(button('← All orders',()=>run(()=>list('orders')),'secondary back'),
 heading(orderRef(o.order_number),'Accepted '+dateTime(o.created_at)+' · '+(o.allocation_channel==='automation'?'Chat automation':readable(o.source)),statusActions),
 panel(node('div',{class:'heading'},node('div',{},txt('p','WORK STATUS','eyebrow'),status(o)),txt('strong',nextAction(o))),node('hr',{class:'divider'}),detail([['Customer',o.customer_name],['Phone',o.customer_phone],['Email',o.customer_email],['Fulfilment',readable(o.fulfilment)],['Promised date',o.due_on],['Delivery address',o.fulfilment==='pickup'?'Pickup':o.delivery_address],['Payment preference',readable(o.payment_preference)],['Inventory state',readable(o.inventory_state)],['Unpaid reservation expires',o.reservation_expires_at?dateTime(o.reservation_expires_at):'No active deadline'],['Notes',o.notes]])),
 panel(txt('h2','Order items'),table(['Product / SKU','Variant','Quantity','Unit price','Line total'],d.items.map(i=>[node('div',{},txt('strong',i.name),txt('small',i.sku)),i.variant||'—',i.quantity+' '+(i.selling_unit||'piece'),money(i.unit_price_minor),money(i.line_total_minor)])),node('hr',{class:'divider'}),detail([['Items subtotal',money(o.items_total_minor)],['Delivery fee',money(o.delivery_fee_minor)],['Original order total',money(o.total_minor)],['Recorded collections',money(o.received_minor)],['Outstanding amount',o.status==='cancelled'?'No amount due':money(o.total_minor-o.received_minor)],['Collection status',paymentState(o)]])),
 ...collect,...cancellation,
 panel(txt('h2','Collection history'),d.collections.length?table(['Recorded at','Amount','Method','Reference','Evidence'],d.collections.map(p=>[dateTime(p.created_at),money(p.amount_minor),readable(p.method),p.reference||'—',readable(p.evidence)])):empty('No collections recorded','The selected payment method is not evidence of receipt.')),
 panel(txt('h2','Activity history'),node('ol',{class:'timeline'},events)),
 panel(txt('h2','Documents and after-sales'),txt('p','This is an operational order record, not a tax invoice. View invoices and shipment references for chat orders in Automation → Records. Full collection is required before work.','muted')));
}
function settings(){
 view.replaceChildren(heading('Settings','Workspace identity and current feature availability.'),panel(txt('h2','Business profile'),detail([['Business name',workspace.name],['Owner name',workspace.owner_name],['Category',workspace.category],['Currency',workspace.currency],['Timezone',workspace.timezone],['Access','Owner only']]),txt('p','Business-profile editing, multiple locations and staff invitations are not yet available.','fine')),
 panel(txt('h2','Connections'),button('Channel and payment setup',()=>run(()=>automation.studio('setup')))),panel(txt('h2','Infrastructure'),txt('p','See current Vercel and Supabase connectivity separately.','muted'),node('a',{href:'/status.html'},'Open system status')));
}
const mediaStudio=createProductMedia({node,txt,button,heading,panel,form,submitButton,empty,input,check,val,dateTime,showNotice,cmd,run,markView,view,requestMedia,openGroup:id=>catalogueStudio.open(id)});
const intelligenceStudio=createCatalogueIntelligence({node,txt,button,heading,panel,form,submitButton,empty,check,select,detail,showNotice,cmd,run,markView,view,requestAi,openGroup:id=>catalogueStudio.open(id),openPhotos:id=>mediaStudio.open(id),editDraft:(data,ai)=>catalogueStudio.editDraft(data,ai)});
const ownerControls=createOwnerControls({node,txt,button,primary,heading,panel,form,submitButton,empty,input,area,select,check,val,table,detail,dateTime,showNotice,cmd,run,markView,view,orderRef,readable});
const automation=createAutomation({node,txt,button,heading,panel,form,submitButton,empty,input,area,select,check,val,table,detail,dateTime,showNotice,cmd,run,markView,view,readable,money,orderRef,orderDetail,grid,preview:ownerControls.automation});
const catalogueStudio=createCatalogueStudio({node,txt,button,primary,heading,panel,form,submitButton,empty,input,area,select,check,val,grid,detail,table,money,dateTime,showNotice,cmd,run,markView,view,listSKUs:()=>list('products'),editSKU:editProduct,openPhotos:id=>mediaStudio.open(id),openIntelligence:id=>intelligenceStudio.open(id)});
$('navigation').addEventListener('click',e=>{const b=e.target.closest('button[data-view]');if(b)run(()=>navigate(b.dataset.view));});
$('logout').addEventListener('click',()=>run(signout));
// Confirmation redirects may contain provider fragments. Do not persist or forward them.
if(location.hash&&/access_token|refresh_token|error_description/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);
async function startWorkspace(){
 entryPanel.setAttribute('aria-busy','true');
 try{await boot();}
 catch(e){
  if(!entry.hidden){
   entryPanel.replaceChildren(node('div',{class:'boot-recovery'},txt('p','CONNECTION CHECK','eyebrow'),txt('h2','Could not open your workspace'),txt('p',lookupError(e),'muted'),node('div',{class:'actions'},primary('Retry connection',()=>run(startWorkspace)),button('Go to sign in',()=>{showNotice();renderAuth();})),node('p',{class:'fine'},node('a',{href:'/status.html'},'Check system status'))));
  }else throw e;
 }finally{entryPanel.setAttribute('aria-busy','false');}
}
run(startWorkspace);

