import { useEffect,useState } from 'react';
import { Link,useParams } from 'react-router';
import { get,post,patch,friendlyTime } from './api.js';
import { Notice,Loading,usePortal } from './Portal.jsx';

const privacyLabel=value=>({private:'Identity private',shared:'Identity shared with assigned authority',admin_only:'Administrator-only complaint',confidential:'Administrator-only complaint',standard:'Identity private',anonymous:'Anonymous report'}[value]||'Identity private');

export function IncidentList(){
 const {user}=usePortal();const [items,setItems]=useState(null),[error,setError]=useState('');
 useEffect(()=>{get('/incidents?limit=100').then(r=>setItems(r.items)).catch(e=>setError(e.message))},[]);
 return <section className="cs-panel"><h1>{user.role==='caretaker'?'Complaint register':'Central incidents'}</h1><p className="cs-muted">{user.role==='caretaker'?'Only complaints routed to your assigned hostel or block appear here.':'AI alerts and student complaints are managed in one auditable register.'}</p><Notice error={error}/>{!items?<Loading/>:<table><thead><tr><th>Source</th><th>Category</th><th>Incident time</th><th>Privacy</th><th>Status</th><th>Case</th></tr></thead><tbody>{items.map(i=><tr key={i._id}><td>{i.source||'ai'}</td><td>{i.incidentType?.replaceAll('_',' ')}</td><td>{friendlyTime(i.timestamp)}</td><td>{i.source==='student'?privacyLabel(i.privacy):'—'}</td><td>{i.status?.replaceAll('_',' ')}</td><td><Link to={`/incidents/${i._id}`}>Open</Link></td></tr>)}</tbody></table>}</section>;
}

export function IncidentDetail(){
 const {id}=useParams(),{user}=usePortal();
 const [evidence,setEvidence]=useState([]),[incident,setIncident]=useState(null),[history,setHistory]=useState([]),[contact,setContact]=useState({items:[]}),[error,setError]=useState(''),[message,setMessage]=useState(''),[status,setStatusValue]=useState('under_review'),[note,setNote]=useState(''),[contactMessage,setContactMessage]=useState('');
 async function load(){try{const [item,h,e,c]=await Promise.all([get(`/incidents/${id}`),get(`/incidents/${id}/history`),get(`/incidents/${id}/evidence`),get(`/incidents/${id}/contact-requests`)]);setIncident(item);setHistory(h.items);setEvidence(e.items);setContact(c);setError('')}catch(e){setError(e.message)}}
 useEffect(()=>{load()},[id]);
 async function updateStatus(e){e.preventDefault();try{await patch(`/incidents/${id}/status`,{status,note});setMessage('Status updated');setNote('');await load()}catch(e){setError(e.message)}}
 async function requestContact(e){e.preventDefault();try{await post(`/incidents/${id}/contact-requests`,{message:contactMessage});setMessage('Contact request sent to the student');setContactMessage('');await load()}catch(e){setError(e.message)}}
 async function respond(requestId,nextStatus){try{await patch(`/incidents/${id}/contact-requests/${requestId}`,{status:nextStatus});setMessage(`Contact request ${nextStatus}`);await load()}catch(e){setError(e.message)}}
 const statusOptions=user.role==='caretaker'?['under_review','forwarded','security_informed','action_taken']:['under_review','forwarded','security_informed','action_taken','resolved','rejected'];
 return <section className="cs-panel"><Link to={user.role==='student'?'/student':'/incidents'}>← Back to complaints</Link><Notice error={error} success={message}/>{!incident?<Loading/>:<>
  <h1>{incident.incidentType?.replaceAll('_',' ')} · {incident.source||'ai'}</h1>
  <p><strong>Status:</strong> {incident.status?.replaceAll('_',' ')} · <strong>Incident time:</strong> {friendlyTime(incident.timestamp)}</p>
  <p>{incident.description}</p>
  <p>Location: {incident.locationId||incident.cameraName||'Not mapped'} · Authority: {incident.authorityType||'admin'}</p>
  {incident.source==='student'&&<p><strong>Privacy:</strong> {privacyLabel(incident.privacy)}</p>}
  {incident.source!=='student'&&<p>Model: {incident.modelName} · Confidence: {Number.isFinite(incident.confidence)?`${Math.round(incident.confidence*100)}%`:'—'}</p>}

  {incident.source==='student'&&<section className="cs-panel"><h2>Student contact and consent</h2>
   {user.role==='student'&&<>{incident.privacy==='shared'&&<p className="cs-success">You chose to share your identity with the assigned authority.</p>}{contact.items.length===0&&incident.privacy!=='shared'&&<p className="cs-muted">No authority has requested your contact details.</p>}{contact.items.map(r=><article className="contact-request" key={r._id}><p><strong>{r.requester.name}</strong> ({r.requester.role}) requested permission to contact you.</p><p>{r.message}</p><p>Status: <strong>{r.status}</strong></p>{r.status==='pending'&&<div className="contact-actions"><button onClick={()=>respond(r._id,'approved')}>Approve and share details</button><button className="button-secondary" onClick={()=>respond(r._id,'declined')}>Decline</button></div>}</article>)}</>}
   {user.role!=='student'&&<>{contact.contact?<p className="cs-success"><strong>Contact approved:</strong> {contact.contact.name} · <a href={`mailto:${contact.contact.email}`}>{contact.contact.email}</a></p>:<p className="cs-muted">The reporter's identity is hidden. Request permission only when direct contact or a meeting is necessary.</p>}{contact.items.map(r=><p key={r._id}><strong>{r.requester.name}:</strong> {r.message} — {r.status}</p>)}{contact.canRequest&&<form className="cs-form" onSubmit={requestContact}><label>Reason contact is needed<textarea minLength="10" maxLength="500" required value={contactMessage} onChange={e=>setContactMessage(e.target.value)} placeholder="Explain what information or meeting is required."/></label><button>Request contact details</button></form>}</>}
  </section>}

  <div className="cs-grid"><article className="cs-panel"><h2>Status history</h2>{history.map(h=><p key={h._id}>{friendlyTime(h.createdAt)} — {(h.from||'Start').replaceAll('_',' ')} → {h.to.replaceAll('_',' ')} {h.note&&`(${h.note})`}</p>)}</article><article className="cs-panel"><h2>Evidence</h2>{evidence.length===0?<p className="cs-muted">No evidence attached</p>:evidence.map((e,n)=><p key={n}><a target="_blank" rel="noreferrer" href={`/api/incidents/${id}/evidence/${n}`}>View evidence {n+1} ({e.mime})</a></p>)}</article></div>

  {['admin','caretaker'].includes(user.role)&&<form className="cs-panel cs-form" onSubmit={updateStatus}><h2>Update complaint</h2><label>Status<select value={status} onChange={e=>setStatusValue(e.target.value)}>{statusOptions.map(s=><option value={s} key={s}>{s.replaceAll('_',' ')}</option>)}</select></label><label>Action note<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Example: Campus security staff informed by phone"/></label><button>Save update</button></form>}
 </>}</section>;
}
