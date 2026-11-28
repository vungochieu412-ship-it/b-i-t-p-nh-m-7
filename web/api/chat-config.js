// Vercel Serverless Function: PREDA KICKS - n8n Embedded Chat Runtime Config
// Endpoint: GET /api/chat-config
// Đọc biến môi trường trên Vercel để cấp phát Webhook URL cho N8nChatWidget phía trình duyệt.

export default function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const webhookUrl = (
    process.env.NEXT_PUBLIC_N8N_CHAT_URL ||
    process.env.VITE_N8N_CHAT_URL ||
    process.env.N8N_CHAT_URL ||
    ''
  ).trim();

  return res.status(200).json({
    webhookUrl: webhookUrl || 'DÁN_CHAT_WEBHOOK_URL_N8N_VÀO_ĐÂY',
  });
}
