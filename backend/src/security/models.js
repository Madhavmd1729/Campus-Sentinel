import mongoose from 'mongoose';

const { Schema } = mongoose;
const oid = Schema.Types.ObjectId;
const settings = { timestamps: true };

export const ROLES = ['student', 'guard', 'caretaker', 'admin'];
export const User = mongoose.models.SecurityUser || mongoose.model('SecurityUser', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, index: true },
  phone: { type: String, maxlength: 25, default: '' },
  guardId: { type: String, sparse: true, unique: true },
  availability: { type: String, enum: ['available', 'busy', 'unavailable'], default: 'available' },
  officeLocation: { type: String, maxlength: 150, default: '' },
  canViewConfidential: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, settings));

export const Hostel = mongoose.models.SecurityHostel || mongoose.model('SecurityHostel', new Schema({
  name: { type: String, required: true, maxlength: 120 },
  code: { type: String, required: true, uppercase: true, trim: true, unique: true },
  active: { type: Boolean, default: true },
}, settings));

export const CampusLocation = mongoose.models.SecurityLocation || mongoose.model('SecurityLocation', new Schema({
  name: { type: String, required: true, maxlength: 120 },
  code: { type: String, required: true, uppercase: true, trim: true, unique: true },
  kind: { type: String, enum: ['hostel','block','library','academic','gate','parking','sports','cafeteria','other'], required: true },
  hostelId: { type: oid, ref: 'SecurityHostel', default: null },
  parentId: { type: oid, ref: 'SecurityLocation', default: null },
  active: { type: Boolean, default: true },
  cameraIds: [{ type: String, enum: ['library','b_block','cos','kravings'] }],
}, settings));

export const RestrictedArea = mongoose.models.SecurityRestrictedArea || mongoose.model('SecurityRestrictedArea', new Schema({
  name: { type: String, required: true, maxlength: 120 },
  locationId: { type: oid, ref: 'SecurityLocation', required: true },
  cameraId: { type: String, enum: ['library','b_block','cos','kravings'], required: true },
  closingTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  description: { type: String, maxlength: 500, default: '' },
  active: { type: Boolean, default: true },
}, settings));
// Administrative zone catalog. Original AI zone YAML stays authoritative for inference.

export const CaretakerAssignment = mongoose.models.SecurityCaretakerAssignment || mongoose.model('SecurityCaretakerAssignment', new Schema({
  caretakerId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  hostelId: { type: oid, ref: 'SecurityHostel', required: true, index: true },
  blockLocationId: { type: oid, ref: 'SecurityLocation', default: null },
  active: { type: Boolean, default: true },
}, settings));

export const DutyAssignment = mongoose.models.SecurityDutyAssignment || mongoose.model('SecurityDutyAssignment', new Schema({
  guardId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  locationId: { type: oid, ref: 'SecurityLocation', required: true, index: true },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  priority: { type: String, enum: ['primary','backup'], default: 'primary' },
  cancelled: { type: Boolean, default: false },
}, settings));
DutyAssignment.schema.index({ locationId: 1, startAt: 1, endAt: 1 });

export const GuardAssignment = mongoose.models.SecurityGuardAssignment || mongoose.model('SecurityGuardAssignment', new Schema({
  incidentId: { type: oid, ref: 'Incident', required: true, index: true },
  guardId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  dutyId: { type: oid, ref: 'SecurityDutyAssignment', required: true },
  state: { type: String, enum: ['assigned','accepted','on_the_way','arrived','completed'], default: 'assigned' },
  assignedBy: { type: oid, ref: 'SecurityUser' },
  stateUpdatedAt: { type: Date, default: Date.now },
}, settings));
GuardAssignment.schema.index({ incidentId: 1, guardId: 1 }, { unique: true });

export const ReporterIdentity = mongoose.models.SecurityReporterIdentity || mongoose.model('SecurityReporterIdentity', new Schema({
  incidentId: { type: oid, ref: 'Incident', unique: true, required: true },
  studentId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  encryptedIdentity: { type: String, required: true, select: false },
  privacy: { type: String, enum: ['private','shared','admin_only','confidential','standard'], required: true },
}, settings));

export const ContactRequest = mongoose.models.SecurityContactRequest || mongoose.model('SecurityContactRequest', new Schema({
  incidentId: { type: oid, ref: 'Incident', required: true, index: true },
  requesterId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  studentId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  message: { type: String, required: true, maxlength: 500 },
  status: { type: String, enum: ['pending','approved','declined'], default: 'pending', index: true },
  respondedAt: { type: Date, default: null },
}, settings));
ContactRequest.schema.index({ incidentId: 1, requesterId: 1, status: 1 });

export const Investigation = mongoose.models.SecurityInvestigation || mongoose.model('SecurityInvestigation', new Schema({
  incidentId: { type: oid, ref: 'Incident', required: true, index: true },
  guardId: { type: oid, ref: 'SecurityUser', required: true },
  verification: { type: String, enum: ['substantiated','unsubstantiated','inconclusive'], required: true },
  findings: { type: String, required: true, maxlength: 4000 },
  actionTaken: { type: String, maxlength: 4000, default: '' },
  evidence: [{ filename: String, mime: String, size: Number }],
}, settings));

export const Notification = mongoose.models.SecurityNotification || mongoose.model('SecurityNotification', new Schema({
  userId: { type: oid, ref: 'SecurityUser', required: true, index: true },
  incidentId: { type: oid, ref: 'Incident', default: null },
  title: { type: String, required: true, maxlength: 140 },
  message: { type: String, required: true, maxlength: 500 },
  readAt: { type: Date, default: null },
}, settings));
Notification.schema.index({ userId: 1, createdAt: -1 });

export const IncidentHistory = mongoose.models.SecurityIncidentHistory || mongoose.model('SecurityIncidentHistory', new Schema({
  incidentId: { type: oid, ref: 'Incident', required: true, index: true },
  from: { type: String, default: null },
  to: { type: String, required: true },
  actorId: { type: oid, ref: 'SecurityUser', default: null },
  note: { type: String, maxlength: 2000, default: '' },
}, settings));

export const Audit = mongoose.models.SecurityAudit || mongoose.model('SecurityAudit', new Schema({
  actorId: { type: oid, ref: 'SecurityUser', default: null },
  action: { type: String, required: true, maxlength: 100 },
  targetId: { type: oid, default: null },
  details: { type: String, maxlength: 300, default: '' },
}, { timestamps: true, strict: true }));

export const IncidentEvidence = mongoose.models.SecurityIncidentEvidence || mongoose.model('SecurityIncidentEvidence', new Schema({
  incidentId: { type: oid, ref: 'Incident', required: true, index: true },
  filename: { type: String, required: true },
  mime: { type: String, enum: ['image/jpeg','image/png','application/pdf'], required: true },
  size: { type: Number, required: true },
}, settings));
