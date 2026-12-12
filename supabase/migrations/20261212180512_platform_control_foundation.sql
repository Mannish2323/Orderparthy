-- Platform decisions are administrative approval records, not permission to spend or activate a provider.
create table orderparthy_private.platform_admins (
 user_id uuid primary key references auth.users(id),
 role text not null default 'founder' check(role='founder'),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table orderparthy_private.platform_requirements (
 key text primary key,
 title text not null,
 purpose text not null,
 required_setup text not null,
 decision text not null default 'pending' check(decision in ('pending','approved','rejected','changes_requested')),
 version integer not null default 1 check(version>0),
 decided_by uuid references auth.users(id),
 decided_at timestamptz
);
insert into orderparthy_private.platform_requirements(key,title,purpose,required_setup) values
 ('auth_smtp','Production email and authentication','Verified signup, recovery and founder identity','Custom SMTP, sender/domain verification, redirect URLs, rate limits and real email tests'),
 ('ai_gateway','AI Gateway pilot','Photo suggestions and future grounded assistant','Provider privacy review, model and project spending budget, explicit pilot allowlist and live test'),
 ('whatsapp','WhatsApp Business','Official merchant conversations','Meta app review, embedded signup, account mapping, webhook signature and message policy tests'),
 ('instagram','Instagram messaging','Official merchant conversations','Professional account authorization, Meta permissions and webhook tests'),
 ('gmail','Gmail','Merchant email conversations','Google OAuth verification, scoped permissions and secure token lifecycle'),
 ('payments','Merchant payment gateway','Verified online collection and refunds','Merchant onboarding, KYC, provider approval, signed webhooks and reconciliation'),
 ('billing','Billing and tax','Invoices, receipts and credit adjustments','Issuer/tax settings and accountant-approved document rules'),
 ('courier','Delivery provider','Tracking and fulfilment updates','Merchant courier authorization, signed events and delivery reconciliation'),
 ('observability','Monitoring and recovery','Alerting, backups and incident handling','Error tracking, monitoring budget, restore drill and incident ownership'),
 ('commercial','Commercial launch','Paid merchant operation','Commercial hosting eligibility, pricing, privacy, support and pilot acceptance');
create table orderparthy_private.platform_decisions (
 id bigint generated always as identity primary key,
 requirement_key text not null references orderparthy_private.platform_requirements(key),
 previous_decision text not null,
 decision text not null,
 version integer not null,
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp(),
 unique(requirement_key,version)
);
create index op_platform_decision_actor on orderparthy_private.platform_decisions(actor_id);
create index op_platform_requirement_actor on orderparthy_private.platform_requirements(decided_by);
-- Only private, administrator-provisioned roles; no signup, email-domain or user_metadata elevation.
create function orderparthy_private.platform_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); sid uuid; r orderparthy_private.platform_requirements%rowtype; old_decision text; d text; rows jsonb; offs integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
  (select 1 from auth.users au join orderparthy_private.platform_admins pa on pa.user_id=au.id
   where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous and pa.active)
 then raise exception using errcode='42501',message='platform_access_denied'; end if;
 if coalesce(auth.jwt()->>'session_id','') !~ '^[0-9a-fA-F-]{36}$'
 then raise exception using errcode='42501',message='platform_mfa_required'; end if;
 sid:=(auth.jwt()->>'session_id')::uuid;
 if auth.jwt()->>'aal' is distinct from 'aal2' or not exists(
  select 1 from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
  where s.id=sid and s.user_id=u and s.aal::text='aal2' and (s.not_after is null or s.not_after>now())
   and f.status::text='verified' and f.factor_type::text='totp')
 then raise exception using errcode='42501',message='platform_mfa_required'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>2048
 then raise exception using errcode='22023',message='invalid_request'; end if;
 if a='admin_overview' then
  return jsonb_build_object('role','founder','counts',jsonb_build_object(
   'businesses',(select count(*) from public.op_workspaces),
   'orders',(select count(*) from public.op_orders),
   'pending_requirements',(select count(*) from orderparthy_private.platform_requirements where decision in ('pending','changes_requested')),
   'approved_requirements',(select count(*) from orderparthy_private.platform_requirements where decision='approved'),
   'ai_attempts',(select count(*) from orderparthy_private.catalogue_ai_attempts),
   'enabled_ai_pilots',(select count(*) from orderparthy_private.catalogue_ai_pilots where enabled)),
   'requirements',(select jsonb_agg(to_jsonb(x) order by x.key) from orderparthy_private.platform_requirements x),
   'audit',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]'::jsonb) from
    (select id,requirement_key,previous_decision,decision,version,actor_id,created_at from orderparthy_private.platform_decisions order by id desc limit 50)x));
 end if;
 if a='admin_businesses' then
  offs:=greatest(0,least(100000,coalesce((p->>'offset')::integer,0)));
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id),'[]'::jsonb) into rows from
   (select id,name,category,created_at from public.op_workspaces order by created_at desc,id limit 51 offset offs)x;
  return jsonb_build_object('rows',rows,'offset',offs);
 end if;
 if a='admin_decide' then
  if (p-array['key','expected_version','decision','confirmed'])<>'{}'::jsonb or p->'confirmed' is distinct from 'true'::jsonb
  then raise exception using errcode='22023',message='confirmation_required'; end if;
  d:=p->>'decision';
  if d is null or d not in ('approved','rejected','changes_requested','pending') then raise exception using errcode='22023',message='invalid_request'; end if;
  select * into r from orderparthy_private.platform_requirements where key=p->>'key' for update;
  if not found then raise exception using errcode='22023',message='requirement_not_found'; end if;
  if (p->>'expected_version')::integer is distinct from r.version then raise exception using errcode='22023',message='stale_record'; end if;
  if r.decision=d then return to_jsonb(r); end if;
  old_decision:=r.decision;
  update orderparthy_private.platform_requirements set decision=d,version=version+1,decided_by=u,decided_at=clock_timestamp()
   where key=r.key returning * into r;
  insert into orderparthy_private.platform_decisions(requirement_key,previous_decision,decision,version,actor_id)
   values(r.key,old_decision,d,r.version,u);
  return to_jsonb(r);
 end if;
 raise exception using errcode='22023',message='unknown_action';
