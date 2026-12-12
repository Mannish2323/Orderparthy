// Bounded browser requests and safe, human-readable error feedback.
export function requestErrorText(error,labels){
 if(error?.code&&Object.hasOwn(labels,error.code))return labels[error.code];
 if(error?.code)return 'The request could not be completed. Check your connection or try again.';
 // Validation errors deliberately raised by the form remain readable; never show JS stack/type errors.
 if(error?.constructor===Error&&typeof error.message==='string'&&error.message.length<=500&&!/^(failed to fetch|load failed|networkerror|unexpected token|cannot |undefined|invalid_ai_output)/i.test(error.message))return error.message;
 return 'Something went wrong. Please try again. If it continues, reload the workspace.';
}
export async function fetchJson(url,options,{makeError,fallback='workspace_unavailable',timeoutMs=22000,fetchImpl=globalThis.fetch,timers=globalThis}={}){
 const controller=new AbortController();
 const timer=timers.setTimeout(()=>controller.abort(),timeoutMs);
 try{
  let response;
  try{response=await fetchImpl(url,{...options,signal:controller.signal});}
  catch{throw makeError(controller.signal.aborted?'request_timeout':'network_unavailable');}
  let data;
  try{data=await response.json();}
  catch{throw makeError(controller.signal.aborted?'request_timeout':fallback);}
  if(!data||typeof data!=='object'||Array.isArray(data))throw makeError(fallback);
  if(!response.ok)throw makeError(typeof data.error==='string'?data.error:fallback);
  return data;
 }finally{timers.clearTimeout(timer);}
}
