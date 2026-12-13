import {validateQuantity,mayFulfil,reservationExpired} from './inventory-core.js';
export const money = n => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(n)/100);
export function minor(value){
 const v=String(value).trim();
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(v))throw Error('Enter a valid amount with at most two decimal places.');
 const [whole,fraction='']=v.split('.');
 const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(n)||n<0||n>100000000)throw Error('Amount is outside the supported range.');
 return n;
}
export function orderRef(n){return 'ORD-'+String(n).padStart(6,'0');}
export function readable(s){return String(s||'').replaceAll('_',' ').replace(/^./,m=>m.toUpperCase());}
export function nextStage(o){if(!mayFulfil(o))return null;return {accepted:'preparing',preparing:'ready',ready:o.fulfilment==='pickup'?'completed':'dispatched',dispatched:'completed'}[o.status]||null;}
export function nextAction(o){
 if(o.status==='cancelled')return 'No further work';
 if(o.inventory_state==='released')return 'Stock released';
 if(reservationExpired(o))return 'Refresh expired hold';
 if(o.status==='completed')return o.received_minor<o.total_minor?'Collect outstanding balance':'Closed';
 if(!mayFulfil(o))return o.received_minor>0?'Settle remaining amount':'Record full payment';
 return {accepted:'Start preparation',preparing:'Mark ready',ready:o.fulfilment==='pickup'?'Confirm collection':'Dispatch order',dispatched:'Confirm delivery'}[o.status]||'Review';
}
export function orderTotal(items,fee,channel='manual'){
 if(!Number.isInteger(fee)||fee<0||fee>100000000||!items.length||items.length>50)throw Error('Add valid order items and delivery fee.');
 let total=fee;
 for(const x of items){validateQuantity(x,x.quantity,channel);if(!Number.isSafeInteger(x.unit_price_minor)||x.unit_price_minor<1)throw Error('Check product prices.');total+=x.quantity*x.unit_price_minor;}
 if(!Number.isSafeInteger(total)||total>1000000000000)throw Error('Order total exceeds the supported limit.');
 return total;
}
