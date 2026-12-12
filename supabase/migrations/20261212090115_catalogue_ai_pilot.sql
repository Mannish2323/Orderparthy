-- Pilot-only, durable AI attempt limits. Never grants a merchant AI provider credentials.
create table orderparthy_private.catalogue_ai_pilots (
 workspace_id uuid primary key references public.op_workspaces(id),
 enabled boolean not null default false,
 created_at timestamptz not null default now()
);
create table orderparthy_private.catalogue_ai_attempts (
 id uuid primary key,
 workspace_id uuid not null references public.op_workspaces(id),
 group_id uuid not null,
 media_id uuid not null references public.op_product_media(id),
 owner_id uuid not null references auth.users(id),
 consent_version text not null check(consent_version='product-photo-v1'),
 created_at timestamptz not null default now(),
 foreign key(workspace_id,group_id) references public.op_catalogue_groups(workspace_id,id)
);
create index op_ai_attempts_workspace_time on orderparthy_private.catalogue_ai_attempts(workspace_id,created_at desc);
create index op_ai_attempts_time on orderparthy_private.catalogue_ai_attempts(created_at desc);
create index op_ai_attempts_group on orderparthy_private.catalogue_ai_attempts(workspace_id,group_id);
create index op_ai_attempts_media on orderparthy_private.catalogue_ai_attempts(media_id);
create index op_ai_attempts_owner on orderparthy_private.catalogue_ai_attempts(owner_id);
alter table orderparthy_private.catalogue_ai_pilots enable row level security;
alter table orderparthy_private.catalogue_ai_attempts enable row level security;
revoke all on orderparthy_private.catalogue_ai_pilots,orderparthy_private.catalogue_ai_attempts from public,anon,authenticated,service_role;

create function orderparthy_private.catalogue_ai_command(a text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); w uuid; g uuid; m uuid; k uuid; eligible boolean; n integer; t timestamptz:=clock_timestamp();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists
  (select 1 from auth.users au where au.id=u and au.email_confirmed_at is not null and not au.is_anonymous)
 then raise exception using errcode='42501',message='confirmed_owner_required'; end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>2048
 then raise exception using errcode='22023',message='invalid_request'; end if;
 select id into w from public.op_workspaces where owner_id=u;
 if w is null then raise exception using errcode='42501',message='workspace_required'; end if;
 select exists(select 1 from orderparthy_private.catalogue_ai_pilots where workspace_id=w and enabled) into eligible;
 if a='status' then
  select count(*) into n from orderparthy_private.catalogue_ai_attempts where workspace_id=w and created_at>t-interval '24 hours';
  return jsonb_build_object('eligible',eligible,'remaining',case when eligible then greatest(0,3-n) else 0 end,'window_hours',24);
 end if;
 if a<>'reserve' then raise exception using errcode='22023',message='unknown_action'; end if;
 if not eligible then raise exception using errcode='42501',message='ai_not_enabled'; end if;
 if p->'confirmed' is distinct from 'true'::jsonb or p->>'consent_version' is distinct from 'product-photo-v1'
 then raise exception using errcode='22023',message='ai_consent_required'; end if;
 g:=(p->>'group_id')::uuid; m:=(p->>'media_id')::uuid; k:=(p->>'id')::uuid;
 if g is null or m is null or k is null then raise exception using errcode='22023',message='invalid_request'; end if;
 -- Serialize quota checks globally, and recheck pilot membership after the lock.
 perform pg_advisory_xact_lock(87082519);
 t:=clock_timestamp();
 if not exists(select 1 from orderparthy_private.catalogue_ai_pilots where workspace_id=w and enabled)
 then raise exception using errcode='42501',message='ai_not_enabled'; end if;
 if not exists(select 1 from public.op_product_media where id=m and workspace_id=w and group_id=g and not retired)
 then raise exception using errcode='22023',message='media_not_found'; end if;
 if exists(select 1 from orderparthy_private.catalogue_ai_attempts where id=k)
 then raise exception using errcode='22023',message='ai_request_used'; end if;
 if exists(select 1 from orderparthy_private.catalogue_ai_attempts where workspace_id=w and created_at>t-interval '60 seconds')
 then raise exception using errcode='22023',message='ai_cooldown'; end if;
 select count(*) into n from orderparthy_private.catalogue_ai_attempts where workspace_id=w and created_at>t-interval '24 hours';
 if n>=3 then raise exception using errcode='22023',message='ai_quota'; end if;
 if (select count(*) from orderparthy_private.catalogue_ai_attempts where created_at>t-interval '24 hours')>=20
 then raise exception using errcode='22023',message='ai_quota'; end if;
 insert into orderparthy_private.catalogue_ai_attempts(id,workspace_id,group_id,media_id,owner_id,consent_version,created_at)
 values(k,w,g,m,u,'product-photo-v1',t);
 return jsonb_build_object('reserved',true,'id',k,'remaining',2-n);
end;
$fn$;
revoke all on function orderparthy_private.catalogue_ai_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.catalogue_ai_command(text,jsonb) to authenticated;
create function public.orderparthy_ai_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $api$
 select orderparthy_private.catalogue_ai_command(a,p);
$api$;
revoke all on function public.orderparthy_ai_command(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.orderparthy_ai_command(text,jsonb) to authenticated;
notify pgrst,'reload schema';
