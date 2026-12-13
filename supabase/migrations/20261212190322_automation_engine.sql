-- Server-only runtime. Provision a distinct login that can SET ROLE op_engine_worker.
-- No merchant can call a worker function with their web access token.
do $$ begin
 if not exists(select 1 from pg_roles where rolname='op_engine_worker') then
  create role op_engine_worker nologin nobypassrls noinherit;
 end if;
end $$;
create schema op_engine;
revoke all on schema op_engine from public,anon,authenticated,service_role;
grant usage on schema op_engine,public to op_engine_worker;
-- Keep auth lookups in scalar subqueries for the planner.
alter policy owner_read on public.op_workspaces using (
 owner_id=(select auth.uid()) and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false)
);

-- Resolve scope using the existing signed session, never a workspace from an owner request.
create function orderparthy_private.engine_identity(founder boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); w uuid;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
 or not exists(select from auth.users au join auth.sessions s on s.user_id=au.id
  where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous
   and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 then raise exception using errcode='42501',message='session_required'; end if;
 if founder then
  perform orderparthy_private.platform_command('admin_businesses','{}');
 else
  select id into w from public.op_workspaces where owner_id=u;
  if w is null then raise exception using errcode='42501',message='workspace_required'; end if;
 end if;
 return jsonb_build_object('actor',u,'workspace',w,'founder',founder);
end $$;
create function public.orderparthy_engine_identity(founder boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.engine_identity(founder);
$$;
revoke all on function orderparthy_private.engine_identity(boolean),public.orderparthy_engine_identity(boolean) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.engine_identity(boolean),public.orderparthy_engine_identity(boolean) to authenticated;

create table op_engine.controls (
 workspace_id uuid primary key references public.op_workspaces(id),
 version int not null default 0,
 mode text not null default 'manual' check(mode in ('manual','assisted','automatic')),
 stopped boolean not null default false,
 settings jsonb not null default '{}',
 last_tick timestamptz
);
create table op_engine.gates (
 workspace_id uuid primary key references public.op_workspaces(id),
 version int not null default 0, stopped boolean not null default false,
 features text[] not null default '{}', model text not null default 'local',
 daily_limit integer not null default 0 check(daily_limit between 0 and 1000000)
);
create table op_engine.threads (
 workspace_id uuid not null, id uuid not null default gen_random_uuid(),
 channel text not null check(channel in ('whatsapp','instagram','gmail')),
 account text not null, contact text not null, customer_id uuid not null,
 human boolean not null default false, followups boolean not null default false,
 opted_out boolean not null default false, epoch int not null default 1,
 last_in timestamptz not null, updated_at timestamptz not null default now(),
 primary key(workspace_id,id),unique(workspace_id,channel,account,contact),
 foreign key(workspace_id,customer_id) references public.op_customers(workspace_id,id)
);
create index op_thread_recent on op_engine.threads(workspace_id,updated_at desc);
create index op_thread_customer on op_engine.threads(workspace_id,customer_id);
create table op_engine.messages (
 workspace_id uuid not null, id uuid not null default gen_random_uuid(), thread_id uuid not null,
 source_key text not null, direction text not null check(direction in ('in','out')),
 body text not null, intent text, photo text, fingerprint jsonb,
 provider_id text, created_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,id),unique(workspace_id,source_key),
 foreign key(workspace_id,thread_id) references op_engine.threads
);
create index op_message_recent on op_engine.messages(workspace_id,thread_id,created_at desc);
create table op_engine.visual_index (
 workspace_id uuid not null, media_id uuid not null references public.op_product_media(id),
 fingerprint jsonb not null, primary key(workspace_id,media_id)
);
create index op_visual_media on op_engine.visual_index(media_id);
create table op_engine.jobs (
 workspace_id uuid not null references public.op_workspaces(id),
 id uuid not null default gen_random_uuid(), dedupe text not null,
 kind text not null, thread_id uuid, epoch int, payload jsonb not null,
 state text not null default 'queued' check(state in ('queued','review','approved','sending','done','skipped','failed','uncertain','rejected')),
 attempts integer not null default 0, due_at timestamptz not null default clock_timestamp(),
 lease uuid, reason text, proposal jsonb, created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,id), unique(workspace_id,dedupe),
 foreign key(workspace_id,thread_id) references op_engine.threads
);
create index op_queue_due on op_engine.jobs(workspace_id,due_at,created_at) where state in ('queued','approved','sending');
create index op_queue_state on op_engine.jobs(workspace_id,state,updated_at desc);
create index op_queue_thread on op_engine.jobs(workspace_id,thread_id);
create table op_engine.audit (
 workspace_id uuid not null references public.op_workspaces(id), id bigint generated always as identity,
 job_id uuid, actor uuid, action text not null, detail jsonb not null default '{}',
 created_at timestamptz not null default clock_timestamp(), primary key(workspace_id,id)
);
create table op_engine.quotes (
 workspace_id uuid not null, thread_id uuid not null, id uuid not null default gen_random_uuid(),
 code text not null, snapshot jsonb not null, expires_at timestamptz not null,
 accepted_at timestamptz, evidence uuid, created_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,id),unique(workspace_id,code),
 foreign key(workspace_id,thread_id) references op_engine.threads,
 foreign key(workspace_id,evidence) references op_engine.messages
);
create index op_quote_thread on op_engine.quotes(workspace_id,thread_id);
create index op_quote_evidence on op_engine.quotes(workspace_id,evidence);
-- One resource per merchant. Fixed 30-minute slots anchored to the IST half-hour.
create table op_engine.bookings (
 workspace_id uuid not null, thread_id uuid not null, slot timestamptz not null,
 evidence uuid not null, created_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,slot), foreign key(workspace_id,thread_id) references op_engine.threads,
 foreign key(workspace_id,evidence) references op_engine.messages
);
create index op_booking_thread on op_engine.bookings(workspace_id,thread_id);
create index op_booking_evidence on op_engine.bookings(workspace_id,evidence);
create table op_engine.sales (
 workspace_id uuid not null, order_id uuid not null, thread_id uuid not null, quote_id uuid not null,
 link_id text, link_url text, tracking text, invoice jsonb,
 primary key(workspace_id,order_id), unique(workspace_id,quote_id),unique(workspace_id,link_id),
 foreign key(workspace_id,order_id) references public.op_orders(workspace_id,id),
 foreign key(workspace_id,thread_id) references op_engine.threads,
 foreign key(workspace_id,quote_id) references op_engine.quotes
);
create index op_sale_thread on op_engine.sales(workspace_id,thread_id);
create table op_engine.receipts (
 workspace_id uuid not null references public.op_workspaces(id), payment_id text not null,
 link_id text not null, reference text not null, amount bigint not null, currency text not null,
 state text not null default 'pending', created_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,payment_id)
);
create table op_engine.reports (
 workspace_id uuid not null references public.op_workspaces(id), day date not null, snapshot jsonb not null,
 primary key(workspace_id,day)
);
create table op_engine.usage (
 workspace_id uuid not null references public.op_workspaces(id), id uuid not null,
 day date not null default (now() at time zone 'Asia/Kolkata')::date, model text not null,
 reserved_minor int not null check(reserved_minor>=0), tokens int, cost_minor int, outcome text not null default 'reserved',
 primary key(workspace_id,id)
);
create index op_usage_daily on op_engine.usage(workspace_id,day);

