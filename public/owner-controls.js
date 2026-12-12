const KINDS={order_reserved:'Unpaid order reserved',collection_recorded:'Owner recorded full collection',order_dispatched:'Order dispatched',order_completed:'Order completed',order_cancelled:'Order cancelled'};
const TOPICS=['hours','location','delivery','returns','payments','services','faq','other'];
export function createOwnerControls(h){
 const {node,txt,button,primary,heading,panel,form,submitButton,empty,input,area,select,check,val,table,detail,dateTime,showNotice,cmd,run,markView,view,orderRef,readable}=h;
 const facts=entries=>entries?.length?table(['Topic','Question','Answer'],entries.map(x=>[readable(x.topic),x.question,x.answer||'Unknown'])):empty('No entries','No business facts have been approved in this section.');
 async function knowledge(){
  markView('knowledge');const data=await cmd('knowledge_get');
  const parts=[heading('Business knowledge','Owner-authored facts for future grounded assistance.',[primary(data.draft!==null?'Edit draft':'Create draft',()=>run(()=>editKnowledge(data)))]),
   panel(txt('h2',data.published?'Approved revision '+data.published.revision:'No approved knowledge yet'),txt('p',data.published?'Approved '+dateTime(data.published.approved_at)+'. Live price, stock, order and payment records remain authoritative.':'Create and approve accurate business information before connecting a customer assistant.','muted'),facts(data.published?.entries))];
  if(data.draft!==null){
   const missing=data.draft.filter(x=>!x.answer?.trim()).length;
   parts.push(panel(txt('h2','Saved draft · version '+data.version),facts(data.draft),txt('p',missing?missing+' unanswered fields must be completed or removed before publication.':'Review this exact saved version. Publication is internal, not a customer message.','muted')));
   if(!missing){
    const yes=check('I verified all saved business facts. Publish this exact revision, replacing the previous approved knowledge.',true);
    parts.push(panel(form(async()=>{await cmd('knowledge_publish',{expected_version:data.version,confirmed:yes.el.checked});await knowledge();showNotice('Business knowledge approved. No customer message sent.','success');},yes.wrap,submitButton('Approve and publish knowledge'))));
   }
  }
  parts.push(panel(txt('h2','Data authority'),txt('p','Use this for timings, locations, general policies and FAQs. Do not store credentials, customer private details or payment evidence here. This module does not yet retrieve knowledge into a live AI conversation.','muted')));
  view.replaceChildren(...parts);
 }
 function editKnowledge(data){
  const rows=[],box=node('div',{class:'catalogue-rows'});
  function add(item={}){
   if(rows.length>=30){showNotice('Up to 30 entries per version.','error');return;}
   const topic=select('Topic',TOPICS,item.topic||'faq'),q=input('Question / fact name',{required:true,maxLength:200,value:item.question||''}),a=area('Known answer (optional in draft)',{maxLength:1500,value:item.answer||''},'Blank means unknown; never guess a policy.');
   const row={topic,q,a};row.el=node('div',{class:'catalogue-edit-row'},topic.wrap,q.wrap,a.wrap,button('Remove entry',()=>{rows.splice(rows.indexOf(row),1);row.el.remove();}));rows.push(row);box.append(row.el);
  }
  for(const item of data.draft??data.published?.entries??[])add(item);
  view.replaceChildren(heading('Edit knowledge draft','Do not include secrets or customer personal records.'),panel(form(async()=>{
   const entries=rows.map(r=>({topic:r.topic.el.value,question:val(r.q),answer:val(r.a)||null}));
   await cmd('knowledge_save',{expected_version:data.version,entries});await knowledge();showNotice('Knowledge draft saved for review.','success');
  },button('+ Add fact or FAQ',()=>add()),box,node('div',{class:'actions'},submitButton('Save draft'),button('Cancel',()=>run(knowledge))))));
 }
 async function automation(offset=0){
  markView('automation');const data=await cmd('automation_get',{offset});
  const mode=select('Operating mode',[['manual','Manual (no suggestions)'],['assisted','Assisted dry run']],data.mode);
  const rules=Object.entries(KINDS).map(([key,title])=>({key,field:check(title,false,data.rules.includes(key))}));
  const yes=check('Save these preview rules. No external messages, payments or order changes will execute.',true);
  const prev=button('Previous',()=>run(()=>automation(Math.max(0,offset-50))));prev.disabled=offset===0;
  const next=button('Next',()=>run(()=>automation(offset+50)));next.disabled=data.events.length<=50;
  view.replaceChildren(heading('Automation Studio','Real order events · Safe action previews only.',[button('Refresh events',()=>run(()=>automation(offset)))]),
   panel(txt('h2','Operating controls'),txt('p','Automatic execution is not installed. Events are recorded when order operations commit. Preview rules never send a message, create a payment link, or alter an order.','muted'),form(async()=>{await cmd('automation_save',{expected_version:data.version,mode:mode.el.value,rules:rules.filter(r=>r.field.el.checked).map(r=>r.key),confirmed:yes.el.checked});await automation();showNotice('Preview rules saved.','success');},mode.wrap,rules.map(r=>r.field.wrap),yes.wrap,submitButton('Save preview rules'))),
   panel(txt('h2','Recent order events'),data.events.length?table(['Order','Event','Recorded at','Action'],data.events.slice(0,50).map(e=>[orderRef(e.order_number),KINDS[e.kind]||e.kind,dateTime(e.created_at),button('Preview',()=>run(()=>preview(e.id)))])):empty('No order events','New real manual orders will produce events. No test events are shown.'),node('div',{class:'pager'},prev,txt('span','Page '+(Math.floor(offset/50)+1),'muted'),next)),
   panel(txt('h2','Pending engine capabilities'),txt('p','Worker leases, scheduler, reliable external delivery, retries, dead-letter recovery, customer consent, approval execution and emergency-stop enforcement are not connected.','muted')));
 }
 async function preview(id){
  const p=await cmd('automation_preview',{event_id:id});
  view.replaceChildren(button('← Automation Studio',()=>run(()=>automation()),'secondary back'),heading('Automation preview','Dry run · No side effects'),panel(txt('h2',readable(p.outcome)),txt('p',p.reason,'muted'),detail([['Order',orderRef(p.order_number)],['Trigger',KINDS[p.kind]],['Current status',readable(p.current_status)],['Proposed action',readable(p.candidate)],['Execution','Disabled'],['Payment evidence',p.payment_evidence||'Not applicable']])));
 }
 return {knowledge,automation};
}
