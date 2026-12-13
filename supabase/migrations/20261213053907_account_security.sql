-- Authorize each RPC and direct RLS read against current Auth state. A signed
-- access token can outlive its session or predate enrollment on another device.
create function orderparthy_private.session_error() returns text
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); s record;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return 'session_required'; end if;
 select aal,factor_id into s from auth.sessions
 where user_id=u and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now());
 if not found then return 'session_required'; end if;
 if not exists(select from auth.users where id=u and email_confirmed_at is not null
    and not is_anonymous and deleted_at is null and (banned_until is null or banned_until<=now()))
 then return 'confirmed_owner_required'; end if;
 if exists(select from auth.mfa_factors where user_id=u and status='verified') and
    (auth.jwt()->>'aal' is distinct from 'aal2' or s.aal::text is distinct from 'aal2'
     or not exists(select from auth.mfa_factors where id=s.factor_id and user_id=u
                   and status='verified' and factor_type='totp'))
 then return 'mfa_required'; end if;
 return null;
end $$;
revoke all on function orderparthy_private.session_error() from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.session_error() to authenticated;

-- Child tables and storage objects already follow this workspace policy.
alter policy owner_read on public.op_workspaces using (
 owner_id=(select auth.uid()) and (select orderparthy_private.session_error()) is null
);

-- Use the time of the actual factor check. Refreshing a JWT must not renew it.
create function orderparthy_private.recent_totp(u uuid, sid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (
  select from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
  join auth.mfa_amr_claims m on m.session_id=s.id
  where s.user_id=u and s.id=sid and s.aal::text='aal2' and (s.not_after is null or s.not_after>now())
  and f.status='verified' and f.factor_type='totp' and m.authentication_method='totp'
  and m.updated_at between now()-interval '5 minutes' and now()
 )
$$;
revoke all on function orderparthy_private.recent_totp(uuid,uuid) from public,anon,authenticated,service_role;

-- The public invokers retain their signatures. Remove direct access to every
-- older definer first so an authenticated caller has no unguarded entry point.
revoke execute on function orderparthy_private.quantity_command(text,jsonb),
 orderparthy_private.catalogue_ai_command(text,jsonb),orderparthy_private.control_command(text,jsonb),
 orderparthy_private.platform_command(text,jsonb),orderparthy_private.engine_identity(boolean) from authenticated;

create function orderparthy_private.secure_command(scope text,a text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare problem text:=orderparthy_private.session_error(); identity_result jsonb;
begin
 if problem is not null then raise exception using errcode='42501',message=problem; end if;
 if scope='owner' then return orderparthy_private.quantity_command(a,p); end if;
 if scope='control' then return orderparthy_private.control_command(a,p); end if;
 if scope='ai' then return orderparthy_private.catalogue_ai_command(a,p); end if;
 if scope='engine' then
  identity_result:=orderparthy_private.engine_identity(a='founder');
  if a='owner' then return identity_result; end if;
 elsif scope='platform' then
  if a is distinct from 'admin_decide' then return orderparthy_private.platform_command(a,p); end if;
  perform orderparthy_private.platform_command('admin_businesses','{}');
 else raise exception using errcode='42501',message='access_denied';
 end if;
 if not orderparthy_private.recent_totp(auth.uid(),(auth.jwt()->>'session_id')::uuid)
 then raise exception using errcode='42501',message='recent_mfa_required'; end if;
 if scope='engine' then return identity_result; end if;
 return orderparthy_private.platform_command(a,p);
end $$;
revoke all on function orderparthy_private.secure_command(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function orderparthy_private.secure_command(text,text,jsonb) to authenticated;
create or replace function public.orderparthy_owner_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.secure_command('owner',a,p);
$$;
create or replace function public.orderparthy_control_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.secure_command('control',a,p);
$$;
create or replace function public.orderparthy_ai_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.secure_command('ai',a,p);
$$;
create or replace function public.orderparthy_platform_command(a text,p jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.secure_command('platform',a,p);
$$;
create or replace function public.orderparthy_engine_identity(founder boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select orderparthy_private.secure_command('engine',case when founder then 'founder' else 'owner' end,'{}');
$$;

-- Operator-only. Identity is checked independently, never inferred from signup.
create table orderparthy_private.founder_history(
 id bigint generated always as identity primary key, user_id uuid not null,
 active boolean not null, changed_at timestamptz not null default now(), changed_by name not null default session_user
);
alter table orderparthy_private.founder_history enable row level security;
revoke all on orderparthy_private.founder_history from public,anon,authenticated,service_role;
create function orderparthy_private.set_founder(target uuid,verified_email text,enabled boolean) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if enabled then
  if not exists(select from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=target and lower(u.email)=lower(trim(verified_email)) and u.email_confirmed_at is not null
     and not u.is_anonymous and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
     and orderparthy_private.recent_totp(u.id,s.id))
  then raise exception using errcode='42501',message='verified_founder_required'; end if;
  insert into orderparthy_private.platform_admins(user_id) values(target)
   on conflict(user_id) do update set active=true;
 elsif enabled is false then
  update orderparthy_private.platform_admins set active=false where user_id=target;
  if not found then raise exception 'unknown_founder'; end if;
 else raise exception 'invalid_request';
 end if;
 insert into orderparthy_private.founder_history(user_id,active) values(target,enabled);
end $$;
revoke all on function orderparthy_private.set_founder(uuid,text,boolean) from public,anon,authenticated,service_role;
