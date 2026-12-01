// Vercel Serverless Function: PREDA KICKS - Google Analytics 4 Runtime Config
// Endpoint: GET /api/analytics-config
// Đọc GA4 Measurement ID từ biến môi trường Vercel để cấp phát an toàn cho phía trình duyệt.

const GA4_ID_REGEX = /^G-[A-Z0-9]{6,}$/i;
const PLACEHOLDER_REGEX = /^G-X+$/i;

function isValidMeasurementId(id) {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  return GA4_ID_REGEX.test(trimmed) && !PLACEHOLDER_REGEX.test(trimmed);
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const rawId = (
    process.env.NEXT_PUBLIC_GA_ID ||
    process.env.VITE_GA_ID ||
    process.env.GA_MEASUREMENT_ID ||
    ''
  ).trim();

  const valid = isValidMeasurementId(rawId);

  return res.status(200).json({
    measurementId: valid ? rawId.toUpperCase() : '',
    enabled: valid,
  });
}
