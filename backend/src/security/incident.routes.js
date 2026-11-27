import { Router } from 'express';
import fs from 'node:fs';
import { authenticate, allow, bad } from './auth.js';
import { Incident, User, CampusLocation, DutyAssignment, GuardAssignment, ContactRequest, Investigation, Notification, ReporterIdentity, IncidentHistory, IncidentEvidence, Audit, cleanIncident, requireIncidentAccess, eligibleDuty, assignGuard, setStatus, notifyAdmins, notifyReporter, addAudit, id, validId, decryptIdentity, notify, registerListener } from './engine.js';
import { evidencePath,receiveEvidence,verifyEvidenceMagic,removeEvidence } from './reports.routes.js';
import { getEvidenceStream } from '../services/aiService.client.js';

export const incidentRoutes=Router();
incidentRoutes.use(authenticate);
const parseId=x=>{if(!validId(x))throw bad(400,'Invalid incident ID');return x;};
const load=async(idValue)=>{parseId(idValue);const item=await Incident.findById(idValue).lean();if(!item)throw bad(404,'Incident not found');return item;};

incidentRoutes.get('/stats',allow('admin'),async(_req,res)=>{
  const [byStatus,byType,bySource,total]=await Promise.all([
    Incident.aggregate([{$group:{_id:'$status',count:{$sum:1}}}]),Incident.aggregate([{$group:{_id:'$incidentType',count:{$sum:1}}}]),Incident.aggregate([{$group:{_id:'$source',count:{$sum:1}}}]),Incident.countDocuments(),
  ]);
  const obj=list=>Object.fromEntries(list.map(x=>[x._id||'ai',x.count]));
  res.json({total,byStatus:obj(byStatus),byType:obj(byType),bySource:obj(bySource)});
});
incidentRoutes.get('/',async(req,res)=>{
  const {status,type,cameraId}=req.query;
  const filter={};
  if(status)filter.status=status;
  if(type)filter.incidentType=type;
  if(cameraId)filter.cameraId=cameraId;
  const page=Math.min(10000,Math.max(1,Number.parseInt(req.query.page,10)||1)),limit=Math.min(200,Math.max(1,Number.parseInt(req.query.limit,10)||50));
  if(req.user.role==='student'){
    const ids=await ReporterIdentity.find({studentId:req.user._id}).select('incidentId').lean();
    filter._id={$in:ids.map(x=>x.incidentId)};
  }else if(req.user.role==='caretaker') {
    filter.authorityUserId=req.user._id;
    filter.privacy={$nin:['admin_only','confidential']};
  }else if(req.user.role==='guard'){
    const ids=await GuardAssignment.find({guardId:req.user._id}).select('incidentId').lean();
    filter._id={$in:ids.map(x=>x.incidentId)};
  }
  const [items,total]=await Promise.all([Incident.find(filter).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),Incident.countDocuments(filter)]);
  res.json({items:items.map(cleanIncident),total,page,limit});
});
incidentRoutes.get('/:id/history',async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  res.json({items:await IncidentHistory.find({incidentId:item._id}).select('from to note createdAt').sort({createdAt:1}).lean()});
});
incidentRoutes.get('/:id',async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  res.json(cleanIncident(item));
});
incidentRoutes.get('/:id/contact-requests',async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const identity=await ReporterIdentity.findOne({incidentId:item._id}).select('+encryptedIdentity').lean();
  const requests=identity?await ContactRequest.find({incidentId:item._id}).populate('requesterId','name role').sort({createdAt:-1}).lean():[];
  let contact=null;
  if(identity && req.user.role!=='student') {
    const explicitlyShared=item.privacy==='shared';
    const approvedForUser=requests.some(r=>r.status==='approved'&&id(r.requesterId)===id(req.user._id));
    if(explicitlyShared||approvedForUser) contact=JSON.parse(decryptIdentity(identity.encryptedIdentity));
  }
  res.set('Cache-Control','no-store').json({
    privacy:item.privacy,
    contact,
    canRequest:Boolean(identity)&&req.user.role!=='student'&&item.privacy!=='shared'&&!requests.some(r=>r.status==='pending'&&id(r.requesterId)===id(req.user._id)),
    items:requests.map(r=>({_id:r._id,message:r.message,status:r.status,createdAt:r.createdAt,respondedAt:r.respondedAt,requester:{id:id(r.requesterId),name:r.requesterId?.name||'Authority',role:r.requesterId?.role||'authority'},mine:id(r.requesterId)===id(req.user._id)})),
  });
});
incidentRoutes.post('/:id/contact-requests',allow('admin','caretaker'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  if(item.source!=='student'||item.privacy==='anonymous')throw bad(400,'Contact requests are only available for signed-in student reports');
  if(item.privacy==='shared')throw bad(409,'The student already chose to share contact details');
  const message=typeof req.body?.message==='string'?req.body.message.trim():'';
  if(message.length<10||message.length>500)throw bad(400,'Please explain why contact is needed (10-500 characters)');
  const identity=await ReporterIdentity.findOne({incidentId:item._id}).lean();
  if(!identity)throw bad(404,'Reporter account not found');
  const existing=await ContactRequest.findOne({incidentId:item._id,requesterId:req.user._id,status:'pending'});
  if(existing)throw bad(409,'A contact request is already awaiting the student response');
  const request=await ContactRequest.create({incidentId:item._id,requesterId:req.user._id,studentId:identity.studentId,message});
  await notify([identity.studentId],'Contact details requested',`${req.user.name} requested permission to contact you about a complaint.`,item._id);
  await addAudit(req.user._id,'contact.requested',item._id);
  res.status(201).json({request:{_id:request._id,status:request.status,message:request.message,createdAt:request.createdAt}});
});
incidentRoutes.patch('/:id/contact-requests/:requestId',allow('student'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const status=req.body?.status;
  if(!['approved','declined'].includes(status))throw bad(400,'Response must be approved or declined');
  const request=await ContactRequest.findOne({_id:parseId(req.params.requestId),incidentId:item._id,studentId:req.user._id,status:'pending'});
  if(!request)throw bad(404,'Pending contact request not found');
  request.status=status;request.respondedAt=new Date();await request.save();
  await notify([request.requesterId],`Contact request ${status}`,`The student ${status} your request for contact details.`,item._id);
  await addAudit(req.user._id,`contact.${status}`,item._id);
  res.json({request:{_id:request._id,status:request.status,respondedAt:request.respondedAt}});
});
incidentRoutes.patch('/:id/review',allow('admin'),async(req,res)=>{
  const item=await load(req.params.id);
  const {status,note=''}=req.body||{};
  if(!['reviewed','dismissed','pending_review'].includes(status)||typeof note!=='string'||note.length>1000)throw bad(400,'Invalid review');
  const next=await setStatus(item,status,req.user._id,note);
  await Incident.updateOne({_id:item._id},{$set:{'review.reviewedAt':new Date(),'review.note':note}});
  await notifyReporter(next,'Incident review updated',`Your report was marked ${status}.`);
  res.json(cleanIncident({...next,review:{reviewedAt:new Date(),note}}));
});
incidentRoutes.patch('/:id/status',allow('admin','caretaker'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const {status,note='',resolutionNotes='',actionTaken=''}=req.body||{};
  if(typeof note!=='string'||note.length>2000||typeof resolutionNotes!=='string'||resolutionNotes.length>4000||typeof actionTaken!=='string'||actionTaken.length>4000)throw bad(400,'Invalid notes');
  if(req.user.role==='caretaker'&&!['under_review','forwarded','security_informed','action_taken'].includes(status))throw bad(403,'Only administrators can close cases');
  const changed=await setStatus(item,status,req.user._id,note);
  const patch={};if(resolutionNotes)patch.resolutionNotes=resolutionNotes;if(actionTaken)patch.actionTaken=actionTaken;
  if(Object.keys(patch).length)await Incident.updateOne({_id:item._id},{$set:patch});
  await notifyReporter(changed,'Complaint status updated',`Your incident status is now ${status.replaceAll('_',' ')}.`);
  await notifyAdmins('Investigation update',`Incident moved to ${status}.`,item._id);
  res.json(cleanIncident({...changed,...patch}));
});
incidentRoutes.get('/:id/eligible-guards',allow('admin','caretaker'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const shifts=item.locationId?await eligibleDuty(item):[];
  const users=await User.find({_id:{$in:shifts.map(s=>s.guardId)}}).select('name guardId').lean();
  const nameMap=new Map(users.map(u=>[id(u._id),u]));
  res.json({items:shifts.map(d=>({guardId:id(d.guardId),name:nameMap.get(id(d.guardId))?.name||'Guard',priority:d.priority,locationId:d.locationId}))});
});
incidentRoutes.post('/:id/assign',allow('admin','caretaker'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  res.json(await assignGuard(item,req.user,req.body?.guardId||null));
});
incidentRoutes.get('/:id/assignments',allow('admin','caretaker','guard'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const assignments=await GuardAssignment.find({incidentId:item._id}).populate('guardId','name guardId phone').sort({createdAt:1}).lean();
  res.json({items:assignments});
});
incidentRoutes.patch('/:id/guard-progress',allow('guard'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const state=req.body?.state;
  const transitions={assigned:['accepted'],accepted:['on_the_way'],on_the_way:['arrived'],arrived:['completed']};
  const assignment=await GuardAssignment.findOne({incidentId:item._id,guardId:req.user._id});
  if(!assignment||!transitions[assignment.state]?.includes(state))throw bad(409,'Invalid guard progress transition');
  assignment.state=state;assignment.stateUpdatedAt=new Date();await assignment.save();
  if(state==='accepted' && ['assigned'].includes(item.status)) await setStatus(item,'investigating',req.user._id,'Guard accepted assignment');
  await notifyAdmins('Guard progress',`Guard marked ${state.replaceAll('_',' ')}.`,item._id);
  res.json({assignment});
});
incidentRoutes.post('/:id/investigations',allow('guard'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const {verification,findings,actionTaken=''}=req.body||{};
  if(!['substantiated','unsubstantiated','inconclusive'].includes(verification)||typeof findings!=='string'||findings.trim().length<10||findings.length>4000||typeof actionTaken!=='string'||actionTaken.length>4000)throw bad(400,'Verification and detailed findings required');
  const report=await Investigation.create({incidentId:item._id,guardId:req.user._id,verification,findings:findings.trim(),actionTaken});
  await Incident.updateOne({_id:item._id},{$set:{verification,actionTaken}});
  const fresh=await Incident.findById(item._id).lean();
  if(fresh.status==='investigating')await setStatus(fresh,'verified',req.user._id,'Guard submitted investigation');
  await notifyAdmins('Investigation submitted','A guard submitted investigation findings.',item._id);
  res.status(201).json({report});
});
incidentRoutes.post('/:id/investigations/:reportId/evidence',allow('guard'),receiveEvidence,async(req,res)=>{
  try {
    const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
    const report=await Investigation.findOne({_id:parseId(req.params.reportId),incidentId:item._id,guardId:req.user._id});
    if(!report)throw bad(404,'Investigation not found');
    if(!req.file)throw bad(400,'Evidence file required');
    await verifyEvidenceMagic(req);
    await IncidentEvidence.create({incidentId:item._id,filename:req.file.filename,mime:req.file.mimetype,size:req.file.size});
    report.evidence.push({filename:req.file.filename,mime:req.file.mimetype,size:req.file.size});
    await report.save();
    await notifyAdmins('Investigation evidence added','A guard uploaded investigation evidence.',item._id);
    res.status(201).json({ok:true});
  }catch(e){await removeEvidence(req);throw e;}
});
incidentRoutes.get('/:id/investigations',allow('admin','caretaker','guard'),async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  res.json({items:await Investigation.find({incidentId:item._id}).populate('guardId','name guardId').sort({createdAt:-1}).lean()});
});
incidentRoutes.get('/:id/evidence',async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  if(item.source==='student'){ const docs=await IncidentEvidence.find({incidentId:item._id}).sort({createdAt:1}).select('mime size').lean();return res.json({items:docs}); }
  res.json({items:(item.evidence||[]).map(e=>({mime:'image/jpeg',timeSeconds:e.timeSeconds}))});
});
incidentRoutes.get('/:id/evidence/:index',async(req,res)=>{
  const item=await load(req.params.id);await requireIncidentAccess(req.user,item);
  const n=Number(req.params.index);
  if(!Number.isInteger(n)||n<0)throw bad(400,'Invalid evidence index');
  if(item.source==='student') {
    const evidences=await IncidentEvidence.find({incidentId:item._id}).sort({createdAt:1}).lean();
    const evidence=evidences[n];if(!evidence)throw bad(404,'Evidence not found');
    res.set('Content-Type',evidence.mime);res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');res.set('Content-Disposition','inline');
    return fs.createReadStream(`${evidencePath}/${evidence.filename}`).pipe(res);
  }
  const evidence=item.evidence?.[n];
  if(!evidence?.imageFile)throw bad(404,'AI evidence not available');
  const upstream=await getEvidenceStream(item.videoId,evidence.imageFile);
  res.set('Content-Type','image/jpeg');res.set('Cache-Control','private, no-store');
  return upstream.data.pipe(res);
});
incidentRoutes.get('/:id/reporter',allow('admin'),async(req,res)=>{
  const item=await load(req.params.id);
  if(!req.user.canViewConfidential)throw bad(403,'Explicit confidential-data permission required');
  const encrypted=await ReporterIdentity.findOne({incidentId:item._id}).select('+encryptedIdentity');
  if(!encrypted)throw bad(404,'No reporter identity exists (possibly anonymous)');
  await addAudit(req.user._id,'reporter.identity.view',item._id,'Sensitive identity disclosed to authorized administrator');
  res.set('Cache-Control','no-store');res.json({reporter:JSON.parse(decryptIdentity(encrypted.encryptedIdentity))});
});
export const notificationRoutes=Router();
notificationRoutes.use(authenticate);
notificationRoutes.get('/',async(req,res)=>res.json({items:await Notification.find({userId:req.user._id}).sort({createdAt:-1}).limit(100).lean()}));
notificationRoutes.post('/:id/read',async(req,res)=>{
  const item=await Notification.findOneAndUpdate({_id:parseId(req.params.id),userId:req.user._id},{$set:{readAt:new Date()}},{new:true});
  if(!item)throw bad(404,'Notification not found');res.json({item});
});
notificationRoutes.get('/stream',async(req,res)=>{
  res.status(200).set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
  res.flushHeaders();res.write(': connected\n\n');registerListener(req.user._id,res);
});
export const dutyRoutes=Router();
dutyRoutes.use(authenticate,allow('guard'));
dutyRoutes.get('/mine',async(req,res)=>res.json({items:await DutyAssignment.find({guardId:req.user._id,cancelled:false}).populate('locationId','name code kind').sort({startAt:-1}).limit(100).lean()}));
export const analyticsRoutes=Router();
analyticsRoutes.use(authenticate,allow('admin'));
analyticsRoutes.get('/',async(req,res)=>{
  const [byStatus,bySource,byLocation,byType]=await Promise.all([
    Incident.aggregate([{$group:{_id:'$status',total:{$sum:1}}}]),
    Incident.aggregate([{$group:{_id:'$source',total:{$sum:1}}}]),
    Incident.aggregate([{$match:{locationId:{$ne:null}}},{$group:{_id:'$locationId',total:{$sum:1}}},{$sort:{total:-1}},{$limit:20}]),
    Incident.aggregate([{$group:{_id:'$incidentType',total:{$sum:1}}}]),
  ]);res.json({byStatus,bySource,byLocation,byType});
});

analyticsRoutes.get('/export.csv',async(_req,res)=>{
  const docs=await Incident.find().sort({createdAt:-1}).limit(5000).select('source incidentType status timestamp locationId authorityType verification').lean();
  const escape=v=>'"'+String(v??'').replaceAll('"','""').replace(/^[=+@\-]/,"'$&")+'"';
  const header=['source','incidentType','status','timestamp','locationId','authorityType','verification'];
  const lines=[header.join(','),...docs.map(d=>header.map(k=>escape(d[k] instanceof Date?d[k].toISOString():d[k])).join(','))];
  res.type('text/csv').attachment('campus-sentinel-incident-report.csv').send(lines.join('\r\n'));
});
