export const securityErrors = {
 invalid_recovery_link:'Open the latest link in the same browser that requested it, or request a new link.',
 invalid_email:'Check your email address.',
 invalid_credentials:'Email or password is incorrect.',
 same_password:'Choose a different password.',
 password_mismatch:'Enter the same password twice.',
 weak_password:'Choose a stronger password with at least 12 characters.',
 mfa_factor_exists:'Refresh security settings before adding another authenticator.',
 mfa_factor_changed:'This setup has changed. Refresh your security settings.',
 backup_required:'Verify a second authenticator before removing this one.',
 invalid_mfa_code:'Enter a fresh six-digit code from the selected authenticator.',
 mfa_unavailable:'Authenticator service unavailable. Check the setup and try again.',
 mfa_required:'Verify your authenticator to continue.',
 recent_mfa_required:'Verify again before making this change. Then review and resubmit it.',
};

export function authLinkState({ search, hash }) {
 const query = new URLSearchParams(search);
 const fragment = new URLSearchParams(hash.slice(1));
 const authCode = query.get('code');
 const linkError = fragment.has('error') || query.has('error');
 const confirmed = fragment.get('type') === 'signup' && !linkError && fragment.has('access_token');
 const forgot = hash === '#forgot-password';
 const handled = Boolean(authCode || linkError || forgot || fragment.has('access_token') ||
  fragment.has('refresh_token') || fragment.has('error_description'));
 return { authCode, linkError, confirmed, forgot, handled };
}

export function passwordField(node, { autocomplete, minLength = 1, hint = '', id = 'auth-password', label = 'Password' }) {
 const fieldName = label.toLowerCase();
 const el = node('input', {
  id, name: 'password', type: 'password', required: true, autocomplete, minLength, maxLength: 128,
  'aria-describedby': hint ? id + '-hint' : undefined,
 });
 const toggle = node('button', {
  type: 'button', class: 'secondary', 'aria-controls': id, 'aria-label': 'Show ' + fieldName,
  on: { click: () => setVisible(el.type === 'password') },
 }, 'Show');
 function setVisible(visible) {
  el.type = visible ? 'text' : 'password';
  const action = visible ? 'Hide' : 'Show';
  toggle.textContent = action;
  toggle.setAttribute('aria-label', action + ' ' + fieldName);
 }
 return {
  el,
  hide: () => setVisible(false),
  wrap: node('div', { class: 'field' }, node('label', { htmlFor: id }, label),
   node('div', { class: 'password-control' }, el, toggle),
   hint ? node('small', { id: id + '-hint' }, hint) : null),
 };
}

export function securityUI({node,txt,field,form,submit,button,show,request,boot,logout,notice,admin=false}){
 const label=f=>'Authenticator ending in '+f.id.slice(-6);
 function challenge(factors,send,caption,extra=[]){
  const select=node('select',{},factors.map(f=>node('option',{value:f.id},label(f))));
  const code=field('Six-digit authenticator code',{inputMode:'numeric',autocomplete:'one-time-code',pattern:'[0-9]{6}',maxLength:6,required:true});
  return form(async()=>{
   const value=code.el.value.trim();
   code.el.value='';
   await send({factor_id:select.value,code:value});
  },node('label',{class:'field'},'Authenticator',select),code.wrap,extra,submit(caption));
 }
 const title=text=>txt(admin?'h1':'h2',text);
 async function screen(reason='manage',enrollment=null){
  const info=await request('mfa_status');
  const pending=info.factors.filter(f=>f.status==='unverified');
  const active=info.factors.filter(f=>f.status==='verified');
  const denied=reason==='platform_access_denied';
  const manage=reason==='manage'||denied;
  const parts=[txt('p','ACCOUNT SECURITY','eyebrow'),
   title(enrollment?'Save your setup key':denied?'Founder access is not assigned':manage?'Authenticators':'Verify your authenticator')];
  if(manage)parts.push(txt('p','Account ID '+info.account_id,'security-id'));
  if(denied)parts.push(txt('p','A verified authenticator protects your account. Only a platform operator can assign the founder role.','muted'));
  if(reason==='recent_mfa_required')parts.push(txt('p',securityErrors[reason],'muted'));
  const verify=async payload=>{
   await request('mfa_verify',payload);
   show(txt('p','Checking access…'));
   await boot();
   notice('Authenticator verified.'+(reason==='recent_mfa_required'?' Review and submit your change again.':''));
  };
  const enroll=async payload=>{
   const result=await request(payload.target_id?'mfa_restart':'mfa_enroll',payload);
   await screen(reason,result);
  };
  if(enrollment){
   parts.push(txt('p','Add this time-based key in your authenticator app. Keep it private. You will only see it here.','muted'),
    txt('code',enrollment.manual_key,'manual-key'),challenge([{id:enrollment.factor_id}],verify,'Verify authenticator'));
  }else{
   if(active.length)parts.push(challenge(active,verify,'Verify authenticator'));
   if(!active.length&&!pending.length)parts.push(txt('p','Use an authenticator app to protect sign-in with a code that changes every 30 seconds.','muted'),button('Set up authenticator',()=>enroll({})));
   if(pending.length&&(manage||!active.length)){
    parts.push(txt('p','Finish setup with the key you saved, or restart setup to replace the unfinished key.','muted'),
     challenge(pending,verify,'Finish setup'));
    for(const f of pending){
     const restart=proof=>enroll({...proof,target_id:f.id});
     parts.push(active.length?challenge(active,restart,'Restart setup'):button('Restart setup',()=>restart({})));
    }
   }
   if(manage&&active.length===1&&!pending.length){
    parts.push(node('details',{},txt('summary','Add backup authenticator'),txt('p','Verify the existing authenticator first. Store the new key on a separate device.','fine'),challenge(active,enroll,'Add backup')));
   }
   if(manage&&active.length>1){
    for(const f of active){
     parts.push(node('details',{},txt('summary','Remove '+label(f).toLowerCase()),txt('p','Confirm with a different device you will keep.','fine'),
      challenge(active.filter(a=>a.id!==f.id),async proof=>{
       await request('mfa_remove',{...proof,target_id:f.id});await screen(reason);notice('Authenticator removed.');
      },'Confirm removal')));
    }
   }
   if(active.length)parts.push(txt('p','Lost a device? Use your backup authenticator. If all devices are lost, contact the operator for identity verification. A password reset keeps MFA enabled.','fine'));
  }
  parts.push(node('div',{class:'actions'},button(admin?'Check founder access':'Back to workspace',boot),button('Sign out',logout)));
  if(admin)parts.push(node('a',{href:'/'},'Business workspace'));
  show(...parts);
 }
 return {screen,challenge};
}
