import {authLinkState} from './account-security.js';

// The actual uploaded logo clip, remuxed without video re-encoding and stripped of audio for the web.
// Fail open: no animation can block normal workspace use.
export const INTRO_SEEN_KEY='orderparthy.brand-intro.v2';
export function canAutoShow({seen=false,reducedMotion=false,saveData=false,effectiveType='',hidden=false}={}){
 return !seen&&!reducedMotion&&!saveData&&!hidden&&!['slow-2g','2g'].includes(effectiveType);
}
export function mountIntro({dialog,video,skip,replay,storage,document:doc,motion,connection,autoShow=true,timers=globalThis}){
 if(!dialog||!video||!skip||!replay||typeof dialog.showModal!=='function'||typeof video.play!=='function')return null;
 let active=null;
 const close=(state=active)=>{
  if(!state||active!==state)return;
  active=null;
  timers.clearTimeout(state.startTimer);
  timers.clearTimeout(state.endTimer);
  video.pause();
  // Remove source to stop a pending transfer. Replays may use the HTTP cache.
  video.removeAttribute('src');
  video.load();
  if(dialog.open)dialog.close();
 };
 const start=(manual=false)=>{
  if(active||dialog.open||doc.hidden)return false;
  if(!manual){
   try{
    if(!canAutoShow({seen:!!storage.getItem(INTRO_SEEN_KEY),reducedMotion:!!motion.matches,saveData:!!connection?.saveData,effectiveType:connection?.effectiveType,hidden:doc.hidden}))return false;
    storage.setItem(INTRO_SEEN_KEY,'1');
   }catch{return false;}
  }else{try{storage?.setItem(INTRO_SEEN_KEY,'1');}catch{}}
  const state={startTimer:null,endTimer:null};
  active=state;
  try{
   dialog.showModal();
   // The skip button remains enabled even while the independent session request runs.
   video.muted=true;
   video.defaultMuted=true;
   video.src=video.dataset.src;
   state.startTimer=timers.setTimeout(()=>close(state),2500);
   state.endTimer=timers.setTimeout(()=>close(state),9000);
   Promise.resolve(video.play()).catch(()=>close(state));
   return true;
  }catch{close(state);return false;}
 };
 video.addEventListener('playing',()=>{if(active)timers.clearTimeout(active.startTimer);});
 for(const event of ['ended','error','abort'])video.addEventListener(event,()=>close());
 skip.addEventListener('click',()=>close());
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(!dialog.open)close();});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)close();});
 motion?.addEventListener?.('change',e=>{if(e.matches)close();});
 replay.hidden=false;
 replay.addEventListener('click',()=>start(true));
 if(autoShow)start(false);
 return {start,close};
}
if(typeof document!=='undefined'){
 let storage;try{storage=window.sessionStorage;}catch{}
 mountIntro({dialog:document.getElementById('brand-intro'),video:document.getElementById('brand-video'),skip:document.getElementById('skip-intro'),replay:document.getElementById('replay-intro'),storage,document,motion:window.matchMedia('(prefers-reduced-motion: reduce)'),connection:navigator.connection,autoShow:!authLinkState(location).handled});
}
