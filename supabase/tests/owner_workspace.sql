-- Execute as the database administrator on a dedicated development database,
-- or with explicit approval on an empty setup database. All fixtures are rolled back.
begin;
set local plpgsql.check_asserts=on;
do $test$
declare
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); o2 uuid:=gen_random_uuid(); pay uuid:=gen_random_uuid(); o3 uuid:=gen_random_uuid();
 x jsonb; req jsonb; req2 jsonb; fail boolean; n int;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at,is_anonymous)
 values (u,'authenticated','authenticated',u::text||'@example.invalid',now(),now(),now(),false),
 (v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now(),false);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 execute 'set local role authenticated';
 x:=public.orderparthy_owner_command('setup','{"name":"Transaction test","owner_name":"Test Owner","category":"Retail"}');
 assert x->'workspace'->>'name'='Transaction test','setup failed';
 x:=public.orderparthy_owner_command('customer_save',jsonb_build_object('id',c,'name','Test Buyer','phone','0000000000'));
 assert (x->>'version')::int=1,'customer version';
 x:=public.orderparthy_owner_command('product_save',jsonb_build_object('id',p,'sku','TEST-1','name','Test product','unit_price_minor',12550,'available_stock',3));
 assert (x->>'available_stock')::int=3,'product stock';
 req:=jsonb_build_object('id',o,'customer_id',c,'customer_version',1,'confirmed',true,'source','walk_in','fulfilment','pickup','payment_preference','cash','delivery_fee_minor',0,'items',jsonb_build_array(jsonb_build_object('product_id',p,'version',1,'unit_price_minor',12550,'quantity',2)));
 x:=public.orderparthy_owner_command('order_create',req);
 assert (x->>'total_minor')::bigint=25100,'exact total';
 assert (x->>'order_number')::int=1,'order sequence';
 x:=public.orderparthy_owner_command('order_create',req);
 assert (x->>'order_number')::int=1,'duplicate order';
 select available_stock into n from public.op_products where id=p;
 assert n=1,'stock deducted once';
 req2:=req||jsonb_build_object('id',o2,'items',jsonb_build_array(jsonb_build_object('product_id',p,'version',2,'unit_price_minor',12550,'quantity',2)));
 fail:=false;
 begin perform public.orderparthy_owner_command('order_create',req2); exception when sqlstate '22023' then fail:=true; end;
 assert fail,'oversell blocked';
 x:=public.orderparthy_owner_command('collection_add',jsonb_build_object('id',pay,'order_id',o,'amount_minor',10000,'method','cash','confirmed',true));
 x:=public.orderparthy_owner_command('collection_add',jsonb_build_object('id',pay,'order_id',o,'amount_minor',10000,'method','cash','confirmed',true));
 x:=public.orderparthy_owner_command('order_detail',jsonb_build_object('order_id',o));
 assert (x->'order'->>'received_minor')::bigint=10000 and jsonb_array_length(x->'collections')=1,'duplicate collection';
 fail:=false;
 begin perform public.orderparthy_owner_command('collection_add',jsonb_build_object('id',gen_random_uuid(),'order_id',o,'amount_minor',20000,'method','cash','confirmed',true)); exception when sqlstate '22023' then fail:=true; end;
 assert fail,'overpayment blocked';
 fail:=false;
 begin perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',o,'status','cancelled','expected_status','accepted','reason','test')); exception when sqlstate '22023' then fail:=true; end;
 assert fail,'paid cancellation blocked';
 req2:=req2||jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',p,'version',2,'unit_price_minor',12550,'quantity',1)));
 x:=public.orderparthy_owner_command('order_create',req2);
 assert (x->>'order_number')::int=2,'second order';
 x:=public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',o2,'status','cancelled','expected_status','accepted','reason','test cancelled'));
 select available_stock into n from public.op_products where id=p;
 assert n=1,'unpaid stock restored';
 x:=public.orderparthy_owner_command('overview','{}');
 assert (x->>'orders')::int=1 and (x->>'cancelled')::int=1 and (x->>'outstanding_minor')::bigint=15100,'overview reconciles';
 req2:=req2||jsonb_build_object('id',o3,'items',jsonb_build_array(jsonb_build_object('product_id',p,'version',4,'unit_price_minor',12550,'quantity',1)));
 x:=public.orderparthy_owner_command('order_create',req2);
 x:=public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',o3,'status','preparing','expected_status','accepted'));
 fail:=false;
 begin perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',o3,'status','cancelled','expected_status','preparing','reason','test')); exception when sqlstate '22023' then fail:=true; end;
 assert fail,'preparing cancellation blocked';
 select available_stock into n from public.op_products where id=p;
 assert n=0,'failed cancellation does not restore stock';
 fail:=false;
 begin update public.op_orders set received_minor=0 where id=o; exception when insufficient_privilege then fail:=true; end;
 assert fail,'direct money updates blocked';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',v::text,true);
 x:=public.orderparthy_owner_command('setup','{"name":"Other test workspace","owner_name":"Other owner","category":"Other"}');
 select count(*) into n from public.op_orders;
 assert n=0,'cross tenant RLS';
 fail:=false;
 begin perform public.orderparthy_owner_command('order_detail',jsonb_build_object('order_id',o)); exception when sqlstate '22023' then fail:=true; end;
 assert fail,'cross tenant RPC blocked';
 execute 'reset role';
end $test$;
select '19 database assertions passed' as result;
rollback;