import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
test('brand files are the verified web assets',()=>{
 for(const [name,w,h,sha] of [['orderparthy-logo.png',480,130,'6c5355033b17146a5802f998db9f240b42ea323f'],['orderparthy-icon.png',64,64,'026718c1e5e717d9fdbd5cd60724c6a49d91ba28']]){
 const b=read('public/assets/'+name);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),w);assert.equal(b.readUInt32BE(20),h);
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha);
 }
});
test('home and status pages share the logo and browser icon',()=>{
 for(const path of ['public/index.html','public/status.html']){
 const html=read(path).toString();
 assert.match(html,/src="\/assets\/orderparthy-logo\.png" alt="Orderparthy" width="480" height="130"/);
 assert.match(html,/href="\/assets\/orderparthy-icon\.png"/);
 assert.match(html,/href="\/brand\.css"/);
 }
 assert.match(read('public/index.html').toString(),/id="brand-intro"/);
});
