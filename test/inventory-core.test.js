import test from 'node:test';
import assert from 'node:assert/strict';
import {quantitySettings,physicalStockMaximum,stockAdjustment,stockSnapshot,availableQuantity,quantityBounds,validateQuantity,reservationExpired,inventoryStateLabel,mayFulfil,remainingCollection} from '../public/inventory-core.js';

const product={sku:'PACK-01',active:true,selling_unit:'pack',on_hand_qty:20,reserved_qty:4,committed_qty:6,available_stock:10,units_sold:16,min_order_qty:2,max_order_qty:8,quantity_step:2,low_stock_threshold:5,automation_limit:20,automation_reserved_qty:4,automation_used_qty:12};
const order={status:'accepted',total_minor:12000,received_minor:0,inventory_state:'reserved',reservation_expires_at:'2026-12-12T06:15:00.000Z'};
const beforeExpiry=Date.parse('2026-12-12T06:14:59.000Z');
const atExpiry=Date.parse(order.reservation_expires_at);

test('quantity settings preserve zero stock and distinguish unlimited automation from zero allowance',()=>{
 const settings=quantitySettings({on_hand_qty:'0'});
 assert.deepEqual(settings,{selling_unit:'piece',on_hand_qty:0,min_order_qty:1,max_order_qty:1000,quantity_step:1,low_stock_threshold:5,automation_limit:null});
 assert.equal(quantitySettings({on_hand_qty:'20',automation_limit:'0'}).automation_limit,0);
 assert.equal(quantitySettings({on_hand_qty:20,automation_limit:null}).automation_limit,null);
 assert.equal(quantitySettings({on_hand_qty:20,automation_limit:'  '}).automation_limit,null);
});

test('quantity settings reject missing, negative, fractional and unsafe quantities',()=>{
 for(const value of ['',null,-1,1.5,'1e3','1.0',Infinity,1000001,Number.MAX_SAFE_INTEGER]){
  assert.throws(()=>quantitySettings({on_hand_qty:value}),String(value));
 }
 for(const key of ['min_order_qty','max_order_qty','quantity_step']){
  for(const value of [0,-1,1.2,'',1001])assert.throws(()=>quantitySettings({on_hand_qty:10,[key]:value}),key+' '+value);
 }
 for(const key of ['low_stock_threshold','automation_limit']){
  for(const value of [-1,1.1,'1e3',1000001])assert.throws(()=>quantitySettings({on_hand_qty:10,[key]:value}),key+' '+value);
 }
});

test('legacy physical count above one million can be preserved or reduced without increasing the limit',()=>{
 const originalOnHandQty=1000005,options={originalOnHandQty};
 assert.equal(physicalStockMaximum(originalOnHandQty),originalOnHandQty);
 assert.equal(quantitySettings({on_hand_qty:originalOnHandQty},options).on_hand_qty,originalOnHandQty);
 const reduced=originalOnHandQty+stockAdjustment('-2');
 assert.equal(quantitySettings({on_hand_qty:reduced},options).on_hand_qty,1000003);
 assert.throws(()=>quantitySettings({on_hand_qty:originalOnHandQty+1},options));
 assert.throws(()=>quantitySettings({on_hand_qty:originalOnHandQty}),'A new SKU still has a one-million cap.');
 assert.equal(physicalStockMaximum(999999),1000000);
 assert.equal(quantityBounds({active:true,on_hand_qty:originalOnHandQty,reserved_qty:5,available_stock:1000000}).max,1000,'Per-order quantity remains capped at 1,000.');
});

test('minimum cannot exceed maximum and a selling unit must be named',()=>{
 assert.throws(()=>quantitySettings({on_hand_qty:10,min_order_qty:5,max_order_qty:4}));
 assert.throws(()=>quantitySettings({on_hand_qty:10,selling_unit:'  '}));
 assert.throws(()=>quantitySettings({on_hand_qty:10,selling_unit:'x'.repeat(25)}));
 assert.equal(quantitySettings({on_hand_qty:10,selling_unit:' pack '}).selling_unit,'pack');
});

test('restock and correction deltas require nonzero signed whole quantities',()=>{
 assert.equal(stockAdjustment('12'),12);
 assert.equal(stockAdjustment('-2'),-2);
 for(const value of ['',0,'-0','2.5','1e2',1000001,-1000001,Infinity])assert.throws(()=>stockAdjustment(value),String(value));
});

test('physical, held, paid, available and sold quantities remain separate',()=>{
 const s=stockSnapshot(product);
 assert.equal(s.onHand,20);
 assert.equal(s.reserved,4);
 assert.equal(s.committed,6);
 assert.equal(s.available,10);
 assert.equal(s.sold,16);
 assert.equal(s.unit,'pack');
 assert.equal(availableQuantity(product),10,'Do not subtract holds a second time from available stock.');
 assert.equal(s.lowStock,false);
 assert.equal(stockSnapshot({...product,available_stock:5}).lowStock,true);
 assert.equal(stockSnapshot({...product,available_stock:0,active:false}).lowStock,false);
});

test('legacy product snapshots show unavailable sold data instead of inventing zero sales',()=>{
 const s=stockSnapshot({available_stock:8,active:true});
 assert.equal(s.onHand,8);
 assert.equal(s.sold,null);
 assert.equal(s.unit,'piece');
});

