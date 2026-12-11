-- A constant read-only probe for Vercel -> Supabase Data API -> Postgres.
-- No merchant tables, user records, credentials or privileged execution.
create or replace function public.orderparthy_health()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select '{"status":"ok","service":"orderparthy-db"}'::jsonb;
$function$;

revoke all on function public.orderparthy_health()
  from public, anon, authenticated, service_role;
grant execute on function public.orderparthy_health()
  to anon, authenticated;

comment on function public.orderparthy_health() is
  'Read-only infrastructure health probe returning a constant; no business data access.';

notify pgrst, 'reload schema';
