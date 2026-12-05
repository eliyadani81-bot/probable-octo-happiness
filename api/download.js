const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILES = {
  xlsx: { enc: 'xlsx.enc', name: 'Freelancer-Finance-OS.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pdf: { enc: 'pdf.enc', name: 'Freelancer-Money-Playbook.pdf', type: 'application/pdf' },
};

const MAX_AGE_DAYS = 30;

// When STRIPE_SECRET_KEY is set, every download must carry a paid Stripe Checkout
// session id, so a shared link stops working after MAX_AGE_DAYS and can be traced.
// Without it, the old shared token is accepted (fallback until the key is set).
async function paidSession(id) {
  if (typeof id !== 'string' || !/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) return false;
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + id, {
    headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY },
  });
  if (!r.ok) return false;
  const s = await r.json();
  if (s.status !== 'complete' || s.payment_status !== 'paid') return false;
  const link = process.env.STRIPE_PAYMENT_LINK_ID;
  if (link && s.payment_link !== link) return false;
  return Date.now() / 1000 - s.created < MAX_AGE_DAYS * 86400;
}

function tokenOk(t) {
  const token = process.env.DL_TOKEN || '';
  return typeof t === 'string' && t.length === token.length && token.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token));
}

module.exports = async (req, res) => {
  const { t, f, session_id } = req.query || {};
  let ok = false;
  try {
    ok = process.env.STRIPE_SECRET_KEY ? await paidSession(session_id) : tokenOk(t);
  } catch (e) { ok = false; }
  if (!ok) { res.statusCode = 403; return res.end('This download link is not valid or has expired. Email us with your receipt and we will send your files.'); }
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
