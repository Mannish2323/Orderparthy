-- Run only on an isolated development database. All identities/orders are synthetic.
-- The harness also seeds pre-migration legacy records and races separate sessions.
begin;
set local plpgsql.check_asserts=on;

create function pg_temp.expect_quantity_error(a text,p jsonb,expected text)
returns void language plpgsql as $$
declare actual text;
begin
 begin perform public.orderparthy_owner_command(a,p);
 exception when others then actual:=sqlerrm; end;
 assert actual is not distinct from expected,
  format('Expected %s from %s; received %s',expected,a,coalesce(actual,'success'));
end $$;

create function pg_temp.quantity_order(p uuid,c uuid,n integer,channel text default 'manual',oid uuid default gen_random_uuid())
returns jsonb language sql as $$
 select jsonb_build_object('id',oid,'customer_id',c,'customer_version',cu.version,'confirmed',true,
  'source','walk_in','fulfilment','pickup','payment_preference','cash','delivery_fee_minor',0,'allocation_channel',channel,
  'items',jsonb_build_array(jsonb_build_object('product_id',pr.id,'version',pr.version,'unit_price_minor',pr.unit_price_minor,'quantity',n)))
 from public.op_products pr cross join public.op_customers cu where pr.id=p and cu.id=c;
$$;

create function pg_temp.quantity_balance(id uuid,physical bigint,held bigint,paid bigint,free bigint,auto_held bigint,auto_used bigint,sold bigint)
returns void language plpgsql as $$
declare p public.op_products%rowtype;
begin
 select * into p from public.op_products where op_products.id=quantity_balance.id;
 assert p.id is not null,'product must be visible to owner';
 assert row(p.on_hand_qty,p.reserved_qty,p.committed_qty,p.available_stock::bigint,p.automation_reserved_qty,p.automation_used_qty,p.units_sold)
  is not distinct from row(physical,held,paid,free,auto_held,auto_used,sold),
  format('Incorrect balance: actual=%s, expected=%s',row(p.on_hand_qty,p.reserved_qty,p.committed_qty,p.available_stock,p.automation_reserved_qty,p.automation_used_qty,p.units_sold),row(physical,held,paid,free,auto_held,auto_used,sold));
 assert p.on_hand_qty-p.reserved_qty-p.committed_qty=p.available_stock,'physical/allocated/free identity';
end $$;

