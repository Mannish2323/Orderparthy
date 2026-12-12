-- Do not restore sellable stock automatically after preparation begins.
create function orderparthy_private.guard_unstarted_cancellation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.status='cancelled' and old.status<>'accepted' and old.status<>new.status then
    raise exception using errcode='22023', message='cancellation_requires_review';
  end if;
  return new;
end $$;
revoke all on function orderparthy_private.guard_unstarted_cancellation() from public,anon,authenticated,service_role;
create trigger op_unstarted_cancellation before update of status on public.op_orders
for each row execute function orderparthy_private.guard_unstarted_cancellation();
alter policy owner_read on public.op_workspaces using (
  owner_id=(select auth.uid()) and not coalesce((select (auth.jwt()->>'is_anonymous')::boolean),false)
);
