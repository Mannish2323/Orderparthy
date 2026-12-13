// Destructive only to a newly created, uniquely named local test database.
// Run against local PostgreSQL as an administrator, never a Supabase project.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Client} from 'pg';
import {execFileSync} from 'node:child_process';

const upgrade=process.argv.includes('--upgrade');

const connectionString=process.env.ORDERPARTHY_TEST_DATABASE_URL;
if(!connectionString)throw new Error('Set ORDERPARTHY_TEST_DATABASE_URL to a disposable local PostgreSQL administrator connection.');
const url=new URL(connectionString);
if(!['postgres:','postgresql:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.search)
 throw new Error('Database checks accept only a loopback PostgreSQL URL without query options.');
const database='op_quantity_test_'+randomUUID().replaceAll('-','');
const root=fileURLToPath(new URL('../',import.meta.url));
const admin=new Client({connectionString});
const clients=[];
const createdRoles=[];
let created=false;
async function client(){
 const target=new URL(url);target.pathname='/'+database;
 const c=new Client({connectionString:target.href});await c.connect();clients.push(c);return c;
}
async function login(c,owner){
 await c.query('reset role');
 const session_id=randomUUID();
 await c.query("insert into auth.sessions(id,user_id,aal,created_at,updated_at) values($1,$2,'aal1',now(),now())",[session_id,owner]);
 await c.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[owner,JSON.stringify({sub:owner,session_id,role:'authenticated',is_anonymous:false})]);
 await c.query('set role authenticated');
}
async function rpc(c,action,payload={}){
 return (await c.query('select public.orderparthy_owner_command($1,$2::jsonb) as result',[action,JSON.stringify(payload)])).rows[0].result;
}
async function owner(c,name){
 const id=randomUUID();
 await c.query('reset role');
 await c.query("insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at,is_anonymous) values($1,'authenticated','authenticated',$2,now(),now(),now(),false)",[id,id+'@example.invalid']);
 await login(c,id);
 await rpc(c,'setup',{name,owner_name:'Synthetic Test Owner',category:'Retail'});
 const customer=await rpc(c,'customer_save',{id:randomUUID(),name:'Synthetic Buyer',phone:'0000000000'});
 return {id,customer};
}
function orderPayload(customer,product,quantity,extra={}){
 return {id:randomUUID(),customer_id:customer.id,customer_version:customer.version,confirmed:true,source:'walk_in',fulfilment:'pickup',payment_preference:'cash',delivery_fee_minor:0,items:[{product_id:product.id,version:product.version,unit_price_minor:product.unit_price_minor,quantity}],...extra};
}
async function current(c,id){return (await c.query('select * from public.op_products where id=$1',[id])).rows[0];}
function balances(p,expected){for(const [key,value] of Object.entries(expected))assert.equal(Number(p[key]),value,key);}

try{
 await admin.connect();
 for(const role of ['anon','authenticated','service_role','op_engine_worker']){
  if(!(await admin.query('select 1 from pg_roles where rolname=$1',[role])).rowCount){
   await admin.query('create role '+role+' nologin noinherit nobypassrls');createdRoles.push(role);
  }
 }
 await admin.query('create database '+database);created=true;
 const db=await client();
 // Minimal Supabase contract fixtures. These verify SQL/RLS, not hosted Auth or Storage.
 await db.query(`
  create schema auth;
  create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,aud text,role text,email text,email_confirmed_at timestamptz,created_at timestamptz,updated_at timestamptz,is_anonymous boolean not null default false);
  create table auth.mfa_amr_claims(id uuid primary key default gen_random_uuid(),session_id uuid,authentication_method text,created_at timestamptz,updated_at timestamptz);
  create table auth.sessions(id uuid primary key,user_id uuid,factor_id uuid,aal text,created_at timestamptz,updated_at timestamptz,not_after timestamptz);
  create table auth.mfa_factors(id uuid primary key,user_id uuid,factor_type text,status text,created_at timestamptz,updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
  grant usage on schema auth to anon,authenticated,service_role;
  grant execute on function auth.uid(),auth.jwt() to anon,authenticated,service_role;
  create schema storage;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select,insert,update,delete on storage.objects to authenticated;
 `);
 const migrations=(await readdir(root+'supabase/migrations')).filter(f=>f.endsWith('.sql')).sort();
 const quantityMigrations=migrations.filter(f=>/^\d{14}_product_quantity_controls\.sql$/.test(f));
 assert.equal(quantityMigrations.length,1,'exactly one quantity migration must exist');
 const quantityMigration=quantityMigrations[0];
 const automation=migrations.find(name=>name.endsWith('_automation_engine.sql'));
 assert.ok(automation && automation>quantityMigration,'automation requires quantity controls');
 console.log(upgrade?'Testing legacy orders through upgrade':'Testing fresh installation');
 let legacy;
 for(const name of migrations){
  if(upgrade && name===quantityMigration){
   const fixture=await owner(db,'Legacy upgrade fixture');
   let product=await rpc(db,'product_save',{id:randomUUID(),sku:'LEGACY',name:'Legacy stock',unit_price_minor:10000,available_stock:13});
   const orders=[];
   for(const [quantity,received,dispatch] of [[2,0,false],[1,4000,false],[2,20000,false],[1,10000,true]]){
    product=await current(db,product.id);
    const o=await rpc(db,'order_create',orderPayload(fixture.customer,product,quantity));orders.push(o);
    if(received)await rpc(db,'collection_add',{id:randomUUID(),order_id:o.id,amount_minor:received,method:'cash',confirmed:true});
    if(dispatch){
     for(const [from,to] of [['accepted','preparing'],['preparing','ready'],['ready','completed']])await rpc(db,'order_status',{order_id:o.id,expected_status:from,status:to});
    }
   }
   balances(await current(db,product.id),{available_stock:7});
   const ceilingFixture=await owner(db,'Legacy stock ceiling fixture');
   const ceilingProduct=await rpc(db,'product_save',{id:randomUUID(),sku:'LEGACY-MAX',name:'Legacy ceiling stock',unit_price_minor:10000,available_stock:1000000});
   const ceilingOrder=await rpc(db,'order_create',orderPayload(ceilingFixture.customer,ceilingProduct,1));
   const beforeRefill=await current(db,ceilingProduct.id);
   await rpc(db,'product_save',{id:ceilingProduct.id,version:beforeRefill.version,sku:'LEGACY-MAX',name:'Legacy ceiling stock',unit_price_minor:10000,available_stock:1000000});
   legacy={...fixture,productId:product.id,orders,ceiling:{owner:ceilingFixture.id,productId:ceilingProduct.id,orderId:ceilingOrder.id}};
   await db.query('reset role');
  }
  await db.query(await readFile(root+'supabase/migrations/'+name,'utf8'));
  console.log('PASS migration '+name);
 }
 if(upgrade){
  assert.ok(legacy,'quantity migration must be present');
  await login(db,legacy.id);
  balances(await current(db,legacy.productId),{available_stock:7,reserved_qty:3,committed_qty:2,on_hand_qty:12,units_sold:3});
  const oldOrders=(await db.query('select * from public.op_orders order by order_number')).rows;
  assert.equal(oldOrders.length,4);assert.ok(oldOrders.every(o=>o.reservation_expires_at===null));
  assert.equal(Number(oldOrders[1].received_minor),4000);
  assert.equal((await db.query('select count(*)::int as n from public.op_collections')).rows[0].n,3);
  await rpc(db,'collection_add',{id:randomUUID(),order_id:legacy.orders[1].id,amount_minor:6000,method:'cash',confirmed:true});
  balances(await current(db,legacy.productId),{available_stock:7,reserved_qty:2,committed_qty:3,on_hand_qty:12,units_sold:4});
  console.log('PASS legacy upgrade: balances, partial history, no invented expiry, full remainder settlement');
  await login(db,legacy.ceiling.owner);
  balances(await current(db,legacy.ceiling.productId),{available_stock:1000000,reserved_qty:1,committed_qty:0,on_hand_qty:1000001});
  await rpc(db,'order_status',{order_id:legacy.ceiling.orderId,expected_status:'accepted',status:'cancelled',reason:'Cancel preserved legacy hold'});
  balances(await current(db,legacy.ceiling.productId),{available_stock:1000001,reserved_qty:0,on_hand_qty:1000001});
  assert.equal(Number((await db.query('select after_stock from public.op_inventory_events where product_id=$1 order by id desc limit 1',[legacy.ceiling.productId])).rows[0].after_stock),1000001);
  console.log('PASS legacy stock ceiling upgrade and cancellation history');
  await db.query('reset role');
 }
 for(const name of (await readdir(root+'supabase/tests')).filter(f=>f.endsWith('.sql')).sort()){
  const results=await db.query(await readFile(root+'supabase/tests/'+name,'utf8'));
  for(const result of Array.isArray(results)?results:[results])for(const row of result.rows??[])if(row.result)console.log('PASS '+name+': '+row.result);
 }

 // Keep the integration suite on the same disposable database, even when
 // the caller has existing pg environment variables.
 execFileSync(process.execPath,[root+'scripts/automation-integration.mjs'],{
  stdio:'inherit',
  env:{PGHOST:url.hostname.replace(/^\[|\]$/g,''),PGPORT:url.port||'5432',PGDATABASE:database,
    PGUSER:decodeURIComponent(url.username)||admin.user,PGPASSWORD:decodeURIComponent(url.password)||process.env.PGPASSWORD}
 });

 // Two real connections compete while the first transaction owns the workspace lock.
 const fixture=await owner(db,'Concurrency fixture');
 const other=await client();await login(other,fixture.id);
 async function race(action,first,second){
  await db.query('begin');
  const winner=await rpc(db,action,first);
  const loserPromise=rpc(other,action,second).then(value=>({ok:true,value}),error=>({ok:false,error}));
  // Observe a real lock wait instead of depending on an arbitrary sleep.
  let blocked=false;
  for(let n=0;n<100;n++){
   const wait=await admin.query("select wait_event_type from pg_stat_activity where pid=$1",[other.processID]);
   if(wait.rows[0]?.wait_event_type==='Lock'){blocked=true;break;}
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.ok(blocked,'second connection must wait on the workspace lock');
  await db.query('commit');
  return {winner,loser:await loserPromise};
 }
 let product=await rpc(db,'product_save',{id:randomUUID(),sku:'LAST-UNIT',name:'Final unit',unit_price_minor:10000,on_hand_qty:1});
 const request=orderPayload(fixture.customer,product,1);
 const stockRace=await race('order_create',request,{...request,id:randomUUID()});
 assert.equal(stockRace.loser.ok,false);assert.ok(['stale_product','insufficient_stock'].includes(stockRace.loser.error.message));
 balances(await current(db,product.id),{on_hand_qty:1,available_stock:0,reserved_qty:1});
 const retry=await rpc(other,'order_create',request);assert.equal(retry.id,stockRace.winner.id);
 console.log('PASS two-session last-stock race and checkout replay');

 const fullPayment={id:randomUUID(),order_id:stockRace.winner.id,amount_minor:10000,method:'cash',confirmed:true};
 const distinctPaymentRace=await race('collection_add',fullPayment,{...fullPayment,id:randomUUID()});
 assert.equal(distinctPaymentRace.loser.ok,false);assert.equal(distinctPaymentRace.loser.error.message,'full_payment_required');
 balances(await current(db,product.id),{on_hand_qty:1,reserved_qty:0,committed_qty:1,available_stock:0,units_sold:1});
 assert.equal((await db.query('select count(*)::int as n from public.op_collections where order_id=$1',[stockRace.winner.id])).rows[0].n,1);
 console.log('PASS two-session distinct payment IDs cannot double-collect');

 product=await rpc(db,'product_save',{id:randomUUID(),sku:'LAST-CAP',name:'Final automation allowance',unit_price_minor:10000,on_hand_qty:5,automation_limit:1});
 const autoRequest=orderPayload(fixture.customer,product,1,{allocation_channel:'automation'});
 const capRace=await race('order_create',autoRequest,{...autoRequest,id:randomUUID()});
 assert.equal(capRace.loser.ok,false);assert.ok(['stale_product','automation_limit_reached'].includes(capRace.loser.error.message));
 product=await current(db,product.id);
 await assert.rejects(rpc(other,'order_create',orderPayload(fixture.customer,product,1,{allocation_channel:'automation'})),/automation_limit_reached/);
 balances(product,{available_stock:4,automation_reserved_qty:1,automation_used_qty:0,automation_available_qty:0});
 const payment={id:randomUUID(),order_id:capRace.winner.id,amount_minor:10000,method:'cash',confirmed:true};
 const paymentRace=await race('collection_add',payment,payment);
 assert.equal(paymentRace.loser.ok,true);assert.equal(paymentRace.loser.value.id,paymentRace.winner.id);
 balances(await current(db,product.id),{on_hand_qty:5,reserved_qty:0,committed_qty:1,available_stock:4,units_sold:1,automation_reserved_qty:0,automation_used_qty:1});
 for(const [from,to] of [['accepted','preparing'],['preparing','ready']])await rpc(db,'order_status',{order_id:capRace.winner.id,expected_status:from,status:to});
 const dispatch={order_id:capRace.winner.id,expected_status:'ready',status:'completed'};
 const dispatchRace=await race('order_status',dispatch,dispatch);assert.equal(dispatchRace.loser.ok,true);
 balances(await current(db,product.id),{on_hand_qty:4,reserved_qty:0,committed_qty:0,available_stock:4,units_sold:1,automation_used_qty:1});
 console.log('PASS two-session quota, payment replay and fulfilment replay');
 console.log('Database verification passed; all fixtures will be removed.');
}finally{
 for(const c of clients){try{await c.query('rollback');await c.end();}catch{}}
 if(created)await admin.query('drop database '+database+' with (force)');
 for(const role of createdRoles.reverse())await admin.query('drop role '+role);
 await admin.end();
}
