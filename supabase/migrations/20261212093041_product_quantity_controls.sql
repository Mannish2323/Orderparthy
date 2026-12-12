-- Quantity controls for the owner workspace. No external bot or payment-provider authority.
-- Legacy accepted work and recorded collections are retained; new checkouts hold for 15 minutes.
-- A valid legacy free balance could already be 1M while other units were allocated.
-- Releasing those preserved allocations must not overflow the old free-stock limit.
-- PostgreSQL requires the column-specific audit trigger to be recreated for a type change.
drop trigger op_inventory_change on public.op_products;
alter table public.op_products drop constraint op_products_available_stock_check;
alter table public.op_products alter column available_stock type bigint;
alter table public.op_products add constraint op_products_available_stock_check check(available_stock>=0);
alter table public.op_inventory_events drop constraint op_inventory_events_before_stock_check;
alter table public.op_inventory_events drop constraint op_inventory_events_after_stock_check;
alter table public.op_inventory_events alter column before_stock type bigint;
alter table public.op_inventory_events alter column after_stock type bigint;
alter table public.op_inventory_events add constraint op_inventory_events_before_stock_check check(before_stock>=0);
alter table public.op_inventory_events add constraint op_inventory_events_after_stock_check check(after_stock>=0);
create trigger op_inventory_change after insert or update of available_stock on public.op_products
 for each row execute function orderparthy_private.record_inventory_change();

alter table public.op_products
 add column on_hand_qty bigint,
 add column reserved_qty bigint not null default 0 check(reserved_qty>=0),
 add column committed_qty bigint not null default 0 check(committed_qty>=0),
 add column units_sold bigint not null default 0 check(units_sold>=0),
 add column selling_unit text not null default 'piece' check(char_length(btrim(selling_unit)) between 1 and 24),
 add column min_order_qty integer not null default 1,
 add column max_order_qty integer not null default 1000,
 add column quantity_step integer not null default 1,
 add column low_stock_threshold integer not null default 5 check(low_stock_threshold between 0 and 1000000),
 add column automation_limit bigint check(automation_limit between 0 and 1000000),
 add column automation_reserved_qty bigint not null default 0 check(automation_reserved_qty>=0),
 add column automation_used_qty bigint not null default 0 check(automation_used_qty>=0),
 add constraint op_product_quantity_rules check(min_order_qty between 1 and 1000 and max_order_qty between min_order_qty and 1000 and quantity_step between 1 and 1000);

alter table public.op_orders
 add column allocation_channel text not null default 'manual' check(allocation_channel in ('manual','automation')),
 add column inventory_state text check(inventory_state in ('reserved','committed','fulfilled','released')),
 add column reservation_expires_at timestamptz;
alter table public.op_order_items add column selling_unit text not null default 'piece';

-- Old available_stock already excluded all accepted orders. Reconstruct physical units
-- without changing that balance, accepted snapshots, collections, or historical events.
update public.op_orders set inventory_state=case
 when status='cancelled' then 'released'
 when status in ('dispatched','completed') then 'fulfilled'
 when received_minor=total_minor then 'committed'
 else 'reserved' end;
alter table public.op_orders alter column inventory_state set not null;
alter table public.op_orders alter column inventory_state set default 'reserved';
with quantities as (
 select i.workspace_id,i.product_id,
  coalesce(sum(i.quantity) filter(where o.inventory_state='reserved'),0) as reserved,
  coalesce(sum(i.quantity) filter(where o.inventory_state='committed'),0) as committed,
  coalesce(sum(i.quantity) filter(where o.status<>'cancelled' and o.received_minor=o.total_minor),0) as sold
 from public.op_order_items i join public.op_orders o on o.workspace_id=i.workspace_id and o.id=i.order_id
 group by i.workspace_id,i.product_id
)
update public.op_products p set reserved_qty=q.reserved,committed_qty=q.committed,units_sold=q.sold
from quantities q where p.workspace_id=q.workspace_id and p.id=q.product_id;
update public.op_products set on_hand_qty=available_stock::bigint+reserved_qty+committed_qty;
alter table public.op_products alter column on_hand_qty set not null;
alter table public.op_products add constraint op_product_quantity_balance
 check(on_hand_qty>=0 and on_hand_qty-reserved_qty-committed_qty=available_stock);
