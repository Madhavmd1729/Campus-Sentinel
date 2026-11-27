import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { maybeUser, authenticate, allow, bad } from './auth.js';
import { Incident, User, CampusLocation, ReporterIdentity, IncidentEvidence, IncidentHistory, encryptIdentity, routeIncident, cleanIncident, randomTrackingCode, trackHash, notifyReporter, addAudit, id } from './engine.js';

const router=Router();
const accepted=new Set(['image/jpeg','image/png','application/pdf']);
const storageDir=path.resolve(process.cwd(),'storage','report-evidence');
const upload=multer({storage:multer.diskStorage({destination:async(_req,_file,cb)=>{try{await fs.mkdir(storageDir,{recursive:true});cb(null,storageDir);}catch(e){cb(e);}},filename:(_req,_file,cb)=>cb(null,randomUUID())}),limits:{fileSize:10*1024*1024,files:1},fileFilter:(_req,file,cb)=>cb(null,accepted.has(file.mimetype))});
function receive(req,res,next){upload.single('evidence')(req,res,(err)=>{if(err)return next(bad(400,err.code==='LIMIT_FILE_SIZE'?'Evidence must be smaller than 10 MB':'Invalid attachment'));next();});}
async function safeRemove(req){if(req.file?.path)await fs.rm(req.file.path,{force:true}).catch(()=>{});}
async function verifyMagic(req){
  if(!req.file)return;
  const fh=await fs.open(req.file.path,'r');const b=Buffer.alloc(8);try{await fh.read(b,0,8,0)}finally{await fh.close()}
  const jpeg=b[0]===255&&b[1]===216&&b[2]===255;
  const png=b.equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const pdf=b.subarray(0,5).toString()==='%PDF-';
  if(!((req.file.mimetype==='image/jpeg'&&jpeg)||(req.file.mimetype==='image/png'&&png)||(req.file.mimetype==='application/pdf'&&pdf)))throw bad(400,'Evidence file content does not match its type');
}
const allowedTypes=new Set(['smoking','fighting','harassment','unauthorized_movement','suspicious_activity','other','restricted_zone']);
const attempts=new Map();
function limitAnonymous(req,_res,next){const key=req.ip||'anonymous',now=Date.now(),entry=attempts.get(key)||{time:now,count:0};if(now-entry.time>3600000){entry.time=now;entry.count=0;}entry.count++;attempts.set(key,entry);if(attempts.size>50000)attempts.clear();if(entry.count>20)return next(bad(429,'Rate limit exceeded'));next();}
async function submit(req,res,anonymous){
  try{
    await verifyMagic(req);
    const {incidentType,locationId,incidentAt,description,block,roomNumber,privacy='private'}=req.body||{};
    if(!allowedTypes.has(incidentType)||!locationId||!description||typeof description!=='string'||description.trim().length<10||description.length>4000)throw bad(400,'Valid category, location, and description (10-4000 chars) required');
    const when=new Date(incidentAt);
    if(!incidentAt||Number.isNaN(+when)||+when>Date.now()+10*60*1000||+when<Date.now()-365*86400000)throw bad(400,'Incident date/time is invalid');
    const loc=await CampusLocation.findOne({_id:locationId,active:true}).lean().catch(()=>null);
    if(!loc)throw bad(400,'Unknown location');
    if(!anonymous&&!['private','shared','admin_only','standard','confidential'].includes(privacy))throw bad(400,'Invalid privacy setting');
    const tracking=anonymous?randomTrackingCode():null;
    const document={source:'student',incidentType,locationId:loc._id,hostelId:loc.hostelId||null, timestamp:when,reportedAt:new Date(),description:description.trim(),block:typeof block==='string'?block.slice(0,100):undefined,roomNumber:typeof roomNumber==='string'?roomNumber.slice(0,30):undefined,privacy:anonymous?'anonymous':privacy,status:'submitted',eventKey:randomUUID(), ...(anonymous?{trackingCodeHash:trackHash(tracking)}:{})};
    const incident=await Incident.create(document);
    // Reporter identity stored only for authenticated, non-anonymous complaints.
    if(!anonymous){
      await ReporterIdentity.create({incidentId:incident._id,studentId:req.user._id,privacy, encryptedIdentity:encryptIdentity(JSON.stringify({name:req.user.name,email:req.user.email}))});
    }
    await IncidentHistory.create({incidentId:incident._id,to:'submitted',from:null,actorId:anonymous?null:req.user._id,note:'Report received'});
    if(req.file)await IncidentEvidence.create({incidentId:incident._id,filename:req.file.filename,mime:req.file.mimetype,size:req.file.size});
    const routed=await routeIncident(incident);
    res.status(201).json({incident:cleanIncident(routed), ...(anonymous?{trackingCode:tracking}:{})});
  }catch(err){await safeRemove(req);throw err;}
}
router.get('/locations',async(_req,res)=>res.json({items:await CampusLocation.find({active:true}).select('name code kind hostelId parentId').sort({name:1}).lean()}));
router.post('/anonymous',limitAnonymous,receive,async(req,res)=>submit(req,res,true));
router.post('/',authenticate,allow('student'),receive,async(req,res)=>submit(req,res,false));
router.get('/mine',authenticate,allow('student'),async(req,res)=>{
  const identities=await ReporterIdentity.find({studentId:req.user._id}).select('incidentId').lean();
  const items=await Incident.find({_id:{$in:identities.map(i=>i.incidentId)}}).sort({createdAt:-1}).limit(200).lean();
  res.json({items:items.map(cleanIncident)});
});
router.post('/track',limitAnonymous,async(req,res)=>{
  const code=req.body?.trackingCode;
  if(typeof code!=='string'||!/^[-_A-Za-z0-9]{24}$/.test(code))throw bad(404,'Tracking code not found');
  const incident=await Incident.findOne({privacy:'anonymous',trackingCodeHash:trackHash(code)}).select('incidentType timestamp description status createdAt updatedAt locationId authorityType resolutionNotes').lean();
  if(!incident)throw bad(404,'Tracking code not found');
  res.json({incident});
});
export const reportRoutes=router;
export const receiveEvidence=receive;
export const verifyEvidenceMagic=verifyMagic;
export const removeEvidence=safeRemove;
export const evidencePath=storageDir;
