-- Owner-only manual product-order foundation. All consequential writes use the command API.
create schema orderparthy_private;
revoke all on schema orderparthy_private from public, anon, authenticated, service_role;
grant usage on schema orderparthy_private to authenticated;

create table public.op_workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category text not null check (char_length(btrim(category)) between 1 and 80),
  owner_name text not null check (char_length(btrim(owner_name)) between 1 and 120),
  currency text not null default 'INR' check (currency='INR'),
  timezone text not null default 'Asia/Kolkata' check (timezone='Asia/Kolkata'),
  next_order_number bigint not null default 1 check(next_order_number > 0),
  created_at timestamptz not null default now()
);
create table public.op_customers (
  id uuid primary key, workspace_id uuid not null references public.op_workspaces(id),
  name text not null check(char_length(btrim(name)) between 1 and 120),
  phone text check(char_length(phone) between 1 and 40),
  email text check(char_length(email) between 3 and 254),
  address text check(char_length(address)<=1500),
  version integer not null default 1 check(version>0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(workspace_id,id)
);
create table public.op_products (
  id uuid primary key, workspace_id uuid not null references public.op_workspaces(id),
  sku text not null check(char_length(btrim(sku)) between 1 and 64),
  name text not null check(char_length(btrim(name)) between 1 and 160),
  variant text check(char_length(variant)<=120),
  unit_price_minor bigint not null check(unit_price_minor between 1 and 100000000),
  available_stock integer not null check(available_stock between 0 and 1000000),
  active boolean not null default true, version integer not null default 1 check(version>0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(workspace_id,id), unique(workspace_id,sku)
);
create table public.op_orders (
  id uuid primary key, workspace_id uuid not null references public.op_workspaces(id),
  order_number bigint not null, customer_id uuid not null,
  customer_name text not null, customer_phone text, customer_email text,
  source text not null check(source in ('walk_in','phone','manual_chat','other')),
  fulfilment text not null check(fulfilment in ('pickup','local_delivery','shipping')),
  delivery_address text, due_on date, notes text check(char_length(notes)<=2000),
  payment_preference text not null check(payment_preference in ('cash','upi_manual','bank_transfer','cod')),
  status text not null default 'accepted' check(status in ('accepted','preparing','ready','dispatched','completed','cancelled')),
  item_summary text not null,
  items_total_minor bigint not null check(items_total_minor>0),
  delivery_fee_minor bigint not null check(delivery_fee_minor between 0 and 100000000),
  total_minor bigint generated always as (items_total_minor + delivery_fee_minor) stored,
  received_minor bigint not null default 0 check(received_minor>=0 and received_minor<=items_total_minor+delivery_fee_minor),
  request_data jsonb not null,
  accepted_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(workspace_id,id), unique(workspace_id,order_number),
  foreign key(workspace_id,customer_id) references public.op_customers(workspace_id,id),
  check(fulfilment='pickup' or (delivery_address is not null and char_length(btrim(delivery_address)) between 5 and 1500)),
  check(fulfilment<>'pickup' or delivery_fee_minor=0),
  check(status<>'cancelled' or received_minor=0)
);
create table public.op_order_items (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null, order_id uuid not null,
  product_id uuid not null, sku text not null, name text not null, variant text,
  quantity integer not null check(quantity between 1 and 1000),
  unit_price_minor bigint not null check(unit_price_minor between 1 and 100000000),
  line_total_minor bigint generated always as (quantity*unit_price_minor) stored,
  foreign key(workspace_id,order_id) references public.op_orders(workspace_id,id),
  foreign key(workspace_id,product_id) references public.op_products(workspace_id,id),
  unique(workspace_id,order_id,product_id)
);
create table public.op_collections (
  id uuid primary key, workspace_id uuid not null, order_id uuid not null,
  amount_minor bigint not null check(amount_minor>0),
  method text not null check(method in ('cash','upi_manual','bank_transfer')),
  reference text check(char_length(reference)<=160),
  evidence text not null default 'owner_confirmed' check(evidence='owner_confirmed'),
  recorded_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  foreign key(workspace_id,order_id) references public.op_orders(workspace_id,id),
  check(method='cash' or (reference is not null and char_length(btrim(reference))>0))
);
create unique index op_collection_unique_reference on public.op_collections(workspace_id,method,lower(reference)) where reference is not null;
create table public.op_order_events (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null, order_id uuid not null,
  actor_id uuid not null references auth.users(id),
  action text not null check(action in ('accepted','status_changed','collection_recorded')),
  details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
  foreign key(workspace_id,order_id) references public.op_orders(workspace_id,id)
);
create index op_customers_workspace_time on public.op_customers(workspace_id,created_at desc,id);
create index op_products_workspace_time on public.op_products(workspace_id,created_at desc,id);
create index op_orders_workspace_time on public.op_orders(workspace_id,created_at desc,id);
create index op_orders_customer on public.op_orders(workspace_id,customer_id);
create index op_items_product on public.op_order_items(workspace_id,product_id);
create index op_collections_order on public.op_collections(workspace_id,order_id);
create index op_events_order on public.op_order_events(workspace_id,order_id,created_at);
create index op_orders_actor on public.op_orders(accepted_by);
create index op_collections_actor on public.op_collections(recorded_by);
create index op_events_actor on public.op_order_events(actor_id);

-- Read-only RLS access is scoped to the authenticated owner. Writes cannot bypass the transactional API.
do $policy$
declare t text;
begin
  foreach t in array array['op_workspaces','op_customers','op_products','op_orders','op_order_items','op_collections','op_order_events'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
    execute format('grant select on table public.%I to authenticated',t);
    if t='op_workspaces' then
      execute format('create policy owner_read on public.%I for select to authenticated using (owner_id=(select auth.uid()) and not coalesce((select (auth.jwt()->>''is_anonymous'')::boolean),false))',t);
    else
      execute format('create policy owner_read on public.%I for select to authenticated using (workspace_id in (select w.id from public.op_workspaces w where w.owner_id=(select auth.uid())))',t);
    end if;
  end loop;
end $policy$;

create function orderparthy_private.owner_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  u uuid := auth.uid();
  w public.op_workspaces%rowtype;
  c public.op_customers%rowtype;
  pr public.op_products%rowtype;
  o public.op_orders%rowtype;
  pay public.op_collections%rowtype;
  k uuid;
  line jsonb;
  qty integer;
  sub bigint:=0;
  fee bigint;
  amt bigint;
  q text;
  st text;
  m text;
  ref text;
  nm text;
  offs integer;
  rows jsonb;
  summary text:='';
begin
  if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
    (select 1 from auth.users au where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous)
  then raise exception using errcode='42501',message='confirmed_owner_required'; end if;
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>64000 then
    raise exception using errcode='22023',message='invalid_request'; end if;
  if a='setup' then
    insert into public.op_workspaces(owner_id,name,owner_name,category)
    values(u,btrim(p->>'name'),btrim(p->>'owner_name'),btrim(p->>'category'))
    on conflict(owner_id) do nothing;
  end if;
  -- Serialize writes within each workspace to protect stock, numbering and collections.
  if a in ('customer_save','product_save','order_create','order_status','collection_add') then
    select * into w from public.op_workspaces where owner_id=u for update;
  else
    select * into w from public.op_workspaces where owner_id=u;
  end if;
  if a='bootstrap' or a='setup' then
    return jsonb_build_object('workspace',case when w.id is null then null else to_jsonb(w)-'next_order_number' end);
  end if;
  if w.id is null then raise exception using errcode='42501',message='workspace_required'; end if;

  if a='overview' then
    select jsonb_build_object(
      'orders',count(*) filter(where status<>'cancelled'),
      'open',count(*) filter(where status in ('accepted','preparing','ready','dispatched')),
      'completed',count(*) filter(where status='completed'),
      'cancelled',count(*) filter(where status='cancelled'),
      'booked_minor',coalesce(sum(total_minor) filter(where status<>'cancelled'),0),
      'collected_minor',coalesce(sum(received_minor),0),
      'outstanding_minor',coalesce(sum(total_minor-received_minor) filter(where status<>'cancelled'),0),
      'customers',(select count(*) from public.op_customers where workspace_id=w.id),
      'products',(select count(*) from public.op_products where workspace_id=w.id and active)
    ) into rows from public.op_orders where workspace_id=w.id;
    return rows;
  end if;
  if a in ('customers','products','orders') then
    q:=lower(left(btrim(coalesce(p->>'q','')),100));
    offs:=greatest(0,least(100000,coalesce((p->>'offset')::integer,0)));
    if a='customers' then
      select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from
       (select * from public.op_customers where workspace_id=w.id
        and strpos(lower(name||' '||coalesce(phone,'')||' '||coalesce(email,'')),q)>0
        order by created_at desc,id limit 51 offset offs)x;
    elsif a='products' then
      select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from
       (select * from public.op_products where workspace_id=w.id
        and strpos(lower(name||' '||sku||' '||coalesce(variant,'')),q)>0
        order by created_at desc,id limit 51 offset offs)x;
    else
      st:=coalesce(p->>'status','all');
      select coalesce(jsonb_agg(to_jsonb(x)-'request_data'),'[]'::jsonb) into rows from
       (select * from public.op_orders where workspace_id=w.id
        and (st='all' or status=st)
        and strpos(lower('ORD-'||lpad(order_number::text,6,'0')||' '||customer_name||' '||item_summary),q)>0
        order by created_at desc,id limit 51 offset offs)x;
    end if;
    return jsonb_build_object('rows',rows,'offset',offs);
  end if;

  if a='customer_save' then
    k:=(p->>'id')::uuid;
    nm:=btrim(p->>'name');
    if p ? 'version' then
      update public.op_customers set name=nm,phone=nullif(btrim(p->>'phone'),''),
        email=nullif(btrim(p->>'email'),''),address=nullif(btrim(p->>'address'),''),
        version=version+1,updated_at=now() where workspace_id=w.id and id=k and version=(p->>'version')::integer
        returning * into c;
      if not found then raise exception using errcode='22023',message='stale_record'; end if;
    else
      insert into public.op_customers(id,workspace_id,name,phone,email,address)
      values(k,w.id,nm,nullif(btrim(p->>'phone'),''),nullif(btrim(p->>'email'),''),nullif(btrim(p->>'address'),''))
      on conflict(id) do nothing returning * into c;
      if not found then
        select * into c from public.op_customers where id=k and workspace_id=w.id;
        if not found or c.name is distinct from nm or c.phone is distinct from nullif(btrim(p->>'phone'),'')
          or c.email is distinct from nullif(btrim(p->>'email'),'') or c.address is distinct from nullif(btrim(p->>'address'),'')
        then raise exception using errcode='22023',message='request_conflict'; end if;
      end if;
    end if;
    return to_jsonb(c);
  end if;
  if a='product_save' then
    k:=(p->>'id')::uuid;
    if p ? 'version' then
      update public.op_products set sku=upper(btrim(p->>'sku')),name=btrim(p->>'name'),
        variant=nullif(btrim(p->>'variant'),''),unit_price_minor=(p->>'unit_price_minor')::bigint,
        available_stock=(p->>'available_stock')::integer,active=coalesce((p->>'active')::boolean,true),
        version=version+1,updated_at=now()
      where workspace_id=w.id and id=k and version=(p->>'version')::integer returning * into pr;
      if not found then raise exception using errcode='22023',message='stale_record'; end if;
    else
      insert into public.op_products(id,workspace_id,sku,name,variant,unit_price_minor,available_stock,active)
      values(k,w.id,upper(btrim(p->>'sku')),btrim(p->>'name'),nullif(btrim(p->>'variant'),''),
        (p->>'unit_price_minor')::bigint,(p->>'available_stock')::integer,coalesce((p->>'active')::boolean,true))
      on conflict(id) do nothing returning * into pr;
      if not found then
        select * into pr from public.op_products where id=k and workspace_id=w.id;
        if not found or pr.sku is distinct from upper(btrim(p->>'sku')) or pr.name is distinct from btrim(p->>'name')
          or pr.variant is distinct from nullif(btrim(p->>'variant'),'') or pr.unit_price_minor is distinct from (p->>'unit_price_minor')::bigint
          or pr.available_stock is distinct from (p->>'available_stock')::integer or pr.active is distinct from coalesce((p->>'active')::boolean,true)
        then raise exception using errcode='22023',message='request_conflict'; end if;
      end if;
    end if;
    return to_jsonb(pr);
  end if;

  if a='order_create' then
    k:=(p->>'id')::uuid;
    select * into o from public.op_orders where id=k and workspace_id=w.id;
    if found then
      if o.request_data<>p then raise exception using errcode='22023',message='request_conflict'; end if;
      return to_jsonb(o)-'request_data';
    end if;
    if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
    select * into c from public.op_customers where id=(p->>'customer_id')::uuid and workspace_id=w.id;
    if not found then raise exception using errcode='22023',message='customer_not_found'; end if;
    if c.version is distinct from (p->>'customer_version')::integer then raise exception using errcode='22023',message='stale_customer'; end if;
    if p->>'fulfilment'<>'pickup' and c.phone is null and c.email is null then
      raise exception using errcode='22023',message='delivery_contact_required'; end if;
    if jsonb_typeof(p->'items') is distinct from 'array' or coalesce(jsonb_array_length(p->'items'),0) not between 1 and 50
      then raise exception using errcode='22023',message='items_required'; end if;
    if (select count(distinct v->>'product_id') from jsonb_array_elements(p->'items')v)<>jsonb_array_length(p->'items')
      then raise exception using errcode='22023',message='duplicate_item'; end if;
    fee:=(p->>'delivery_fee_minor')::bigint;
    for line in select value from jsonb_array_elements(p->'items') order by value->>'product_id' loop
      qty:=(line->>'quantity')::integer;
      select * into pr from public.op_products where id=(line->>'product_id')::uuid and workspace_id=w.id and active;
      if not found then raise exception using errcode='22023',message='product_unavailable'; end if;
      if pr.version is distinct from (line->>'version')::integer or pr.unit_price_minor is distinct from (line->>'unit_price_minor')::bigint
        then raise exception using errcode='22023',message='stale_product'; end if;
      if qty is null or qty not between 1 and 1000 or qty>pr.available_stock then
        raise exception using errcode='22023',message='insufficient_stock'; end if;
      sub:=sub+qty*pr.unit_price_minor;
      summary:=summary||case when summary='' then '' else ', ' end||qty::text||' × '||pr.name||coalesce(' ('||pr.variant||')','');
    end loop;
    if sub+fee>1000000000000 then raise exception using errcode='22023',message='order_limit'; end if;
    insert into public.op_orders(id,workspace_id,order_number,customer_id,customer_name,customer_phone,customer_email,
      source,fulfilment,delivery_address,due_on,notes,payment_preference,item_summary,items_total_minor,delivery_fee_minor,request_data,accepted_by)
    values(k,w.id,w.next_order_number,c.id,c.name,c.phone,c.email,p->>'source',p->>'fulfilment',
      case when p->>'fulfilment'='pickup' then null else nullif(btrim(p->>'delivery_address'),'') end,
      nullif(p->>'due_on','')::date,nullif(btrim(p->>'notes'),''),p->>'payment_preference',summary,sub,fee,p,u)
      returning * into o;
    for line in select value from jsonb_array_elements(p->'items') order by value->>'product_id' loop
      qty:=(line->>'quantity')::integer;
      update public.op_products set available_stock=available_stock-qty,version=version+1,updated_at=now()
      where workspace_id=w.id and id=(line->>'product_id')::uuid returning * into pr;
      insert into public.op_order_items(workspace_id,order_id,product_id,sku,name,variant,quantity,unit_price_minor)
      values(w.id,k,pr.id,pr.sku,pr.name,pr.variant,qty,pr.unit_price_minor);
    end loop;
    update public.op_workspaces set next_order_number=next_order_number+1 where id=w.id;
    insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
      values(w.id,k,u,'accepted',jsonb_build_object('total_minor',o.total_minor,'source','owner_confirmed'));
    return to_jsonb(o)-'request_data';
  end if;

  if a in ('order_detail','order_status','collection_add') then
    select * into o from public.op_orders where id=(p->>'order_id')::uuid and workspace_id=w.id;
    if not found then raise exception using errcode='22023',message='order_not_found'; end if;
  end if;
  if a='order_detail' then
    return jsonb_build_object('order',to_jsonb(o)-'request_data',
      'items',(select coalesce(jsonb_agg(to_jsonb(i) order by i.sku),'[]'::jsonb) from public.op_order_items i where i.workspace_id=w.id and i.order_id=o.id),
      'collections',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) from public.op_collections x where x.workspace_id=w.id and x.order_id=o.id),
      'events',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) from public.op_order_events x where x.workspace_id=w.id and x.order_id=o.id));
  end if;
  if a='order_status' then
    st:=p->>'status';
    if o.status=st then return to_jsonb(o)-'request_data'; end if;
    if o.status is distinct from p->>'expected_status' then raise exception using errcode='22023',message='stale_record'; end if;
    if st='cancelled' then
      if o.status not in ('accepted','preparing','ready') or o.received_minor<>0 or char_length(btrim(coalesce(p->>'reason',''))) not between 1 and 300
      then raise exception using errcode='22023',message='cancellation_requires_review'; end if;
      update public.op_products prd set available_stock=prd.available_stock+i.quantity,version=prd.version+1,updated_at=now()
        from public.op_order_items i where i.workspace_id=w.id and i.order_id=o.id and prd.workspace_id=w.id and prd.id=i.product_id;
    elsif not coalesce(
      (o.status='accepted' and st='preparing') or (o.status='preparing' and st='ready') or
      (o.status='ready' and o.fulfilment='pickup' and st='completed') or
      (o.status='ready' and o.fulfilment<>'pickup' and st='dispatched') or (o.status='dispatched' and st='completed'),false)
    then raise exception using errcode='22023',message='invalid_transition'; end if;
    insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
      values(w.id,o.id,u,'status_changed',jsonb_build_object('from',o.status,'to',st,'reason',case when st='cancelled' then btrim(p->>'reason') else null end));
    update public.op_orders set status=st,updated_at=now() where workspace_id=w.id and id=o.id returning * into o;
    return to_jsonb(o)-'request_data';
  end if;
  if a='collection_add' then
    k:=(p->>'id')::uuid; amt:=(p->>'amount_minor')::bigint; m:=p->>'method'; ref:=nullif(btrim(p->>'reference'),'');
    select * into pay from public.op_collections where id=k and workspace_id=w.id;
    if found then
      if pay.order_id<>o.id or pay.amount_minor is distinct from amt or pay.method is distinct from m or pay.reference is distinct from ref
      then raise exception using errcode='22023',message='request_conflict'; end if;
      return to_jsonb(pay);
    end if;
    if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
    if o.status='cancelled' or amt is null or amt<=0 or amt>o.total_minor-o.received_minor
      then raise exception using errcode='22023',message='invalid_collection_amount'; end if;
    insert into public.op_collections(id,workspace_id,order_id,amount_minor,method,reference,recorded_by)
      values(k,w.id,o.id,amt,m,ref,u) returning * into pay;
    update public.op_orders set received_minor=received_minor+amt,updated_at=now() where workspace_id=w.id and id=o.id;
    insert into public.op_order_events(workspace_id,order_id,actor_id,action,details)
      values(w.id,o.id,u,'collection_recorded',jsonb_build_object('collection_id',k,'amount_minor',amt,'evidence','owner_confirmed'));
    return to_jsonb(pay);
  end if;
  raise exception using errcode='22023',message='unknown_action';
end $fn$;
revoke all on function orderparthy_private.owner_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.owner_command(text,jsonb) to authenticated;
create function public.orderparthy_owner_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
  select orderparthy_private.owner_command(a,p);
$api$;
revoke all on function public.orderparthy_owner_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_owner_command(text,jsonb) to authenticated;
notify pgrst,'reload schema';
