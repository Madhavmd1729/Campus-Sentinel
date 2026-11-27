import { apiClient, toApiError } from '../services/apiClient.js';
apiClient.defaults.withCredentials = true;
export async function request(method,path,body,config={}) {
  try { const res=await apiClient.request({method,url:path,data:body,...config}); return res.data; }
  catch(e){ const err=toApiError(e);throw Error(err.message); }
}
export const get = p=>request('get',p);
export const post = (p,body)=>request('post',p,body);
export const patch = (p,body)=>request('patch',p,body);
export function friendlyTime(t){ if(!t)return '—';const d=new Date(t);return Number.isNaN(+d)?'—':d.toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}); }
