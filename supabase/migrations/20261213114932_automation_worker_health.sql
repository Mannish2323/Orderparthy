-- Schedule unpaid inventory holds even before a merchant opens Automation.
create index op_order_due_holds on public.op_orders(reservation_expires_at,workspace_id)
 where status='accepted' and received_minor=0 and inventory_state='reserved' and reservation_expires_at is not null;

create or replace function op_engine.due_workspaces() returns setof uuid
language sql security definer set search_path='' as $$
 select workspace_id from (
  select c.workspace_id,c.last_tick from op_engine.controls c
   where c.last_tick is null or c.last_tick<statement_timestamp()-interval '40 seconds'
  union all
  select distinct o.workspace_id,c.last_tick from public.op_orders o
   left join op_engine.controls c on c.workspace_id=o.workspace_id
   where o.status='accepted' and o.received_minor=0 and o.inventory_state='reserved'
    and o.reservation_expires_at<=statement_timestamp()
    and (c.workspace_id is null or c.last_tick>=statement_timestamp()-interval '40 seconds')
 ) as due order by last_tick nulls first,workspace_id limit 100
$$;

create table op_engine.scheduler_status (
 singleton boolean primary key default true check(singleton),
 last_completed_at timestamptz not null,
 last_success_at timestamptz,
 workspace_errors integer not null check(workspace_errors>=0)
);
alter table op_engine.scheduler_status enable row level security;
revoke all on op_engine.scheduler_status from public,anon,authenticated,service_role,op_engine_worker;

create function op_engine.record_sweep(errors integer) returns void
language sql security definer set search_path='' as $$
 insert into op_engine.scheduler_status as status(last_completed_at,last_success_at,workspace_errors)
 values(statement_timestamp(),case when errors=0 then statement_timestamp() end,errors)
 on conflict(singleton) do update set
  last_completed_at=greatest(status.last_completed_at,excluded.last_completed_at),
  last_success_at=greatest(status.last_success_at,excluded.last_success_at),
  workspace_errors=case when status.last_completed_at<=excluded.last_completed_at
   then excluded.workspace_errors else status.workspace_errors end
$$;

create index op_queue_operational_state on op_engine.jobs(state,due_at)
 where state in ('queued','approved','sending','failed','uncertain');

-- Expose totals to the scheduler only. No job or merchant identifiers leave the database.
create function op_engine.scheduler_health() returns table (
 last_completed_at timestamptz,last_success_at timestamptz,heartbeat_age_seconds integer,
 workspace_errors integer,oldest_due_seconds integer,oldest_expired_hold_seconds integer,
 failed_jobs integer,uncertain_jobs integer
) language sql stable security definer set search_path='' as $$
 with queue as (
  select min(j.due_at) filter(where j.due_at<=statement_timestamp() and
   (j.state='sending' or (j.state in ('queued','approved') and not (c.stopped or g.stopped)))) as oldest_due,
   count(*) filter(where j.state='failed')::int as failed,
   count(*) filter(where j.state='uncertain')::int as uncertain
  from op_engine.jobs j
  join op_engine.controls c on c.workspace_id=j.workspace_id
  join op_engine.gates g on g.workspace_id=j.workspace_id
  where j.state in ('queued','approved','sending','failed','uncertain')
 ), holds as (
  select min(reservation_expires_at) as oldest_expired from public.op_orders
  where status='accepted' and received_minor=0 and inventory_state='reserved'
   and reservation_expires_at<=statement_timestamp()
 )
 select s.last_completed_at,s.last_success_at,
  extract(epoch from statement_timestamp()-s.last_completed_at)::int,
  coalesce(s.workspace_errors,0),extract(epoch from statement_timestamp()-q.oldest_due)::int,
  extract(epoch from statement_timestamp()-h.oldest_expired)::int,q.failed,q.uncertain
 from queue q cross join holds h left join op_engine.scheduler_status s on s.singleton
$$;

revoke all on function op_engine.record_sweep(integer),op_engine.scheduler_health()
 from public,anon,authenticated,service_role;
grant execute on function op_engine.record_sweep(integer),op_engine.scheduler_health() to op_engine_worker;