test('automation availability uses cumulative paid and held usage while manual sales use free stock',()=>{
 assert.equal(availableQuantity(product,'manual'),10);
 assert.equal(availableQuantity(product,'automation'),4);
 assert.equal(availableQuantity({...product,automation_limit:null},'automation'),10);
 assert.equal(availableQuantity({...product,available_stock:1},'automation'),1);
 assert.equal(availableQuantity({...product,automation_limit:16},'automation'),0);
 assert.equal(availableQuantity({...product,automation_limit:0,automation_used_qty:0,automation_reserved_qty:0},'automation'),0);
 assert.equal(availableQuantity({...product,automation_limit:1},'automation'),0,'Never show negative allowance.');
 assert.equal(availableQuantity({...product,active:false},'manual'),0);
 assert.equal(availableQuantity({...product,active:false},'automation'),0);
 assert.throws(()=>availableQuantity(product,'unknown'));
});

test('quantity increments start at the minimum and the displayed maximum is orderable',()=>{
 const p={...product,min_order_qty:3,max_order_qty:12,quantity_step:2,available_stock:12};
 assert.deepEqual(quantityBounds(p),{min:3,max:11,step:2,orderable:true});
 for(const quantity of [3,5,7,9,11])assert.equal(validateQuantity(p,quantity),quantity);
 for(const quantity of [2,4,10,12,13])assert.throws(()=>validateQuantity(p,quantity));
});

test('order quantities obey SKU maximum, live free stock and channel allowance',()=>{
 assert.deepEqual(quantityBounds(product,'manual'),{min:2,max:8,step:2,orderable:true});
 assert.deepEqual(quantityBounds(product,'automation'),{min:2,max:4,step:2,orderable:true});
 assert.equal(validateQuantity(product,8,'manual'),8);
 assert.throws(()=>validateQuantity(product,8,'automation'));
 assert.throws(()=>validateQuantity({...product,available_stock:3},4));
 for(const quantity of [-1,0,1,2.5,3,'2',NaN,Infinity,10])assert.throws(()=>validateQuantity(product,quantity),String(quantity));
});

test('less than minimum availability and inactive products cannot be added',()=>{
 assert.equal(quantityBounds({...product,available_stock:1}).orderable,false);
 assert.equal(quantityBounds({...product,active:false}).orderable,false);
 assert.equal(quantityBounds({...product,automation_limit:17},'automation').orderable,false);
 assert.throws(()=>validateQuantity({...product,available_stock:1},2));
});

test('reservation expires at its deadline while a paid allocation has no unpaid expiry',()=>{
 assert.equal(reservationExpired(order,beforeExpiry),false);
 assert.equal(reservationExpired(order,atExpiry),true);
 assert.equal(inventoryStateLabel(order,beforeExpiry),'Awaiting full payment');
 assert.equal(inventoryStateLabel(order,atExpiry),'Hold expired — refresh order');
 assert.equal(inventoryStateLabel({...order,reservation_expires_at:null}),'Legacy reservation');
 assert.equal(inventoryStateLabel({...order,inventory_state:'committed'}),'Allocated after payment');
 assert.equal(inventoryStateLabel({...order,inventory_state:'fulfilled'}),'Fulfilled');
 assert.equal(inventoryStateLabel({...order,inventory_state:'released'}),'Released');
 assert.equal(reservationExpired({...order,inventory_state:'committed'},atExpiry),false);
});

test('fulfilment requires full owner-recorded payment and an allocated order',()=>{
 assert.equal(mayFulfil(order),false);
 assert.equal(mayFulfil({...order,received_minor:12000}),false,'A reserved state cannot proceed as paid.');
 assert.equal(mayFulfil({...order,inventory_state:'committed',received_minor:11999}),false);
 assert.equal(mayFulfil({...order,inventory_state:'committed',received_minor:12000}),true);
 assert.equal(mayFulfil({...order,inventory_state:'fulfilled',received_minor:12000,status:'dispatched'}),true);
 assert.equal(mayFulfil({...order,inventory_state:'released',received_minor:12000}),false);
 assert.equal(mayFulfil({...order,status:'cancelled',inventory_state:'committed',received_minor:12000}),false);
 assert.equal(mayFulfil({status:'ready',received_minor:12000,total_minor:12000}),true,'Earlier fully paid orders remain fulfilable.');
 assert.equal(mayFulfil({status:'accepted',received_minor:0,total_minor:0}),false);
});

test('collection is the exact outstanding balance, retaining historical partial payments',()=>{
 assert.equal(remainingCollection(order,beforeExpiry),12000);
 assert.equal(remainingCollection(order,atExpiry),0);
 assert.equal(remainingCollection({...order,reservation_expires_at:null,received_minor:3000}),9000);
 assert.equal(remainingCollection({...order,reservation_expires_at:null,received_minor:12000}),0);
 assert.equal(remainingCollection({...order,inventory_state:'released'},beforeExpiry),0);
 assert.equal(remainingCollection({...order,status:'cancelled'},beforeExpiry),0);
 assert.equal(remainingCollection({...order,reservation_expires_at:null,received_minor:13000}),0);
});
