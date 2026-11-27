// Called AFTER the existing Python inference and Node/Mongoose AI incident upsert.
// This never changes, retrains, or replaces an AI detector.
import { CampusLocation, Incident, IncidentHistory, User, notifyAdmins, id } from './engine.js';
export async function onAiIncidentsSaved(incidents) {
  for (const incident of incidents) {
    if(!incident.locationId && incident.cameraId) {
      // Admin-managed DB camera-to-location mapping; never assign arbitrary locations.
      const location=await CampusLocation.findOne({cameraIds:incident.cameraId,active:true}).lean();
      if(location)await Incident.updateOne({_id:incident._id},{$set:{locationId:location._id,hostelId:location.hostelId||null}});
    }
    await IncidentHistory.updateOne({incidentId:incident._id,from:null},{$setOnInsert:{incidentId:incident._id,from:null,to:incident.status,note:'Existing AI detection'}},{upsert:true});
  }
  if(incidents.length)await notifyAdmins('New AI surveillance alert',`${incidents.length} possible AI incident(s) require human review.`,incidents[0]._id);
}
