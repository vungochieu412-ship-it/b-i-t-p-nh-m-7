// Vercel Serverless Function: PREDA KICKS - AI Invoice & Concierge Agent
// Endpoint: POST /api/send-invoice

export default async function handler(req, res) {
  // CORS Configuration
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Chỉ chấp nhận phương thức POST' });
  }

  try {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    const escapeHtml = (val) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const orderCode = String(raw.orderCode || 'PK-8921').replace(/[^A-Za-z0-9_-]/g, '') || 'PK-8921';
    const customerName = String(raw.fullName || raw.customerName || 'Khách Hàng VIP').trim().slice(0, 120);
    const customerEmail = String(raw.email || raw.customerEmail || '').trim().slice(0, 160);
    const phone = String(raw.phone || '0833050777').trim().slice(0, 30);
    const shoeName = String(raw.shoeName || "Anta KAI 1 'Artist on Court'").trim().slice(0, 160);
    const shoeSize = String(raw.size || raw.recommendedSize || '42 EUR').trim().slice(0, 30);
    const price = String(raw.priceDisplay || '2.850.000₫').trim().slice(0, 40);
    const deposit = String(raw.depositDisplay || '855.000₫').trim().slice(0, 40);
    const depositRate = String(raw.depositRateDisplay || '30%').trim().slice(0, 20);
    const remaining = String(raw.remainingDisplay || '1.995.000₫').trim().slice(0, 40);
    const address = `${String(raw.address || 'Địa chỉ nhận hàng').trim()}, ${String(raw.city || 'Việt Nam').trim()}`.slice(0, 240);
    const eta = String(raw.etaString || '10 - 14 ngày (Bay Air nguyên hộp)').trim().slice(0, 120);
    const paidTime = String(raw.paidTime || new Date().toLocaleString('vi-VN')).trim().slice(0, 60);

    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Địa chỉ email nhận hóa đơn không hợp lệ'
      });
    }

    // 1. AI Concierge Agent: Phân tích mẫu giày & sinh cẩm nang bảo quản độc quyền
    const careTips = generateShoeCareTips(shoeName);

    // 2. Tạo Mẫu Email Hóa Đơn HTML Sang Trọng Chuẩn PREDA KICKS (đã escape HTML chống XSS/Injection)
    const htmlEmail = generateHtmlInvoice({
      orderCode: escapeHtml(orderCode),
      customerName: escapeHtml(customerName),
      customerEmail: escapeHtml(customerEmail),
      phone: escapeHtml(phone),
      shoeName: escapeHtml(shoeName),
      shoeSize: escapeHtml(shoeSize),
      price: escapeHtml(price),
      deposit: escapeHtml(deposit),
      depositRate: escapeHtml(depositRate),
      remaining: escapeHtml(remaining),
      address: escapeHtml(address),
      eta: escapeHtml(eta),
      paidTime: escapeHtml(paidTime),
      careTips: careTips.map(escapeHtml)
    });

    const emailSubject = `🏀 [PREDA KICKS] Xác Nhận Thanh Toán & Hóa Đơn Điện Tử Đơn #${orderCode}`;
    let emailSent = false;
    let providerUsed = 'none';

    // 3. Gửi Email thật sự (Hỗ trợ Resend API hoặc SMTP / Gmail)
    if (process.env.RESEND_API_KEY) {
      try {
        const fromEmail = process.env.RESEND_FROM || 'PREDA KICKS <onboarding@resend.dev>';
        const ownerEmail = process.env.RESEND_OWNER_EMAIL || 'nguyentaiduckii074@gmail.com';

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.RESEND_API_KEY}`
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [customerEmail],
            subject: emailSubject,
            html: htmlEmail
          })
        });

        if (resendRes.ok) {
          emailSent = true;
          providerUsed = 'Resend';
        } else {
          const errText = await resendRes.text();
          let errData = {};
          try { errData = JSON.parse(errText); } catch {}
          console.warn('Lỗi Resend API ban đầu:', errData.message || errText);

          // Nếu tài khoản Resend đang ở chế độ dùng thử (chưa verify domain) và gửi tới email khác:
          // Tự động chuyển tiếp hóa đơn về email chủ shop (owner) để không bị mất đơn!
          if (errData.message && errData.message.includes('only send testing emails to your own email address')) {
            console.log(`[Resend Fallback] Chuyển tiếp hóa đơn của ${customerEmail} về ${ownerEmail}`);
            const forwardedHtml = `
              <div style="background: #fef3c7; border: 1px solid #f59e0b; padding: 14px 18px; border-radius: 8px; margin-bottom: 20px; color: #92400e; font-family: sans-serif; font-size: 13px;">
                ⚠️ <strong>THÔNG BÁO CHO CHỦ SHOP PREDA KICKS:</strong><br>
                Đơn hàng này vừa được đặt bởi khách hàng <strong>${escapeHtml(customerName)}</strong> (<a href="mailto:${escapeHtml(customerEmail)}" style="color: #b45309; font-weight: bold;">${escapeHtml(customerEmail)}</a>).<br>
                Do tài khoản Resend đang dùng domain dùng thử (<code>onboarding@resend.dev</code>) nên email được tự động chuyển tiếp về hòm thư chủ shop của bạn để đối soát đơn.<br>
                <em>(Để gửi trực tiếp tới email của mọi khách hàng, bạn chỉ cần cấu hình Mật khẩu ứng dụng Gmail SMTP hoặc xác thực domain trong Resend).</em>
              </div>
            ` + htmlEmail;

            const fallbackRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${process.env.RESEND_API_KEY}`
              },
              body: JSON.stringify({
                from: fromEmail,
                to: [ownerEmail],
                subject: `🏀 [PREDA KICKS - ĐƠN MỚI CỦA KHÁCH: ${customerEmail}] #${orderCode} - ${customerName}`,
                html: forwardedHtml
              })
            });

            if (fallbackRes.ok) {
              emailSent = true;
              providerUsed = 'Resend (Chuyển tiếp Chủ Shop)';
            }
          }
        }
      } catch (err) {
        console.warn('Không thể gửi qua Resend:', err.message);
      }
    } else if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
      try {
        const nodemailer = await import('nodemailer');
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: process.env.GMAIL_USER,
            pass: process.env.GMAIL_APP_PASSWORD
          }
        });

        await transporter.sendMail({
          from: `"PREDA KICKS" <${process.env.GMAIL_USER}>`,
          to: customerEmail,
          subject: emailSubject,
          html: htmlEmail
        });

        emailSent = true;
        providerUsed = 'Gmail SMTP';
      } catch (err) {
        console.warn('Không thể gửi qua Gmail SMTP:', err.message);
      }
    }

    console.log(`[Vercel Agent] Đơn #${orderCode} - Khách: ${customerName} (${customerEmail}) - Sent: ${emailSent} (${providerUsed})`);

    const responseMessage = emailSent
      ? (providerUsed.includes('Chuyển tiếp')
          ? `Hóa đơn đơn #${orderCode} đã được chuyển tiếp về email chủ shop để đối soát!`
          : `Hóa đơn điện tử đã được gửi tới email ${customerEmail} qua ${providerUsed}!`)
      : `Hóa đơn điện tử đơn #${orderCode} đã được tạo thành công trên trình duyệt và sẵn sàng lưu/in PDF!`;

    return res.status(200).json({
      success: true,
      status: 'invoice_dispatched',
      orderCode,
      recipient: customerEmail,
      emailSent,
      provider: providerUsed,
      careTips,
      message: responseMessage
    });
  } catch (error) {
    console.error('Lỗi serverless function send-invoice:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

// Hàm AI Concierge phân loại và sinh cẩm nang bảo quản giày
function generateShoeCareTips(shoeName) {
  const name = (shoeName || '').toLowerCase();
  if (name.includes('kai') || name.includes('anta')) {
    return [
      'Bảo quản đệm NitroEdge: Tránh phơi nắng gắt trên 40°C sau khi cày sân ngoài trời để đệm không bị xẹp bọt khí.',
      'Vệ sinh Upper sợi dệt: Sử dụng bàn chải lông mềm và dung dịch bọt khô, tránh cọ xát mạnh các chi tiết thêu nghệ thuật Native American.',
      'Mặt sân khuyến nghị: Đế cao su chịu lực tốt trên cả sân gỗ trong nhà lẫn sân xi măng/sơn epoxy ngoài trời.'
    ];
  } else if (name.includes('wade') || name.includes('li-ning') || name.includes('wow') || name.includes('all city')) {
    return [
      'Bảo quản tấm Carbon: Sau các trận đấu căng thẳng, lau sạch cát bụi bám ở phần khoét hở đáy carbon để tránh trầy xước.',
      'Vệ sinh chất liệu da & vải dệt kỹ thuật: Lau nhẹ bằng khăn microfiber ẩm, xịt nano chống bám nước định kỳ 2 tuần/lần.',
      'Giữ form giày: Để nơi thoáng gió, nhét shoe trees hoặc giấy báo hút ẩm để giữ form mũi giày luôn căng đẹp.'
    ];
  } else if (name.includes('kobe') || name.includes('nike') || name.includes('lebron') || name.includes('gt cut')) {
    return [
      'Bảo vệ túi khí Zoom Air: Tránh giẫm lên các vật sắc nhọn trên sân ngoài trời, không sấy nhiệt độ cao.',
      'Giữ gìn bộ đế trong (Icy sole): Nếu giày có đế icy trong suốt, tránh tiếp xúc bùn đất và nước bẩn lâu để hạn chế ố vàng.',
      'Vệ sinh dây giày: Tháo dây ngâm nước ấm pha xà phòng nhẹ 15 phút trước khi giặt để giữ màu tươi mới.'
    ];
  }
  return [
    'Bảo quản nơi thoáng khí, khô ráo sau mỗi buổi tập luyện bóng rổ.',
    'Sử dụng vớ bóng rổ dệt dày chính hãng PREDA KICKS tặng kèm để bảo vệ gót chân và lót giày.',
    'Tuyệt đối không giặt máy giặt công nghiệp để tránh bung keo mép đế và xẹp đệm.'
  ];
}

// Hàm dựng mẫu email HTML hóa đơn điện tử cao cấp
function generateHtmlInvoice(data) {
  const tipsHtml = data.careTips
    .map((tip, idx) => `
      <li style="margin-bottom: 8px; color: #cbd5e1; font-size: 13px; line-height: 1.5;">
        <strong style="color: #f97316;">✓ Mẹo ${idx + 1}:</strong> ${tip}
      </li>
    `)
    .join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Hóa Đơn Điện Tử - PREDA KICKS</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0b0f19; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0b0f19; padding: 30px 15px;">
    <tr>
      <td align="center">
        <!-- Container Card -->
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background: #131b2e; border: 1px solid #1e293b; border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.6);">
          
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%); padding: 30px 30px 25px 30px; text-align: center;">
              <h1 style="margin: 0 0 6px 0; color: #ffffff; font-size: 26px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;">PREDA KICKS</h1>
              <p style="margin: 0; color: #ffedd5; font-size: 13px; font-weight: 500;">AUTHENTIC BASKETBALL SNEAKERS & CONCIERGE</p>
              <div style="display: inline-block; margin-top: 15px; background: rgba(0,0,0,0.25); padding: 5px 16px; border-radius: 20px; color: #ffffff; font-size: 12px; font-weight: 600;">
                XÁC NHẬN ĐẶT HÀNG & HÓA ĐƠN ĐIỆN TỬ
              </div>
            </td>
          </tr>

          <!-- Greeting & Order Status -->
          <tr>
            <td style="padding: 30px 30px 20px 30px;">
              <p style="margin: 0 0 12px 0; font-size: 16px; color: #ffffff;">
                Chào <strong>${data.customerName}</strong>,
              </p>
              <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #94a3b8;">
                Cảm ơn bạn đã tin tưởng lựa chọn PREDA KICKS! Hệ thống thanh toán tự động VietQR NAPAS 24/7 đã ghi nhận khoản thanh toán tiền cọc thành công. Đơn hàng của bạn đã được chuyển ngay tới kho điều phối bay Air chính hãng.
              </p>
            </td>
          </tr>

          <!-- Order Summary Ticket -->
          <tr>
            <td style="padding: 0 30px 20px 30px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 20px;">
                <tr>
                  <td style="padding-bottom: 12px; border-bottom: 1px solid #1e293b;">
                    <span style="color: #64748b; font-size: 11px; text-transform: uppercase; font-weight: 700;">MÃ ĐƠN HÀNG</span>
                    <div style="color: #f97316; font-size: 18px; font-weight: 800; font-family: monospace;">#${data.orderCode}</div>
                  </td>
                  <td align="right" style="padding-bottom: 12px; border-bottom: 1px solid #1e293b;">
                    <span style="color: #64748b; font-size: 11px; text-transform: uppercase; font-weight: 700;">THỜI GIAN TT</span>
                    <div style="color: #cbd5e1; font-size: 12px;">${data.paidTime}</div>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding: 16px 0 12px 0;">
                    <div style="color: #ffffff; font-size: 16px; font-weight: 700; margin-bottom: 4px;">${data.shoeName}</div>
                    <div style="color: #38bdf8; font-size: 13px; font-weight: 600;">Size: ${data.shoeSize}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #94a3b8; font-size: 13px;">Giá niêm yết:</td>
                  <td align="right" style="color: #e2e8f0; font-size: 13px; font-weight: 600;">${data.price}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #22c55e; font-size: 13px; font-weight: 600;">Đã thanh toán cọc (${data.depositRate}):</td>
                  <td align="right" style="color: #22c55e; font-size: 15px; font-weight: 700;">${data.deposit} (Đã nhận qua VietQR)</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0 0 0; color: #f97316; font-size: 13px; font-weight: 600; border-top: 1px dashed #334155;">Thanh toán khi nhận hàng (Đồng kiểm):</td>
                  <td align="right" style="padding: 8px 0 0 0; color: #f97316; font-size: 15px; font-weight: 800; border-top: 1px dashed #334155;">${data.remaining}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Shipping Info -->
          <tr>
            <td style="padding: 0 30px 20px 30px;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background: #1a2234; border-radius: 8px; padding: 14px 18px;">
                <tr>
                  <td style="color: #94a3b8; font-size: 12px;">
                    <p style="margin: 0 0 4px 0;"><strong style="color: #e2e8f0;">Địa chỉ nhận hàng:</strong> ${data.address}</p>
                    <p style="margin: 0 0 4px 0;"><strong style="color: #e2e8f0;">Số điện thoại/Zalo:</strong> ${data.phone}</p>
                    <p style="margin: 0;"><strong style="color: #e2e8f0;">Dự kiến về tay:</strong> <span style="color: #38bdf8; font-weight: 600;">${data.eta}</span></p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- AI Sneaker Care Guide -->
          <tr>
            <td style="padding: 0 30px 25px 30px;">
              <div style="background: #1e1b4b; border: 1px solid #4338ca; border-radius: 12px; padding: 18px 20px;">
                <h3 style="margin: 0 0 10px 0; color: #a5b4fc; font-size: 14px; font-weight: 700;">
                  🤖 CẨM NANG BẢO QUẢN GIÀY RIÊNG TỪ AI AGENT:
                </h3>
                <ul style="margin: 0; padding-left: 18px;">
                  ${tipsHtml}
                </ul>
              </div>
            </td>
          </tr>

          <!-- VIP Privileges Gift -->
          <tr>
            <td style="padding: 0 30px 30px 30px;">
              <div style="background: #0f172a; border-left: 4px solid #ea580c; border-radius: 0 8px 8px 0; padding: 12px 16px;">
                <p style="margin: 0; color: #e2e8f0; font-size: 12px; line-height: 1.5;">
                  🎁 <strong>Đặc quyền đi kèm đơn hàng:</strong> Đóng gói Double-box bảo vệ hộp giày nguyên vẹn 100% khi vận chuyển + Tặng kèm 01 đôi vớ bóng rổ dệt dày chính hãng PREDA KICKS.
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer Support -->
          <tr>
            <td style="background: #090d16; padding: 25px 30px; text-align: center; border-top: 1px solid #1e293b;">
              <p style="margin: 0 0 8px 0; color: #94a3b8; font-size: 12px;">
                Mọi thắc mắc về lộ trình bay Air hoặc đổi size, vui lòng liên hệ:
              </p>
              <p style="margin: 0; color: #cbd5e1; font-size: 13px; font-weight: 600;">
                Hotline / Zalo: <span style="color: #f97316;">0833 050 777</span> • Fanpage: PREDA KICKS
              </p>
              <p style="margin: 12px 0 0 0; color: #475569; font-size: 11px;">
                © 2026 PREDA KICKS. All Rights Reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

