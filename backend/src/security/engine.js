import { randomBytes, createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Incident } from '../models/Incident.js';
import { User, Hostel, CampusLocation, CaretakerAssignment, DutyAssignment, GuardAssignment, ReporterIdentity, ContactRequest, Investigation, Notification, IncidentHistory, Audit, IncidentEvidence } from './models.js';
import { bad, encryptIdentity, decryptIdentity } from './auth.js';
import { dutyCandidates } from './dutyMatcher.js';

export const STATUS_FLOW = Object.freeze({
  pending_review: ['reviewed','dismissed','under_review'],
  reviewed: ['under_review','assigned','resolved','dismissed'], dismissed: ['under_review'],
  submitted: ['under_review','forwarded','rejected'], under_review: ['forwarded','security_informed','action_taken','assigned','rejected'],
  forwarded: ['security_informed','action_taken','assigned','under_review','rejected'], security_informed: ['under_review','action_taken','resolved','rejected'], assigned: ['investigating','under_review','rejected'],
  investigating: ['verified','action_taken','rejected'], verified: ['action_taken','resolved','rejected'],
  action_taken: ['resolved','investigating'], resolved: ['under_review'], rejected: ['under_review'],
});
const id = v => String(v?._id ?? v ?? '');
const validId = value => mongoose.isValidObjectId(value);
export function cleanIncident(doc) {
  if (!doc) return null;
  const { trackingCodeHash, ...safe } = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  // Reporter identities are deliberately stored in a separate protected collection.
  return safe;
}
export function safeList(items) { return items.map(cleanIncident); }
export async function addAudit(actorId, action, targetId = null, details = '') {
  await Audit.create({ actorId: actorId || null, action, targetId, details: String(details).slice(0,300) });
}
export const listeners = new Map();
export function registerListener(userId, response) {
  const key=id(userId), set=listeners.get(key)??new Set(); set.add(response);listeners.set(key,set);
  response.on('close',()=>{set.delete(response);if(!set.size)listeners.delete(key);});
}
export async function notify(userIds, title, message, incidentId = null) {
  const keys=[...new Set(userIds.filter(Boolean).map(id))];
  if (!keys.length) return;
  const rows=keys.map(uid=>({userId:uid,title,message,incidentId}));
  await Notification.insertMany(rows);
  for (const key of keys.map(String)) for(const response of listeners.get(key)??[]) {
    try { response.write(`event: notification\ndata: ${JSON.stringify({title,message,incidentId})}\n\n`); } catch { /* closed */ }
  }
}
export async function notifyAdmins(title,message,incidentId) {
  const admins=await User.find({role:'admin',active:true}).select('_id').lean();
  await notify(admins.map(a=>a._id),title,message,incidentId);
}
export async function setStatus(incident, status, actorId, note='') {
  if(!STATUS_FLOW[incident.status]?.includes(status)) throw bad(409,`Cannot move ${incident.status} to ${status}`);
  const previous=incident.status;
  const changed=await Incident.findOneAndUpdate({_id:incident._id,status:previous},{$set:{status}}, {new:true,runValidators:true}).lean();
  if(!changed) throw bad(409,'Incident was changed by another user');
  await IncidentHistory.create({incidentId:incident._id,from:previous,to:status,actorId,note});
  return changed;
}
export async function createAiHistory(incidents) {
  for (const incident of incidents) {
    await IncidentHistory.updateOne({incidentId:incident._id,from:null}, {$setOnInsert:{incidentId:incident._id,to:incident.status,from:null,note:'Existing AI detection'}},{upsert:true});
  }
  if (incidents.length) await notifyAdmins('New AI surveillance alert', `${incidents.length} potential incident(s) detected; human verification required.`,incidents[0]._id);
}
export function guardMatches(duties, users, at) {
  const now=+new Date(at);
  const available=new Map(users.filter(u=>u.role==='guard'&&u.active&&u.availability==='available').map(u=>[id(u._id),u]));
  return duties.filter(d=>!d.cancelled&& +new Date(d.startAt)<=now && now<+new Date(d.endAt) && available.has(id(d.guardId)))
    .sort((a,b)=>(a.priority==='primary'?0:1)-(b.priority==='primary'?0:1) || +new Date(a.startAt)-+new Date(b.startAt));
}
export async function eligibleDuty(incident) {
  const allLocations=[]; let current=await CampusLocation.findById(incident.locationId).lean();
  while(current && allLocations.length<8) { allLocations.push(current._id);current=current.parentId?await CampusLocation.findById(current.parentId).lean():null; }
  const duties=await DutyAssignment.find({locationId:{$in:allLocations},cancelled:false,startAt:{$lte:incident.timestamp},endAt:{$gt:incident.timestamp}}).lean();
  const users=await User.find({_id:{$in:duties.map(d=>d.guardId)},role:'guard',active:true}).lean();
  const ranked=dutyCandidates(duties,users,incident.timestamp,allLocations);
  return ranked;
}
export async function routeIncident(incident) {
  const location=await CampusLocation.findById(incident.locationId).lean();
  if(!location||!location.active) throw bad(400,'Invalid campus location');
  let authorityType='admin',authorityUserId=null,reason='';
  const hostelId=location.hostelId;
  // Administrator-only (and legacy confidential) reports never enter the
  // caretaker queue. Other reports are routed by hostel/block as before.
  const administratorOnly=['admin_only','confidential'].includes(incident.privacy);
  if(hostelId && !administratorOnly) {
    authorityType='caretaker';
    const caretakers=await CaretakerAssignment.find({hostelId,active:true}).lean();
    const ancestors=[id(location._id)];
    let parent=location.parentId;
    for(let i=0;parent&&i<8;i++){const node=await CampusLocation.findById(parent).lean();if(!node)break;ancestors.push(id(node._id));parent=node.parentId;}
    const candidates=caretakers.filter(c=>!c.blockLocationId||ancestors.includes(id(c.blockLocationId)));
    candidates.sort((a,b)=>Number(Boolean(b.blockLocationId))-Number(Boolean(a.blockLocationId)) || (ancestors.indexOf(id(a.blockLocationId))-ancestors.indexOf(id(b.blockLocationId))));
    for (const a of candidates) {
      const caretaker=await User.findOne({_id:a.caretakerId,role:'caretaker',active:true,availability:{$ne:'unavailable'}}).lean();
      if(caretaker){authorityUserId=caretaker._id;break;}
    }
    if(!authorityUserId){authorityType='admin';reason='No available caretaker assigned to hostel/block';}
  }
  if(administratorOnly) reason='Reporter selected administrator-only handling';
  const updated=await Incident.findByIdAndUpdate(incident._id,{$set:{authorityType,authorityUserId,hostelId:hostelId||null,routedAt:new Date(),...(reason?{escalationReason:reason}:{})}}, {new:true}).lean();
  if(authorityUserId) await notify([authorityUserId],'New hostel incident','A complaint was routed to your hostel.',incident._id);
  else await notifyAdmins('New campus incident',reason||'A campus incident requires review.',incident._id);
  return updated;
}
export async function requireIncidentAccess(user, incident) {
  if(!incident) throw bad(404,'Incident not found');
  if(user.role==='admin') return;
  if(user.role==='caretaker' && !['admin_only','confidential'].includes(incident.privacy) && incident.authorityType==='caretaker'&&id(incident.authorityUserId)===id(user._id)) return;
  if(user.role==='guard' && await GuardAssignment.exists({incidentId:incident._id,guardId:user._id})) return;
  if(user.role==='student' && await ReporterIdentity.exists({incidentId:incident._id,studentId:user._id})) return;
  throw bad(404,'Incident not found');
}
export async function assignGuard(incident, requester, preferredGuardId = null) {
  if(requester.role==='caretaker' && !(incident.authorityType==='caretaker'&&id(incident.authorityUserId)===id(requester._id))) throw bad(403,'Not assigned to this hostel');
  if(!['admin','caretaker'].includes(requester.role)) throw bad(403,'Only authorized coordinators can assign guards');
  if(!incident.locationId) throw bad(422,'This AI incident has no location mapping; administrator must map its camera to a campus location');
  const shifts=await eligibleDuty(incident);
  if(!shifts.length) {
    await Incident.updateOne({_id:incident._id},{$set:{escalationReason:'No available guard on a matching duty shift'}});
    await notifyAdmins('Guard allocation needed','No matching guard is available for an incident.',incident._id);
    return {assigned:false,reason:'No available guard assigned to this location and incident time'};
  }
  const chosen=preferredGuardId?shifts.find(d=>id(d.guardId)===id(preferredGuardId)):shifts.find(d=>true);
  if(!chosen)throw bad(400,'Requested guard is not eligible for the incident location and time');
  const assignment=await GuardAssignment.findOneAndUpdate({incidentId:incident._id,guardId:chosen.guardId},{$setOnInsert:{incidentId:incident._id,guardId:chosen.guardId,dutyId:chosen._id,assignedBy:requester._id}},{upsert:true,new:true,setDefaultsOnInsert:true});
  if(!['assigned','investigating','verified','action_taken','resolved'].includes(incident.status)) {
    const fresh=await Incident.findById(incident._id).lean();
    if(STATUS_FLOW[fresh.status]?.includes('assigned')) await setStatus(fresh,'assigned',requester._id,'Guard duty matched at incident timestamp');
  }
  await notify([chosen.guardId],'Investigation assignment','A new incident has been assigned to your shift.',incident._id);
  await addAudit(requester._id,'guard.assigned',incident._id);
  return {assigned:true,assignment,backupCount:Math.max(0,shifts.length-1)};
}
export async function notifyReporter(incident,title,message) {
  const reporter=await ReporterIdentity.findOne({incidentId:incident._id}).lean();
  if(reporter) await notify([reporter.studentId],title,message,incident._id);
}
export function randomTrackingCode() { return randomBytes(18).toString('base64url'); }
export function trackHash(code) { return createHash('sha256').update(String(code)).digest('hex'); }
export { Incident, User, Hostel, CampusLocation, CaretakerAssignment, DutyAssignment, GuardAssignment, ReporterIdentity, ContactRequest, Investigation, Notification, IncidentHistory, Audit, IncidentEvidence, encryptIdentity, decryptIdentity, validId, id };
