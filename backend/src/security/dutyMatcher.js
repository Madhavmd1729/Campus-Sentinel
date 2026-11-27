// Database-independent matching logic: no fallback to unrelated locations.
export function dutyCandidates(duties,guards,incidentAt,locationIds) {
  const at=+new Date(incidentAt);
  if(!Number.isFinite(at))return [];
  const values=locationIds.map(String);
  const active=new Map(guards.filter(x=>x.role==='guard'&&x.active&&x.availability==='available').map(x=>[String(x._id),x]));
  return duties.filter(d=>!d.cancelled && values.includes(String(d.locationId)) &&
      +new Date(d.startAt)<=at && at<+new Date(d.endAt) && active.has(String(d.guardId)))
    .sort((a,b)=>values.indexOf(String(a.locationId))-values.indexOf(String(b.locationId)) ||
      (a.priority==='primary'?0:1)-(b.priority==='primary'?0:1) ||
      +new Date(a.startAt)-+new Date(b.startAt));
}
