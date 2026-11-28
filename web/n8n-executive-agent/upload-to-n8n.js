import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Usage: node upload-to-n8n.js <N8N_URL> <API_KEY>
// Example: node upload-to-n8n.js https://my-n8n.app.n8n.cloud n8n_api_xxx

const args = process.argv.slice(2);
const n8nUrl = (args[0] || process.env.N8N_URL || 'http://localhost:5678').replace(/\/$/, '');
const apiKey = args[1] || process.env.N8N_API_KEY || '';

const workflowPath = path.join(__dirname, 'executive-ai-assistant.n8n.json');

async function upload() {
  if (!fs.existsSync(workflowPath)) {
    console.error(`❌ Không tìm thấy file workflow tại: ${workflowPath}`);
    process.exit(1);
  }

  const rawJson = fs.readFileSync(workflowPath, 'utf8');
  const workflowData = JSON.parse(rawJson);

  console.log(`====================================================`);
  console.log(`📤 Đang tải Workflow lên n8n: ${n8nUrl}`);
  console.log(`📄 Tên Workflow: ${workflowData.name}`);
  console.log(`🧩 Số lượng Node: ${workflowData.nodes.length}`);
  console.log(`====================================================`);

  const headers = {
    'Content-Type': 'application/json'
  };

  if (apiKey) {
    headers['X-N8N-API-KEY'] = apiKey;
  }

  try {
    const payload = {
      name: workflowData.name,
      nodes: workflowData.nodes,
      connections: workflowData.connections,
      settings: workflowData.settings || {}
    };

    const res = await fetch(`${n8nUrl}/api/v1/workflows`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      const data = await res.json();
      console.log(`\n🎉 TẢI LÊN THÀNH CÔNG!`);
      console.log(`👉 Workflow ID: ${data.id}`);
      console.log(`👉 Truy cập Workflow tại: ${n8nUrl}/workflow/${data.id}`);
    } else {
      const errText = await res.text();
      console.error(`\n❌ Lỗi từ n8n (${res.status}): ${errText}`);
      if (res.status === 401 || res.status === 403) {
        console.log(`\n💡 Gợi ý: Hãy truyền API Key của n8n.`);
        console.log(`   Lấy API Key trong n8n: Settings > n8n API > Create API Key`);
        console.log(`   Chạy lệnh: node upload-to-n8n.js <N8N_URL> <API_KEY>`);
      }
    }
  } catch (err) {
    console.error(`\n❌ Không thể kết nối tới ${n8nUrl}: ${err.message}`);
    console.log(`\n💡 Nếu n8n chưa bật, hãy khởi động n8n trước hoặc copy nội dung file JSON dán trực tiếp vào n8n canvas.`);
  }
}

upload();