end;
$fn$;
revoke all on function orderparthy_private.platform_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.platform_command(text,jsonb) to authenticated;
create function public.orderparthy_platform_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
 select orderparthy_private.platform_command(a,p);
$api$;
revoke all on function public.orderparthy_platform_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_platform_command(text,jsonb) to authenticated;

-- Approved business knowledge is separate from live prices, stock, payments and permissions.
create table orderparthy_private.business_knowledge (
 workspace_id uuid primary key references public.op_workspaces(id),
 version integer not null default 1 check(version>0),
 draft jsonb check(draft is null or jsonb_typeof(draft)='array'),
 published_revision integer check(published_revision>0),
 updated_at timestamptz not null default now()
);
create table orderparthy_private.business_knowledge_revisions (
 workspace_id uuid not null references public.op_workspaces(id),
 revision integer not null check(revision>0),
 approved_draft_version integer not null,
 entries jsonb not null check(jsonb_typeof(entries)='array'),
 approved_by uuid not null references auth.users(id),
 approved_at timestamptz not null default now(),
 primary key(workspace_id,revision),
 unique(workspace_id,approved_draft_version)
);
alter table orderparthy_private.business_knowledge add foreign key(workspace_id,published_revision)
 references orderparthy_private.business_knowledge_revisions(workspace_id,revision);
create index op_knowledge_approver on orderparthy_private.business_knowledge_revisions(approved_by);

-- First automation slice: captured transactional events and owner-configurable assisted dry runs.
-- No sender, external worker, payment link or autonomous mutation is installed.
create table orderparthy_private.automation_settings (
 workspace_id uuid primary key references public.op_workspaces(id),
 version integer not null default 1 check(version>0),
 mode text not null default 'manual' check(mode in ('manual','assisted')),
 rules jsonb not null default '[]'::jsonb check(jsonb_typeof(rules)='array'),
 updated_at timestamptz not null default now()
);
create table orderparthy_private.automation_events (
 id uuid primary key references public.op_order_events(id),
 workspace_id uuid not null,
 order_id uuid not null,
 kind text not null check(kind in ('order_reserved','collection_recorded','order_dispatched','order_completed','order_cancelled')),
 created_at timestamptz not null,
 foreign key(workspace_id,order_id) references public.op_orders(workspace_id,id)
);
create index op_automation_events_list on orderparthy_private.automation_events(workspace_id,created_at desc,id);
create index op_automation_events_order on orderparthy_private.automation_events(workspace_id,order_id);
create function orderparthy_private.capture_automation_event()
returns trigger language plpgsql security invoker set search_path='' as $fn$
declare k text;
begin
 k:=case when new.action='accepted' then 'order_reserved'
 when new.action='collection_recorded' then 'collection_recorded'
 when new.action='status_changed' and new.details->>'to' in ('dispatched','completed','cancelled') then 'order_'||(new.details->>'to') else null end;
 if k is not null then
  insert into orderparthy_private.automation_events(id,workspace_id,order_id,kind,created_at)
   values(new.id,new.workspace_id,new.order_id,k,new.created_at) on conflict(id) do nothing;
 end if;
 return new;