-- RLS for the limited runtime role, including every read of pre-existing merchant data.
create function op_engine.scope() returns uuid language sql stable set search_path='' as $$
 select nullif(current_setting('op.workspace',true),'')::uuid
$$;
do $scope$
declare r record; t text;
begin
 for r in select tablename from pg_tables where schemaname='op_engine' loop
  execute format('alter table op_engine.%I enable row level security',r.tablename);
  execute format('revoke all on op_engine.%I from public,anon,authenticated,service_role',r.tablename);
  execute format('create policy runtime_scope on op_engine.%I for all to op_engine_worker using (workspace_id=(select op_engine.scope())) with check (workspace_id=(select op_engine.scope()))',r.tablename);
 end loop;
 foreach t in array array['op_products','op_orders','op_collections','op_order_items','op_customers','op_product_media'] loop
  execute format('grant select on public.%I to op_engine_worker',t);
  execute format('create policy runtime_read on public.%I for select to op_engine_worker using (workspace_id=(select op_engine.scope()))',t);
 end loop;
end $scope$;
grant select,insert,update on all tables in schema op_engine to op_engine_worker;
revoke update on op_engine.audit,op_engine.reports from op_engine_worker;
grant usage on sequence op_engine.audit_id_seq to op_engine_worker;

-- Serialize work with the same workspace lock used by manual order entry.
create function op_engine.enter_workspace(w uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare ws public.op_workspaces%rowtype;
begin
 select * into strict ws from public.op_workspaces where id=w for update;
 perform set_config('op.workspace',w::text,true);
 return jsonb_build_object('id',ws.id,'name',ws.name,'owner',ws.owner_id,
  'approved',coalesce((select jsonb_agg(key) from orderparthy_private.platform_requirements where decision='approved'),'[]'),
  'facts',coalesce((select jsonb_build_object('revision',r.revision,'entries',r.entries) from orderparthy_private.business_knowledge k
    join orderparthy_private.business_knowledge_revisions r on r.workspace_id=k.workspace_id and r.revision=k.published_revision where k.workspace_id=w),'{}'));
end $$;
create function op_engine.due_workspaces() returns setof uuid language sql security definer set search_path='' as $$
 select workspace_id from op_engine.controls where last_tick is null or last_tick<clock_timestamp()-interval '40 seconds'
 order by last_tick nulls first,workspace_id limit 100
$$;
-- Only the worker bridge can write gateway evidence. A manual collection cannot set it.
alter table public.op_orders drop constraint op_orders_payment_preference_check,
 add check(payment_preference in ('cash','upi_manual','bank_transfer','cod','online'));
alter table public.op_collections drop constraint op_collections_method_check, drop constraint op_collections_evidence_check,
 add check((method in ('cash','upi_manual','bank_transfer') and evidence='owner_confirmed')
        or (method='razorpay' and evidence='provider_verified'));

-- Keep the original quantity validation, allocation and ledger logic in one place.
-- Narrow, checked substitutions fail migration on upstream drift. Only the private bridge
-- can select provider evidence. Web roles cannot call the bridge or set the flag via p.
do $edit$
declare src text:=pg_get_functiondef('orderparthy_private.quantity_command(text,jsonb)'::regprocedure);
begin
 if position('''owner_confirmed''' in src)=0 or position('''Full balance recorded by owner''' in src)=0
 then raise exception 'quantity command needs review'; end if;
 src:=replace(src,'if coalesce(p->>''payment_preference'','''') not in (''cash'',''upi_manual'',''bank_transfer'')',
  'if coalesce(p->>''payment_preference'','''') not in (''cash'',''upi_manual'',''bank_transfer'') and not (coalesce(current_setting(''op.engine_action'',true),'''')=''order_create'' and p->>''payment_preference''=''online'')');
 src:=replace(src,'''source'',''owner_confirmed''','''source'',case when current_setting(''op.engine_action'',true)=''order_create'' then ''customer_confirmed'' else ''owner_confirmed'' end');
 src:=replace(src,'amount_minor,method,reference,recorded_by)','amount_minor,method,reference,recorded_by,evidence)');
 src:=replace(src,'amt,method,ref,u)','amt,method,ref,u,case when current_setting(''op.engine_action'',true)=''collection_add'' then ''provider_verified'' else ''owner_confirmed'' end)');
 src:=replace(src,'''evidence'',''owner_confirmed''','''evidence'',pay.evidence');
 src:=replace(src,'''Full balance recorded by owner''','case when pay.evidence=''provider_verified'' then ''Full balance verified by provider'' else ''Full balance recorded by owner'' end');
 if position('customer_confirmed' in src)=0 or position('recorded_by,evidence' in src)=0 or position('provider_verified' in src)=0 or position('''online''' in src)=0 then raise exception 'quantity bridge installation failed'; end if;
 execute src;
end $edit$;

create function op_engine.business_command(a text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid:=op_engine.scope(); u uuid; result jsonb;
begin
 select owner_id into strict u from public.op_workspaces where id=w for update;
 if a is null or a not in ('inventory_expire','customer_save','order_create','collection_add')
 or (a='customer_save' and p ? 'version')
 or (a='order_create' and (p->>'allocation_channel' is distinct from 'automation' or not exists(
   select from op_engine.quotes q join op_engine.threads t using(workspace_id)
    where q.workspace_id=w and q.thread_id=t.id and q.id=(p->>'id')::uuid and q.accepted_at is not null
      and t.customer_id=(p->>'customer_id')::uuid)))
 or (a='collection_add' and (p->>'method' is distinct from 'razorpay' or not exists(
   select from op_engine.receipts r join op_engine.sales s using(workspace_id,link_id)
   where r.workspace_id=w and r.payment_id=p->>'reference' and r.state='pending'
   and r.reference=s.order_id::text and s.order_id=(p->>'order_id')::uuid and r.currency='INR' and r.amount=(p->>'amount_minor')::bigint)))
 then raise insufficient_privilege; end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'is_anonymous',false)::text,true);
 perform set_config('op.engine_action',a,true);
 result:=orderparthy_private.quantity_command(a,p);
 perform set_config('op.engine_action','',true);
 return result;
end $$;

-- Existing order writes enqueue exactly once, in the same transaction.
create function op_engine.order_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from op_engine.controls where workspace_id=new.workspace_id) then
  insert into op_engine.jobs(workspace_id,dedupe,kind,payload)
  values(new.workspace_id,'event:'||new.id,new.kind,jsonb_build_object('order',new.order_id))
  on conflict(workspace_id,dedupe) do nothing;
 end if;
 return new;
end $$;
create trigger op_engine_capture after insert on orderparthy_private.automation_events for each row execute function op_engine.order_event();
revoke all on all functions in schema op_engine from public,anon,authenticated,service_role;
grant execute on function op_engine.enter_workspace(uuid),op_engine.scope(),op_engine.due_workspaces(),op_engine.business_command(text,jsonb) to op_engine_worker;
notify pgrst,'reload schema';
