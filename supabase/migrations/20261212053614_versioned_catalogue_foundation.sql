-- Versioned owner-reviewed catalogue. Additive; existing order and money operations remain intact.
create table public.op_catalogue_groups (
 id uuid primary key, workspace_id uuid not null references public.op_workspaces(id),
 version integer not null default 1 check(version>0),
 draft jsonb check(draft is null or (jsonb_typeof(draft)='object' and octet_length(draft::text)<=48000)),
 published_revision integer check(published_revision>0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(workspace_id,id), check(draft is not null or published_revision is not null)
);
create table public.op_catalogue_revisions (
 workspace_id uuid not null, group_id uuid not null, revision integer not null check(revision>0),
 approved_draft_version integer not null check(approved_draft_version>0),
 metadata jsonb not null check(jsonb_typeof(metadata)='object'),
 added_variants jsonb not null check(jsonb_typeof(added_variants)='array'),
 approved_by uuid not null references auth.users(id), approved_at timestamptz not null default now(),
 primary key(workspace_id,group_id,revision), unique(workspace_id,group_id,approved_draft_version),
 foreign key(workspace_id,group_id) references public.op_catalogue_groups(workspace_id,id)
);
alter table public.op_catalogue_groups add constraint op_group_published_fk
 foreign key(workspace_id,id,published_revision) references public.op_catalogue_revisions(workspace_id,group_id,revision);
alter table public.op_products add column catalogue_group_id uuid;
alter table public.op_products add constraint op_product_catalogue_group_fk
 foreign key(workspace_id,catalogue_group_id) references public.op_catalogue_groups(workspace_id,id);
create index op_catalogue_groups_list on public.op_catalogue_groups(workspace_id,updated_at desc,id);
create index op_catalogue_group_published on public.op_catalogue_groups(workspace_id,id,published_revision);
create index op_catalogue_revision_approver on public.op_catalogue_revisions(approved_by);
create index op_product_catalogue_group on public.op_products(workspace_id,catalogue_group_id);
create table public.op_inventory_events (
 id bigint generated always as identity primary key, workspace_id uuid not null, product_id uuid not null,
 actor_id uuid references auth.users(id), kind text not null check(kind in ('initial','balance_changed','migration_baseline')),
 before_stock integer check(before_stock between 0 and 1000000),
 after_stock integer not null check(after_stock between 0 and 1000000),
 created_at timestamptz not null default now(),
 foreign key(workspace_id,product_id) references public.op_products(workspace_id,id),
 check((kind='balance_changed' and before_stock is not null and before_stock<>after_stock) or (kind<>'balance_changed' and before_stock is null))
);
create index op_inventory_product_time on public.op_inventory_events(workspace_id,product_id,id desc);
create index op_inventory_actor on public.op_inventory_events(actor_id);
insert into public.op_inventory_events(workspace_id,product_id,kind,after_stock)
 select workspace_id,id,'migration_baseline',available_stock from public.op_products;
do $policy$
declare t text;
begin
 foreach t in array array['op_catalogue_groups','op_catalogue_revisions','op_inventory_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
  execute format('grant select on table public.%I to authenticated',t);
  execute format('create policy owner_read on public.%I for select to authenticated using (workspace_id in (select w.id from public.op_workspaces w where w.owner_id=(select auth.uid())))',t);
 end loop;
end;
$policy$;
revoke all on sequence public.op_inventory_events_id_seq from public,anon,authenticated,service_role;
-- Record actual before/after stock, without inventing a reason.
create function orderparthy_private.record_inventory_change()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin
 if tg_op='INSERT' then
  insert into public.op_inventory_events(workspace_id,product_id,actor_id,kind,after_stock)
  values(new.workspace_id,new.id,auth.uid(),'initial',new.available_stock);
 elsif old.available_stock is distinct from new.available_stock then
  insert into public.op_inventory_events(workspace_id,product_id,actor_id,kind,before_stock,after_stock)
  values(new.workspace_id,new.id,auth.uid(),'balance_changed',old.available_stock,new.available_stock);
 end if;
 return new;
end;
$fn$;
revoke all on function orderparthy_private.record_inventory_change() from public,anon,authenticated,service_role;
create trigger op_inventory_change after insert or update of available_stock on public.op_products
 for each row execute function orderparthy_private.record_inventory_change();

create function orderparthy_private.validate_catalogue_draft(d jsonb)
returns void language plpgsql immutable security invoker set search_path='' as $fn$
declare m jsonb; v jsonb; f jsonb; k text; cap integer; arr jsonb; item_count integer;
begin
 if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text)>48000
 or (d-array['metadata','new_variants'])<>'{}'::jsonb then
  raise exception using errcode='22023',message='invalid_catalogue_draft';
 end if;
 m:=d->'metadata';
 if jsonb_typeof(m) is distinct from 'object'
 or (m-array['name','category','subcategory','brand','description','keywords','template','specifications','faqs'])<>'{}'::jsonb
 or jsonb_typeof(m->'name') is distinct from 'string'
 or char_length(btrim(m->>'name')) not between 1 and 160
 or coalesce(m->>'template','') not in ('general','clothing','food','electronics','cosmetics','jewellery','furniture','art','custom_gifts','wholesale')
 or jsonb_typeof(m->'template') is distinct from 'string'
 then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
 foreach k in array array['category','subcategory','brand','description','keywords'] loop
  cap:=case k when 'description' then 4000 when 'keywords' then 1000 else 120 end;
  if coalesce(jsonb_typeof(m->k),'null') not in ('string','null') or char_length(m->>k)>cap
  then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
 end loop;
 foreach k in array array['specifications','faqs'] loop
  arr:=m->k;
  if jsonb_typeof(arr) is distinct from 'array' then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
  if jsonb_array_length(arr)>30 then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
  for f in select value from jsonb_array_elements(arr) loop
   if jsonb_typeof(f) is distinct from 'object' then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
   if k='specifications' then
    if (f-array['label','value'])<>'{}'::jsonb or jsonb_typeof(f->'label') is distinct from 'string'
    or char_length(btrim(f->>'label')) not between 1 and 80
    or coalesce(jsonb_typeof(f->'value'),'null') not in ('string','null') or char_length(f->>'value')>500
    then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
   else
    if (f-array['question','answer'])<>'{}'::jsonb or jsonb_typeof(f->'question') is distinct from 'string'
    or char_length(btrim(f->>'question')) not between 1 and 200
    or coalesce(jsonb_typeof(f->'answer'),'null') not in ('string','null') or char_length(f->>'answer')>1000
    then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
   end if;
  end loop;
  if (select count(distinct lower(btrim(case k when 'specifications' then x->>'label' else x->>'question' end))) from jsonb_array_elements(arr)x)<>jsonb_array_length(arr)
  then raise exception using errcode='22023',message='duplicate_catalogue_field'; end if;
 end loop;
 arr:=d->'new_variants';
 if jsonb_typeof(arr) is distinct from 'array' then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
 item_count:=jsonb_array_length(arr);
 if item_count>20 then raise exception using errcode='22023',message='catalogue_variant_limit'; end if;
 for v in select value from jsonb_array_elements(arr) loop
  if jsonb_typeof(v) is distinct from 'object' or (v-array['id','sku','variant','unit_price_minor','available_stock'])<>'{}'::jsonb
  or jsonb_typeof(v->'id') is distinct from 'string'
  or (v->>'id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  or coalesce(jsonb_typeof(v->'sku'),'null') not in ('string','null') or char_length(v->>'sku')>64
  or coalesce(jsonb_typeof(v->'variant'),'null') not in ('string','null') or char_length(v->>'variant')>120
  then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
  foreach k in array array['unit_price_minor','available_stock'] loop
   if coalesce(jsonb_typeof(v->k),'null')='null' then continue; end if;
   if jsonb_typeof(v->k)<>'number' or (v->>k)!~'^[0-9]{1,9}$' then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
   cap:=case k when 'unit_price_minor' then 100000000 else 1000000 end;
   if (v->>k)::bigint>cap or (k='unit_price_minor' and (v->>k)::bigint<1)
   then raise exception using errcode='22023',message='invalid_catalogue_draft'; end if;
  end loop;
 end loop;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(arr)x)<>item_count
 then raise exception using errcode='22023',message='duplicate_catalogue_variant'; end if;
 if exists(select 1 from jsonb_array_elements(arr)x where nullif(btrim(x->>'sku'),'') is not null group by upper(btrim(x->>'sku')) having count(*)>1)
 then raise exception using errcode='22023',message='duplicate_catalogue_variant'; end if;
end;
$fn$;
revoke all on function orderparthy_private.validate_catalogue_draft(jsonb) from public,anon,authenticated,service_role;

create function orderparthy_private.catalogue_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); w public.op_workspaces%rowtype; g public.op_catalogue_groups%rowtype;
 r public.op_catalogue_revisions%rowtype;
 k uuid; v jsonb; d jsonb; m jsonb; ver integer; rev integer; q text; st text; offs integer; rows jsonb; n integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
 (select 1 from auth.users au where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous)
 then raise exception using errcode='42501',message='confirmed_owner_required'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>60000
 then raise exception using errcode='22023',message='invalid_request'; end if;
 if a in ('catalogue_save','catalogue_publish','catalogue_discard') then
  select * into w from public.op_workspaces where owner_id=u for update;
 else select * into w from public.op_workspaces where owner_id=u; end if;
 if w.id is null then raise exception using errcode='42501',message='workspace_required'; end if;
 offs:=greatest(0,least(100000,coalesce((p->>'offset')::integer,0)));
 if a='stock_history' then
  k:=(p->>'product_id')::uuid;
  if not exists(select 1 from public.op_products where id=k and workspace_id=w.id)
  then raise exception using errcode='22023',message='product_unavailable'; end if;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from
   (select id,kind,before_stock,after_stock,created_at,actor_id from public.op_inventory_events
    where workspace_id=w.id and product_id=k order by id desc limit 51 offset offs)x;
  return jsonb_build_object('rows',rows,'offset',offs);
 end if;
 if a='catalogue_list' then
  q:=lower(left(btrim(coalesce(p->>'q','')),100)); st:=coalesce(p->>'status','all');
  if st not in ('all','draft','published','pending') then raise exception using errcode='22023',message='invalid_request'; end if;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from (
   select c.id,c.version,c.updated_at,c.published_revision,
    coalesce(c.draft->'metadata'->>'name',r0.metadata->>'name') as name,
    coalesce(c.draft->'metadata'->>'category',r0.metadata->>'category') as category,
    r0.metadata->>'name' as published_name,
    case when c.published_revision is null then 'draft' when c.draft is not null then 'pending' else 'published' end as status,
    (select count(*) from public.op_products s where s.workspace_id=w.id and s.catalogue_group_id=c.id) as variant_count,
    coalesce(jsonb_array_length(c.draft->'new_variants'),0) as draft_variant_count
   from public.op_catalogue_groups c left join public.op_catalogue_revisions r0
   on r0.workspace_id=c.workspace_id and r0.group_id=c.id and r0.revision=c.published_revision
   where c.workspace_id=w.id and (st='all' or
    st=case when c.published_revision is null then 'draft' when c.draft is not null then 'pending' else 'published' end)
   and strpos(lower(coalesce(c.draft->'metadata'->>'name','')||' '||coalesce(r0.metadata->>'name','')||' '||
    coalesce(c.draft->'metadata'->>'category','')||' '||coalesce(r0.metadata->>'category','')||' '||
    coalesce(c.draft->'metadata'->>'keywords','')||' '||coalesce(r0.metadata->>'keywords','')),q)>0
   order by c.updated_at desc,c.id limit 26 offset offs
  )x;
  return jsonb_build_object('rows',rows,'offset',offs);
 end if;
 k:=(p->>'id')::uuid;
 if k is null then raise exception using errcode='22023',message='invalid_request'; end if;
 select * into g from public.op_catalogue_groups where workspace_id=w.id and id=k;
 if a='catalogue_save' then
  d:=p->'draft'; ver:=(p->>'expected_version')::integer;
  perform orderparthy_private.validate_catalogue_draft(d);
  if g.id is null then
   if ver is distinct from 0 then raise exception using errcode='22023',message='stale_record'; end if;
   insert into public.op_catalogue_groups(id,workspace_id,draft) values(k,w.id,d) returning * into g;
  elsif g.draft=d and (ver=g.version or ver=g.version-1) then null;
  else
   if ver is distinct from g.version then raise exception using errcode='22023',message='stale_record'; end if;
   update public.op_catalogue_groups set draft=d,version=version+1,updated_at=now()
    where workspace_id=w.id and id=k returning * into g;
  end if;
  return orderparthy_private.catalogue_command('catalogue_detail',jsonb_build_object('id',k));
 end if;
 if g.id is null then raise exception using errcode='22023',message='catalogue_not_found'; end if;
 if a='catalogue_detail' then
  return jsonb_build_object('group',to_jsonb(g),
   'published',(select to_jsonb(r0) from public.op_catalogue_revisions r0 where r0.workspace_id=w.id and r0.group_id=k and r0.revision=g.published_revision),
   'variants',(select coalesce(jsonb_agg(to_jsonb(s) order by s.sku),'[]'::jsonb) from public.op_products s where s.workspace_id=w.id and s.catalogue_group_id=k),
   'history',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
     (select revision,approved_at,approved_by from public.op_catalogue_revisions where workspace_id=w.id and group_id=k order by revision desc limit 21 offset offs)x),
   'history_offset',offs);
 end if;
 if a='catalogue_revision' then
  select * into r from public.op_catalogue_revisions where workspace_id=w.id and group_id=k and revision=(p->>'revision')::integer;
  if not found then raise exception using errcode='22023',message='catalogue_not_found'; end if;
  return to_jsonb(r);
 end if;
 if a='catalogue_discard' then
  ver:=(p->>'expected_version')::integer;
  if g.published_revision is null or g.draft is null or p->'confirmed' is distinct from 'true'::jsonb
   then raise exception using errcode='22023',message='confirmation_required'; end if;
  if ver is distinct from g.version then raise exception using errcode='22023',message='stale_record'; end if;
  update public.op_catalogue_groups set draft=null,version=version+1,updated_at=now() where workspace_id=w.id and id=k;
  return orderparthy_private.catalogue_command('catalogue_detail',jsonb_build_object('id',k));
 end if;
 if a='catalogue_publish' then
  ver:=(p->>'expected_version')::integer;
  if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
  if g.draft is null and g.version=ver+1 and exists(select 1 from public.op_catalogue_revisions
   where workspace_id=w.id and group_id=k and revision=g.published_revision and approved_draft_version=ver)
  then return orderparthy_private.catalogue_command('catalogue_detail',jsonb_build_object('id',k)); end if;
  if ver is distinct from g.version or g.draft is null then raise exception using errcode='22023',message='stale_record'; end if;
  d:=g.draft; m:=d->'metadata'; perform orderparthy_private.validate_catalogue_draft(d);
  if nullif(btrim(m->>'category'),'') is null then raise exception using errcode='22023',message='catalogue_category_required'; end if;
  select count(*) into n from public.op_products where workspace_id=w.id and catalogue_group_id=k;
  if n+jsonb_array_length(d->'new_variants')>50 then raise exception using errcode='22023',message='catalogue_variant_limit'; end if;
  if n+jsonb_array_length(d->'new_variants')=0 then raise exception using errcode='22023',message='catalogue_variants_required'; end if;
  for v in select value from jsonb_array_elements(d->'new_variants') loop
   if nullif(btrim(v->>'sku'),'') is null or v->>'unit_price_minor' is null or v->>'available_stock' is null
   then raise exception using errcode='22023',message='catalogue_variant_incomplete'; end if;
   if exists(select 1 from public.op_products where workspace_id=w.id and sku=upper(btrim(v->>'sku')))
   then raise exception using errcode='23505',message='duplicate_record'; end if;
   insert into public.op_products(id,workspace_id,catalogue_group_id,sku,name,variant,unit_price_minor,available_stock,active)
   values((v->>'id')::uuid,w.id,k,upper(btrim(v->>'sku')),btrim(m->>'name'),nullif(btrim(v->>'variant'),''),
          (v->>'unit_price_minor')::bigint,(v->>'available_stock')::integer,true);
  end loop;
  rev:=coalesce(g.published_revision,0)+1;
  insert into public.op_catalogue_revisions(workspace_id,group_id,revision,approved_draft_version,metadata,added_variants,approved_by)
   values(w.id,k,rev,g.version,m,d->'new_variants',u);
  update public.op_catalogue_groups set published_revision=rev,draft=null,version=version+1,updated_at=now()
   where workspace_id=w.id and id=k;
  return orderparthy_private.catalogue_command('catalogue_detail',jsonb_build_object('id',k));
 end if;
 raise exception using errcode='22023',message='unknown_action';
end;
$fn$;
revoke all on function orderparthy_private.catalogue_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.catalogue_command(text,jsonb) to authenticated;
create or replace function public.orderparthy_owner_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
 select case when a in ('catalogue_list','catalogue_detail','catalogue_save','catalogue_publish','catalogue_discard','catalogue_revision','stock_history')
  then orderparthy_private.catalogue_command(a,p) else orderparthy_private.owner_command(a,p) end;
$api$;
revoke all on function public.orderparthy_owner_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_owner_command(text,jsonb) to authenticated;
notify pgrst,'reload schema';
