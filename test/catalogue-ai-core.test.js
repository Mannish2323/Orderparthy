import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProposal,applyProposal,readiness} from '../public/catalogue-ai-core.js';
const proposal={photo_usable:true,name:'Patterned shirt',category:'Clothing',description:'Blue patterned garment',observations:[{label:'Visible colour',value:'Blue',evidence:'Main visible surface is blue'},{label:'Visible pattern',value:'Checks',evidence:'Repeated squares'}],questions:['Confirm fabric with the owner.']};
const initial={metadata:{name:'Existing name',category:'Owner category',description:null,brand:null,template:'clothing',specifications:[{label:'Visible colour',value:'Owner verified navy'},{label:'Fabric',value:null}],faqs:[]},new_variants:[{id:'x',sku:'A',unit_price_minor:12300,available_stock:2}]};
test('strict model validation rejects unexpected fields, invented operational keys and oversized values',()=>{
 assert.deepEqual(validateProposal(proposal),proposal);
 assert.throws(()=>validateProposal({...proposal,price:500}));
 assert.throws(()=>validateProposal({...proposal,name:'x'.repeat(161)}));
 assert.throws(()=>validateProposal({...proposal,observations:[{label:'Material',value:'Silk',evidence:'Guess'}]}));
 assert.throws(()=>validateProposal({...proposal,observations:[proposal.observations[0],proposal.observations[0]]}));
 assert.throws(()=>validateProposal({...proposal,photo_usable:false}));
});
test('unusable photo can return only questions and never mutates editor',()=>{
 const p={photo_usable:false,name:null,category:null,description:null,observations:[],questions:['Use a product-only photo.']};
 assert.deepEqual(applyProposal(initial,p,['name']),initial);
});
test('selected suggestions do not overwrite known category, specifications or any SKU',()=>{
 const d=applyProposal(initial,proposal,['category','description','observation:Visible colour','observation:Visible pattern']);
 assert.equal(d.metadata.name,initial.metadata.name);
 assert.equal(d.metadata.category,initial.metadata.category);
 assert.equal(d.metadata.description,proposal.description);
 assert.equal(d.metadata.specifications[0].value,'Owner verified navy');
 assert.equal(d.metadata.specifications[2].value,'Checks');
 assert.deepEqual(d.new_variants,initial.new_variants);
 assert.equal(initial.metadata.description,null);
});
test('name replacement must be explicitly selected and unselected proposals do not change fields',()=>{
 assert.deepEqual(applyProposal(initial,proposal,[]),initial);
 assert.equal(applyProposal(initial,proposal,['name']).metadata.name,proposal.name);
});
test('readiness distinguishes required checks from optional unknown fields and template prompts',()=>{
 const report=readiness({group:{draft:initial},variants:[]},0);
 assert.deepEqual(report.required,[]);
 assert.ok(report.questions.some(x=>x.includes('Fabric')));
 assert.ok(report.questions.some(x=>x.includes('Care instructions')));
 assert.ok(report.questions.some(x=>x.includes('reference photo')));
 const bad=structuredClone(initial);bad.metadata.category=null;bad.new_variants[0].available_stock=null;
 assert.equal(readiness({group:{draft:bad},variants:[]},1).required.length,2);
});