do $test$
declare
 u uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid(); product uuid:=gen_random_uuid();
 single uuid:=gen_random_uuid(); stepped uuid:=gen_random_uuid(); large uuid:=gen_random_uuid();
 auto_order uuid; manual_order uuid; expiring_order uuid; delivery_order uuid; last_order uuid;
 payment uuid:=gen_random_uuid(); adjustment uuid:=gen_random_uuid();
 x jsonb; req jsonb; auto_req jsonb; payment_req jsonb; adjust_req jsonb; edit jsonb;
 pr public.op_products%rowtype; n integer; failed boolean;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at,is_anonymous)
 values(u,'authenticated','authenticated',u::text||'@example.invalid',now(),now(),now(),false),
  (other,'authenticated','authenticated',other::text||'@example.invalid',now(),now(),now(),false);
 insert into auth.sessions(id,user_id,aal,created_at,updated_at) values (u,u,'aal1',now(),now()),(other,other,'aal1',now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',u,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 execute 'set local role authenticated';
 perform public.orderparthy_owner_command('setup','{"name":"Quantity regression","owner_name":"Test owner","category":"Retail"}');
 perform public.orderparthy_owner_command('customer_save',jsonb_build_object('id',customer,'name','Synthetic buyer','phone','0000000000'));
 x:=public.orderparthy_owner_command('product_save',jsonb_build_object('id',product,'sku','Q-PACK','name','Synthetic packs',
  'unit_price_minor',10000,'on_hand_qty',12,'selling_unit','pack','min_order_qty',2,'max_order_qty',6,'quantity_step',2,
  'low_stock_threshold',2,'automation_limit',6));
 assert (x->>'automation_available_qty')::int=6 and (x->>'low_stock')::boolean=false,'initial automation allowance';
 perform pg_temp.quantity_balance(product,12,0,0,12,0,0,0);

 -- Limits are enforced in the database, including type and exact step.
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(product,customer,1),'quantity_out_of_range');
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(product,customer,3),'quantity_out_of_range');
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(product,customer,8),'quantity_out_of_range');
 req:=pg_temp.quantity_order(product,customer,2);
 perform pg_temp.expect_quantity_error('order_create',jsonb_set(req,'{items,0,quantity}','2.5'),'quantity_out_of_range');
 perform pg_temp.expect_quantity_error('order_create',jsonb_set(req,'{items,0,quantity}','"2"'),'quantity_out_of_range');
 perform pg_temp.expect_quantity_error('order_create',req||'{"payment_preference":"cod"}','full_payment_required');
 perform pg_temp.expect_quantity_error('order_create',req||'{"payment_preference":null}','full_payment_required');

 auto_req:=pg_temp.quantity_order(product,customer,4,'automation'); auto_order:=(auto_req->>'id')::uuid;
 x:=public.orderparthy_owner_command('order_create',auto_req);
 assert x->>'inventory_state'='reserved' and (x->>'reservation_expires_at')::timestamptz between clock_timestamp()+interval '14 minutes' and clock_timestamp()+interval '16 minutes','timed checkout hold';
 perform pg_temp.quantity_balance(product,12,4,0,8,4,0,0);
 perform public.orderparthy_owner_command('order_create',auto_req);
 perform pg_temp.quantity_balance(product,12,4,0,8,4,0,0);
 select count(*) into n from public.op_orders where id=auto_order; assert n=1,'order retry exactly once';
 perform pg_temp.expect_quantity_error('order_create',auto_req||'{"notes":"different payload"}','request_conflict');
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(product,customer,4,'automation'),'automation_limit_reached');
 req:=pg_temp.quantity_order(product,customer,4,'manual'); manual_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 perform pg_temp.quantity_balance(product,12,8,0,4,4,0,0);

 -- A collection is an owner's confirmed full remaining balance, never gateway evidence.
 payment_req:=jsonb_build_object('id',payment,'order_id',auto_order,'amount_minor',40000,'method','cash','confirmed',true);
 perform pg_temp.expect_quantity_error('collection_add',payment_req||'{"amount_minor":10000}','full_payment_required');
 perform pg_temp.expect_quantity_error('collection_add',payment_req||'{"amount_minor":40001}','full_payment_required');
 perform pg_temp.expect_quantity_error('collection_add',payment_req||'{"amount_minor":40000.4}','full_payment_required');
 perform pg_temp.expect_quantity_error('collection_add',payment_req||'{"amount_minor":"40000"}','full_payment_required');
 perform pg_temp.expect_quantity_error('collection_add',payment_req||'{"confirmed":false}','confirmation_required');
 perform pg_temp.expect_quantity_error('order_status',jsonb_build_object('order_id',auto_order,'status','preparing','expected_status','accepted'),'full_payment_required');
 x:=public.orderparthy_owner_command('collection_add',payment_req);
 assert x->>'evidence'='owner_confirmed','collection evidence remains manual';
 perform pg_temp.quantity_balance(product,12,4,4,4,0,4,4);
 perform public.orderparthy_owner_command('collection_add',payment_req);
 perform pg_temp.quantity_balance(product,12,4,4,4,0,4,4);
 perform pg_temp.expect_quantity_error('collection_add',payment_req||jsonb_build_object('id',gen_random_uuid()),'full_payment_required');
 perform pg_temp.expect_quantity_error('collection_add',payment_req||'{"reference":"different"}','request_conflict');
 x:=public.orderparthy_owner_command('order_detail',jsonb_build_object('order_id',auto_order));
 assert x->'order'->>'inventory_state'='committed' and x->'order'->'reservation_expires_at'='null'::jsonb,'paid allocation does not expire';
 assert x->'items'->0->>'selling_unit'='pack','accepted unit snapshot';

 select * into pr from public.op_products where id=product;
 edit:=to_jsonb(pr)-'available_stock';
 perform pg_temp.expect_quantity_error('product_save',edit||'{"automation_limit":3}','automation_limit_below_usage');
 perform pg_temp.expect_quantity_error('product_save',edit||'{"on_hand_qty":7,"stock_reason":"Synthetic count correction"}','stock_below_allocated');
 perform pg_temp.expect_quantity_error('product_save',edit||'{"on_hand_qty":13}','stock_reason_required');
 perform pg_temp.expect_quantity_error('product_save',edit||'{"on_hand_qty":12.5}','invalid_quantity_settings');
 perform pg_temp.expect_quantity_error('product_save',edit||'{"quantity_step":0}','invalid_quantity_settings');
 perform pg_temp.expect_quantity_error('product_save',edit||'{"selling_unit":"box"}','selling_unit_locked');
 perform pg_temp.expect_quantity_error('product_save',edit||jsonb_build_object('version',pr.version-1),'stale_record');
 x:=public.orderparthy_owner_command('product_save',edit||'{"min_order_qty":3,"max_order_qty":9,"quantity_step":3}');
 assert (select quantity from public.op_order_items where order_id=auto_order)=4,'new settings preserve accepted quantities';
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(product,customer,4),'quantity_out_of_range');
 x:=public.orderparthy_owner_command('product_save',(x-'available_stock')||'{"min_order_qty":2,"max_order_qty":6,"quantity_step":2}');

 -- Unpaid cancellation restores only the reservation. Paid orders need separate review.
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',manual_order,'status','cancelled','expected_status','accepted','reason','Synthetic cancellation'));
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',manual_order,'status','cancelled','expected_status','accepted','reason','Synthetic cancellation'));
 perform pg_temp.quantity_balance(product,12,0,4,8,0,4,4);
 perform pg_temp.expect_quantity_error('order_status',jsonb_build_object('order_id',auto_order,'status','cancelled','expected_status','accepted','reason','Refund requested'),'cancellation_requires_review');
 req:=pg_temp.quantity_order(product,customer,2,'automation'); last_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 perform pg_temp.quantity_balance(product,12,2,4,6,2,4,4);
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(product,customer,2,'automation'),'automation_limit_reached');
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',last_order,'status','cancelled','expected_status','accepted','reason','Synthetic cancellation'));
 perform pg_temp.quantity_balance(product,12,0,4,8,0,4,4);

 -- Pickup and dispatch remove physical+committed units together; no second available deduction.
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',auto_order,'status','preparing','expected_status','accepted'));
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',auto_order,'status','ready','expected_status','preparing'));
 x:=public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',auto_order,'status','completed','expected_status','ready'));
 assert x->>'inventory_state'='fulfilled','pickup fulfilled allocation';
 perform pg_temp.quantity_balance(product,8,0,0,8,0,4,4);
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',auto_order,'status','completed','expected_status','ready'));
 perform pg_temp.quantity_balance(product,8,0,0,8,0,4,4);
 req:=pg_temp.quantity_order(product,customer,2)||'{"fulfilment":"local_delivery","delivery_address":"Synthetic test address"}';
 delivery_order:=(req->>'id')::uuid; perform public.orderparthy_owner_command('order_create',req);
 perform public.orderparthy_owner_command('collection_add',jsonb_build_object('id',gen_random_uuid(),'order_id',delivery_order,'amount_minor',20000,'method','cash','confirmed',true));
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',delivery_order,'status','preparing','expected_status','accepted'));
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',delivery_order,'status','ready','expected_status','preparing'));
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',delivery_order,'status','dispatched','expected_status','ready'));
 perform pg_temp.quantity_balance(product,6,0,0,6,0,4,6);
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',delivery_order,'status','completed','expected_status','dispatched'));
 perform pg_temp.quantity_balance(product,6,0,0,6,0,4,6);

 -- Late payment cannot revive an expired hold; reads and explicit expiry reclaim it once.
 req:=pg_temp.quantity_order(product,customer,2,'automation'); expiring_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 execute 'reset role';
 update public.op_orders set reservation_expires_at=clock_timestamp()-interval '1 minute' where id=expiring_order;
 execute 'set local role authenticated';
 perform pg_temp.expect_quantity_error('collection_add',jsonb_build_object('id',gen_random_uuid(),'order_id',expiring_order,'amount_minor',20000,'method','cash','confirmed',true),'reservation_expired');
 perform public.orderparthy_owner_command('products','{}');
 perform pg_temp.quantity_balance(product,6,0,0,6,0,4,6);
 x:=public.orderparthy_owner_command('order_detail',jsonb_build_object('order_id',expiring_order));
 assert x->'order'->>'status'='cancelled' and x->'order'->>'inventory_state'='released','expired order retained with released allocation';
 x:=public.orderparthy_owner_command('order_create',req);
 assert x->>'status'='cancelled','expired checkout retry does not create a new hold';
 req:=pg_temp.quantity_order(product,customer,2,'automation'); expiring_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 execute 'reset role';
 update public.op_orders set reservation_expires_at=clock_timestamp()-interval '1 minute' where id=expiring_order;
 execute 'set local role authenticated';
 x:=public.orderparthy_owner_command('inventory_expire','{}'); assert (x->>'expired_orders')::int=1,'explicit expiration count';
 x:=public.orderparthy_owner_command('inventory_expire','{}'); assert (x->>'expired_orders')::int=0,'expiry exactly once';
 perform pg_temp.quantity_balance(product,6,0,0,6,0,4,6);

 -- Signed adjustments require reason/version and stable request identity.
 select * into pr from public.op_products where id=product;
 adjust_req:=jsonb_build_object('id',adjustment,'product_id',product,'version',pr.version,'delta',4,'reason','Synthetic delivery received');
 perform pg_temp.expect_quantity_error('inventory_adjust',adjust_req||'{"delta":1.5}','invalid_stock_adjustment');
 perform pg_temp.expect_quantity_error('inventory_adjust',adjust_req||'{"delta":0}','invalid_stock_adjustment');
 perform pg_temp.expect_quantity_error('inventory_adjust',adjust_req||'{"reason":""}','invalid_stock_adjustment');
 x:=public.orderparthy_owner_command('inventory_adjust',adjust_req);
 perform public.orderparthy_owner_command('inventory_adjust',adjust_req);
 perform pg_temp.quantity_balance(product,10,0,0,10,0,4,6);
 perform pg_temp.expect_quantity_error('inventory_adjust',adjust_req||'{"reason":"different"}','stock_adjustment_conflict');
 perform pg_temp.expect_quantity_error('inventory_adjust',adjust_req||jsonb_build_object('id',gen_random_uuid()),'stale_record');
 select count(*) into n from public.op_quantity_events where request_id=adjustment; assert n=1,'adjustment event exactly once';
 req:=pg_temp.quantity_order(product,customer,2); manual_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 select * into pr from public.op_products where id=product;
 perform pg_temp.expect_quantity_error('inventory_adjust',jsonb_build_object('id',gen_random_uuid(),'product_id',product,'version',pr.version,'delta',-9,'reason','Synthetic correction'),'stock_below_allocated');
 perform pg_temp.quantity_balance(product,10,2,0,8,0,4,6);
 x:=public.orderparthy_owner_command('inventory_adjust',jsonb_build_object('id',gen_random_uuid(),'product_id',product,'version',pr.version,'delta',-7,'reason','Synthetic physical count correction'));
 perform pg_temp.quantity_balance(product,3,2,0,1,0,4,6);
 assert (x->>'low_stock')::boolean,'low-stock threshold is sellable stock';
 x:=public.orderparthy_owner_command('quantity_history',jsonb_build_object('product_id',product));
 assert x->'rows'->0->>'kind'='adjustment' and x->'rows'->0->>'reason'='Synthetic physical count correction','quantity audit explains adjustment';
 assert not (x->'rows'->0 ? 'request_data') and not (x->'rows'->0 ? 'result_data'),'history omits internal retry payload';
 assert (x->'rows'->0->>'before_on_hand_qty')::int=10 and (x->'rows'->0->>'after_on_hand_qty')::int=3,'physical count history';
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',manual_order,'status','cancelled','expected_status','accepted','reason','Synthetic cancellation'));
 perform pg_temp.quantity_balance(product,3,0,0,3,0,4,6);

 -- Quantity step is anchored at minimum, and zero automation allowance permits manual sale.
 perform public.orderparthy_owner_command('product_save',jsonb_build_object('id',stepped,'sku','Q-STEP','name','Stepped quantity','unit_price_minor',100,'on_hand_qty',10,'min_order_qty',2,'max_order_qty',8,'quantity_step',3));
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(stepped,customer,3),'quantity_out_of_range');
 req:=pg_temp.quantity_order(stepped,customer,5); last_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 perform pg_temp.quantity_balance(stepped,10,5,0,5,0,0,0);
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',last_order,'status','cancelled','expected_status','accepted','reason','Synthetic cancellation'));
 perform public.orderparthy_owner_command('product_save',jsonb_build_object('id',single,'sku','Q-LAST','name','Last unit','unit_price_minor',100,'on_hand_qty',1,'selling_unit','box','automation_limit',0));
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(single,customer,1,'automation'),'automation_limit_reached');
 req:=pg_temp.quantity_order(single,customer,1); last_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 perform pg_temp.expect_quantity_error('order_create',pg_temp.quantity_order(single,customer,1),'insufficient_stock');
 perform pg_temp.quantity_balance(single,1,1,0,0,0,0,0);
 req:=pg_temp.quantity_order(product,customer,2);
 req:=jsonb_set(req,'{items}',(req->'items')||(pg_temp.quantity_order(single,customer,1)->'items'));
 perform pg_temp.expect_quantity_error('order_create',req,'insufficient_stock');
 perform pg_temp.quantity_balance(product,3,0,0,3,0,4,6);
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',last_order,'status','cancelled','expected_status','accepted','reason','Synthetic cancellation'));

 -- Even zero balance keeps the historical unit (including legacy unpaid fulfilled work).
 select * into pr from public.op_products where id=single;
 x:=public.orderparthy_owner_command('inventory_adjust',jsonb_build_object('id',gen_random_uuid(),'product_id',single,'version',pr.version,'delta',-1,'reason','Synthetic zero balance'));
 perform pg_temp.quantity_balance(single,0,0,0,0,0,0,0);
 perform pg_temp.expect_quantity_error('product_save',(x-'available_stock')||'{"selling_unit":"case"}','selling_unit_locked');

 -- Reconstructed legacy physical stock may exceed the former free-stock ceiling.
 -- New writes retain the 1M cap; legacy balances can stay unchanged or decrease.
 perform pg_temp.expect_quantity_error('product_save',jsonb_build_object('id',gen_random_uuid(),'sku','TOO-LARGE','name','Over new-stock limit','unit_price_minor',100,'on_hand_qty',1000001),'invalid_quantity_settings');
 perform public.orderparthy_owner_command('product_save',jsonb_build_object('id',large,'sku','Q-LEGACY-LARGE','name','Large preserved legacy balance','unit_price_minor',100,'on_hand_qty',1000000));
 req:=pg_temp.quantity_order(large,customer,1); last_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 execute 'reset role';
 update public.op_products set on_hand_qty=1000001,available_stock=1000000 where id=large;
 execute 'set local role authenticated';
 select * into pr from public.op_products where id=large;
 x:=public.orderparthy_owner_command('product_save',to_jsonb(pr));
 assert (x->>'on_hand_qty')::bigint=1000001,'unchanged large legacy balance is editable';
 perform pg_temp.expect_quantity_error('product_save',(x-'available_stock')||'{"on_hand_qty":1000002,"stock_reason":"Synthetic attempt to grow above limit"}','invalid_quantity_settings');
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',last_order,'status','cancelled','expected_status','accepted','reason','Synthetic legacy cancellation'));
 perform pg_temp.quantity_balance(large,1000001,0,0,1000001,0,0,0);
 x:=public.orderparthy_owner_command('stock_history',jsonb_build_object('product_id',large));
 assert (x->'rows'->0->>'after_stock')::bigint=1000001,'legacy release fits compatible stock history';
 select * into pr from public.op_products where id=large;
 x:=public.orderparthy_owner_command('product_save',(to_jsonb(pr)-'available_stock')||'{"on_hand_qty":1000000,"stock_reason":"Synthetic legacy correction"}');
 assert (x->>'on_hand_qty')::bigint=1000000,'large legacy balance may decrease';
 req:=pg_temp.quantity_order(large,customer,1); last_order:=(req->>'id')::uuid;
 perform public.orderparthy_owner_command('order_create',req);
 execute 'reset role';
 update public.op_products set on_hand_qty=1000001,available_stock=1000000 where id=large;
 update public.op_orders set reservation_expires_at=clock_timestamp()-interval '1 minute' where id=last_order;
 execute 'set local role authenticated';
 perform public.orderparthy_owner_command('inventory_expire','{}');
 perform pg_temp.quantity_balance(large,1000001,0,0,1000001,0,0,0);
 select * into pr from public.op_products where id=large;
 adjust_req:=jsonb_build_object('id',gen_random_uuid(),'product_id',large,'version',pr.version,'delta',1,'reason','Synthetic excessive restock');
 perform pg_temp.expect_quantity_error('inventory_adjust',adjust_req,'invalid_stock_adjustment');
 perform public.orderparthy_owner_command('inventory_adjust',adjust_req||'{"delta":-1,"reason":"Synthetic reducing correction"}');
 perform pg_temp.quantity_balance(large,1000000,0,0,1000000,0,0,0);

 x:=public.orderparthy_owner_command('overview','{}');
 assert jsonb_array_length(x->'inventory_units')=3,'overview preserves distinct selling units';
 assert x ? 'low_stock_products','overview includes low-stock count';
 assert not has_function_privilege('authenticated','orderparthy_private.owner_command(text,jsonb)','execute'),'legacy command cannot bypass payment rules';
 assert not has_function_privilege('authenticated','orderparthy_private.catalogue_command(text,jsonb)','execute'),'catalogue command routed through workspace lock';
 assert not has_function_privilege('authenticated','orderparthy_private.media_command(text,jsonb)','execute'),'media command routed through workspace lock';
 failed:=false; begin update public.op_products set reserved_qty=0 where id=single; exception when insufficient_privilege then failed:=true; end;
 assert failed,'direct quantity mutation denied';
 failed:=false; begin perform orderparthy_private.owner_command('products','{}'); exception when insufficient_privilege then failed:=true; end;
 assert failed,'old definer entry point denied';
 failed:=false; begin perform orderparthy_private.expire_quantity_holds((select workspace_id from public.op_products where id=product)); exception when insufficient_privilege then failed:=true; end;
 assert failed,'private expiry helper denied';

 perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'session_id',other,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform public.orderparthy_owner_command('setup','{"name":"Isolated quantity owner","owner_name":"Other owner","category":"Retail"}');
 select count(*) into n from public.op_products; assert n=0,'quantity products isolated';
 select count(*) into n from public.op_quantity_events; assert n=0,'quantity events isolated';
 perform pg_temp.expect_quantity_error('quantity_history',jsonb_build_object('product_id',product),'product_unavailable');
 perform pg_temp.expect_quantity_error('inventory_adjust',jsonb_build_object('id',gen_random_uuid(),'product_id',product,'version',1,'delta',1,'reason','Synthetic foreign attempt'),'product_unavailable');
 perform pg_temp.expect_quantity_error('order_detail',jsonb_build_object('order_id',auto_order),'order_not_found');
 execute 'reset role';
end $test$;
select 'Product quantity, payment, expiry, adjustment, retry, and isolation assertions passed' as result;
rollback;
