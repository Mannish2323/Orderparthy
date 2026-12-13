import test from 'node:test';
import assert from 'node:assert/strict';
import {canAutoShow,mountIntro,INTRO_SEEN_KEY} from '../public/intro.js';
import {authLinkState} from '../public/account-security.js';
class Element extends EventTarget {hidden=true;}
function fixture({seen=false,motion=false,connection={},playReject=false,storageFails=false,autoShow=true}={}){
 const dialog=new Element(),video=new Element(),skip=new Element(),replay=new Element(),doc=new Element(),media=new Element();
 dialog.open=false;dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new Event('close'));};
 video.dataset={src:'/assets/orderparthy-intro-hd.mp4'};video.src='';video.pause=()=>{};video.load=()=>{};video.removeAttribute=()=>{video.src='';};video.play=()=>playReject?Promise.reject(new Error('blocked')):Promise.resolve();
 doc.hidden=false;media.matches=motion;
 const values=new Map(seen?[[INTRO_SEEN_KEY,'1']]:[]);const storage={getItem:k=>{if(storageFails)throw Error('disabled');return values.get(k);},setItem:(k,v)=>values.set(k,v)};
 let next=0;const scheduled=new Map();const timers={setTimeout:(f,n)=>{scheduled.set(++next,{f,n});return next;},clearTimeout:i=>scheduled.delete(i)};
 const controller=mountIntro({dialog,video,skip,replay,storage,document:doc,motion:media,connection,autoShow,timers});
 return {dialog,video,skip,replay,values,scheduled,controller};
}
test('auto intro respects repeat visits, reduced motion and constrained data',()=>{
 assert.equal(canAutoShow(),true);
 for(const prefs of [{seen:true},{reducedMotion:true},{saveData:true},{effectiveType:'2g'},{hidden:true}])assert.equal(canAutoShow(prefs),false);
});
test('first visit starts muted intro, marks session and closes on skip',()=>{
 const f=fixture();assert.equal(f.dialog.open,true);assert.equal(f.video.muted,true);assert.equal(f.values.get(INTRO_SEEN_KEY),'1');assert.equal(f.replay.hidden,false);
 f.skip.dispatchEvent(new Event('click'));assert.equal(f.dialog.open,false);assert.equal(f.video.src,'');assert.equal(f.scheduled.size,0);
});
test('subsequent visit does not autoplay but replay works',()=>{
 const f=fixture({seen:true});assert.equal(f.dialog.open,false);assert.equal(f.video.src,'');f.replay.dispatchEvent(new Event('click'));assert.equal(f.dialog.open,true);f.video.dispatchEvent(new Event('ended'));assert.equal(f.dialog.open,false);
});
test('recovery entry and emailed authentication links can open without an intro',()=>{
 for(const suffix of ['#forgot-password','?code=one-use-code','#type=signup&access_token=example','?error=invalid_request']){
  const state=authLinkState(new URL('https://example.invalid/'+suffix));
  assert.equal(state.handled,true);
  const f=fixture({autoShow:!state.handled});
  assert.equal(f.dialog.open,false);assert.equal(f.video.src,'');assert.equal(f.values.has(INTRO_SEEN_KEY),false);
  f.replay.dispatchEvent(new Event('click'));assert.equal(f.dialog.open,true);
 }
 assert.equal(authLinkState(new URL('https://example.invalid/#content')).handled,false);
});
test('reduced motion, save-data and blocked session storage fail open',()=>{
 for(const opts of [{motion:true},{connection:{saveData:true}},{storageFails:true}]){const f=fixture(opts);assert.equal(f.dialog.open,false);assert.equal(f.video.src,'');}
});
test('startup timeout and total playback limit are independent',()=>{
 let f=fixture();[...f.scheduled.values()].find(x=>x.n===2500).f();assert.equal(f.dialog.open,false);
 f=fixture();f.video.dispatchEvent(new Event('playing'));assert.equal([...f.scheduled.values()].some(x=>x.n===2500),false);[...f.scheduled.values()].find(x=>x.n===9000).f();assert.equal(f.dialog.open,false);
});
test('failed autoplay, media errors and Escape never trap the user',async()=>{
 let f=fixture({playReject:true});await Promise.resolve();assert.equal(f.dialog.open,false);
 f=fixture();f.video.dispatchEvent(new Event('error'));assert.equal(f.dialog.open,false);
 f=fixture();const ev=new Event('cancel',{cancelable:true});f.dialog.dispatchEvent(ev);assert.equal(ev.defaultPrevented,true);assert.equal(f.dialog.open,false);
});

test('HD clip has the exact original-video-stream asset and current markup',async()=>{
 const {readFileSync}=await import('node:fs');
 const {createHash}=await import('node:crypto');
 const file=readFileSync(new URL('../public/assets/orderparthy-intro-hd.mp4',import.meta.url));
 assert.equal(file.length,696245);
 assert.equal(file.subarray(4,8).toString(),'ftyp');
 assert.equal(createHash('sha1').update('blob '+file.length+'\0').update(file).digest('hex'),'03e4ed000c5607676a48654d4f0cb20a8d064438');
 assert.match(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),/data-src="\/assets\/orderparthy-intro-hd\.mp4" width="1080" height="1920"/);
 assert.equal(INTRO_SEEN_KEY,'orderparthy.brand-intro.v2');
});
