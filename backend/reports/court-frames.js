'use strict';

const path = require('node:path');
const frames = require('./court-photos/frames.json');

function courtFrame(row) {
  if (row?.mission_id !== 'TV-COURT-DEMO' || row.synthetic !== true || row.metal_detected && row.device === 'camera') return null;
  const frame = frames[row._id];
  return frame && frame.observationId === row.observation_id && frame.eventUtc === row.timestamp ? frame : null;
}

function framePath(id) {
  if (!Object.hasOwn(frames, id)) return null;
  return path.join(__dirname, 'court-photos', id + '.jpg');
}

function withCourtFrame(row) {
  const frame = courtFrame(row);
  if (!frame) return row;
  return { ...row, image_url: '/api/court-frames/' + row._id + '.jpg', image_path: frame.sourceName,
    reference_photo: frame };
}

module.exports = { courtFrame, framePath, withCourtFrame };
