import test from 'node:test';
import assert from 'node:assert/strict';
import {minor,orderTotal,orderRef,nextStage,nextAction} from '../public/workspace-core.js';
test('parse money as integer paise',()=>{assert.equal(minor('125.50'),12550);assert.equal(minor('0.1'),10);assert.equal(minor('0'),0);for(const bad of ['-1','1.001','1e3','', '1000000.01'])assert.throws(()=>minor(bad));});
test('order totals validate quantities, exact cents and stock',()=>{assert.equal(orderTotal([{quantity:2,available_stock:3,unit_price_minor:12550}],1000),26100);assert.throws(()=>orderTotal([{quantity:4,available_stock:3,unit_price_minor:12550}],0));});
test('order ids and stages remain clear',()=>{assert.equal(orderRef(1),'ORD-000001');assert.equal(nextStage({status:'ready',fulfilment:'pickup'}),'completed');assert.equal(nextStage({status:'ready',fulfilment:'shipping'}),'dispatched');assert.equal(nextAction({status:'completed',received_minor:100,total_minor:200}),'Collect outstanding balance');assert.equal(nextStage({status:'cancelled'}),null);});
