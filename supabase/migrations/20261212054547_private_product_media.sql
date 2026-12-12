-- Private reference images. No public URLs, no overwrite, no storage-object SQL mutations.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('op-product-media','op-product-media',false,2097152,array['image/jpeg']::text[]);

create table public.op_product_media (
 id uuid primary key,
 workspace_id uuid not null,
 group_id uuid not null,
 object_path text generated always as (workspace_id::text||'/'||group_id::text||'/'||id::text||'.jpg') stored,
 caption text not null default '' check(char_length(caption)<=160),
 retired boolean not null default false,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 retired_at timestamptz,
 foreign key(workspace_id,group_id) references public.op_catalogue_groups(workspace_id,id),
 unique(object_path),
 check(retired=(retired_at is not null))
);
create index op_media_group on public.op_product_media(workspace_id,group_id,created_at,id);
create index op_media_creator on public.op_product_media(created_by);
alter table public.op_product_media enable row level security;
revoke all on public.op_product_media from public,anon,authenticated,service_role;
grant select on public.op_product_media to authenticated;
create policy owner_read on public.op_product_media for select to authenticated
using (workspace_id in (select w.id from public.op_workspaces w where w.owner_id=(select auth.uid())));

-- Storage sees exactly the reserved object path. The owner's RLS-scoped media table
-- prevents guessing another workspace's path. No update/upsert/move permission.
create policy op_media_insert on storage.objects for insert to authenticated
with check (bucket_id='op-product-media' and exists (
 select 1 from public.op_product_media m where m.object_path=storage.objects.name and not m.retired
));
create policy op_media_select on storage.objects for select to authenticated
using (bucket_id='op-product-media' and exists (
 select 1 from public.op_product_media m where m.object_path=storage.objects.name
));
create policy op_media_delete on storage.objects for delete to authenticated
using (bucket_id='op-product-media' and exists (
 select 1 from public.op_product_media m where m.object_path=storage.objects.name and m.retired
));

create function orderparthy_private.media_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); w public.op_workspaces%rowtype; m public.op_product_media%rowtype;
 k uuid; g uuid; c text; n integer; items jsonb; exists_object boolean;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
 (select 1 from auth.users au where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous)
 then raise exception using errcode='42501',message='confirmed_owner_required'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>4096
 then raise exception using errcode='22023',message='invalid_request'; end if;
 if a in ('media_reserve','media_retire','media_caption') then
  select * into w from public.op_workspaces where owner_id=u for update;
 else select * into w from public.op_workspaces where owner_id=u; end if;
 if w.id is null then raise exception using errcode='42501',message='workspace_required'; end if;
 if a in ('media_list','media_reserve') then
  g:=(p->>'group_id')::uuid;
  if not exists(select 1 from public.op_catalogue_groups where workspace_id=w.id and id=g)
  then raise exception using errcode='22023',message='catalogue_not_found'; end if;
 end if;
 if a='media_list' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) into items from (
   select m0.id,m0.group_id,m0.caption,m0.created_at,m0.retired,
    exists(select 1 from storage.objects o where o.bucket_id='op-product-media' and o.name=m0.object_path) as object_exists
   from public.op_product_media m0 where m0.workspace_id=w.id and m0.group_id=g
    and (not m0.retired or exists(select 1 from storage.objects o where o.bucket_id='op-product-media' and o.name=m0.object_path))
   order by m0.created_at,m0.id
  )x;
  return jsonb_build_object('rows',items,'group_limit',8,'workspace_limit',80);
 end if;
 k:=(p->>'id')::uuid;
 if k is null then raise exception using errcode='22023',message='invalid_request'; end if;
 select * into m from public.op_product_media where workspace_id=w.id and id=k;
 if a='media_reserve' then
  c:=btrim(coalesce(p->>'caption',''));
  if char_length(c)>160 then raise exception using errcode='22023',message='invalid_request'; end if;
  if m.id is not null then
   if m.group_id<>g or m.retired then raise exception using errcode='22023',message='media_conflict'; end if;
  else
   -- Count abandoned reservations and any retired row whose object still exists.
   select count(*) into n from public.op_product_media m0 where m0.workspace_id=w.id
   and (not m0.retired or exists(select 1 from storage.objects o where o.bucket_id='op-product-media' and o.name=m0.object_path));
   if n>=80 then raise exception using errcode='22023',message='media_workspace_limit'; end if;
   select count(*) into n from public.op_product_media m0 where m0.workspace_id=w.id and m0.group_id=g
   and (not m0.retired or exists(select 1 from storage.objects o where o.bucket_id='op-product-media' and o.name=m0.object_path));
   if n>=8 then raise exception using errcode='22023',message='media_group_limit'; end if;
   insert into public.op_product_media(id,workspace_id,group_id,caption,created_by)
   values(k,w.id,g,c,u) returning * into m;
  end if;
 elsif m.id is null then raise exception using errcode='22023',message='media_not_found';
 elsif a='media_retire' then
  if p->'confirmed' is distinct from 'true'::jsonb then raise exception using errcode='22023',message='confirmation_required'; end if;
  if not m.retired then
   update public.op_product_media set retired=true,retired_at=now() where workspace_id=w.id and id=k returning * into m;
  end if;
 elsif a='media_caption' then
  c:=btrim(coalesce(p->>'caption',''));
  if m.retired or char_length(c)>160 then raise exception using errcode='22023',message='media_conflict'; end if;
  update public.op_product_media set caption=c where workspace_id=w.id and id=k returning * into m;
 elsif a<>'media_slot' then raise exception using errcode='22023',message='unknown_action';
 end if;
 select exists(select 1 from storage.objects o where o.bucket_id='op-product-media' and o.name=m.object_path) into exists_object;
 return jsonb_build_object('id',m.id,'group_id',m.group_id,'object_path',m.object_path,'caption',m.caption,'retired',m.retired,'object_exists',exists_object);
end;
$fn$;
revoke all on function orderparthy_private.media_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.media_command(text,jsonb) to authenticated;
create or replace function public.orderparthy_owner_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
 select case
 when a in ('media_list','media_reserve','media_retire','media_caption','media_slot') then orderparthy_private.media_command(a,p)
 when a in ('catalogue_list','catalogue_detail','catalogue_save','catalogue_publish','catalogue_discard','catalogue_revision','stock_history') then orderparthy_private.catalogue_command(a,p)
 else orderparthy_private.owner_command(a,p) end;
$api$;
revoke all on function public.orderparthy_owner_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_owner_command(text,jsonb) to authenticated;
notify pgrst,'reload schema';
