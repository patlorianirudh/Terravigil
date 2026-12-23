'use strict';

const { courtFrame } = require('./court-frames');

function courtSummary(snapshot) {
  if (snapshot.sessionId !== 'TV-COURT-DEMO' || !snapshot.missions[0]?.synthetic) return null;
  const mission = snapshot.missions[0];
  const observations = [...snapshot.observations].sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map(row => ({
      id: row.observation_id,
      sensor: row.device === 'metal' ? 'Metal only' : row.metal_detected ? 'Camera + metal' : 'Camera only',
      time: row.timestamp, lat: row.latitude, lon: row.longitude,
      camera: row.yolo_confidence ?? null, metal: row.metal_signal ?? null,
      photo: Boolean(courtFrame(row))
    }));
  return { start: mission.date, end: mission.ended_at, status: mission.status,
    photoCount: observations.filter(row => row.photo).length, observations };
}
module.exports = { courtSummary };