end;
$fn$;
revoke all on function orderparthy_private.capture_automation_event() from public,anon,authenticated,service_role;
create trigger op_capture_automation_event after insert on public.op_order_events
 for each row execute function orderparthy_private.capture_automation_event();

create function orderparthy_private.control_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); w uuid; k orderparthy_private.business_knowledge%rowtype;
 s orderparthy_private.automation_settings%rowtype; e orderparthy_private.automation_events%rowtype;
 o public.op_orders%rowtype; d jsonb; x jsonb; rr jsonb; ver integer; rev integer; m text; outcome text; reason text; candidate text; offs integer; rows jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
  (select 1 from auth.users au where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous)
 then raise exception using errcode='42501',message='confirmed_owner_required'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>60000 then raise exception using errcode='22023',message='invalid_request'; end if;
 if a in ('knowledge_save','knowledge_publish','automation_save') then
  select id into w from public.op_workspaces where owner_id=u for update;
 else select id into w from public.op_workspaces where owner_id=u; end if;
 if w is null then raise exception using errcode='42501',message='workspace_required'; end if;
 if a in ('knowledge_get','knowledge_save','knowledge_publish') then
  select * into k from orderparthy_private.business_knowledge where workspace_id=w;
  if a='knowledge_save' then
   d:=p->'entries';ver:=(p->>'expected_version')::integer;
   if jsonb_typeof(d) is distinct from 'array' or octet_length(d::text)>48000 then raise exception using errcode='22023',message='invalid_knowledge'; end if;
   if jsonb_array_length(d)>30 then raise exception using errcode='22023',message='invalid_knowledge'; end if;
   for x in select value from jsonb_array_elements(d) loop
    if jsonb_typeof(x) is distinct from 'object' or (x-array['topic','question','answer'])<>'{}'::jsonb
    or coalesce(x->>'topic','') not in ('hours','location','delivery','returns','payments','services','faq','other')
    or jsonb_typeof(x->'question') is distinct from 'string' or char_length(btrim(x->>'question')) not between 1 and 200
    or coalesce(jsonb_typeof(x->'answer'),'null') not in ('string','null') or char_length(x->>'answer')>1500
    then raise exception using errcode='22023',message='invalid_knowledge'; end if;
   end loop;
   if (select count(distinct lower(btrim(j->>'question'))) from jsonb_array_elements(d)j)<>jsonb_array_length(d)
   then raise exception using errcode='22023',message='duplicate_knowledge_question'; end if;
   if k.workspace_id is null then
    if ver is distinct from 0 then raise exception using errcode='22023',message='stale_record'; end if;
    insert into orderparthy_private.business_knowledge(workspace_id,draft) values(w,d) returning * into k;
   elsif k.draft=d and (ver=k.version or ver=k.version-1) then null;
   else
    if ver is distinct from k.version then raise exception using errcode='22023',message='stale_record'; end if;
    update orderparthy_private.business_knowledge set draft=d,version=version+1,updated_at=now() where workspace_id=w returning * into k;
   end if;
  elsif a='knowledge_publish' then
   ver:=(p->>'expected_version')::integer;
   if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
   if k.workspace_id is null then raise exception using errcode='22023',message='stale_record'; end if;
   if k.draft is null and k.version=ver+1 and exists(select 1 from orderparthy_private.business_knowledge_revisions
    where workspace_id=w and revision=k.published_revision and approved_draft_version=ver) then null;
   else
    if ver is distinct from k.version or k.draft is null then raise exception using errcode='22023',message='stale_record'; end if;
    if exists(select 1 from jsonb_array_elements(k.draft)j where nullif(btrim(j->>'answer'),'') is null)
    then raise exception using errcode='22023',message='knowledge_incomplete'; end if;
    rev:=coalesce(k.published_revision,0)+1;
    insert into orderparthy_private.business_knowledge_revisions(workspace_id,revision,approved_draft_version,entries,approved_by)
     values(w,rev,k.version,k.draft,u);
    update orderparthy_private.business_knowledge set published_revision=rev,draft=null,version=version+1,updated_at=now()
     where workspace_id=w returning * into k;
   end if;
  end if;
  return jsonb_build_object('version',coalesce(k.version,0),'draft',k.draft,'published',
   (select jsonb_build_object('revision',r.revision,'entries',r.entries,'approved_at',r.approved_at) from orderparthy_private.business_knowledge_revisions r
    where r.workspace_id=w and r.revision=k.published_revision),'revision_count',(select count(*) from orderparthy_private.business_knowledge_revisions where workspace_id=w));
 end if;
 select * into s from orderparthy_private.automation_settings where workspace_id=w;
 if a='automation_save' then
  m:=p->>'mode';d:=p->'rules';ver:=(p->>'expected_version')::integer;
  if m is null or m not in ('manual','assisted') or jsonb_typeof(d) is distinct from 'array' then raise exception using errcode='22023',message='invalid_automation_settings'; end if;
  if jsonb_array_length(d)>5 or exists(select 1 from jsonb_array_elements(d)j where jsonb_typeof(j)<>'string' or j#>>'{}' not in ('order_reserved','collection_recorded','order_dispatched','order_completed','order_cancelled'))
  or (select count(distinct j) from jsonb_array_elements(d)j)<>jsonb_array_length(d)
  then raise exception using errcode='22023',message='invalid_automation_settings'; end if;
  if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
  if s.workspace_id is null then
   if ver is distinct from 0 then raise exception using errcode='22023',message='stale_record'; end if;
   insert into orderparthy_private.automation_settings(workspace_id,mode,rules) values(w,m,d) returning * into s;
  elsif ver is distinct from s.version then raise exception using errcode='22023',message='stale_record';
  else update orderparthy_private.automation_settings set mode=m,rules=d,version=version+1,updated_at=now() where workspace_id=w returning * into s;
  end if;
 end if;
 if a in ('automation_get','automation_save') then
  offs:=greatest(0,least(100000,coalesce((p->>'offset')::integer,0)));
  select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc,z.id),'[]'::jsonb) into rows from
  (select a0.id,a0.kind,a0.created_at,o0.order_number from orderparthy_private.automation_events a0
   join public.op_orders o0 on o0.workspace_id=a0.workspace_id and o0.id=a0.order_id
   where a0.workspace_id=w order by a0.created_at desc,a0.id limit 51 offset offs)z;
  return jsonb_build_object('mode',coalesce(s.mode,'manual'),'rules',coalesce(s.rules,'[]'::jsonb),'version',coalesce(s.version,0),'events',rows,'offset',offs,'execution_enabled',false);
 end if;
 if a='automation_preview' then
  select * into e from orderparthy_private.automation_events where workspace_id=w and id=(p->>'event_id')::uuid;
  if not found then raise exception using errcode='22023',message='automation_event_not_found'; end if;
  select * into o from public.op_orders where workspace_id=w and id=e.order_id;
  outcome:='review';reason:='Dry run only. No message or external action will be sent.';
  candidate:=case e.kind when 'order_reserved' then 'review_full_payment_request' when 'collection_recorded' then 'review_preparation_after_owner_collection'
   when 'order_dispatched' then 'review_dispatch_notice' when 'order_completed' then 'review_completion_notice' else 'review_cancellation_notice' end;
  if coalesce(s.mode,'manual')<>'assisted' or not coalesce(s.rules ? e.kind,false) then outcome:='disabled';reason:='Manual mode or event rule disabled.';
  elsif (e.kind='order_reserved' and (o.status<>'accepted' or o.received_minor<>0 or o.reservation_expires_at is null or o.reservation_expires_at<=clock_timestamp()))
   or (e.kind='collection_recorded' and (o.status<>'accepted' or o.received_minor<>o.total_minor))
   or (e.kind='order_dispatched' and o.status<>'dispatched') or (e.kind='order_completed' and o.status<>'completed')
   or (e.kind='order_cancelled' and o.status<>'cancelled')
  then outcome:='stale';reason:='The current order no longer matches this event. Do not execute.';
  end if;
  return jsonb_build_object('event_id',e.id,'kind',e.kind,'order_number',o.order_number,'current_status',o.status,'outcome',outcome,
   'candidate',candidate,'reason',reason,'execution_enabled',false,'payment_evidence',case when e.kind='collection_recorded' then 'owner_recorded_not_provider_verified' else null end);
 end if;
 raise exception using errcode='22023',message='unknown_action';
end;
$fn$;
revoke all on function orderparthy_private.control_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.control_command(text,jsonb) to authenticated;
create function public.orderparthy_control_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
 select orderparthy_private.control_command(a,p);
$api$;
revoke all on function public.orderparthy_control_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_control_command(text,jsonb) to authenticated;
do $rls$
declare t text;
begin
 foreach t in array array['platform_admins','platform_requirements','platform_decisions','business_knowledge','business_knowledge_revisions','automation_settings','automation_events'] loop
  execute format('alter table orderparthy_private.%I enable row level security',t);
  execute format('revoke all on table orderparthy_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end;
$rls$;
revoke all on sequence orderparthy_private.platform_decisions_id_seq from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
