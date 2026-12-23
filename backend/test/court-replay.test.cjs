'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createReportService } = require('../reports/service');
const { memoryDb } = require('./helpers/memory-db.cjs');

test('court replay stays within the painted court and exports nine simulated observations', async t => {
  const folder = path.join(__dirname, '../court-demo/missions.json.collections');
  const records = Object.fromEntries(['missions', 'observations', 'telemetry'].map(name =>
    [name, JSON.parse(fs.readFileSync(path.join(folder, name + '.json'), 'utf8'))]));
  const [mission] = records.missions;
  const corners = mission.court_corners;
  for (const row of [...records.telemetry, ...records.observations]) {
    assert.equal(row.synthetic, true);
    const orientations = corners.map(([a, b], i) => {
      const [c, d] = corners[(i + 1) % corners.length];
      return Math.sign((c-a)*(row.longitude-b) - (d-b)*(row.latitude-a));
    });
    assert.equal(new Set(orientations).size, 1);
  }
  assert.equal(records.telemetry.length, 187);
  assert.equal(records.observations.length, 9);
  for (const row of records.observations) {
    assert.ok(records.telemetry.some(p => p.timestamp === row.timestamp &&
      p.latitude === row.latitude && p.longitude === row.longitude));
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'court-report-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = memoryDb(records);
  const previous = process.env.TERRAVIGIL_COURT_REPLAY;
  t.after(() => {
    if (previous === undefined) delete process.env.TERRAVIGIL_COURT_REPLAY;
    else process.env.TERRAVIGIL_COURT_REPLAY = previous;
  });
  const service = createReportService({getDB: () => db, dataDir: dir});
  process.env.TERRAVIGIL_COURT_REPLAY = 'false';
  await assert.rejects(service.create({sessionId: mission.mission_id}), { code: 'REPORT_PRACTICE_DATA' });
  process.env.TERRAVIGIL_COURT_REPLAY = 'true';
  const report = await service.create({sessionId: mission.mission_id});
  assert.equal(report.synthetic, true);
  assert.equal(report.recordCounts.cameraReadings, 7);
  assert.equal(report.recordCounts.cameraMetalFusion, 2);
  assert.equal(report.summary.unresolvedMetalCount, 2);
  assert.equal((await service.list(mission.mission_id))[0].id, report.id);
  assert.ok((await service.download(report.id, 'csv')).bytes.includes('Practice target'));
});

test('court photo links preserve source event identity and use seven distinct original JPEGs', () => {
  const { courtFrame, framePath, withCourtFrame } = require('../reports/court-frames');
  const { createHash } = require('node:crypto');
  const rows = Object.values(require('../court-survey.json').observations);
  const linked = rows.filter(row => courtFrame(row));
  assert.equal(linked.filter(row => row.device === 'camera').length, 5);
  assert.equal(linked.filter(row => row.device === 'metal').length, 2);
  assert.equal(new Set(linked.map(row => courtFrame(row).sha256)).size, 7);
  for (const row of linked) {
    assert.equal(courtFrame(row).captureUtc, null);
    assert.equal(courtFrame({...row, timestamp: '2000-01-01T00:00:00Z'}), null);
    assert.equal(courtFrame({...row, mission_id: 'M1'}), null);
    assert.equal(withCourtFrame(row).reference_photo.observationId, row.observation_id);
    assert.equal(createHash('sha256').update(fs.readFileSync(framePath(row._id))).digest('hex'), courtFrame(row).sha256);
  }
  assert.equal(framePath('../SIM-01'), null);
  assert.ok(rows.filter(row => row.status === 'CONFIRMED').every(row => courtFrame(row) === null));
});
