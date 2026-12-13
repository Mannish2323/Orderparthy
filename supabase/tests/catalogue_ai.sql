-- No provider requests or physical Storage I/O. All synthetic rows roll back.
begin;
set local plpgsql.check_asserts=on;
do $test$
declare
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); w uuid; g uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); x jsonb; p jsonb; denied boolean;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at,is_anonymous)
 values(u,'authenticated','authenticated',u::text||'@example.invalid',now(),now(),now(),false),
 (v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now(),false);
 insert into auth.sessions(id,user_id,aal,created_at,updated_at) values (u,u,'aal1',now(),now()),(v,v,'aal1',now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',u,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 execute 'set local role authenticated';
 x:=public.orderparthy_owner_command('setup','{"name":"AI test","owner_name":"Test owner","category":"General"}');
 w:=(x->'workspace'->>'id')::uuid;
 perform public.orderparthy_owner_command('catalogue_save',jsonb_build_object('id',g,'expected_version',0,'draft','{"metadata":{"name":"Test item","category":"General","template":"general","specifications":[],"faqs":[]},"new_variants":[]}'::jsonb));
 perform public.orderparthy_owner_command('media_reserve',jsonb_build_object('id',m,'group_id',g));
 p:=jsonb_build_object('id',k,'group_id',g,'media_id',m,'confirmed',true,'consent_version','product-photo-v1');
 x:=public.orderparthy_ai_command('status','{}');
 assert x->'eligible'='false'::jsonb and x->'remaining'='0'::jsonb,'pilot disabled by default';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p);exception when insufficient_privilege then denied:=true;end;
 assert denied,'nonpilot reserve denied';
 denied:=false;
 begin select count(*) into x from orderparthy_private.catalogue_ai_pilots;exception when insufficient_privilege then denied:=true;end;
 assert denied,'direct pilot reads blocked';
 execute 'reset role';
 insert into orderparthy_private.catalogue_ai_pilots(workspace_id,enabled) values(w,true);
 execute 'set local role authenticated';
 x:=public.orderparthy_ai_command('status','{}');
 assert x->'eligible'='true'::jsonb and x->'remaining'='3'::jsonb,'approved pilot allowance';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p||'{"confirmed":false}'::jsonb);exception when sqlstate '22023' then denied:=true;end;
 assert denied,'explicit consent required';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p||jsonb_build_object('group_id',gen_random_uuid()));exception when sqlstate '22023' then denied:=true;end;
 assert denied,'wrong group blocked';
 x:=public.orderparthy_ai_command('reserve',p);
 assert x->'reserved'='true'::jsonb and x->'remaining'='2'::jsonb,'reservation counted';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p);exception when sqlstate '22023' then denied:=true;end;
 assert denied,'replay blocked';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p||jsonb_build_object('id',gen_random_uuid()));exception when sqlstate '22023' then denied:=true;end;
 assert denied,'cooldown enforced';
 execute 'reset role';
 update orderparthy_private.catalogue_ai_attempts set created_at=clock_timestamp()-interval '2 minutes' where id=k;
 insert into orderparthy_private.catalogue_ai_attempts(id,workspace_id,group_id,media_id,owner_id,consent_version,created_at)
 values(gen_random_uuid(),w,g,m,u,'product-photo-v1',clock_timestamp()-interval '3 minutes'),
 (gen_random_uuid(),w,g,m,u,'product-photo-v1',clock_timestamp()-interval '4 minutes');
 execute 'set local role authenticated';
 x:=public.orderparthy_ai_command('status','{}');
 assert x->'remaining'='0'::jsonb,'daily quota exhausted';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p||jsonb_build_object('id',gen_random_uuid()));exception when sqlstate '22023' then denied:=true;end;
 assert denied,'fourth attempt blocked';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'session_id',v,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',v::text,true);
 x:=public.orderparthy_owner_command('setup','{"name":"Other AI test","owner_name":"Other","category":"General"}');
 execute 'reset role';
 insert into orderparthy_private.catalogue_ai_pilots(workspace_id,enabled) values((x->'workspace'->>'id')::uuid,true);
 execute 'set local role authenticated';
 x:=public.orderparthy_ai_command('status','{}');
 assert x->'remaining'='3'::jsonb,'other workspace quota independent';
 denied:=false;
 begin perform public.orderparthy_ai_command('reserve',p||jsonb_build_object('id',gen_random_uuid()));exception when sqlstate '22023' then denied:=true;end;
 assert denied,'other pilot cannot reserve first workspace photo';
 execute 'reset role';
 assert not has_function_privilege('anon','public.orderparthy_ai_command(text,jsonb)','EXECUTE'),'anonymous execution blocked';
end;
$test$;
select '14 catalogue AI quota and consent assertions passed' as result;
rollback;
