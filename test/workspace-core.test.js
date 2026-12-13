import test from 'node:test';
import assert from 'node:assert/strict';
import {minor,orderTotal,orderRef,nextStage,nextAction} from '../public/workspace-core.js';
test('parse money as integer paise',()=>{assert.equal(minor('125.50'),12550);assert.equal(minor('0.1'),10);assert.equal(minor('0'),0);for(const bad of ['-1','1.001','1e3','', '1000000.01'])assert.throws(()=>minor(bad));});
test('order totals validate quantities, exact cents and stock',()=>{assert.equal(orderTotal([{quantity:2,available_stock:3,unit_price_minor:12550}],1000),26100);assert.throws(()=>orderTotal([{quantity:4,available_stock:3,unit_price_minor:12550}],0));});
test('order ids and paid fulfilment stages remain clear',()=>{
 const paid={received_minor:200,total_minor:200,inventory_state:'committed'};
 assert.equal(orderRef(1),'ORD-000001');
 assert.equal(nextStage({...paid,status:'ready',fulfilment:'pickup'}),'completed');
 assert.equal(nextStage({...paid,status:'ready',fulfilment:'shipping'}),'dispatched');
 assert.equal(nextStage({...paid,status:'accepted'}),'preparing');
 assert.equal(nextStage({...paid,status:'preparing'}),'ready');
 assert.equal(nextStage({...paid,status:'dispatched',inventory_state:'fulfilled'}),'completed');
 assert.equal(nextAction({status:'completed',received_minor:100,total_minor:200}),'Collect outstanding balance');
 assert.equal(nextStage({...paid,status:'cancelled'}),null);
});
test('unpaid and historical partially paid orders do not offer preparation',()=>{
 const unpaid={status:'accepted',received_minor:0,total_minor:200,inventory_state:'reserved'};
 assert.equal(nextStage(unpaid),null);
 assert.equal(nextAction(unpaid),'Record full payment');
 assert.equal(nextStage({...unpaid,received_minor:100}),null);
 assert.equal(nextAction({...unpaid,received_minor:100}),'Settle remaining amount');
 assert.equal(nextAction({...unpaid,reservation_expires_at:'2000-01-01T00:00:00Z'}),'Refresh expired hold');
 assert.equal(nextAction({...unpaid,inventory_state:'released'}),'Stock released');
});
test('order totals enforce per-SKU increments and the selected automation allowance',()=>{
 const p={sku:'SYNTHETIC-PACK',quantity:3,unit_price_minor:25000,available_stock:20,min_order_qty:3,max_order_qty:9,quantity_step:3,automation_limit:5,automation_reserved_qty:0,automation_used_qty:2};
 assert.equal(orderTotal([p],0,'automation'),75000);
 assert.equal(orderTotal([{...p,quantity:6}],1000,'manual'),151000);
 assert.throws(()=>orderTotal([{...p,quantity:6}],0,'automation'));
 assert.throws(()=>orderTotal([{...p,quantity:4}],0,'manual'));
});

test('quantity rules enforce min max and selling increments',()=>{
 const product={available_stock:20,unit_price_minor:1000,min_order_qty:3,max_order_qty:9,quantity_step:2};
 assert.equal(orderTotal([{...product,quantity:5}],0),5000);
 for(const quantity of [1,4,10])assert.throws(()=>orderTotal([{...product,quantity}],0));
});
test('unpaid current orders cannot advance to preparation',()=>{
 assert.equal(nextStage({status:'accepted',total_minor:200,received_minor:0}),null);
 assert.equal(nextAction({status:'accepted',total_minor:200,received_minor:0}),'Record full payment');
 assert.equal(nextStage({status:'accepted',total_minor:200,received_minor:200}),'preparing');
});
