// Vercel Serverless Function: PREDA KICKS - Owner/Admin PIN Verification
// Endpoint: POST /api/admin-auth
// Chủ shop có thể đổi mã PIN bất cứ lúc nào qua biến môi trường PREDA_ADMIN_PIN trên Vercel.

import crypto from 'node:crypto';

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};

  const expectedPin = (process.env.PREDA_ADMIN_PIN || 'preda2026').trim();
  const submittedPin = String(body.pin || '').trim();

  if (!submittedPin || !safeEqual(submittedPin, expectedPin)) {
    return res.status(401).json({ ok: false, error: 'Sai mã PIN quản trị' });
  }

  return res.status(200).json({ ok: true });
}
