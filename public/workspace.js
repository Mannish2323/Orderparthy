import {authLinkState,passwordField,securityErrors,securityUI} from './account-security.js';
import {createAutomation} from './automation.js';
import {createOwnerControls} from './owner-controls.js';
import {fetchJson,requestErrorText} from './workspace-request.js';
import {createCatalogueIntelligence} from './catalogue-intelligence.js';
import {createProductMedia} from './product-media.js';
import {createCatalogueStudio} from './catalogue-studio.js';
import {money,minor,orderRef,readable,nextStage,nextAction,orderTotal} from './workspace-core.js';
import {quantitySettings,physicalStockMaximum,stockAdjustment,stockSnapshot,quantityBounds,availableQuantity,inventoryStateLabel,remainingCollection,reservationExpired} from './inventory-core.js';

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
Object.assign(labels,{invalid_quantity_settings:'Review the product quantity settings.',quantity_out_of_range:'Requested quantity must follow this SKU’s minimum, maximum and increments.',automation_limit_reached:'The automation allowance is used or held by another checkout. Reduce quantity or ask the owner to increase the allowance.',automation_limit_below_usage:'The automation limit cannot be lower than units already sold or held.',stock_below_allocated:'Physical stock cannot be lower than units held or allocated to paid orders.',stock_reason_required:'Add a reason for changing physical stock.',invalid_stock_adjustment:'Enter a valid nonzero stock adjustment and reason.',stock_adjustment_conflict:'This adjustment was already submitted with different details. Review quantity history.',full_payment_required:'Record the complete outstanding amount before preparing or fulfilling this order.',reservation_expired:'This stock hold has expired. Refresh the order and review current availability before creating another order.'});
labels.selling_unit_locked='The selling unit is locked for a SKU with stock or order history. Create a new SKU for a different unit.';
Object.assign(labels,{ai_disabled:'Live AI is not enabled for this deployment.',ai_not_enabled:'This business is not approved for AI analysis.',ai_consent_required:'Confirm permission to share the selected photo.',ai_cooldown:'Wait at least 60 seconds between attempts.',ai_quota:'The workspace or platform AI allowance is exhausted.',ai_request_used:'This request was already reserved. Do not retry automatically.',ai_photo_unavailable:'The selected stored photo could not be read. The reserved attempt may count.',ai_budget_unavailable:'The AI provider has insufficient credits or budget. Ask the platform owner.',ai_provider_limited:'The AI provider has rate-limited this request. The reserved attempt may count.',invalid_ai_output:'AI returned an incomplete or unsupported suggestion. No catalogue fields changed.',ai_attempt_failed:'AI analysis was not confirmed. The reserved attempt may count. Check readiness before trying again.',ai_unavailable:'AI readiness is temporarily unavailable.'});
Object.assign(labels,{invalid_request:'Review the request and try again.',origin_not_allowed:'This request was blocked. Reload the official Orderparthy page and sign in again.',json_required:'The request format was not accepted. Reload the page.',request_too_large:'This request is too large. Reduce the amount of data and try again.',access_denied:'Your account does not have access to this record or action.',workspace_required:'Create a business workspace before continuing.',unexpected_auth_response:'Sign-in could not be confirmed. Try again or contact the project owner.',request_timeout:'The request timed out. Check whether any changes were saved before retrying.',media_confirmation_required:'Confirm removal first.',unknown_action:'This screen may be outdated. Reload the page and try again.'});
Object.assign(labels,{invalid_knowledge:'Review business knowledge fields and their limits.',duplicate_knowledge_question:'Each question must be unique.',knowledge_incomplete:'Complete or remove unanswered entries before publishing.',invalid_automation_settings:'Only manual or assisted dry-run rules are supported.',automation_event_not_found:'This order event is not available in your workspace.'});
Object.assign(labels,{engine_unavailable:'Automation needs a working database connection and the latest migration. Your manual workspace is still available.',feature_locked:'This feature needs founder approval, an active provider or owner consent.',takeover_required:'Take over this conversation before replying.',invalid_automation_settings:'Review operating hours, rules and numeric limits.'});
Object.assign(labels,securityErrors);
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
  const local=node('div',{class:'form-feedback',role:'alert',tabIndex:-1},txt('span',message));
  const email=errorTarget.querySelector('input[autocomplete=email]');
  if(email&&errorTarget.id==='owner-auth-form'){
   if(error.code==='invalid_credentials') local.append(node('div',{class:'auth-links'},
    button('Reset password',()=>{showNotice();mailScreen('forgot_password',email.value.trim());})));
   if(error.code==='email_not_confirmed') local.append(node('div',{class:'auth-links'},
    button('Resend confirmation email',()=>{showNotice();mailScreen('resend_confirmation',email.value.trim());})));
  }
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
  if(e.code==='mfa_required'){
   try{await security.screen(e.code);return;}catch(err){e=err;}
  }
  if(e.code==='session_required'){workspace=null;renderAuth('login');}
  displayFailure(e,errorTarget);
 }finally{
  busy=false;busyArea.setAttribute('aria-busy','false');
  for(const b of buttons)if(b.isConnected)b.disabled=false;
 }
}
function showSecurity(...parts){
 entry.hidden=false;app.hidden=true;view.replaceChildren();entryPanel.replaceChildren(...parts);
}
async function securityRequest(action,payload){
 try{return await request(action,payload);}
 catch(error){
  if(error.code!=='session_required')throw error;
  await request('refresh');
  return request(action,payload);
 }
}
const security=securityUI({node,txt,field:input,form,submit:submitButton,button:(text,fn)=>button(text,()=>run(fn)),
 show:showSecurity,request:securityRequest,boot,logout:signout,notice:message=>showNotice(message,'success')});