alter table public.op_products add constraint op_product_automation_balance
 check(automation_reserved_qty<=reserved_qty and (automation_limit is null or automation_reserved_qty+automation_used_qty<=automation_limit));
alter table public.op_products
 add column automation_available_qty bigint generated always as
  (least(available_stock::bigint,case when automation_limit is null then available_stock::bigint else greatest(0::bigint,automation_limit-automation_reserved_qty-automation_used_qty) end)) stored,
 add column low_stock boolean generated always as (active and available_stock<=low_stock_threshold) stored;
create index op_order_expiring_holds on public.op_orders(workspace_id,reservation_expires_at)
 where inventory_state='reserved' and reservation_expires_at is not null;

-- Catalogue publication still supplies initial available_stock. It has no existing holds.
create function orderparthy_private.initialize_quantity_balance()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.on_hand_qty is null then new.on_hand_qty:=new.available_stock::bigint+new.reserved_qty+new.committed_qty; end if;
 return new;
end $$;
revoke all on function orderparthy_private.initialize_quantity_balance() from public,anon,authenticated,service_role;
create trigger op_initialize_quantity before insert on public.op_products
 for each row execute function orderparthy_private.initialize_quantity_balance();

create table public.op_quantity_events (
 id bigint generated always as identity primary key,
 workspace_id uuid not null, product_id uuid not null, order_id uuid,
 request_id uuid, request_data jsonb, result_data jsonb,
 kind text not null check(kind in ('initial','migration_baseline','settings','adjustment','reservation','payment_allocation','dispatch','cancellation','expiry')),
 reason text check(char_length(reason)<=300), actor_id uuid references auth.users(id),
 before_on_hand_qty bigint,after_on_hand_qty bigint not null,
 before_reserved_qty bigint,after_reserved_qty bigint not null,
 before_committed_qty bigint,after_committed_qty bigint not null,
 before_available_stock bigint,after_available_stock bigint not null,
 before_automation_reserved_qty bigint,after_automation_reserved_qty bigint not null,
 before_automation_used_qty bigint,after_automation_used_qty bigint not null,
 before_automation_limit bigint,after_automation_limit bigint,
 created_at timestamptz not null default clock_timestamp(),
 foreign key(workspace_id,product_id) references public.op_products(workspace_id,id),
 foreign key(workspace_id,order_id) references public.op_orders(workspace_id,id),
 unique(workspace_id,request_id)
);
create index op_quantity_history on public.op_quantity_events(workspace_id,product_id,id desc);
create index op_quantity_order on public.op_quantity_events(workspace_id,order_id);
create index op_quantity_actor on public.op_quantity_events(actor_id);
alter table public.op_quantity_events enable row level security;
revoke all on public.op_quantity_events from public,anon,authenticated,service_role;
revoke all on sequence public.op_quantity_events_id_seq from public,anon,authenticated,service_role;
grant select on public.op_quantity_events to authenticated;
create policy owner_read on public.op_quantity_events for select to authenticated
 using(workspace_id in (select w.id from public.op_workspaces w where w.owner_id=(select auth.uid())));

create function orderparthy_private.quantity_event(
 b public.op_products,n public.op_products,k text,r text default null,oid uuid default null,rid uuid default null,d jsonb default null)
returns void language sql security invoker set search_path='' as $$
 insert into public.op_quantity_events(workspace_id,product_id,order_id,request_id,request_data,result_data,kind,reason,actor_id,
 before_on_hand_qty,after_on_hand_qty,before_reserved_qty,after_reserved_qty,before_committed_qty,after_committed_qty,
 before_available_stock,after_available_stock,before_automation_reserved_qty,after_automation_reserved_qty,
 before_automation_used_qty,after_automation_used_qty,before_automation_limit,after_automation_limit)
 values(n.workspace_id,n.id,oid,rid,d,to_jsonb(n),k,r,auth.uid(),b.on_hand_qty,n.on_hand_qty,b.reserved_qty,n.reserved_qty,
 b.committed_qty,n.committed_qty,b.available_stock,n.available_stock,b.automation_reserved_qty,n.automation_reserved_qty,
 b.automation_used_qty,n.automation_used_qty,b.automation_limit,n.automation_limit);
