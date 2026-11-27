import { useEffect,useState } from 'react';
import { Link } from 'react-router';
import { get, post, friendlyTime } from './api.js';
import { Notice,usePortal,Loading } from './Portal.jsx';
const categories=[['smoking','Smoking'],['fighting','Fighting'],['harassment','Harassment'],['unauthorized_movement','Unauthorized movement'],['suspicious_activity','Suspicious activity'],['restricted_zone','Restricted zone'],['other','Other']];
export function ReportForm({anonymous=false}){
  const [locations,setLocations]=useState([]),[error,setError]=useState(''),[result,setResult]=useState(null),[saving,setSaving]=useState(false),[file,setFile]=useState(null);
  const [form,setForm]=useState({incidentType:'smoking',locationId:'',incidentAt:'',description:'',block:'',roomNumber:'',privacy:'private'});
  useEffect(()=>{get('/reports/locations').then(r=>setLocations(r.items)).catch(e=>setError(e.message))},[]);
  async function submit(e){e.preventDefault();setSaving(true);setError('');try{
    const data=new FormData();for(const [k,v] of Object.entries(form))if(!anonymous||k!=='privacy')data.append(k,k==='incidentAt'?new Date(v).toISOString():v);
    if(file)data.append('evidence',file);
    const res=await post(anonymous?'/reports/anonymous':'/reports',data);setResult(res);
  }catch(e){setError(e.message)}finally{setSaving(false)}}
  if(result)return <section className="cs-panel"><h2>Report received</h2><p>Your report was created. Status: {result.incident.status.replaceAll('_',' ')}.</p>{anonymous&&<p><strong>Save this tracking code:</strong> <code>{result.trackingCode}</code><button onClick={()=>navigator.clipboard?.writeText(result.trackingCode)}>Copy</button><br/>It cannot be recovered if lost. We did not collect an account identity.</p>}<p><Link to={anonymous?'/anonymous':'/student'}>Continue</Link></p></section>;
  return <section className="cs-panel"><h1>{anonymous?'Anonymous incident report':'Submit student complaint'}</h1><p className="cs-muted">AI cameras are not required. Reports go to an authority based on location. {anonymous?'Do not enter your name or identifying details.':''}</p><form className="cs-form" onSubmit={submit}>
    <label>Incident category<select value={form.incidentType} onChange={e=>setForm({...form,incidentType:e.target.value})}>{categories.map(([value,title])=><option key={value} value={value}>{title}</option>)}</select></label>
    <label>Campus location<select required value={form.locationId} onChange={e=>setForm({...form,locationId:e.target.value})}><option value="">Select location</option>{locations.map(l=><option key={l._id} value={l._id}>{l.name}</option>)}</select></label>
    <label>Date and time of incident<input type="datetime-local" required value={form.incidentAt} onChange={e=>setForm({...form,incidentAt:e.target.value})}/></label>
    <label>Hostel block (optional)<input maxLength={100} value={form.block} onChange={e=>setForm({...form,block:e.target.value})}/></label>
    <label>Room number (optional)<input maxLength={30} value={form.roomNumber} onChange={e=>setForm({...form,roomNumber:e.target.value})}/></label>
    <label>Description<textarea minLength={10} maxLength={4000} rows={5} required value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
    {!anonymous&&<label>Privacy and contact<select value={form.privacy} onChange={e=>setForm({...form,privacy:e.target.value})}><option value="private">Keep my identity private (recommended)</option><option value="shared">Share my identity with the assigned authority</option><option value="admin_only">Administrator-only complaint</option></select><small className="field-help">For private reports, an authority may request your permission to contact you. You can approve or decline without resubmitting.</small></label>}
    <label>Optional evidence (JPG, PNG or PDF, 10 MB max)<input type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
    <Notice error={error}/><button disabled={saving||!locations.length}>{saving?'Sending…':'Submit report'}</button>
  </form></section>;
}
export function StudentPage(){
  const [items,setItems]=useState(null),[error,setError]=useState('');
  useEffect(()=>{get('/reports/mine').then(r=>setItems(r.items)).catch(e=>setError(e.message))},[]);
  return <section className="cs-panel"><h1>My complaints</h1><Link className="cs-link-button" to="/report">+ Submit new complaint</Link><Notice error={error}/>{!items?<Loading/>:<table><thead><tr><th>Type</th><th>Incident time</th><th>Current status</th><th>Details</th></tr></thead><tbody>{items.map(i=><tr key={i._id}><td>{i.incidentType}</td><td>{friendlyTime(i.timestamp)}</td><td>{i.status?.replaceAll('_',' ')}</td><td><Link to={`/incidents/${i._id}`}>View</Link></td></tr>)}</tbody></table>}</section>;
}
export function AnonymousPage(){const [code,setCode]=useState(''),[result,setResult]=useState(null),[error,setError]=useState('');async function track(e){e.preventDefault();try{setResult((await post('/reports/track',{trackingCode:code})).incident);setError('')}catch(e){setError(e.message)}}return <main className="cs-guest"><p><Link to="/login">Sign in</Link></p><ReportForm anonymous/><section className="cs-panel"><h2>Track an anonymous complaint</h2><form onSubmit={track}><label>Tracking code<input value={code} onChange={e=>setCode(e.target.value)} required/></label><button>Track</button></form><Notice error={error}/>{result&&<p>Status: <strong>{result.status}</strong> · {result.incidentType} · {friendlyTime(result.timestamp)}</p>}</section></main>}
