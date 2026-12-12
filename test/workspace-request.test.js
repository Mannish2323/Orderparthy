import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchJson,requestErrorText} from '../public/workspace-request.js';
import {readFileSync} from 'node:fs';
const makeError=code=>Object.assign(Error(code),{code});
const run=(fetchImpl,extra={})=>fetchJson('/api/workspace',{}, {makeError,fetchImpl,...extra});
test('workspace request preserves response and safe provider error codes',async()=>{
 assert.deepEqual(await run(async()=>Response.json({data:{workspace:null}})),{data:{workspace:null}});
 await assert.rejects(()=>run(async()=>Response.json({error:'email_not_confirmed'},{status:403})),{code:'email_not_confirmed'});
 await assert.rejects(()=>run(async()=>Response.json({error:'session_required'},{status:401})),{code:'session_required'});
});
test('network and malformed response errors become recoverable messages',async()=>{
 await assert.rejects(()=>run(async()=>{throw new TypeError('Failed to fetch');}),{code:'network_unavailable'});
 await assert.rejects(()=>run(async()=>new Response('<html>Bad gateway</html>',{status:502}),{fallback:'media_unavailable'}),{code:'media_unavailable'});
 await assert.rejects(()=>run(async()=>Response.json(null)),{code:'workspace_unavailable'});
});
test('request timeout aborts and does not retry mutations',async()=>{
 let count=0;
 await assert.rejects(()=>run(async(url,{signal})=>{count++;return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));},{timeoutMs:5}),{code:'request_timeout'});
 assert.equal(count,1);
});
test('error feedback avoids raw JS errors and preserves deliberate field validation',()=>{
 const labels={network_unavailable:'Check connection.'};
 assert.equal(requestErrorText(makeError('network_unavailable'),labels),'Check connection.');
 assert.equal(requestErrorText(Error('Enter a valid amount.'),labels),'Enter a valid amount.');
 assert.ok(!requestErrorText(new TypeError('Cannot read properties of undefined'),labels).includes('undefined'));
 assert.ok(!requestErrorText(makeError('secret_internal_code'),labels).includes('secret_internal_code'));
});
test('headings use natural word spacing and feedback/recovery hooks exist',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 const status=readFileSync(new URL('../public/status.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../public/workspace.css',import.meta.url),'utf8');
 const intro=readFileSync(new URL('../public/intro.css',import.meta.url),'utf8');
 const w=readFileSync(new URL('../public/workspace.js',import.meta.url),'utf8');
 assert.match(html,/<h1>From a request to a real order\.<\/h1>/);
 assert.match(status,/A foundation for every order\./);
 assert.doesNotMatch(css,/\.entry h1 br\{display:none\}/);
 assert.doesNotMatch(intro,/margin:-12px 0/);
 assert.match(w,/errorTarget:e\.currentTarget/);
 assert.match(w,/Retry section/);
 assert.match(w,/Retry connection/);
});
