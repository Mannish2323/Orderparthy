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
export function nextStage(o){if(Number.isFinite(o.total_minor)&&Number.isFinite(o.received_minor)&&o.received_minor<o.total_minor)return null;return {accepted:'preparing',preparing:'ready',ready:o.fulfilment==='pickup'?'completed':'dispatched',dispatched:'completed'}[o.status]||null;}
export function nextAction(o){
 if(o.status==='cancelled')return 'No further work';
 if(o.status==='completed')return o.received_minor<o.total_minor?'Collect outstanding balance':'Closed';
 if(Number.isFinite(o.total_minor)&&Number.isFinite(o.received_minor)&&o.received_minor<o.total_minor)return o.reservation_expires_at&&Date.parse(o.reservation_expires_at)<=Date.now()?'Refresh expired reservation':'Collect full balance';
 return {accepted:'Start preparation',preparing:'Mark ready',ready:o.fulfilment==='pickup'?'Confirm collection':'Dispatch order',dispatched:'Confirm delivery'}[o.status]||'Review';
}
export function orderTotal(items,fee){
 if(!Number.isInteger(fee)||fee<0||fee>100000000||!items.length||items.length>50)throw Error('Add valid order items and delivery fee.');
 let total=fee;
 for(const x of items){if(!Number.isInteger(x.quantity)||x.quantity<(x.min_order_qty??1)||x.quantity>(x.max_order_qty??1000)||(x.quantity-(x.min_order_qty??1))%(x.quantity_step??1)!==0||x.quantity>x.available_stock||!Number.isSafeInteger(x.unit_price_minor)||x.unit_price_minor<1)throw Error('Check quantities and available stock.');total+=x.quantity*x.unit_price_minor;}
 if(!Number.isSafeInteger(total)||total>1000000000000)throw Error('Order total exceeds the supported limit.');
 return total;
}
