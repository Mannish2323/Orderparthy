import test from 'node:test';
import assert from 'node:assert/strict';
import {minor,orderTotal,orderRef,nextStage,nextAction} from '../public/workspace-core.js';
test('parse money as integer paise',()=>{assert.equal(minor('125.50'),12550);assert.equal(minor('0.1'),10);assert.equal(minor('0'),0);for(const bad of ['-1','1.001','1e3','', '1000000.01'])assert.throws(()=>minor(bad));});
test('order totals validate quantities, exact cents and stock',()=>{assert.equal(orderTotal([{quantity:2,available_stock:3,unit_price_minor:12550}],1000),26100);assert.throws(()=>orderTotal([{quantity:4,available_stock:3,unit_price_minor:12550}],0));});
test('order ids and stages remain clear',()=>{assert.equal(orderRef(1),'ORD-000001');assert.equal(nextStage({status:'ready',fulfilment:'pickup'}),'completed');assert.equal(nextStage({status:'ready',fulfilment:'shipping'}),'dispatched');assert.equal(nextAction({status:'completed',received_minor:100,total_minor:200}),'Collect outstanding balance');assert.equal(nextStage({status:'cancelled'}),null);});

test('quantity rules enforce min max and selling increments',()=>{
 const product={available_stock:20,unit_price_minor:1000,min_order_qty:3,max_order_qty:9,quantity_step:2};
 assert.equal(orderTotal([{...product,quantity:5}],0),5000);
 for(const quantity of [1,4,10])assert.throws(()=>orderTotal([{...product,quantity}],0));
});
test('unpaid current orders cannot advance to preparation',()=>{
 assert.equal(nextStage({status:'accepted',total_minor:200,received_minor:0}),null);
 assert.equal(nextAction({status:'accepted',total_minor:200,received_minor:0}),'Collect full balance');
 assert.equal(nextStage({status:'accepted',total_minor:200,received_minor:200}),'preparing');
});
