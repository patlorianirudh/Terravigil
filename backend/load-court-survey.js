'use strict';
const { withCourtFrame } = require('./reports/court-frames');
const snapshot = require('./court-survey.json');

// The bundled copy is also the canonical payload used for Firebase verification.
// Scope every insert to the court mission. Never adopt IDs from other sessions.
async function loadCourtSurvey(db) {
  const groups = {
    observations: Object.values(snapshot.observations).map(withCourtFrame),
    telemetry: Object.values(snapshot.telemetry),
    missions: [snapshot.mission],
  };
  for (const [name, rows] of Object.entries(groups)) {
    const collection = db.collection(name);
    const stored = await collection.find({ _id: { $in: rows.map(row => row._id) } }).toArray();
    if (stored.some(row => row.mission_id !== snapshot.mission.mission_id || !row.synthetic)) {
      throw new Error('Court survey record identity is already in use.');
    }
    const byId = new Map(stored.map(row => [row._id, row]));
    const updates = rows.filter(row => {
      const current = byId.get(row._id);
      return !current || Object.keys(row).some(key => JSON.stringify(current[key]) !== JSON.stringify(row[key]));
    }).map(({ _id, mission_id, ...fields }) => ({
      updateOne: { filter: { _id, mission_id, synthetic: true }, update: { $set: fields }, upsert: true },
    }));
    if (updates.length) await collection.bulkWrite(updates);
  }
}
module.exports = { loadCourtSurvey };
