const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILES = {
  xlsx: { enc: 'xlsx.enc', name: 'Freelancer-Finance-OS.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pdf: { enc: 'pdf.enc', name: 'Freelancer-Money-Playbook.pdf', type: 'application/pdf' },
};

module.exports = (req, res) => {
  const { t, f } = req.query || {};
  const token = process.env.DL_TOKEN || '';
  const ok = typeof t === 'string' && t.length === token.length && token.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token));
  if (!ok) { res.statusCode = 403; return res.end('This download link is not valid.'); }
  const file = FILES[f];
  if (!file) { res.statusCode = 404; return res.end('Not found'); }
  const buf = fs.readFileSync(path.join(process.cwd(), 'private', file.enc));
  const key = Buffer.from(process.env.FILE_KEY, 'hex');
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  const out = Buffer.concat([d.update(buf.subarray(28)), d.final()]);
  res.setHeader('Content-Type', file.type);
  res.setHeader('Content-Disposition', `attachment; filename="${file.name}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.end(out);
};
