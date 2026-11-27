// Existing AI fields retained; student reports use the same collection without requiring a camera/model.
// AI event uniqueness and pre-existing pending_review/reviewed/dismissed statuses are preserved.
import mongoose from 'mongoose';

export const INCIDENT_TYPES = ['fighting','smoking','restricted_zone','harassment','unauthorized_movement','suspicious_activity','other'];
export const INCIDENT_STATUSES = ['pending_review','reviewed','dismissed','submitted','under_review','forwarded','security_informed','assigned','investigating','verified','action_taken','resolved','rejected'];
export const CAMERA_IDS = ['library','b_block','cos','kravings'];
const evidenceSchema = new mongoose.Schema({
  timeSeconds: { type: Number, min: 0 }, frameIndex: { type: Number, min: 0 },
  confidence: { type: Number, min: 0, max: 1 }, imageFile: { type: String, maxlength: 200 },
  details: { type: mongoose.Schema.Types.Mixed },
}, { _id: false });
const sourceIsAi = function() { return !this.source || this.source === 'ai'; };
const incidentSchema = new mongoose.Schema({
  // Original AI fields (unchanged names/types)
  cameraId: { type: String, enum: CAMERA_IDS, required: sourceIsAi },
  cameraName: { type: String, maxlength: 100, required: sourceIsAi },
  simulatedSource: { type: Boolean, default: true },
  incidentType: { type: String, enum: INCIDENT_TYPES, required: true },
  confidence: { type: Number, min: 0, max: 1, required: sourceIsAi },
  timestamp: { type: Date, required: true },
  videoId: { type: String, maxlength: 64, required: sourceIsAi },
  originalFilename: { type: String, maxlength: 255 },
  eventKey: { type: String, required: true, maxlength: 200 },
  startSeconds: { type: Number, min: 0 }, endSeconds: { type: Number, min: 0 },
  evidence: { type: [evidenceSchema], default: [] },
  status: { type: String, enum: INCIDENT_STATUSES, default: 'pending_review' },
  modelName: { type: String, required: sourceIsAi, maxlength: 100 },
  description: { type: String, maxlength: 4000 },
  zone: { id: String, name: String, calibrated: Boolean },
  closingTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  recordedAt: Date, recordedLocalTime: { type: String, maxlength: 40 },
  review: { reviewedAt: Date, note: { type: String, maxlength: 1000 } },
  // Added metadata — legacy records without fields continue to read as AI incidents.
  source: { type: String, enum: ['ai','student'], default: 'ai', index: true },
  locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityLocation', index: true },
  hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityHostel' },
  block: { type: String, maxlength: 100 }, roomNumber: { type: String, maxlength: 30 },
  // New values describe both case visibility and reporter consent. Legacy values
  // remain valid so existing reports continue to load without migration.
  privacy: { type: String, enum: ['private','shared','admin_only','standard','confidential','anonymous'], default: 'private' },
  trackingCodeHash: { type: String, select: false },
  reportedAt: Date,
  authorityType: { type: String, enum: ['admin','caretaker'], default: 'admin' },
  authorityUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityUser', default: null },
  routedAt: Date,
  verification: { type: String, enum: ['pending','substantiated','unsubstantiated','inconclusive'], default: 'pending' },
  actionTaken: { type: String, maxlength: 4000 }, resolutionNotes: { type: String, maxlength: 4000 },
  escalationReason: { type: String, maxlength: 300 },
}, { timestamps: true });
incidentSchema.index({ videoId: 1, incidentType: 1, eventKey: 1 }, { unique: true });
incidentSchema.index({ status: 1, createdAt: -1 });
incidentSchema.index({ locationId: 1, timestamp: -1 });
export const Incident = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);