$$;
revoke all on function orderparthy_private.quantity_event(public.op_products,public.op_products,text,text,uuid,uuid,jsonb)
 from public,anon,authenticated,service_role;
insert into public.op_quantity_events(workspace_id,product_id,kind,after_on_hand_qty,after_reserved_qty,after_committed_qty,
 after_available_stock,after_automation_reserved_qty,after_automation_used_qty,after_automation_limit)
 select workspace_id,id,'migration_baseline',on_hand_qty,reserved_qty,committed_qty,available_stock,automation_reserved_qty,automation_used_qty,automation_limit from public.op_products;
create function orderparthy_private.initial_quantity_event()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform orderparthy_private.quantity_event(null::public.op_products,new,'initial');
 return new;
end $$;
revoke all on function orderparthy_private.initial_quantity_event() from public,anon,authenticated,service_role;
create trigger op_initial_quantity_event after insert on public.op_products
 for each row execute function orderparthy_private.initial_quantity_event();

-- The caller always owns and locks this workspace. It must not be callable directly.
create function orderparthy_private.expire_quantity_holds(wid uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare o public.op_orders%rowtype; i public.op_order_items%rowtype; b public.op_products%rowtype; n public.op_products%rowtype; total integer:=0;
begin
 for o in select * from public.op_orders where workspace_id=wid and status='accepted' and received_minor=0
  and inventory_state='reserved' and reservation_expires_at<=clock_timestamp() order by id for update loop
  for i in select * from public.op_order_items where workspace_id=wid and order_id=o.id order by product_id loop
   select * into b from public.op_products where workspace_id=wid and id=i.product_id;
   update public.op_products set reserved_qty=reserved_qty-i.quantity,available_stock=available_stock+i.quantity,
    automation_reserved_qty=automation_reserved_qty-case when o.allocation_channel='automation' then i.quantity else 0 end,
    version=version+1,updated_at=clock_timestamp() where workspace_id=wid and id=i.product_id returning * into n;
   perform orderparthy_private.quantity_event(b,n,'expiry','Unpaid checkout expired',o.id);
  end loop;
  update public.op_orders set inventory_state='released',status='cancelled',updated_at=clock_timestamp() where workspace_id=wid and id=o.id;
  insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
   values(wid,o.id,auth.uid(),'status_changed',jsonb_build_object('from','accepted','to','cancelled','reason','Unpaid checkout expired'));
  total:=total+1;
 end loop;
 return total;
end $$;
revoke all on function orderparthy_private.expire_quantity_holds(uuid) from public,anon,authenticated,service_role;

create function orderparthy_private.quantity_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); w public.op_workspaces%rowtype; c public.op_customers%rowtype;
 pr public.op_products%rowtype; before_pr public.op_products%rowtype;
 o public.op_orders%rowtype; pay public.op_collections%rowtype; item public.op_order_items%rowtype;
 adjustment public.op_quantity_events%rowtype;
 k uuid; line jsonb; qty integer; sub bigint:=0; fee bigint; amt bigint; physical bigint;
 minq integer; maxq integer; stepq integer; threshold integer; cap bigint; delta bigint;
 channel text; unit text; q text; st text; method text; ref text; reason text; summary text:='';
 offs integer; expired integer; rows jsonb; result jsonb;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
  (select 1 from auth.users au where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous)
 then raise exception using errcode='42501',message='confirmed_owner_required'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>64000
 then raise exception using errcode='22023',message='invalid_request'; end if;
 if a in ('bootstrap','setup') then return orderparthy_private.owner_command(a,p); end if;
 -- A single workspace lock also serializes catalogue insertion and expiry with orders.
 select * into w from public.op_workspaces where owner_id=u for update;
 if w.id is null then raise exception using errcode='42501',message='workspace_required'; end if;
 expired:=orderparthy_private.expire_quantity_holds(w.id);
 if a='inventory_expire' then return jsonb_build_object('expired_orders',expired); end if;

 if a='quantity_history' then
  k:=(p->>'product_id')::uuid;
  if not exists(select 1 from public.op_products where workspace_id=w.id and id=k)
  then raise exception using errcode='22023',message='product_unavailable'; end if;
  offs:=greatest(0,least(100000,coalesce((p->>'offset')::integer,0)));
  select coalesce(jsonb_agg(to_jsonb(x)-'request_data'-'result_data'),'[]'::jsonb) into rows from
   (select * from public.op_quantity_events where workspace_id=w.id and product_id=k order by id desc limit 51 offset offs)x;
  return jsonb_build_object('rows',rows,'offset',offs);
 end if;
 if a='inventory_adjust' then
  k:=(p->>'id')::uuid; reason:=btrim(p->>'reason');
  if k is null or jsonb_typeof(p->'delta') is distinct from 'number' or coalesce(p->>'delta','')!~'^-?[0-9]{1,7}$'
   or char_length(coalesce(reason,'')) not between 1 and 300
  then raise exception using errcode='22023',message='invalid_stock_adjustment'; end if;
  delta:=(p->>'delta')::bigint;
  if delta=0 or abs(delta)>1000000
  then raise exception using errcode='22023',message='invalid_stock_adjustment'; end if;
  select * into adjustment from public.op_quantity_events where workspace_id=w.id and request_id=k;
  if found then
   if adjustment.request_data is distinct from p then raise exception using errcode='22023',message='stock_adjustment_conflict'; end if;
   return adjustment.result_data;
  end if;
  select * into before_pr from public.op_products where workspace_id=w.id and id=(p->>'product_id')::uuid;
  if not found then raise exception using errcode='22023',message='product_unavailable'; end if;
  if before_pr.version is distinct from (p->>'version')::integer then raise exception using errcode='22023',message='stale_record'; end if;
  physical:=before_pr.on_hand_qty+delta;
  if physical<before_pr.reserved_qty+before_pr.committed_qty then raise exception using errcode='22023',message='stock_below_allocated'; end if;
  if physical<0 or physical>greatest(1000000::bigint,before_pr.on_hand_qty)
  then raise exception using errcode='22023',message='invalid_stock_adjustment'; end if;
  update public.op_products set on_hand_qty=physical,available_stock=physical-reserved_qty-committed_qty,
   version=version+1,updated_at=clock_timestamp() where workspace_id=w.id and id=before_pr.id returning * into pr;
  perform orderparthy_private.quantity_event(before_pr,pr,'adjustment',reason,null,k,p);
  return to_jsonb(pr);
 end if;

 if a='product_save' then
  k:=(p->>'id')::uuid;
  if k is null then raise exception using errcode='22023',message='invalid_request'; end if;
  select * into before_pr from public.op_products where workspace_id=w.id and id=k;
  if p ? 'version' then
   if before_pr.id is null or before_pr.version is distinct from (p->>'version')::integer
   then raise exception using errcode='22023',message='stale_record'; end if;
  end if;
  -- Validate before casts so decimals/strings cannot silently become whole quantities.
  foreach q in array array['on_hand_qty','available_stock','min_order_qty','max_order_qty','quantity_step','low_stock_threshold','automation_limit'] loop
   if p ? q and not (q='automation_limit' and p->q='null'::jsonb) and
    (jsonb_typeof(p->q) is distinct from 'number' or coalesce(p->>q,'')!~
     case when q in ('on_hand_qty','available_stock') then '^[0-9]{1,19}$' else '^[0-9]{1,7}$' end)
   then raise exception using errcode='22023',message='invalid_quantity_settings'; end if;
   if q in ('on_hand_qty','available_stock') and p ? q and (p->>q)::numeric>9223372036854775807::numeric
   then raise exception using errcode='22023',message='invalid_quantity_settings'; end if;
  end loop;
  minq:=coalesce((p->>'min_order_qty')::integer,before_pr.min_order_qty,1);
  maxq:=coalesce((p->>'max_order_qty')::integer,before_pr.max_order_qty,1000);
  stepq:=coalesce((p->>'quantity_step')::integer,before_pr.quantity_step,1);
  threshold:=coalesce((p->>'low_stock_threshold')::integer,before_pr.low_stock_threshold,5);
  unit:=btrim(coalesce(p->>'selling_unit',before_pr.selling_unit,'piece'));
  cap:=case when p ? 'automation_limit' then (p->>'automation_limit')::bigint else before_pr.automation_limit end;
  if minq not between 1 and 1000 or maxq not between minq and 1000 or stepq not between 1 and 1000
   or threshold not between 0 and 1000000 or char_length(unit) not between 1 and 24 or (cap is not null and cap not between 0 and 1000000)
  then raise exception using errcode='22023',message='invalid_quantity_settings'; end if;
  if before_pr.id is not null and before_pr.selling_unit<>unit and
   (before_pr.on_hand_qty>0 or before_pr.reserved_qty>0 or before_pr.committed_qty>0 or before_pr.units_sold>0
    or exists(select 1 from public.op_order_items where workspace_id=w.id and product_id=before_pr.id))
  then raise exception using errcode='22023',message='selling_unit_locked'; end if;
  if cap is not null and cap<coalesce(before_pr.automation_used_qty,0)+coalesce(before_pr.automation_reserved_qty,0)
  then raise exception using errcode='22023',message='automation_limit_below_usage'; end if;
  physical:=case when p ? 'on_hand_qty' then (p->>'on_hand_qty')::bigint
   when p ? 'available_stock' then (p->>'available_stock')::bigint+coalesce(before_pr.reserved_qty,0)+coalesce(before_pr.committed_qty,0)
   else before_pr.on_hand_qty end;
  if physical is null or physical<0 or physical>greatest(1000000::bigint,coalesce(before_pr.on_hand_qty,0))
  then raise exception using errcode='22023',message='invalid_quantity_settings'; end if;
  if physical<coalesce(before_pr.reserved_qty,0)+coalesce(before_pr.committed_qty,0)
  then raise exception using errcode='22023',message='stock_below_allocated'; end if;
  if p ? 'on_hand_qty' and p ? 'available_stock' and (p->>'available_stock')::bigint<>physical-coalesce(before_pr.reserved_qty,0)-coalesce(before_pr.committed_qty,0)
  then raise exception using errcode='22023',message='invalid_quantity_settings'; end if;
  reason:=nullif(btrim(p->>'stock_reason'),'');
  if before_pr.id is not null and physical<>before_pr.on_hand_qty and char_length(coalesce(reason,'')) not between 1 and 300
  then raise exception using errcode='22023',message='stock_reason_required'; end if;
  if char_length(reason)>300 then raise exception using errcode='22023',message='stock_reason_required'; end if;
  if p ? 'version' then
   update public.op_products set sku=upper(btrim(p->>'sku')),name=btrim(p->>'name'),variant=nullif(btrim(p->>'variant'),''),
    unit_price_minor=(p->>'unit_price_minor')::bigint,active=coalesce((p->>'active')::boolean,true),
    on_hand_qty=physical,available_stock=physical-reserved_qty-committed_qty,
    selling_unit=unit,min_order_qty=minq,max_order_qty=maxq,quantity_step=stepq,low_stock_threshold=threshold,automation_limit=cap,
    version=version+1,updated_at=clock_timestamp() where workspace_id=w.id and id=k returning * into pr;
   perform orderparthy_private.quantity_event(before_pr,pr,'settings',coalesce(reason,'Product or quantity settings updated'));
  elsif before_pr.id is not null then
   if before_pr.sku is distinct from upper(btrim(p->>'sku')) or before_pr.name is distinct from btrim(p->>'name')
    or before_pr.variant is distinct from nullif(btrim(p->>'variant'),'') or before_pr.unit_price_minor is distinct from (p->>'unit_price_minor')::bigint
    or before_pr.active is distinct from coalesce((p->>'active')::boolean,true) or before_pr.on_hand_qty<>physical
    or before_pr.selling_unit<>unit or before_pr.min_order_qty<>minq or before_pr.max_order_qty<>maxq
    or before_pr.quantity_step<>stepq or before_pr.low_stock_threshold<>threshold or before_pr.automation_limit is distinct from cap
   then raise exception using errcode='22023',message='request_conflict'; end if;
   return to_jsonb(before_pr);
  else
   insert into public.op_products(id,workspace_id,sku,name,variant,unit_price_minor,available_stock,on_hand_qty,active,
    selling_unit,min_order_qty,max_order_qty,quantity_step,low_stock_threshold,automation_limit)
   values(k,w.id,upper(btrim(p->>'sku')),btrim(p->>'name'),nullif(btrim(p->>'variant'),''),(p->>'unit_price_minor')::bigint,
    physical,physical,coalesce((p->>'active')::boolean,true),unit,minq,maxq,stepq,threshold,cap) returning * into pr;
  end if;
  return to_jsonb(pr);
 end if;

 if a='order_create' then
  k:=(p->>'id')::uuid;
  select * into o from public.op_orders where workspace_id=w.id and id=k;
  if found then
   if o.request_data is distinct from p then raise exception using errcode='22023',message='request_conflict'; end if;
   return to_jsonb(o)-'request_data';
  end if;
  if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
  channel:=coalesce(p->>'allocation_channel','manual');
  if channel not in ('manual','automation') then raise exception using errcode='22023',message='invalid_request'; end if;
  select * into c from public.op_customers where workspace_id=w.id and id=(p->>'customer_id')::uuid;
  if not found then raise exception using errcode='22023',message='customer_not_found'; end if;
  if c.version is distinct from (p->>'customer_version')::integer then raise exception using errcode='22023',message='stale_customer'; end if;
  if p->>'fulfilment'<>'pickup' and c.phone is null and c.email is null then raise exception using errcode='22023',message='delivery_contact_required'; end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') not between 1 and 50
  then raise exception using errcode='22023',message='items_required'; end if;
  if (select count(distinct v->>'product_id') from jsonb_array_elements(p->'items')v)<>jsonb_array_length(p->'items')
  then raise exception using errcode='22023',message='duplicate_item'; end if;
  fee:=(p->>'delivery_fee_minor')::bigint;
  if coalesce(p->>'payment_preference','') not in ('cash','upi_manual','bank_transfer') then raise exception using errcode='22023',message='full_payment_required'; end if;
  for line in select value from jsonb_array_elements(p->'items') order by value->>'product_id' loop
   if jsonb_typeof(line->'quantity') is distinct from 'number' or coalesce(line->>'quantity','')!~'^[0-9]{1,4}$'
   then raise exception using errcode='22023',message='quantity_out_of_range'; end if;
   qty:=(line->>'quantity')::integer;
   select * into pr from public.op_products where workspace_id=w.id and id=(line->>'product_id')::uuid and active;
   if not found then raise exception using errcode='22023',message='product_unavailable'; end if;
   if pr.version is distinct from (line->>'version')::integer or pr.unit_price_minor is distinct from (line->>'unit_price_minor')::bigint
   then raise exception using errcode='22023',message='stale_product'; end if;
   if qty<pr.min_order_qty or qty>pr.max_order_qty or (qty-pr.min_order_qty)%pr.quantity_step<>0
   then raise exception using errcode='22023',message='quantity_out_of_range'; end if;
   if qty>pr.available_stock then raise exception using errcode='22023',message='insufficient_stock'; end if;
   if channel='automation' and qty>pr.automation_available_qty then raise exception using errcode='22023',message='automation_limit_reached'; end if;
   sub:=sub+qty*pr.unit_price_minor;
   summary:=summary||case when summary='' then '' else ', ' end||qty::text||' × '||pr.name||coalesce(' ('||pr.variant||')','');
  end loop;
  if sub+fee>1000000000000 then raise exception using errcode='22023',message='order_limit'; end if;
  insert into public.op_orders(id,workspace_id,order_number,customer_id,customer_name,customer_phone,customer_email,
   source,fulfilment,delivery_address,due_on,notes,payment_preference,item_summary,items_total_minor,delivery_fee_minor,
   request_data,accepted_by,allocation_channel,inventory_state,reservation_expires_at)
  values(k,w.id,w.next_order_number,c.id,c.name,c.phone,c.email,p->>'source',p->>'fulfilment',
   case when p->>'fulfilment'='pickup' then null else nullif(btrim(p->>'delivery_address'),'') end,
   nullif(p->>'due_on','')::date,nullif(btrim(p->>'notes'),''),p->>'payment_preference',summary,sub,fee,p,u,channel,'reserved',clock_timestamp()+interval '15 minutes')
   returning * into o;
  for line in select value from jsonb_array_elements(p->'items') order by value->>'product_id' loop
   qty:=(line->>'quantity')::integer;
   select * into before_pr from public.op_products where workspace_id=w.id and id=(line->>'product_id')::uuid;
   update public.op_products set reserved_qty=reserved_qty+qty,available_stock=available_stock-qty,
    automation_reserved_qty=automation_reserved_qty+case when channel='automation' then qty else 0 end,
    version=version+1,updated_at=clock_timestamp() where workspace_id=w.id and id=before_pr.id returning * into pr;
   insert into public.op_order_items(workspace_id,order_id,product_id,sku,name,variant,quantity,unit_price_minor,selling_unit)
    values(w.id,k,pr.id,pr.sku,pr.name,pr.variant,qty,pr.unit_price_minor,pr.selling_unit);
   perform orderparthy_private.quantity_event(before_pr,pr,'reservation','Checkout hold for 15 minutes',o.id);
  end loop;
  update public.op_workspaces set next_order_number=next_order_number+1 where id=w.id;
  insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
   values(w.id,k,u,'accepted',jsonb_build_object('total_minor',o.total_minor,'source','owner_confirmed','allocation_channel',channel,'inventory_state','reserved'));
  return to_jsonb(o)-'request_data';
 end if;

 if a in ('order_status','collection_add') then
  select * into o from public.op_orders where workspace_id=w.id and id=(p->>'order_id')::uuid;
  if not found then raise exception using errcode='22023',message='order_not_found'; end if;
 end if;
 if a='collection_add' then
  if jsonb_typeof(p->'amount_minor') is distinct from 'number' or coalesce(p->>'amount_minor','')!~'^[0-9]{1,13}$'
  then raise exception using errcode='22023',message='full_payment_required'; end if;
  k:=(p->>'id')::uuid; amt:=(p->>'amount_minor')::bigint; method:=p->>'method'; ref:=nullif(btrim(p->>'reference'),'');
  select * into pay from public.op_collections where workspace_id=w.id and id=k;
  if found then
   if pay.order_id<>o.id or pay.amount_minor is distinct from amt or pay.method is distinct from method or pay.reference is distinct from ref
   then raise exception using errcode='22023',message='request_conflict'; end if;
   return to_jsonb(pay);
  end if;
  if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
  -- Recheck at collection validation: the deadline may pass after the initial sweep.
  if o.reservation_expires_at is not null and o.reservation_expires_at<=clock_timestamp()
  then raise exception using errcode='22023',message='reservation_expired'; end if;
  if o.status='cancelled' or amt is null or amt<=0 or amt<>o.total_minor-o.received_minor
  then raise exception using errcode='22023',message='full_payment_required'; end if;
  insert into public.op_collections(id,workspace_id,order_id,amount_minor,method,reference,recorded_by)
   values(k,w.id,o.id,amt,method,ref,u) returning * into pay;
  for item in select * from public.op_order_items where workspace_id=w.id and order_id=o.id order by product_id loop
   select * into before_pr from public.op_products where workspace_id=w.id and id=item.product_id;
   update public.op_products set
    reserved_qty=reserved_qty-case when o.inventory_state='reserved' then item.quantity else 0 end,
    committed_qty=committed_qty+case when o.inventory_state='reserved' then item.quantity else 0 end,
    automation_reserved_qty=automation_reserved_qty-case when o.inventory_state='reserved' and o.allocation_channel='automation' then item.quantity else 0 end,
    automation_used_qty=automation_used_qty+case when o.allocation_channel='automation' then item.quantity else 0 end,
    units_sold=units_sold+item.quantity,version=version+1,updated_at=clock_timestamp()
   where workspace_id=w.id and id=item.product_id returning * into pr;
   perform orderparthy_private.quantity_event(before_pr,pr,'payment_allocation','Full balance recorded by owner',o.id);
  end loop;
  update public.op_orders set received_minor=total_minor,
   inventory_state=case when inventory_state='reserved' then 'committed' else inventory_state end,
   reservation_expires_at=null,updated_at=clock_timestamp() where workspace_id=w.id and id=o.id;
  insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
   values(w.id,o.id,u,'collection_recorded',jsonb_build_object('collection_id',k,'amount_minor',amt,'evidence','owner_confirmed'));
  return to_jsonb(pay);
 end if;
 if a='order_status' then
  st:=p->>'status';
  if o.status=st then return to_jsonb(o)-'request_data'; end if;
  if o.status is distinct from p->>'expected_status' then raise exception using errcode='22023',message='stale_record'; end if;
  if st='cancelled' then
   reason:=btrim(coalesce(p->>'reason',''));
   if o.status<>'accepted' or o.received_minor<>0 or o.inventory_state<>'reserved' or char_length(reason) not between 1 and 300
   then raise exception using errcode='22023',message='cancellation_requires_review'; end if;
   for item in select * from public.op_order_items where workspace_id=w.id and order_id=o.id order by product_id loop
    select * into before_pr from public.op_products where workspace_id=w.id and id=item.product_id;
    update public.op_products set reserved_qty=reserved_qty-item.quantity,available_stock=available_stock+item.quantity,
     automation_reserved_qty=automation_reserved_qty-case when o.allocation_channel='automation' then item.quantity else 0 end,
     version=version+1,updated_at=clock_timestamp() where workspace_id=w.id and id=item.product_id returning * into pr;
    perform orderparthy_private.quantity_event(before_pr,pr,'cancellation',reason,o.id);
   end loop;
   update public.op_orders set inventory_state='released',reservation_expires_at=null where workspace_id=w.id and id=o.id;
  else
   if o.received_minor<>o.total_minor then raise exception using errcode='22023',message='full_payment_required'; end if;
   if not coalesce((o.status='accepted' and st='preparing') or (o.status='preparing' and st='ready') or
    (o.status='ready' and o.fulfilment='pickup' and st='completed') or
    (o.status='ready' and o.fulfilment<>'pickup' and st='dispatched') or (o.status='dispatched' and st='completed'),false)
   then raise exception using errcode='22023',message='invalid_transition'; end if;
   if o.status='ready' and st in ('dispatched','completed') then
    if o.inventory_state<>'committed' then raise exception using errcode='22023',message='invalid_transition'; end if;
    for item in select * from public.op_order_items where workspace_id=w.id and order_id=o.id order by product_id loop
     select * into before_pr from public.op_products where workspace_id=w.id and id=item.product_id;
     update public.op_products set on_hand_qty=on_hand_qty-item.quantity,committed_qty=committed_qty-item.quantity,
      version=version+1,updated_at=clock_timestamp() where workspace_id=w.id and id=item.product_id returning * into pr;
     perform orderparthy_private.quantity_event(before_pr,pr,'dispatch',case when st='completed' then 'Collected by customer' else 'Dispatched to customer' end,o.id);
    end loop;
    update public.op_orders set inventory_state='fulfilled' where workspace_id=w.id and id=o.id;
   end if;
  end if;
  insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
   values(w.id,o.id,u,'status_changed',jsonb_build_object('from',o.status,'to',st,'reason',case when st='cancelled' then reason else null end));
  update public.op_orders set status=st,updated_at=clock_timestamp() where workspace_id=w.id and id=o.id returning * into o;
  return to_jsonb(o)-'request_data';
 end if;

 if a='overview' then
  result:=orderparthy_private.owner_command(a,p);
  return result||jsonb_build_object('low_stock_products',(select count(*) from public.op_products where workspace_id=w.id and low_stock),
   'inventory_units',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
    (select selling_unit,sum(on_hand_qty) as on_hand_qty,sum(reserved_qty) as reserved_qty,sum(committed_qty) as committed_qty,
     sum(available_stock) as available_stock,sum(units_sold) as units_sold from public.op_products where workspace_id=w.id group by selling_unit order by selling_unit)x));
 end if;
 if a in ('media_list','media_reserve','media_retire','media_caption','media_slot') then return orderparthy_private.media_command(a,p); end if;
 if a in ('catalogue_list','catalogue_detail','catalogue_save','catalogue_publish','catalogue_discard','catalogue_revision','stock_history') then return orderparthy_private.catalogue_command(a,p); end if;
 return orderparthy_private.owner_command(a,p);
end $fn$;
revoke all on function orderparthy_private.quantity_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.quantity_command(text,jsonb) to authenticated;
-- Superseded definer functions must not provide an alternate path around quantity/payment rules.
revoke execute on function orderparthy_private.owner_command(text,jsonb) from authenticated;
revoke execute on function orderparthy_private.catalogue_command(text,jsonb) from authenticated;
revoke execute on function orderparthy_private.media_command(text,jsonb) from authenticated;
create or replace function public.orderparthy_owner_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.quantity_command(a,p);
$$;
revoke all on function public.orderparthy_owner_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_owner_command(text,jsonb) to authenticated;
notify pgrst,'reload schema';