function mailScreen(action,address=''){
 const reset=action==='forgot_password';
 const email=input('Email address',{type:'email',autocomplete:'email',required:true,maxLength:254,value:address});
 showSecurity(txt('p','ACCOUNT ACCESS','eyebrow'),txt('h2',reset?'Reset your password':'Confirm your email'),
  txt('p',reset?'Open the latest link in this browser. Keep your authenticator nearby if you use one.':'Request a new confirmation link for your account.','muted'),
  form(async()=>{
   const address=val(email);
   await request(action,{email:address});
   renderAuth('login',address);showNotice(reset
    ? 'If the address is eligible, a reset link will be sent. Check your inbox and spam folder, then open the latest link in this browser.'
    : 'If the address is eligible, a confirmation link will be sent. Check your inbox and spam folder.','success');
   focusFeedback(notice);
  },email.wrap,submitButton(reset?'Send reset link':'Send confirmation link')),
  button('Back to sign in',()=>renderAuth('login',val(email))));
}
function resetForm(factors){
 const password=passwordField(node,{id:'new-password',label:'New password',autocomplete:'new-password',minLength:12,hint:'At least 12 characters.'});
 const again=passwordField(node,{id:'repeat-password',label:'Repeat new password',autocomplete:'new-password',minLength:12});
 const update=async proof=>{
  password.hide();again.hide();
  if(password.el.value!==again.el.value)throw failure('password_mismatch');
  const result=await request('reset_password',{...proof,password:password.el.value});
  password.el.value=again.el.value='';renderAuth();
  showNotice(result.provider_revoked?'Password updated. Sign in again.':'Password updated. Sign in again. We could not confirm sign-out on every device.',result.provider_revoked?'success':'info');
 };
 showSecurity(txt('p','ACCOUNT RECOVERY','eyebrow'),txt('h2','Choose a new password'),
  factors.length?security.challenge(factors,update,'Save password',[password.wrap,again.wrap]):form(()=>update({}),password.wrap,again.wrap,submitButton('Save password')),
  button('Cancel',()=>run(async()=>{await request('cancel_recovery');renderAuth();})));
}
function renderAuth(mode='login',address=''){
 entry.hidden=false;app.hidden=true;entryPanel.setAttribute('aria-busy','false');view.replaceChildren();
 const signup=mode==='signup';
 const email=input('Email address',{type:'email',required:true,maxLength:254,autocomplete:'email',value:address,placeholder:'you@business.com'});
 const password=passwordField(node,signup
  ? {autocomplete:'new-password',minLength:12,hint:'At least 12 characters.'}
  : {autocomplete:'current-password'});
 const tabs=node('div',{class:'tabs'},button('Sign in',()=>{showNotice();renderAuth('login',val(email));},signup?'secondary':''),button('Create account',()=>{showNotice();renderAuth('signup',val(email));},signup?'':'secondary'));
 const authForm=form(async()=>{
  password.hide();
  const address=val(email);
  const res=await request(mode,{email:address,password:password.el.value});
  password.el.value='';
  if(res.authenticated){await boot();return;}
  renderAuth('login',address);showNotice('Check your inbox and spam folder for a confirmation link. If your email is already confirmed, sign in or use Forgot password.','success');focusFeedback(notice);
 },email.wrap,password.wrap,submitButton(signup?'Create account':'Sign in'));
 authForm.id='owner-auth-form';
 entryPanel.replaceChildren(txt('p','OWNER ACCESS','eyebrow'),txt('h2',signup?'Create your account':'Welcome back'),txt('p',signup?'Start with a verified email and set up your business.':'Sign in to your private business workspace.','muted'),tabs,authForm,
 node('div',{class:'auth-links'},button('Forgot password?',()=>mailScreen('forgot_password',val(email))),button('Resend confirmation',()=>mailScreen('resend_confirmation',val(email)))),
 txt('p','Early access is limited to approved email addresses.','fine'));
}
function renderSetup(){
 entry.hidden=false;app.hidden=true;entryPanel.setAttribute('aria-busy','false');
 const name=input('Business name',{required:true,maxLength:120,autocomplete:'organization'});
 const owner=input('Owner name',{required:true,maxLength:120,autocomplete:'name'});
 const category=input('Business category',{required:true,maxLength:80,placeholder:'e.g. Food, Fashion, Art, Retail, Services'},'Any category can be recorded. This release supports manual product orders.');
 entryPanel.replaceChildren(txt('p','STEP 01 / BUSINESS SETUP','eyebrow'),txt('h2','Create your workspace'),txt('p','Your records are private to your verified owner account. One business workspace per account is supported at present.','muted'),
 form(async()=>{const res=await cmd('setup',{name:val(name),owner_name:val(owner),category:val(category)});workspace=res.workspace;await openWorkspace();showNotice('Workspace created. Add your customers and catalogue to start.','success');},name.wrap,owner.wrap,category.wrap,submitButton('Create business workspace')),
 button('Account security',()=>run(()=>security.screen())),button('Sign out',()=>run(signout)));
}
async function boot(){
 try{const res=await cmd('bootstrap');workspace=res.workspace;if(!workspace){renderSetup();return;}await openWorkspace();}
 catch(e){if(e.code==='session_required'){renderAuth();return;}if(e.code==='mfa_required')return security.screen(e.code);throw e;}
}
async function openWorkspace(){
 entryPanel.replaceChildren();entry.hidden=true;app.hidden=false;$('business-name').textContent=workspace.name;$('business-category').textContent=workspace.category;await navigate('overview');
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
function stockBadges(product){
 const s=stockSnapshot(product),badges=[];
 if(!product.active)badges.push(txt('span','Inactive','pill'));
 else if(s.available===0)badges.push(txt('span','Out of stock','pill cancelled'));
 else if(s.lowStock)badges.push(txt('span','Low stock','pill preparing'));
 else badges.push(txt('span','Available','pill completed'));
 if(product.active&&s.available>0&&s.automationLimit!==null&&availableQuantity(product,'automation')===0)badges.push(txt('span','Automation limit reached','pill preparing'));
 return node('div',{class:'stock-badges'},badges);
}
function stockDetails(product){
 const s=stockSnapshot(product);
 return detail([['Selling unit',s.unit],['Physical sellable stock',s.onHand],['Unpaid checkout holds',s.reserved],['Paid, awaiting fulfilment',s.committed],['Available for new orders',s.available],['Units sold (paid orders)',s.sold??'Not available'],['Automation units sold',s.automationUsed],['Automation units held',s.automationHeld],['Automation sale limit',s.automationLimit??'No separate limit'],['Available to automation',availableQuantity(product,'automation')]]);
}
function orderRows(rows){
 return table(['Order / items','Customer','Work status','Total / due','Due date','Next action'],rows.map(o=>[
 node('div',{},button(orderRef(o.order_number),()=>run(()=>orderDetail(o.id)),'link-button'),txt('small',o.item_summary),txt('small',readable(o.source)+(o.allocation_channel==='automation'?' · Automation allowance':''))),
 node('div',{},txt('strong',o.customer_name),txt('small',o.customer_phone||o.customer_email||'No contact recorded')),
 node('div',{},status(o),txt('small',paymentState(o)),txt('small',inventoryStateLabel(o))),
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
 ...(s.inventory_units?[panel(txt('h2','Inventory quantities'),txt('p',s.low_stock_products+' active SKU(s) at or below their low-stock threshold. Available stock excludes holds and paid allocations.','inventory-note'),s.inventory_units.length?table(['Selling unit','Physical stock','Unpaid holds','Paid allocation','Available stock','Units sold'],s.inventory_units.map(i=>[i.selling_unit,i.on_hand_qty,i.reserved_qty,i.committed_qty,i.available_stock,i.units_sold])):txt('p','Add a SKU to start tracking quantities.','muted'),txt('p','All SKU quantities, grouped by selling unit. Sold units come from fully paid orders. Order counts appear separately above. Inactive SKUs cannot be ordered.','fine'),button('Manage quantities',()=>run(()=>list('products'))))]:[]),
 panel(txt('h2','Your next steps'),txt('p','Customers: '+s.customers+' · Active catalogue items: '+s.products+' · Non-cancelled orders: '+s.orders,'muted'),
 node('div',{class:'actions'},button('Add customer',()=>run(()=>editCustomer())),button('Add sellable SKU',()=>run(()=>editProduct())),button('All orders',()=>run(()=>navigate('orders'))))),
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
 if(kind==='products')records=rows.length?table(['Product / SKU','Unit price','Quantity','Sales / allowance','Status','Action'],rows.map(p=>{
  const s=stockSnapshot(p);
  return [node('div',{},txt('strong',p.name),txt('small',p.sku+' · '+(p.variant||'Standard')),txt('small','Unit: '+s.unit)),money(p.unit_price_minor),node('div',{class:'numeric'},txt('strong',s.available+' available'),txt('small',s.onHand+' physical'),txt('small',s.reserved+' held · '+s.committed+' paid allocation')),node('div',{},txt('strong',s.sold==null?'Paid units unavailable':s.sold+' units sold'),txt('small',s.automationLimit==null?'Automation: current stock limit':'Automation: '+s.automationUsed+' sold + '+s.automationHeld+' held / '+s.automationLimit),txt('small',availableQuantity(p,'automation')+' available to automation')),stockBadges(p),node('div',{class:'actions'},button('Manage',()=>run(()=>editProduct(p))),button('Adjust stock',()=>run(()=>adjustProduct(p))))];
 })):empty('No matching products','Add a product and its physical sellable stock.');
 const prev=button('Previous',()=>run(()=>list(kind,{q,filter,offset:Math.max(0,offset-50)})));prev.disabled=offset===0;
 const next=button('Next',()=>run(()=>list(kind,{q,filter,offset:offset+50})));next.disabled=!more;
 const quantityNotice=kind==='products'&&rows.length?txt('p',rows.filter(p=>p.active&&stockSnapshot(p).lowStock).length+' active SKU(s) at or below the low-stock threshold on this page. Available quantity excludes unpaid holds and paid allocations. Sold units are counted separately from orders.','inventory-note'):null;
 view.replaceChildren(heading(kindTitle[kind],kind==='orders'?'Orders, payment holds and fulfilment status.':kind==='customers'?'Customer records are separate from channel identities.':'Quantity is managed separately for every sellable SKU or variant.',[...(kind==='products'?[button('Product groups',()=>run(()=>catalogueStudio.list()))]:[]),primary('+ '+label,()=>run(add))]),panel(searchForm,quantityNotice,records,node('div',{class:'pager'},prev,txt('span',rows.length?String(offset+1)+'–'+String(offset+rows.length)+' records shown':'0 records','muted'),next)));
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
 const id=p?.id||crypto.randomUUID(),s=stockSnapshot(p||{});
 const stockMaximum=physicalStockMaximum(s.onHand);
 const unitLocked=Boolean(p)&&(s.onHand>0||s.reserved>0||s.committed>0||s.sold>0);
 const sku=input('SKU / product code',{required:true,maxLength:64,value:p?.sku||''});
 const name=input('Product name',{required:true,maxLength:160,value:p?.name||''});
 const variant=input('Variant (optional)',{maxLength:120,value:p?.variant||'',placeholder:'Size / colour / pack'});
 const price=input('Unit price (INR)',{required:true,inputMode:'decimal',value:p?(p.unit_price_minor/100).toFixed(2):'',placeholder:'299.00'});
 const stock=input('Physical sellable stock',{type:'number',required:true,min:s.reserved+s.committed,max:stockMaximum,step:1,value:s.onHand},'Count sellable units still physically with you, including held and paid orders not yet dispatched.'+(s.onHand>1000000?' This earlier count is preserved. While above 1,000,000, it can stay unchanged or decrease.':''));
 const unit=input('Selling unit',{required:true,maxLength:24,value:s.unit,readOnly:unitLocked,placeholder:'piece, pack, box'},unitLocked?'Locked while this SKU has stock, allocations or sold units. Create a new SKU to sell a different unit.':'Whole units only. Use a pack or measured unit for products sold in fixed amounts.');
 const minimum=input('Minimum per order',{type:'number',required:true,min:1,max:1000,step:1,value:p?.min_order_qty??1});
 const maximum=input('Maximum per order',{type:'number',required:true,min:1,max:1000,step:1,value:p?.max_order_qty??1000});
 const step=input('Quantity increment',{type:'number',required:true,min:1,max:1000,step:1,value:p?.quantity_step??1},'Allowed quantities start at the minimum, then increase by this amount.');
 const threshold=input('Low-stock alert at',{type:'number',required:true,min:0,max:1000000,step:1,value:p?.low_stock_threshold??5});
 const limit=input('Automation sale limit (optional)',{type:'number',min:s.automationUsed+s.automationHeld,max:1000000,step:1,value:s.automationLimit??''},'Total units allowed through automation. Already sold and held units use this limit. Blank uses current stock. To pause new holds, set the limit to sold + held units; 0 works only before any usage.');
 const reason=input('Reason for stock change',{maxLength:300},'Required when changing an existing physical stock count.');
 const active=check('Product is available for new orders',false,p?.active??true);
 const updateReason=()=>{const changed=Boolean(p)&&Number(val(stock))!==s.onHand;reason.el.required=changed;reason.wrap.hidden=!changed;};
 stock.el.addEventListener('input',updateReason);updateReason();
 const quantityPanel=p?panel(txt('h2','Current quantities'),stockBadges(p),stockDetails(p),txt('p','Available = physical sellable stock − unpaid holds − paid allocations. Dispatch reduces physical stock and paid allocation together.','fine'),node('div',{class:'actions'},button('Restock or adjust',()=>run(()=>adjustProduct(p))),button('Quantity history',()=>run(()=>quantityHistory(p))))):null;
 view.replaceChildren(heading(p?'Manage SKU':'Add standalone SKU','Each variant keeps its own stock and order quantity rules.',[button('Product groups',()=>run(()=>catalogueStudio.list()))]),...(quantityPanel?[quantityPanel]:[]),panel(form(async()=>{
  const amount=minor(val(price));if(amount<1)throw Error('Price must be greater than zero.');
  const quantities=quantitySettings({on_hand_qty:val(stock),selling_unit:val(unit),min_order_qty:val(minimum),max_order_qty:val(maximum),quantity_step:val(step),low_stock_threshold:val(threshold),automation_limit:val(limit)},{originalOnHandQty:s.onHand});
  if(quantities.on_hand_qty<s.reserved+s.committed)throw Error('Physical stock must cover unpaid holds and paid allocations.');
  if(quantities.automation_limit!==null&&quantities.automation_limit<s.automationUsed+s.automationHeld)throw Error('Automation allowance must cover units already sold and held.');
  if(p&&quantities.on_hand_qty!==s.onHand&&!val(reason))throw Error('Add a reason for the stock count change.');
  await cmd('product_save',{id,sku:val(sku),name:val(name),variant:val(variant),unit_price_minor:amount,...quantities,stock_reason:val(reason),active:active.el.checked,...(p?{version:p.version}:{})});
  await list('products');showNotice('Product and quantity settings saved.','success');
 },txt('h2','Product details'),grid(sku.wrap,name.wrap),variant.wrap,grid(price.wrap,unit.wrap),txt('h2','Stock and order quantities'),stock.wrap,reason.wrap,grid(minimum.wrap,maximum.wrap),grid(step.wrap,threshold.wrap),limit.wrap,active.wrap,node('div',{class:'actions'},submitButton('Save product'),button('Cancel',()=>run(()=>list('products')))))));
}
async function adjustProduct(p){
 const id=crypto.randomUUID(),s=stockSnapshot(p);
 const stockMaximum=physicalStockMaximum(s.onHand);
 const delta=input('Stock adjustment',{type:'number',required:true,min:-Math.min(1000000,s.available),max:Math.min(1000000,stockMaximum-s.onHand),step:1,placeholder:'e.g. 10 or -2'},'Positive adds sellable stock; negative corrects or removes it. Held and paid units remain protected.'+(s.onHand>1000000?' This earlier count can only decrease while above 1,000,000.':''));
 const reason=input('Reason',{required:true,maxLength:300,placeholder:'e.g. New delivery, damaged stock, count correction'});
 const preview=txt('p','Enter an adjustment to review the new quantities.','inventory-note');
 delta.el.addEventListener('input',()=>{
  try{const d=stockAdjustment(val(delta));preview.textContent='After adjustment: '+(s.onHand+d)+' physical · '+(s.available+d)+' available · unit: '+s.unit;}
  catch{preview.textContent='Enter a nonzero whole-number adjustment.';}
 });
 view.replaceChildren(heading('Restock or adjust',p.sku+' · '+p.name),panel(stockDetails(p)),panel(form(async()=>{
  const d=stockAdjustment(val(delta));
  if(s.onHand+d<s.reserved+s.committed)throw Error('This adjustment would remove units held or allocated to paid orders.');
  if(s.onHand+d>stockMaximum)throw Error(s.onHand>1000000?'This earlier physical count can only decrease while above 1,000,000 units.':'Physical stock cannot exceed 1,000,000 units.');
  if(!val(reason))throw Error('Add a reason for this adjustment.');
  await cmd('inventory_adjust',{id,product_id:p.id,version:p.version,delta:d,reason:val(reason)});
  await list('products');showNotice('Stock adjustment saved with its reason.','success');
 },delta.wrap,reason.wrap,preview,node('div',{class:'actions'},submitButton('Apply stock adjustment'),button('Cancel',()=>run(()=>list('products')))))));
}
async function quantityHistory(p,offset=0){
 const result=await cmd('quantity_history',{product_id:p.id,offset}),rows=result.rows.slice(0,50);
 const changed=(r,field)=>String(r['before_'+field]??'—')+' → '+String(r['after_'+field]??'—');
 const previous=button('Previous',()=>run(()=>quantityHistory(p,Math.max(0,offset-50))));previous.disabled=offset===0;
 const next=button('Next',()=>run(()=>quantityHistory(p,offset+50)));next.disabled=result.rows.length<=50;
 view.replaceChildren(button('← All SKUs',()=>run(()=>list('products')),'secondary back'),heading('Quantity history',p.sku+' · '+p.name),panel(txt('p','Recorded changes to physical, held and allocated quantities. A stock correction needs an owner reason.','muted'),rows.length?table(['Recorded at','Event / reason','Physical','Held','Paid allocation','Available','Automation allowance','Order'],rows.map(r=>[dateTime(r.created_at),node('div',{},txt('strong',readable(r.kind)),txt('small',r.reason||'System quantity transition')),changed(r,'on_hand_qty'),changed(r,'reserved_qty'),changed(r,'committed_qty'),changed(r,'available_stock'),node('div',{},txt('small','Held: '+changed(r,'automation_reserved_qty')),txt('small','Used: '+changed(r,'automation_used_qty')),txt('small','Limit: '+(r.before_automation_limit??'No separate limit')+' → '+(r.after_automation_limit??'No separate limit'))),r.order_id?button('Open order',()=>run(()=>orderDetail(r.order_id))):'—'])):empty('No quantity events','History starts when quantity controls are activated for this SKU.'),node('div',{class:'pager'},previous,txt('span',rows.length?String(offset+1)+'–'+String(offset+rows.length)+' events shown':'0 events','muted'),next),button('Earlier stock balance history',()=>run(()=>catalogueStudio.stockHistory(p)))));
}
async function newOrder(){
 markView('orders');const id=crypto.randomUUID(),items=new Map();let customer=null;
 const address=area('Delivery address',{maxLength:1500},'Required for local delivery or shipping.');
 const fulfilment=select('Fulfilment',['pickup','local_delivery','shipping'],'pickup');
 const source=select('Order source',['walk_in','phone','manual_chat','other'],'manual_chat');
 const allocation=select('Stock allowance',[['manual','Manual sale'],['automation','Use automation allowance']],'manual');
 allocation.wrap.append(txt('small','Choose automation allowance to count this order against each SKU’s automation limit. This selection sends no messages.'));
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
   const lines=[...items.values()];const total=orderTotal(lines,f,allocation.el.value);
   totals.replaceChildren(node('div',{class:'total-row'},'Items subtotal',money(total-f)),node('div',{class:'total-row'},'Delivery fee',money(f)),node('div',{class:'total-row final'},'Order total',money(total)));
  }catch(e){totals.replaceChildren(txt('p',items.size?e.message:'Add at least one product to calculate the total.','muted'));}
 };
 function displayLines(){
  lineBox.replaceChildren();
  for(const p of items.values()){
   const bounds=quantityBounds(p,allocation.el.value),s=stockSnapshot(p);
   const qty=input('Quantity',{type:'number',min:bounds.min,max:bounds.max,step:bounds.step,required:true,value:p.quantity});
   qty.el.addEventListener('input',()=>{p.quantity=Number(val(qty));refreshTotals();});
   lineBox.append(node('div',{class:'order-line'},node('div',{},txt('strong',p.name+' · '+p.sku),txt('small',(p.variant||'Standard')+' · '+money(p.unit_price_minor)+' / '+s.unit),txt('small',availableQuantity(p,allocation.el.value)+' available for this allowance · '+s.reserved+' held · '+s.committed+' paid allocation'),txt('small',bounds.orderable?'Minimum '+bounds.min+' · maximum available '+bounds.max+' · increments of '+bounds.step:'Unavailable for this allowance or below the minimum quantity.')),qty.wrap,button('Remove',()=>{items.delete(p.id);displayLines();})));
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
   const bounds=quantityBounds(p,allocation.el.value),s=stockSnapshot(p);
   const add=button('Add',()=>{if(items.has(p.id)){showNotice('This SKU is already in the order. Change the quantity instead.');return;}if(items.size>=50){showNotice('This release supports up to 50 order lines.','error');return;}items.set(p.id,{...p,quantity:bounds.min});displayLines();});add.disabled=!bounds.orderable;
   return node('div',{class:'pick-row'},node('div',{},txt('strong',p.name+' · '+p.sku),txt('small',(p.variant||'Standard')+' · '+money(p.unit_price_minor)+' / '+s.unit),txt('small',availableQuantity(p,allocation.el.value)+' available for this allowance · minimum '+bounds.min+' · increments of '+bounds.step),stockBadges(p)),add);
  }),...(r.rows.length?[]:[txt('p','No products found. Add catalogue items first.','muted')]),pagerFor(offset,r.rows.length>50,findProducts));
 }
 for(const [f,find] of [[cSearch,findCustomers],[pSearch,findProducts]])f.el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run(()=>find());}});
 function fulfilmentChanged(){const pickup=fulfilment.el.value==='pickup';address.wrap.hidden=pickup;address.el.required=!pickup;fee.wrap.hidden=pickup;if(pickup)fee.el.value='0';refreshTotals();}
 fulfilment.el.addEventListener('change',fulfilmentChanged);fee.el.addEventListener('input',refreshTotals);
 allocation.el.addEventListener('change',()=>{displayLines();run(()=>findProducts());});
 for(const f of [address,source,payment,due,notes])f.el.addEventListener('change',()=>confirmed.el.checked=false);
 const orderForm=form(async()=>{
  if(!customer)throw Error('Select a customer before saving.');
  if(!confirmed.el.checked)throw Error('Confirm the order details first.');
  const pickup=fulfilment.el.value==='pickup';
  const lines=[...items.values()];
  const f=pickup?0:minor(val(fee));orderTotal(lines,f,allocation.el.value);
  const p={id,customer_id:customer.id,customer_version:customer.version,source:source.el.value,allocation_channel:allocation.el.value,fulfilment:fulfilment.el.value,delivery_address:pickup?'':val(address),due_on:val(due),notes:val(notes),payment_preference:payment.el.value,delivery_fee_minor:f,confirmed:true,items:lines.map(x=>({product_id:x.id,version:x.version,unit_price_minor:x.unit_price_minor,quantity:x.quantity}))};
  const result=await cmd('order_create',p);await orderDetail(result.id);showNotice(orderRef(result.order_number)+' saved. Review the stock hold and payment state below before continuing.','success');
 },txt('h2','1. Customer'),node('div',{class:'toolbar'},cSearch.wrap,button('Search customers',()=>run(()=>findCustomers()))),customerResults,selected,node('hr',{class:'divider'}),txt('h2','2. Products and quantity'),allocation.wrap,node('div',{class:'toolbar'},pSearch.wrap,button('Search products',()=>run(()=>findProducts()))),productResults,lineBox,node('hr',{class:'divider'}),txt('h2','3. Fulfilment and payment'),grid(source.wrap,fulfilment.wrap),address.wrap,grid(payment.wrap,due.wrap),fee.wrap,notes.wrap,totals,confirmed.wrap,txt('p','Saving holds stock for 15 minutes. Record the complete payment before starting preparation. An unpaid expired or cancelled hold releases stock and its automation allowance. Payment is confirmed by the owner; an agreed method alone does not confirm receipt.','fine'),node('div',{class:'actions'},submitButton('Reserve stock and save order'),button('Back to orders',()=>run(()=>list('orders')))));
 view.replaceChildren(heading('New order','Create an owner-entered order using current prices and SKU quantity rules.'),panel(orderForm));
 fulfilmentChanged();displayLines();
 await Promise.all([findCustomers(),findProducts()]);
}
function printOrderSummary(order, items){
 const sheet=node('section',{class:'print-order-sheet'},
  txt('h1',workspace.name),txt('h2','Order summary '+orderRef(order.order_number)),
  detail([['Customer',order.customer_name],['Order status',readable(order.status)],
   ['Order placed',dateTime(order.created_at)+' (Asia/Kolkata)'],['Promised date',order.due_on],
   ['Fulfilment',readable(order.fulfilment)],
   ...(order.fulfilment==='pickup'?[]:[['Delivery address',order.delivery_address]])]),
  table(['Item','Quantity','Unit price','Line total'],items.map(item=>[
   item.name+' · '+item.sku+(item.variant?' · '+item.variant:''),item.quantity+' '+(item.selling_unit||'piece'),
   money(item.unit_price_minor),money(item.line_total_minor)
  ])),
  detail([['Items subtotal',money(order.items_total_minor)],['Delivery fee',money(order.delivery_fee_minor)],
   ['Order total',money(order.total_minor)],['Recorded collections',money(order.received_minor)],
   ['Outstanding amount',order.status==='cancelled'?'No amount due':money(order.total_minor-order.received_minor)],
   ['Payment status',paymentState(order)]]));
 document.querySelector('.print-order-sheet')?.remove();
 document.body.append(sheet);
 window.addEventListener('afterprint',()=>sheet.remove(),{once:true});
 window.print();
}
async function orderDetail(id){
 markView('orders');const d=await cmd('order_detail',{order_id:id}),o=d.order;
 const stage=nextStage(o),outstanding=remainingCollection(o);
 const statusActions=[button('Refresh order',()=>run(()=>orderDetail(id))),button('Print order summary',()=>printOrderSummary(o,d.items))];
 if(stage)statusActions.push(primary(nextAction(o),()=>run(async()=>{await cmd('order_status',{order_id:id,expected_status:o.status,status:stage});await orderDetail(id);showNotice('Order status updated.','success');})));
 const cancellation=[];
 if(o.status==='accepted'&&o.received_minor===0&&o.inventory_state==='reserved'&&!reservationExpired(o)){
  const reason=input('Cancellation reason',{required:true,maxLength:300});
  const confirmed=check('Confirm cancellation and release this unpaid stock hold and any automation allowance.',true);
  cancellation.push(panel(txt('h2','Cancel unpaid order'),form(async()=>{await cmd('order_status',{order_id:id,expected_status:o.status,status:'cancelled',reason:val(reason)});await orderDetail(id);showNotice('Order cancelled. The unpaid hold and any reserved automation allowance were released.','success');},reason.wrap,confirmed.wrap,node('button',{type:'submit',class:'danger'},'Cancel order'))));
 }
 const collect=[];
 if(outstanding>0){
  const payId=crypto.randomUUID();
  const method=select('Actual collection method',['cash','upi_manual','bank_transfer'],o.payment_preference==='upi_manual'?'upi_manual':o.payment_preference==='bank_transfer'?'bank_transfer':'cash');
  const ref=input('Transaction / collection reference',{maxLength:160},'Required for UPI and bank transfer. Do not record a screenshot as proof.');
  const confirm=check('I confirm the full '+money(outstanding)+' was actually collected, and I checked the relevant cash or transaction record.',true);
  const updateRef=()=>{ref.el.required=method.el.value!=='cash';};method.el.addEventListener('change',updateRef);updateRef();
  const saveCollection=submitButton('Record full payment');
  const collectionNote=txt('p',o.received_minor>0?'Earlier partial collections remain in the history. Record the complete remaining balance once to settle this order.':'Record the complete order amount before preparation. Only confirm funds you received. Check pending online payments first to avoid collecting twice.','muted');
  collect.push(panel(txt('h2',o.received_minor>0?'Settle remaining balance':'Record full payment'),collectionNote,
  form(async()=>{const amount=remainingCollection(o);if(amount!==outstanding)throw failure('reservation_expired');await cmd('collection_add',{id:payId,order_id:id,amount_minor:amount,method:method.el.value,reference:val(ref),confirmed:confirm.el.checked});await orderDetail(id);showNotice('Full payment recorded by owner. Stock is allocated without deducting availability again.','success');},node('div',{class:'payment-amount'},txt('small','Exact amount to record'),txt('strong',money(outstanding)),txt('small','This amount settles the outstanding balance.')),method.wrap,ref.wrap,confirm.wrap,saveCollection)));
  if(o.inventory_state==='reserved'&&o.reservation_expires_at){
   setTimeout(()=>{if(saveCollection.isConnected&&reservationExpired(o)){saveCollection.disabled=true;collectionNote.textContent='This stock hold has expired. Refresh the order to see the released stock before recording another order.';}},Math.max(0,Date.parse(o.reservation_expires_at)-Date.now()+25));
  }
 }
 const inventoryNote=o.inventory_state==='reserved'?(o.reservation_expires_at?'Unpaid units are held until '+dateTime(o.reservation_expires_at)+' (Asia/Kolkata). Record the full payment before then. An expired hold releases stock and automation allowance.':'This earlier order has a stock reservation with no expiry. Settle the outstanding amount before continuing fulfilment.'):o.inventory_state==='committed'?'Units are allocated to this paid order until dispatch or pickup. Availability was already reduced when stock was held.':o.inventory_state==='fulfilled'?'These units left physical stock on dispatch or pickup. Sold units are counted once after full payment.':o.inventory_state==='released'?'This order no longer holds stock or automation allowance. Review current quantities before creating another order.':'The earlier inventory allocation is preserved in this order’s history.';
 const events=d.events.map(e=>node('li',{},txt('strong',readable(e.action)),txt('p',e.action==='collection_recorded'?money(e.details.amount_minor)+(e.details.evidence==='provider_verified'?' · Provider verified':' · Owner confirmed'):e.action==='status_changed'?readable(e.details.from)+' → '+readable(e.details.to)+(e.details.reason?' · '+e.details.reason:''):e.details.source==='customer_confirmed'?'Customer confirmed quote':e.action==='accepted'?(e.details.inventory_state==='reserved'?'Unpaid stock hold created by owner':'Order accepted by owner'):e.details.reason||'Recorded order activity','muted'),node('time',{dateTime:e.created_at},dateTime(e.created_at))));
 view.replaceChildren(button('← All orders',()=>run(()=>list('orders')),'secondary back'),
 heading(orderRef(o.order_number),'Saved '+dateTime(o.created_at)+' · '+readable(o.source),statusActions),
 panel(node('div',{class:'heading'},node('div',{},txt('p','WORK STATUS','eyebrow'),status(o)),txt('strong',nextAction(o))),node('hr',{class:'divider'}),detail([['Customer',o.customer_name],['Phone',o.customer_phone],['Email',o.customer_email],['Fulfilment',readable(o.fulfilment)],['Promised date',o.due_on],['Delivery address',o.fulfilment==='pickup'?'Pickup':o.delivery_address],['Payment preference',readable(o.payment_preference)],['Stock allowance',o.allocation_channel==='automation'?'Automation allowance':'Manual sale'],['Inventory state',inventoryStateLabel(o)],['Notes',o.notes]]),txt('p',inventoryNote,'inventory-note')),
 panel(txt('h2','Order items'),table(['Product / SKU','Variant','Quantity / unit','Unit price','Line total'],d.items.map(i=>[node('div',{},txt('strong',i.name),txt('small',i.sku)),i.variant||'—',i.quantity+' '+(i.selling_unit||'piece'),money(i.unit_price_minor),money(i.line_total_minor)])),node('hr',{class:'divider'}),detail([['Items subtotal',money(o.items_total_minor)],['Delivery fee',money(o.delivery_fee_minor)],['Original order total',money(o.total_minor)],['Recorded collections',money(o.received_minor)],['Outstanding amount',o.status==='cancelled'?'No amount due':money(o.total_minor-o.received_minor)],['Collection status',paymentState(o)]])),
 ...collect,...cancellation,
 panel(txt('h2','Collection history'),d.collections.length?table(['Recorded at','Amount','Method','Reference','Evidence'],d.collections.map(p=>[dateTime(p.created_at),money(p.amount_minor),readable(p.method),p.reference||'—',readable(p.evidence)])):empty('No collections recorded','The selected payment method is not evidence of receipt.')),
 panel(txt('h2','Activity history'),node('ol',{class:'timeline'},events)),
 panel(txt('h2','Documents and after-sales'),txt('p','This is an operational order record, not a tax invoice. View invoices and shipment references for chat orders in Automation → Records. Full collection is required before work.','muted')));
}
function settings(){
 view.replaceChildren(heading('Settings','Workspace identity and current feature availability.'),panel(txt('h2','Business profile'),detail([['Business name',workspace.name],['Owner name',workspace.owner_name],['Category',workspace.category],['Currency',workspace.currency],['Timezone',workspace.timezone],['Access','Owner only']]),txt('p','Business-profile editing, multiple locations and staff invitations are not yet available.','fine')),
 panel(txt('h2','Sign-in security'),button('Manage authenticators',()=>run(()=>security.screen()))),
 panel(txt('h2','Connections'),button('Channel and payment setup',()=>run(()=>automation.studio('setup')))),panel(txt('h2','Infrastructure'),txt('p','See current Vercel and Supabase connectivity separately.','muted'),node('a',{href:'/status.html'},'Open system status')));
}
const mediaStudio=createProductMedia({node,txt,button,heading,panel,form,submitButton,empty,input,check,val,dateTime,showNotice,cmd,run,markView,view,requestMedia,openGroup:id=>catalogueStudio.open(id)});
const intelligenceStudio=createCatalogueIntelligence({node,txt,button,heading,panel,form,submitButton,empty,check,select,detail,showNotice,cmd,run,markView,view,requestAi,openGroup:id=>catalogueStudio.open(id),openPhotos:id=>mediaStudio.open(id),editDraft:(data,ai)=>catalogueStudio.editDraft(data,ai)});
const ownerControls=createOwnerControls({node,txt,button,primary,heading,panel,form,submitButton,empty,input,area,select,check,val,table,detail,dateTime,showNotice,cmd,run,markView,view,orderRef,readable});
const automation=createAutomation({node,txt,button,heading,panel,form,submitButton,empty,input,area,select,check,val,table,detail,dateTime,showNotice,cmd,run,markView,view,readable,money,orderRef,orderDetail,grid,preview:ownerControls.automation});
const catalogueStudio=createCatalogueStudio({node,txt,button,primary,heading,panel,form,submitButton,empty,input,area,select,check,val,grid,detail,table,money,dateTime,showNotice,cmd,run,markView,view,listSKUs:()=>list('products'),editSKU:editProduct,openPhotos:id=>mediaStudio.open(id),openIntelligence:id=>intelligenceStudio.open(id)});
$('navigation').addEventListener('click',e=>{const b=e.target.closest('button[data-view]');if(b)run(()=>navigate(b.dataset.view));});
$('logout').addEventListener('click',()=>run(signout));
// Strip callback state before any application request. Never accept implicit tokens as a session.
function takeCallback(){
 const state=authLinkState(location);
 if(state.handled)history.replaceState(null,'',location.pathname);
 return state;
}
// An email link can also target an already open tab without a document reload.
window.addEventListener('hashchange',()=>{
 const state=takeCallback();
 if(state.linkError||state.confirmed||state.forgot)run(()=>startWorkspace(state));
});
async function startWorkspace({authCode,linkError,confirmed,forgot}=takeCallback()){
 entryPanel.setAttribute('aria-busy','true');
 try{
  if(forgot){mailScreen('forgot_password');return;}
  if(linkError){renderAuth();showNotice('This email link has expired or is invalid. Request a new link.','error');return;}
  if(confirmed){renderAuth();showNotice('Email confirmation received. Sign in to continue.','success');return;}
  if(authCode){
   try{resetForm((await request('recovery_exchange',{code:authCode})).factors);}
   catch(error){mailScreen('forgot_password');showNotice(lookupError(error),'error');}
   return;
  }
  await boot();
 }
 catch(e){
  if(!entry.hidden){
   entryPanel.replaceChildren(node('div',{class:'boot-recovery'},txt('p','CONNECTION CHECK','eyebrow'),txt('h2','Could not open your workspace'),txt('p',lookupError(e),'muted'),node('div',{class:'actions'},primary('Retry connection',()=>run(startWorkspace)),button('Go to sign in',()=>{showNotice();renderAuth();})),node('p',{class:'fine'},node('a',{href:'/status.html'},'Check system status'))));
  }else throw e;
 }finally{entryPanel.setAttribute('aria-busy','false');}
}
run(startWorkspace);

