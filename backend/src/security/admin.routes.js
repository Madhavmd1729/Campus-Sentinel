import { Router } from 'express';
import { hashPassword, safeUser, bad, allow } from './auth.js';
import { User, Hostel, CampusLocation, RestrictedArea, CaretakerAssignment, DutyAssignment, Audit } from './models.js';
import { addAudit, id, validId } from './engine.js';

export const adminRoutes=Router();
adminRoutes.use(allow('admin'));
const onlyString=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const validEmail=e=>typeof e==='string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const validateOid=v=>{if(!validId(v))throw bad(400,'Invalid ID');return v;};
adminRoutes.get('/users',async(req,res)=>{
  const filter=req.query.role?{role:req.query.role}:{};
  res.json({items:(await User.find(filter).sort({role:1,name:1}).lean()).map(safeUser)});
});
adminRoutes.post('/users',async(req,res)=>{
  const {role,name,email,password,phone,guardId,officeLocation,canViewConfidential}=req.body||{};
  if(!['caretaker','admin'].includes(role)||!onlyString(name,100)||!validEmail(email))throw bad(400,'Caretaker or administrator role, name and email required');
  const passwordHash=await hashPassword(password);
  try {
    const created=await User.create({role,name:name.trim(),email:email.toLowerCase(),passwordHash,phone,guardId:guardId||undefined,officeLocation,canViewConfidential:role==='admin'&&Boolean(canViewConfidential)});
    await addAudit(req.user._id,'user.create',created._id,role);
    res.status(201).json({user:safeUser(created)});
  }catch(e){if(e.code===11000)throw bad(409,'Email or guard ID already exists');throw e;}
});
adminRoutes.patch('/users/:id',async(req,res)=>{
  validateOid(req.params.id);
  const updates={};
  for (const field of ['name','phone','availability','officeLocation','active']) if(Object.hasOwn(req.body||{},field)) updates[field]=req.body[field];
  if(req.body?.availability&&!['available','busy','unavailable'].includes(req.body.availability))throw bad(400,'Invalid availability');
  if(req.body?.canViewConfidential!==undefined){
    const existing=await User.findById(req.params.id).lean();
    if(existing?.role!=='admin')throw bad(400,'Confidential identity permission is only for administrators');
    updates.canViewConfidential=Boolean(req.body.canViewConfidential);
  }
  const user=await User.findByIdAndUpdate(req.params.id,{$set:updates},{new:true,runValidators:true});
  if(!user)throw bad(404,'User not found');
  await addAudit(req.user._id,'user.update',user._id);
  res.json({user:safeUser(user)});
});
adminRoutes.get('/hostels',async(_req,res)=>res.json({items:await Hostel.find().sort({name:1}).lean()}));
adminRoutes.post('/hostels',async(req,res)=>{
  const {name,code}=req.body||{};
  if(!onlyString(name)||!onlyString(code,30))throw bad(400,'Name and code required');
  const item=await Hostel.create({name:name.trim(),code:code.trim()});
  await addAudit(req.user._id,'hostel.create',item._id);
  res.status(201).json({item});
});
adminRoutes.get('/locations',async(_req,res)=>res.json({items:await CampusLocation.find().populate('hostelId','name code').sort({name:1}).lean()}));
adminRoutes.post('/locations',async(req,res)=>{
  const {name,code,kind,hostelId,parentId,cameraIds=[]}=req.body||{};
  if(!onlyString(name)||!onlyString(code,40)||!CampusLocation.schema.path('kind').enumValues.includes(kind))throw bad(400,'Name, code and valid kind required');
  if(hostelId)validateOid(hostelId);
  if(parentId)validateOid(parentId);
  const item=await CampusLocation.create({name:name.trim(),code:code.trim(),kind,hostelId:hostelId||null,parentId:parentId||null,cameraIds});
  await addAudit(req.user._id,'location.create',item._id);
  res.status(201).json({item});
});
adminRoutes.patch('/locations/:id',async(req,res)=>{
  validateOid(req.params.id);
  const changes={};for(const field of ['name','kind','hostelId','parentId','active','cameraIds'])if(Object.hasOwn(req.body||{},field))changes[field]=req.body[field];
  if(changes.parentId && String(changes.parentId)===req.params.id)throw bad(400,'Location cannot contain itself');
  const item=await CampusLocation.findByIdAndUpdate(req.params.id,{$set:changes},{new:true,runValidators:true});
  if(!item)throw bad(404,'Location not found');
  await addAudit(req.user._id,'location.update',item._id);
  res.json({item});
});
adminRoutes.get('/caretaker-assignments',async(_req,res)=>res.json({items:await CaretakerAssignment.find().populate('caretakerId','name email phone availability').populate('hostelId','name').populate('blockLocationId','name').lean()}));
adminRoutes.post('/caretaker-assignments',async(req,res)=>{
  const {caretakerId,hostelId,blockLocationId}=req.body||{};
  validateOid(caretakerId);validateOid(hostelId);
  const caretaker=await User.findOne({_id:caretakerId,role:'caretaker',active:true});
  const hostel=await Hostel.findById(hostelId);
  if(!caretaker||!hostel)throw bad(400,'Valid caretaker and hostel required');
  if(blockLocationId){ const block=await CampusLocation.findById(validateOid(blockLocationId)); if(!block||id(block.hostelId)!==id(hostelId))throw bad(400,'Block must belong to selected hostel'); }
  const item=await CaretakerAssignment.create({caretakerId,hostelId,blockLocationId:blockLocationId||null});
  await addAudit(req.user._id,'caretaker.assigned',item._id);
  res.status(201).json({item});
});
adminRoutes.get('/duties',async(_req,res)=>res.json({items:await DutyAssignment.find().populate('guardId','name guardId availability').populate('locationId','name').sort({startAt:-1}).limit(300).lean()}));
adminRoutes.post('/duties',async(req,res)=>{
  const {guardId,locationId,startAt,endAt,priority='primary'}=req.body||{};
  validateOid(guardId);validateOid(locationId);
  const start=new Date(startAt),end=new Date(endAt);
  if(Number.isNaN(+start)||Number.isNaN(+end)||+end<=+start||!['primary','backup'].includes(priority))throw bad(400,'Valid shift start/end and priority required');
  if(!await User.exists({_id:guardId,role:'guard',active:true})||!await CampusLocation.exists({_id:locationId,active:true}))throw bad(400,'Active guard and location required');
  if(await DutyAssignment.exists({guardId,cancelled:false,startAt:{$lt:end},endAt:{$gt:start}}))throw bad(409,'Guard already has an overlapping duty shift');
  const item=await DutyAssignment.create({guardId,locationId,startAt:start,endAt:end,priority});
  await addAudit(req.user._id,'duty.create',item._id);
  res.status(201).json({item});
});
adminRoutes.patch('/duties/:id/cancel',async(req,res)=>{
  const item=await DutyAssignment.findByIdAndUpdate(validateOid(req.params.id),{$set:{cancelled:true}},{new:true});
  if(!item)throw bad(404,'Duty not found');
  await addAudit(req.user._id,'duty.cancel',item._id);
  res.json({item});
});
adminRoutes.get('/audit',async(_req,res)=>res.json({items:await Audit.find().sort({createdAt:-1}).limit(200).lean()}));

