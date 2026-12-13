// UI validation only. The owner command API remains authoritative for stock and money.
const integer=(value,label,min,max)=>{
 const text=String(value??'').trim();
 if(!/^\d+$/.test(text))throw Error(label+' must be a whole number.');
 const number=Number(text);
 if(!Number.isSafeInteger(number)||number<min||number>max)throw Error(label+' must be between '+min.toLocaleString('en-IN')+' and '+max.toLocaleString('en-IN')+'.');
 return number;
};
const amount=value=>Number.isSafeInteger(value)&&value>=0?value:0;
export function physicalStockMaximum(originalOnHandQty=0){return Math.max(1000000,amount(originalOnHandQty));}
export function quantitySettings(values,{originalOnHandQty=0}={}){
 const selling_unit=String(values.selling_unit??'piece').trim();
 if(!selling_unit||selling_unit.length>24)throw Error('Enter a selling unit of up to 24 characters.');
 const result={
  selling_unit,
  on_hand_qty:integer(values.on_hand_qty,'Physical sellable stock',0,physicalStockMaximum(originalOnHandQty)),
  min_order_qty:integer(values.min_order_qty??1,'Minimum quantity',1,1000),
  max_order_qty:integer(values.max_order_qty??1000,'Maximum quantity',1,1000),
  quantity_step:integer(values.quantity_step??1,'Quantity increment',1,1000),
  low_stock_threshold:integer(values.low_stock_threshold??5,'Low-stock threshold',0,1000000),
  automation_limit:String(values.automation_limit??'').trim()===''?null:integer(values.automation_limit,'Automation sale limit',0,1000000)
 };
 if(result.min_order_qty>result.max_order_qty)throw Error('Maximum quantity must be at least the minimum quantity.');
 return result;
}
export function stockAdjustment(value){
 const text=String(value??'').trim();
 if(!/^-?\d+$/.test(text))throw Error('Enter a positive or negative whole stock adjustment.');
 const n=Number(text);
 if(!Number.isSafeInteger(n)||n===0||Math.abs(n)>1000000)throw Error('Stock adjustment must be nonzero and within 1,000,000 units.');
 return n;
}
export function stockSnapshot(product){
 const reserved=amount(product.reserved_qty),committed=amount(product.committed_qty);
 const available=amount(product.available_stock);
 return {
  onHand:product.on_hand_qty==null?available+reserved+committed:amount(product.on_hand_qty),
  reserved,committed,available,
  sold:product.units_sold==null?null:amount(product.units_sold),
  unit:String(product.selling_unit||'piece'),
  automationHeld:amount(product.automation_reserved_qty),
  automationUsed:amount(product.automation_used_qty),
  automationLimit:product.automation_limit==null?null:amount(product.automation_limit),
  lowStock:product.active!==false&&available<=amount(product.low_stock_threshold??5)
 };
}
export function availableQuantity(product,channel='manual'){
 const s=stockSnapshot(product);
 if(channel!=='manual'&&channel!=='automation')throw Error('Choose a supported allocation channel.');
 if(product.active===false)return 0;
 if(channel==='manual'||s.automationLimit===null)return s.available;
 return Math.min(s.available,Math.max(0,s.automationLimit-s.automationHeld-s.automationUsed));
}
export function quantityBounds(product,channel='manual'){
 const min=product.min_order_qty??1,step=product.quantity_step??1;
 const ceiling=Math.min(product.max_order_qty??1000,1000,availableQuantity(product,channel));
 const orderable=ceiling>=min;
 const max=orderable?min+Math.floor((ceiling-min)/step)*step:ceiling;
 return {min,max,step,orderable};
}
export function validateQuantity(product,quantity,channel='manual'){
 const {min,max,step,orderable}=quantityBounds(product,channel);
 if(!Number.isSafeInteger(quantity)||!orderable||quantity<min||quantity>max||(quantity-min)%step!==0)throw Error('Check quantity for '+(product.sku||product.name||'this product')+': minimum '+min+', maximum available '+max+', increments of '+step+'.');
 return quantity;
}
export function reservationExpired(order,now=Date.now()){
 return order.inventory_state==='reserved'&&Boolean(order.reservation_expires_at)&&Date.parse(order.reservation_expires_at)<=now;
}
export function inventoryStateLabel(order,now=Date.now()){
 if(order.inventory_state==='released')return 'Released';
 if(order.inventory_state==='fulfilled')return 'Fulfilled';
 if(order.inventory_state==='committed')return 'Allocated after payment';
 if(order.inventory_state==='reserved'){
  if(reservationExpired(order,now))return 'Hold expired — refresh order';
  return order.reservation_expires_at?'Awaiting full payment':'Legacy reservation';
 }
 return 'Legacy allocation';
}
export function mayFulfil(order){
 if(order.status==='cancelled'||order.inventory_state==='released')return false;
 if(order.inventory_state==='reserved')return false;
 return order.received_minor===order.total_minor&&Number.isSafeInteger(order.total_minor)&&order.total_minor>0;
}
export function remainingCollection(order,now=Date.now()){
 const amount=order.total_minor-order.received_minor;
 if(!Number.isSafeInteger(amount)||amount<=0||order.status==='cancelled'||order.inventory_state==='released'||reservationExpired(order,now))return 0;
 return amount;
}
