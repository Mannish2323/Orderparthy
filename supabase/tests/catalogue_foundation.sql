-- Synthetic fixtures only. Roll back everything; run on an isolated dev or explicitly authorized setup DB.
begin;
set local plpgsql.check_asserts=on;
do $test$
declare u uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); g uuid:=gen_random_uuid();
 v1 uuid:=gen_random_uuid(); v2 uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); ord uuid:=gen_random_uuid();
 d jsonb; x jsonb; req jsonb; bad jsonb; n integer; fail boolean;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at,is_anonymous)
 values(u,'authenticated','authenticated',u::text||'@example.invalid',now(),now(),now(),false),
 (other,'authenticated','authenticated',other::text||'@example.invalid',now(),now(),now(),false);
 insert into auth.sessions(id,user_id,aal,created_at,updated_at) values (u,u,'aal1',now(),now()),(other,other,'aal1',now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',u,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',u::text,true);
 execute 'set local role authenticated';
 perform public.orderparthy_owner_command('setup','{"name":"Catalogue test","owner_name":"Test Owner","category":"General"}');
 d:=jsonb_build_object('metadata',jsonb_build_object('name','Test shirt','category','Clothing','template','clothing',
 'description','Approved draft description','specifications',jsonb_build_array(jsonb_build_object('label','Fabric','value',null)),
 'faqs',jsonb_build_array(jsonb_build_object('question','Care?','answer','Follow the label'))),
 'new_variants',jsonb_build_array(jsonb_build_object('id',v1,'sku','TEST-M','variant','M','unit_price_minor',null,'available_stock',null)));
 x:=public.orderparthy_owner_command('catalogue_save',jsonb_build_object('id',g,'expected_version',0,'draft',d));
 assert (x->'group'->>'version')::int=1 and x->'published'='null'::jsonb,'draft only';
 assert jsonb_array_length(public.orderparthy_owner_command('products','{}')->'rows')=0,'draft never sellable';
 fail:=false;
 begin perform public.orderparthy_owner_command('catalogue_publish',jsonb_build_object('id',g,'expected_version',1,'confirmed',true));exception when sqlstate '22023' then fail:=true; end;
 assert fail,'incomplete variant blocked';
 d:=jsonb_set(d,'{new_variants}',jsonb_build_array(
 jsonb_build_object('id',v1,'sku','TEST-M','variant','M','unit_price_minor',79900,'available_stock',10),
 jsonb_build_object('id',v2,'sku','TEST-L','variant','L','unit_price_minor',84900,'available_stock',0)));
 x:=public.orderparthy_owner_command('catalogue_save',jsonb_build_object('id',g,'expected_version',1,'draft',d));
 assert (x->'group'->>'version')::int=2,'draft revision';
 fail:=false;
 begin perform public.orderparthy_owner_command('catalogue_save',jsonb_build_object('id',g,'expected_version',1,'draft',jsonb_set(d,'{metadata,name}','"Stale overwrite"')));exception when sqlstate '22023' then fail:=true; end;
 assert fail,'stale edit blocked';
 fail:=false;
 begin perform public.orderparthy_owner_command('catalogue_publish',jsonb_build_object('id',g,'expected_version',2,'confirmed',false));exception when sqlstate '22023' then fail:=true; end;
 assert fail,'explicit approval required';
 x:=public.orderparthy_owner_command('catalogue_publish',jsonb_build_object('id',g,'expected_version',2,'confirmed',true));
 assert (x->'group'->>'published_revision')::int=1 and x->'group'->'draft'='null'::jsonb,'approved revision';
 assert jsonb_array_length(x->'variants')=2,'two variants published';
 assert exists(select 1 from public.op_products where id=v1 and on_hand_qty=10 and reserved_qty=0 and committed_qty=0 and automation_available_qty=10),'catalogue publication initializes physical stock';
 assert x->'published'->'metadata'->'specifications'->0->'value'='null'::jsonb,'unknown not invented';
 x:=public.orderparthy_owner_command('catalogue_publish',jsonb_build_object('id',g,'expected_version',2,'confirmed',true));
 assert jsonb_array_length(x->'variants')=2 and jsonb_array_length(x->'history')=1,'publish retry idempotent';
 select available_stock into n from public.op_products where id=v2;
 assert n=0,'known zero stock';
 x:=public.orderparthy_owner_command('stock_history',jsonb_build_object('product_id',v1));
 assert jsonb_array_length(x->'rows')=1 and (x->'rows'->0->>'after_stock')::int=10,'initial inventory event';
 d:=jsonb_build_object('metadata',jsonb_set(d->'metadata','{description}','"Updated description"'),'new_variants','[]'::jsonb);
 x:=public.orderparthy_owner_command('catalogue_save',jsonb_build_object('id',g,'expected_version',3,'draft',d));
 assert x->'published'->'metadata'->>'description'='Approved draft description','draft does not override published facts';
 x:=public.orderparthy_owner_command('catalogue_publish',jsonb_build_object('id',g,'expected_version',4,'confirmed',true));
 assert (x->'group'->>'published_revision')::int=2,'new published revision';
 x:=public.orderparthy_owner_command('catalogue_revision',jsonb_build_object('id',g,'revision',1));
 assert x->'metadata'->>'description'='Approved draft description','historical revision preserved';
 bad:=jsonb_set(d,'{new_variants}',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'sku','TEST-M','variant','duplicate','unit_price_minor',10,'available_stock',1)));
 perform public.orderparthy_owner_command('catalogue_save',jsonb_build_object('id',g2,'expected_version',0,'draft',bad));
 fail:=false;
 begin perform public.orderparthy_owner_command('catalogue_publish',jsonb_build_object('id',g2,'expected_version',1,'confirmed',true));exception when unique_violation then fail:=true; end;
 assert fail,'duplicate SKU blocked';
 x:=public.orderparthy_owner_command('catalogue_detail',jsonb_build_object('id',g2));
 assert x->'published'='null'::jsonb and jsonb_array_length(x->'variants')=0,'failed publish atomic';
 perform public.orderparthy_owner_command('customer_save',jsonb_build_object('id',c,'name','Test Buyer'));
 req:=jsonb_build_object('id',ord,'customer_id',c,'customer_version',1,'confirmed',true,'source','walk_in','fulfilment','pickup','payment_preference','cash','delivery_fee_minor',0,
 'items',jsonb_build_array(jsonb_build_object('product_id',v1,'version',1,'unit_price_minor',79900,'quantity',2)));
 x:=public.orderparthy_owner_command('order_create',req);
 assert (x->>'total_minor')::bigint=159800,'existing order flow exact amount';
 x:=public.orderparthy_owner_command('stock_history',jsonb_build_object('product_id',v1));
 assert jsonb_array_length(x->'rows')=2 and (x->'rows'->0->>'before_stock')::int=10 and (x->'rows'->0->>'after_stock')::int=8,'order allocation audit';
 perform public.orderparthy_owner_command('order_status',jsonb_build_object('order_id',ord,'status','cancelled','expected_status','accepted','reason','test'));
 x:=public.orderparthy_owner_command('stock_history',jsonb_build_object('product_id',v1));
 assert (x->'rows'->0->>'after_stock')::int=10,'stock restoration audit';
 fail:=false;
 begin update public.op_catalogue_groups set published_revision=null where id=g;exception when insufficient_privilege then fail:=true; end;
 assert fail,'direct draft writes blocked';
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'session_id',other,'role','authenticated','is_anonymous',false)::text,true);
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform public.orderparthy_owner_command('setup','{"name":"Other workspace","owner_name":"Other","category":"General"}');
 select count(*) into n from public.op_catalogue_groups;
 assert n=0,'RLS isolation';
 x:=public.orderparthy_owner_command('catalogue_list','{}');
 assert jsonb_array_length(x->'rows')=0,'tenant list isolation';
 fail:=false;
 begin perform public.orderparthy_owner_command('catalogue_detail',jsonb_build_object('id',g));exception when sqlstate '22023' then fail:=true; end;
 assert fail,'cross tenant detail blocked';
 fail:=false;
 begin perform public.orderparthy_owner_command('stock_history',jsonb_build_object('product_id',v1));exception when sqlstate '22023' then fail:=true; end;
 assert fail,'cross tenant stock blocked';
 execute 'reset role';
end;
$test$;
select '25 catalogue and stock assertions passed' as result;
rollback;