adminRoutes.get('/restricted-zones',async(_req,res)=>res.json({items:await RestrictedArea.find().populate('locationId','name').lean()}));
adminRoutes.post('/restricted-zones',async(req,res)=>{
  const {name,locationId,cameraId,closingTime,description}=req.body||{};
  if(!onlyString(name)||!validateOid(locationId)||!['library','b_block','cos','kravings'].includes(cameraId))throw bad(400,'Name, location and valid AI camera required');
  if(!await CampusLocation.exists({_id:locationId}))throw bad(400,'Location does not exist');
  const item=await RestrictedArea.create({name,locationId,cameraId,closingTime,description});
  await addAudit(req.user._id,'restricted_zone.create',item._id);
  res.status(201).json({item,warning:'Administrative catalog only. Existing AI YAML polygons are not modified.'});
});
adminRoutes.patch('/restricted-zones/:id',async(req,res)=>{
  const changes={};for(const k of ['name','closingTime','description','active'])if(Object.hasOwn(req.body||{},k))changes[k]=req.body[k];
  const item=await RestrictedArea.findByIdAndUpdate(validateOid(req.params.id),{$set:changes},{new:true,runValidators:true});
  if(!item)throw bad(404,'Restricted area not found');await addAudit(req.user._id,'restricted_zone.update',item._id);
  res.json({item,warning:'AI config YAML remains unchanged until separately configured'});
});
