import http from 'http';

const PORT = 5679;

// Mock AI Concierge Care Tips per sneaker model
function generateShoeCareTips(shoeName) {
  const name = (shoeName || '').toLowerCase();
  if (name.includes('kai') || name.includes('anta')) {
    return [
      'Bảo quản đệm NitroEdge: Tránh phơi nắng gắt trên 40°C sau khi cày sân ngoài trời để đệm không bị xẹp bọt khí.',
      'Vệ sinh Upper sợi dệt: Sử dụng bàn chải lông mềm và dung dịch bọt khô, tránh chà xước các chi tiết thêu nghệ thuật.',
      'Mặt sân khuyến nghị: Đế cao su chịu lực tốt trên cả sân gỗ trong nhà lẫn sân xi măng/sơn epoxy ngoài trời.'
    ];
  } else if (name.includes('wade') || name.includes('li-ning') || name.includes('wow')) {
    return [
      'Bảo quản tấm Carbon: Sau các trận đấu căng, lau sạch cát bụi bám ở phần khoét hở đáy carbon để tránh trầy xước.',
      'Vệ sinh chất liệu da/vải kỹ thuật: Lau nhẹ bằng khăn microfiber ẩm, xịt nano chống bám nước định kỳ 2 tuần/lần.',
      'Cách phơi: Để nơi thoáng gió, nhét shoe trees hoặc giấy báo hút ẩm để giữ form mũi giày.'
    ];
  } else if (name.includes('kobe') || name.includes('nike')) {
    return [
      'Bảo vệ túi khí Zoom: Tránh giẫm lên các vật sắc nhọn, không sấy nhiệt độ cao.',
      'Giữ gìn bộ đế trong (Icy sole): Nếu là đế icy trong suốt, tránh tiếp xúc nước bẩn để hạn chế ố vàng theo thời gian.',
      'Vệ sinh dây giày: Tháo dây ngâm nước ấm pha xà phòng nhẹ 15 phút trước khi giặt.'
    ];
  }
  return [
    'Bảo quản nơi thoáng khí, khô ráo sau mỗi buổi tập luyện.',
    'Sử dụng vớ bóng rổ dệt dày chính hãng PREDA KICKS tặng kèm để bảo vệ gót chân và lót giày.',
    'Không giặt máy giặt công nghiệp để tránh bung keo mép đế.'
  ];
}

const server = http.createServer((req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && (req.url === '/api/send-invoice' || req.url === '/webhook/preda-kicks-order-paid')) {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const order = JSON.parse(body || '{}');
        const careTips = generateShoeCareTips(order.shoeName);
        console.log(`====================================================`);
        console.log(`🤖 [PREDA KICKS AI AGENT] ĐÃ NHẬN THANH TOÁN ĐƠN #${order.orderCode || 'PK-8921'}`);
        console.log(`👤 Khách hàng: ${order.fullName || order.customerName} (${order.email || order.customerEmail})`);
        console.log(`👟 Sản phẩm: ${order.shoeName} (Size ${order.size || order.recommendedSize})`);
        console.log(`💰 Đã nhận cọc: ${order.depositDisplay || order.deposit}`);
        console.log(`✉️ Đang xuất Hóa đơn điện tử & gửi về email: ${order.email || order.customerEmail}...`);
        console.log(`====================================================`);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          status: 'invoice_dispatched',
          orderCode: order.orderCode,
          recipient: order.email || order.customerEmail,
          careTips,
          message: `Đã gửi hóa đơn điện tử và cẩm nang bảo quản giày về ${order.email || order.customerEmail} thành công!`
        }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'Preda Kicks AI Invoice Agent Service' }));
  }
});

server.listen(PORT, () => {
  console.log(`🤖 Preda Kicks AI Invoice Agent Service đang chạy tại: http://localhost:${PORT}`);
});

