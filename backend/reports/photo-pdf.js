'use strict';

const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const PDFDocument = require('pdfkit');
const { courtFrame, framePath } = require('./court-frames');

async function createPhotoPdf(content) {
  const entries = content.snapshot.observations.filter(row => courtFrame(row))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const photos = await Promise.all(entries.map(async row => {
    const frame = courtFrame(row);
    const bytes = await fs.readFile(framePath(row._id));
    if (createHash('sha256').update(bytes).digest('hex') !== frame.sha256) {
      throw new Error('Linked court photo failed its integrity check.');
    }
    return { row, frame, bytes };
  }));
  const doc = new PDFDocument({size: 'A4', margin: 42, autoFirstPage: false,
    info: {Title: 'KMIT court | Secondary photo register', Author: 'TerraVigil'}});
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  photos.forEach(({ row, frame, bytes }, index) => {
    const metal = row.device === 'metal';
    doc.addPage();
    doc.rect(0, 0, 596, 72).fill('#19312c');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(16).text('TERRAVIGIL', 42, 20);
    doc.font('Helvetica').fontSize(10).text('SECONDARY REPORT  /  COURT PHOTO REGISTER', 42, 45);
    doc.fillColor('#19312c').font('Helvetica-Bold').fontSize(23).text(row.observation_id, 42, 94);
    doc.font('Helvetica').fontSize(11).text(metal ? 'Metal only   /   Court surface' : 'Camera only   /   Annotated practice target', 42, 128);
    doc.rect(42, 155, 511, 380).fill('#edf3ef');
    doc.image(bytes, 42, 155, {fit: [511, 380], align: 'center', valign: 'center'});
    const details = [
      ['Mission', 'KMIT basketball court  /  ' + content.sessionId],
      ['Event time (UTC)', row.timestamp],
      ['Simulated aircraft GPS', row.latitude.toFixed(8) + ', ' + row.longitude.toFixed(8) + '  (WGS84)'],
      [metal ? 'Stored metal signal' : 'Stored camera confidence', metal ? String(row.metal_signal) : (row.yolo_confidence * 100).toFixed(0) + '%'],
      ['Supplied file', frame.sourceName],
      ['Photo capture time', 'Unknown  /  manually associated with ' + row._id]
    ];
    details.forEach(([key, value], i) => {
      const y = 558 + 23 * i;
      doc.fillColor('#53675f').font('Helvetica').fontSize(10).text(key, 42, y, {width:135});
      doc.fillColor('#19312c').font('Helvetica-Bold').fontSize(10).text(value, 178, y, {width:378});
    });
    doc.font('Helvetica').fontSize(10).text(metal
      ? 'The photograph shows the court surface. The metal signal belongs to the practice record. A buried object cannot be identified from this image.'
      : 'The image shows a printed practice target. Its annotation belongs to the supplied photograph. The confidence above belongs to the simulated mission record.', 42, 702, {width:500});
    doc.moveTo(42, 767).lineTo(553, 767).strokeColor('#b3c6bb').stroke();
    doc.fillColor('#53675f').fontSize(9).text('Edition ' + content.reportNumber + '   /   Training survey', 42, 779);
    doc.text((index + 1) + ' / ' + photos.length, 470, 779, {width:83, align:'right'});
  });
  if (!photos.length) doc.addPage().text('No linked photographs in this edition.');
  doc.end();
  return result;
}
module.exports = { createPhotoPdf };
