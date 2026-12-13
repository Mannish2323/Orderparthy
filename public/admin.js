import {passwordField,securityErrors,securityUI} from './account-security.js';
import {founderTools} from './automation-admin.js';
import {fetchJson,requestErrorText} from './workspace-request.js';
import {PHASES} from './phase-register.js';
const $=id=>document.getElementById(id);
const entry=$('admin-entry'),app=$('admin-app'),view=$('admin-view'),notice=$('admin-notice');
const errors={engine_unavailable:'The automation database is unavailable. Verify the worker connection and migration.',feature_locked:'Approve API requirements before enabling this feature.',session_required:'Sign in to your verified account.',platform_access_denied:'This account has not been assigned the founder role.',platform_mfa_required:'Verify your authenticator code before accessing platform data.',mfa_factor_exists:'An authenticator factor already exists. Verify that factor; if you lost its key, use a secure account recovery process.',invalid_mfa_code:'The authenticator code or factor was not accepted.',mfa_unavailable:'Authenticator service is unavailable or not configured.',confirmed_owner_required:'Confirm your email before using account security.',auth_failed:'Sign-in failed. Check your credentials.',email_not_confirmed:'Confirm your email and sign in again.',not_configured:'This environment has no production authentication configuration.',rate_limited:'Too many requests. Wait before retrying.',network_unavailable:'Connection interrupted. Check your connection.',request_timeout:'Request timed out. Refresh the current state before trying again.',workspace_unavailable:'The service is unavailable.',stale_record:'The record changed. Refresh before deciding again.',confirmation_required:'Confirm the action first.',requirement_not_found:'This requirement is no longer available.',access_denied:'Access denied.'};
Object.assign(errors,securityErrors);
const fail=code=>Object.assign(Error(errors[code]||'Request failed.'),{code});
function node(tag,props={},...children){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k==='on')for(const [e,fn] of Object.entries(v))n.addEventListener(e,fn);else if(k in n&&!k.startsWith('aria-')&&k!=='role')n[k]=v;else n.setAttribute(k,v===true?'':String(v));}
 for(const c of children.flat(Infinity))if(c!=null)n.append(c instanceof Node?c:document.createTextNode(String(c)));
 return n;
}
const txt=(tag,text,cls)=>node(tag,{class:cls},text);
const btn=(text,fn,cls='secondary')=>node('button',{type:'button',class:cls,on:{click:()=>run(fn)}},text);
const primary=(text,fn)=>btn(text,fn,'');
const panel=(...children)=>node('section',{class:'panel'},children);
const heading=(title,desc,actions=[])=>node('header',{class:'heading'},node('div',{},txt('h1',title),txt('p',desc)),node('div',{class:'actions'},actions));
function field(label,props={}){const el=node('input',props);return {el,wrap:node('label',{class:'field'},label,el)};}
function confirm(label){const el=node('input',{type:'checkbox',required:true});return {el,wrap:node('label',{class:'check'},el,txt('span',label))};}
function form(fn,...children){return node('form',{class:'form',on:{submit:e=>{e.preventDefault();run(fn,e.currentTarget);}}},children);}
const submit=text=>node('button',{type:'submit'},text);
const titleCase=v=>String(v).replaceAll('_',' ').replace(/^./,x=>x.toUpperCase());
const when=v=>v?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(v)):'Not recorded';
const setNotice=(s='',bad=false)=>{notice.hidden=!s;notice.textContent=s;notice.className='notice'+(bad?' error':'');};
let busy=false,screen='overview';
async function run(fn,target){
 if(busy)return;busy=true;setNotice();document.querySelectorAll('.form-feedback').forEach(e=>e.remove());
 const buttons=[...document.querySelectorAll('button')].filter(x=>!x.disabled);buttons.forEach(b=>b.disabled=true);
 try{await fn();}
 catch(e){
  if(['mfa_required','platform_mfa_required','recent_mfa_required','platform_access_denied'].includes(e.code)){
   showEntry(txt('p','Checking access…'));
   try{await security.screen(e.code);return;}catch(err){e=err;}
  }
  const msg=requestErrorText(e,errors);
  if(e.code==='session_required')login();
  if(target?.isConnected){const box=node('div',{class:'form-feedback',role:'alert',tabIndex:-1},msg);target.prepend(box);box.focus();}
  else{setNotice(msg,true);notice.focus();}
 }finally{busy=false;buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}
}
async function request(action,payload={}){
 return fetchJson(action.startsWith('founder_')?'/api/automation':'/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,payload})},{makeError:fail,timeoutMs:30000});
}
async function read(action,payload={}){
 try{return await request(action,payload);}catch(e){if(e.code!=='session_required')throw e;await request('refresh');return request(action,payload);}
}
function showEntry(...parts){entry.hidden=false;app.hidden=true;view.replaceChildren();entry.replaceChildren(...parts);}
function login(){
 const email=field('Email address',{type:'email',required:true,maxLength:254,autocomplete:'email'});
 const pass=passwordField(node,{autocomplete:'current-password'});
 showEntry(txt('p','RESTRICTED PLATFORM ACCESS','eyebrow'),txt('h1','Platform sign in'),txt('p','Only a separately provisioned founder account with verified MFA can access administration.','muted'),
 form(async()=>{pass.hide();await request('login',{email:email.el.value.trim(),password:pass.el.value});pass.el.value='';await boot();},email.wrap,pass.wrap,submit('Sign in')),
 node('a',{href:'/#forgot-password'},'Forgot password?'),txt('p','New account? Register in the business workspace and verify your email first. Registration does not grant admin access.','fine'),node('a',{href:'/'},'Return to business workspace'));
}
async function signOut(){const r=await request('logout');login();setNotice(r.provider_revoked?'Signed out.':'Browser session cleared; remote revocation was not confirmed.');}
const security=securityUI({node,txt,field,form,submit,button:btn,show:showEntry,request:read,boot,logout:signOut,notice:setNotice,admin:true});
async function boot(){
 try{await load('overview');entry.replaceChildren();entry.hidden=true;app.hidden=false;}
 catch(e){
  if(e.code==='session_required'){login();return;}
  if(['platform_access_denied','platform_mfa_required','mfa_required','recent_mfa_required'].includes(e.code)){
   await security.screen(e.code);return;
  }
  showEntry(txt('h1','Could not open platform control'),txt('p',requestErrorText(e,errors),'muted'),primary('Retry',boot),btn('Go to sign in',async()=>login()));
 }
}
function table(headers,rows){return node('div',{class:'table-wrap',tabIndex:0,role:'region','aria-label':'Records'},node('table',{},node('thead',{},node('tr',{},headers.map(h=>node('th',{scope:'col'},h)))),node('tbody',{},rows.map(r=>node('tr',{},r.map(c=>node('td',{},c)))))));}
const kpi=(label,value,desc)=>node('article',{class:'kpi'},txt('small',label),txt('strong',value),txt('span',desc));
function requirementCard(r){
 const options=['pending','approved','rejected','changes_requested'];
 const choose=node('select',{},options.map(x=>node('option',{value:x},titleCase(x))));choose.value=r.decision;
 const yes=confirm('Record this administrative decision only. It does not activate the provider, store credentials or authorize a charge.');
 return node('article',{class:'admin-requirement'},node('div',{class:'admin-header'},txt('h2',r.title),txt('span',titleCase(r.decision),'admin-state')),txt('p',r.purpose),txt('p','Required: '+r.required_setup,'muted'),txt('p','Last decision: '+when(r.decided_at),'fine'),
 form(async()=>{await request('admin_decide',{key:r.key,expected_version:r.version,decision:choose.value,confirmed:yes.el.checked});await load('requirements');setNotice('Decision recorded. Provider activation still requires setup and testing.');},node('label',{class:'field'},'Decision',choose),yes.wrap,submit('Save decision')));
}
async function load(name,offset=0){
 if(name==='businesses'){const r=await read('admin_businesses',{offset});render(name,r.data);return;}
 const r=await read('admin_overview');
 const scheduler=name==='overview'
  ? await read('founder_health').then(result=>result.data,error=>({error:error.code||'engine_unavailable'}))
  : null;
 render(name,r.data,scheduler);
}
const controls=founderTools({node,txt,heading,panel,view,btn,form,field,confirm,submit,when,read,request,setNotice,table,titleCase,load});
function schedulerPanel(health){
 if(health?.error==='recent_mfa_required')
  return panel(txt('h2','Automation scheduler'),btn('Verify authenticator to view scheduler',()=>security.screen('recent_mfa_required')));
 if(!health||health.error)
  return panel(txt('h2','Automation scheduler'),txt('p','Scheduler status is unavailable. Refresh to retry.','muted'));
 const rows=[['Status',health.status==='ok'?'Healthy':'Needs attention'],['Last successful run',when(health.last_success_at)],
  ['Oldest due job',health.oldest_due_seconds===null?'No overdue jobs':health.oldest_due_seconds+' seconds'],
  ['Oldest expired stock hold',health.oldest_expired_hold_seconds===null?'No expired holds':health.oldest_expired_hold_seconds+' seconds'],
  ['Workspace errors',health.workspace_errors],['Failed jobs',health.failed_jobs],['Uncertain deliveries',health.uncertain_jobs]];
 return panel(txt('h2','Automation scheduler'),node('dl',{class:'details'},rows.map(([label,value])=>node('div',{},txt('dt',label),txt('dd',value)))));
}
function render(name,data,scheduler=null){
 screen=name;for(const b of $('admin-nav').querySelectorAll('button')){if(b.dataset.screen===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 if(name==='overview'){
  const c=data.counts;
  view.replaceChildren(heading('Platform overview','Actual aggregate counts · Founder only',[btn('Manage authenticators',()=>security.screen()),btn('Refresh',()=>load('overview'))]),
   node('div',{class:'kpis'},kpi('Businesses',c.businesses,'Registered workspaces'),kpi('Orders',c.orders,'Merchant order records; not platform revenue'),kpi('Pending decisions',c.pending_requirements,'Pending / changes requested'),kpi('Approved requirements',c.approved_requirements,'Decision only; not active'),kpi('AI attempts',c.ai_attempts,'Reserved attempts, not billed usage'),kpi('Enabled AI pilots',c.enabled_ai_pilots,'Database allowlist')),
   schedulerPanel(scheduler),
   panel(txt('h2','Release controls'),txt('p','Use Businesses to configure permissions, AI budgets and emergency stops. Provision credentials separately on the server.','muted'),node('div',{class:'actions'},primary('Review API requirements',()=>load('requirements')),btn('Development phases',()=>load('phases')))));
 }else if(name==='requirements'){
  view.replaceChildren(heading('API requirements and approvals','Review purpose and setup needs before integration activation.',[btn('Refresh',()=>load('requirements'))]),panel(txt('h2','Approval boundaries'),txt('p','Do not paste keys or passwords here. Use the official provider console or a future audited secret provisioning workflow. Approval records are not activation or spending authorization.','muted'),node('div',{class:'actions'},node('a',{href:'https://supabase.com/dashboard/project/xbuuqiqmlrdoitgtccaz'},'Supabase console'),node('a',{href:'https://vercel.com/manish63018-3859s-projects/orderparthy'},'Vercel console'))),node('div',{class:'admin-section-grid'},data.requirements.map(requirementCard)));
 }else if(name==='businesses'){
  const rows=data.rows.slice(0,50),offset=data.offset||0,prev=btn('Previous',()=>load(name,Math.max(0,offset-50))),next=btn('Next',()=>load(name,offset+50));prev.disabled=offset===0;next.disabled=data.rows.length<=50;
  view.replaceChildren(heading('Businesses','Manage business permissions without viewing customer records or credentials.'),panel(rows.length?table(['Business','Category','Created','Automation'],rows.map(b=>[b.name,b.category,when(b.created_at),btn('Permissions',()=>controls(b.id))])):txt('p','No registered businesses.','muted'),node('div',{class:'pager'},prev,txt('span','Page '+(Math.floor(offset/50)+1),'muted'),next)));
 }else if(name==='phases'){
  view.replaceChildren(heading('Development phases','Repository-backed status register. A started phase is not a completed release.'),node('div',{class:'admin-section-grid'},PHASES.map(p=>node('article',{class:'admin-phase'},txt('p',p.id+' · '+titleCase(p.status),'eyebrow'),txt('h2',p.title),txt('p',p.current),txt('p','Exit gate: '+p.exit,'muted')))));
 }else{
  view.replaceChildren(heading('Approval audit history','Latest 50 actual administrative decisions.'),panel(data.audit.length?table(['Requirement','Previous','Decision','Version','Actor','At'],data.audit.map(a=>[a.requirement_key,titleCase(a.previous_decision),titleCase(a.decision),a.version,a.actor_id,when(a.created_at)])):txt('p','No decisions recorded.','muted')));
 }
}
$('admin-nav').addEventListener('click',e=>{const b=e.target.closest('button[data-screen]');if(b)run(()=>load(b.dataset.screen));});
$('admin-logout').addEventListener('click',()=>run(signOut));run(boot);
