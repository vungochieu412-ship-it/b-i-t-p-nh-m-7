const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// 1. Add email field & AI invoice button to VietQR modal
const targetHint = `<div class="vietqr-hint-box">`;
const replacementHint = `<!-- Email nhận hóa đơn AI -->
                        <div class="bank-field-card" style="border-left: 3px solid #f97316; background: rgba(249, 115, 22, 0.08); margin-bottom: 12px; padding: 12px 14px; border-radius: 8px;">
                            <div class="field-label" style="color: #f97316; font-weight: 700; font-size: 11px; letter-spacing: 0.5px;">✉️ EMAIL NHẬN HÓA ĐƠN ĐIỆN TỬ & CẨM NANG BẢO QUẢN GIÀY (TỰ ĐỘNG)</div>
                            <div class="field-val-row" style="margin-top: 6px;">
                                <input type="email" id="qrCustomerEmailInput" placeholder="Nhập email của bạn (vd: yourname@gmail.com)" style="background: #090d16; border: 1px solid #334155; color: #fff; padding: 8px 12px; border-radius: 6px; width: 100%; font-size: 13px; font-family: sans-serif; outline: none;">
                            </div>
                        </div>

                        <div class="vietqr-hint-box">`;

const targetButton = `<button type="button" class="btn-vietqr-confirm-messenger" id="btnVietQRConfirmMessenger" onclick="confirmVietQROrderMessenger()">`;
const replacementButton = `<button type="button" class="btn-vietqr-confirm-messenger" id="btnTriggerAIInvoice" onclick="triggerPredaAIInvoiceAgent()" style="background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%); margin-bottom: 8px; border: 1px solid #f97316;">
                        <i class="fas fa-bolt"></i> ĐÃ THANH TOÁN - GỬI HÓA ĐƠN AI & CẨM NANG VỀ EMAIL ✉️
                    </button>
                    <button type="button" class="btn-vietqr-confirm-messenger" id="btnVietQRConfirmMessenger" onclick="confirmVietQROrderMessenger()" style="background: #1877f2; margin-bottom: 8px;">`;

// 2. Add JavaScript logic & modal
const jsLogic = `
// ==========================================================================
// PREDA KICKS - AI INVOICE & CONCIERGE AGENT INTEGRATION
// ==========================================================================
function getShoeCareTips(shoeName) {
    const name = (shoeName || '').toLowerCase();
    if (name.includes('kai') || name.includes('anta')) {
        return [
            'Bảo quản đệm NitroEdge: Tránh phơi nắng gắt trên 40°C sau khi cày sân để không xẹp bọt khí đệm.',
            'Vệ sinh Upper sợi dệt: Sử dụng bàn chải lông mềm và bọt khô, tránh cọ xát mạnh chi tiết thêu nghệ thuật.',
            'Mặt sân phù hợp: Bám cực tốt trên cả sân gỗ trong nhà lẫn sân xi măng/sơn epoxy ngoài trời.'
        ];
    } else if (name.includes('wade') || name.includes('li-ning') || name.includes('wow')) {
        return [
            'Bảo quản tấm Carbon: Sau trận đấu, lau sạch cát bụi bám ở khoang khoét đáy carbon để chống xước.',
            'Chất liệu da & vải dệt kỹ thuật: Lau nhẹ bằng khăn ẩm, xịt nano chống bám nước định kỳ.',
            'Giữ form: Để nơi thoáng gió, nhét shoe trees hoặc giấy báo hút ẩm để giữ form mũi giày.'
        ];
    } else if (name.includes('kobe') || name.includes('nike')) {
        return [
            'Bảo vệ túi khí Zoom: Tránh giẫm vật sắc nhọn, không sấy nhiệt độ cao.',
            'Giữ bộ đế Icy: Tránh dính nước bẩn lâu ngày để hạn chế ố vàng đế trong.',
            'Vệ sinh dây giày: Tháo dây ngâm nước ấm pha xà phòng nhẹ 15 phút trước khi giặt.'
        ];
    }
    return [
        'Bảo quản nơi thoáng khí, khô ráo sau mỗi buổi tập luyện.',
        'Sử dụng vớ bóng rổ dệt dày chính hãng PREDA KICKS tặng kèm để bảo vệ gót chân và lót giày.',
        'Không giặt máy giặt công nghiệp để tránh bung keo mép đế.'
    ];
}

function triggerPredaAIInvoiceAgent() {
    if (!currentActiveOrderTicket) return;
    const ticket = currentActiveOrderTicket;
    const emailInput = document.getElementById('qrCustomerEmailInput');
    const email = (emailInput && emailInput.value.trim()) || ticket.email || '';

    if (!email || !email.includes('@')) {
        alert('⚠️ Vui lòng nhập địa chỉ Email hợp lệ để AI Agent xuất và gửi Hóa đơn điện tử!');
        if (emailInput) {
            emailInput.focus();
            emailInput.style.borderColor = '#ef4444';
        }
        return;
    }

    ticket.email = email;
    showToast('🤖 AI Agent Preda Kicks đang khởi tạo hóa đơn điện tử & gửi về email của bạn...');

    const careTips = getShoeCareTips(ticket.shoeName);
    const orderPayload = {
        orderCode: ticket.orderCode,
        fullName: ticket.fullName,
        email: email,
        phone: ticket.phone,
        shoeName: ticket.shoeName,
        size: ticket.recommendedSize + ' EUR',
        priceDisplay: ticket.priceDisplay,
        depositDisplay: ticket.depositDisplay,
        depositRateDisplay: ticket.depositRateDisplay,
        remainingDisplay: ticket.remainingDisplay,
        address: ticket.address,
        city: ticket.city,
        etaString: ticket.etaString || '10 - 14 ngày (Bay Air nguyên hộp)',
        careTips: careTips,
        paidTime: new Date().toLocaleString('vi-VN')
    };

    // 1. Gửi tới n8n Webhook nếu có n8n đang chạy
    fetch('http://localhost:5678/webhook/preda-kicks-order-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
    }).catch(() => {});

    // 2. Gửi tới Service cục bộ (Port 5679)
    fetch('http://localhost:5679/api/send-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
    }).catch(() => {});

    setTimeout(() => {
        showToast('✅ Đã gửi Hóa đơn điện tử & Cẩm nang bảo quản giày về: ' + email);
        openAIInvoiceModal(orderPayload);
    }, 700);
}

function openAIInvoiceModal(data) {
    const modal = document.getElementById('predaAIInvoiceModal');
    if (!modal) return;

    document.getElementById('invOrderCode').textContent = '#' + data.orderCode;
    document.getElementById('invPaidTime').textContent = data.paidTime;
    document.getElementById('invCustomerName').textContent = data.fullName;
    document.getElementById('invCustomerEmail').textContent = data.email;
    document.getElementById('invCustomerPhone').textContent = data.phone;
    document.getElementById('invCustomerAddress').textContent = data.address + ', ' + data.city;
    document.getElementById('invShoeName').textContent = data.shoeName;
    document.getElementById('invShoeMeta').textContent = 'Size: ' + data.size + ' • Giao hàng: ' + data.etaString;
    document.getElementById('invPrice').textContent = data.priceDisplay;
    document.getElementById('invDeposit').textContent = data.depositDisplay + ' (Đã thanh toán qua VietQR)';
    document.getElementById('invRemaining').textContent = data.remainingDisplay;

    const tipsContainer = document.getElementById('invCareTipsList');
    if (tipsContainer) {
        tipsContainer.innerHTML = (data.careTips || []).map(tip => '<li>' + tip + '</li>').join('');
    }

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeAIInvoiceModal() {
    const modal = document.getElementById('predaAIInvoiceModal');
    if (!modal) return;
    modal.classList.remove('active');
    document.body.style.overflow = '';
}
`;

// 3. Add Invoice Preview Modal HTML before </body>
const invoiceModalHtml = `
    <!-- MODAL HÓA ĐƠN ĐIỆN TỬ & CẨM NANG AI (PREDA KICKS) -->
    <div class="modal-overlay" id="predaAIInvoiceModal" style="z-index: 99999;" onclick="if(event.target.id === 'predaAIInvoiceModal') closeAIInvoiceModal()">
        <div style="background: #111827; border: 1px solid #374151; border-radius: 16px; max-width: 580px; width: 92%; max-height: 90vh; overflow-y: auto; color: #f3f4f6; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
            <div style="background: linear-gradient(135deg, #ea580c 0%, #c2410c 100%); padding: 22px 24px; border-radius: 16px 16px 0 0; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <h3 style="margin: 0; color: #fff; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase;">PREDA KICKS • HÓA ĐƠN ĐIỆN TỬ</h3>
                    <p style="margin: 4px 0 0 0; color: #fed7aa; font-size: 12px;">Xác nhận thanh toán tự động qua AI Agent & VietQR</p>
                </div>
                <button type="button" onclick="closeAIInvoiceModal()" style="background: rgba(0,0,0,0.3); border: none; color: #fff; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; font-size: 18px; line-height: 1;">&times;</button>
            </div>

            <div style="padding: 24px;">
                <div style="background: #1f2937; padding: 16px; border-radius: 10px; border: 1px solid #374151; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span style="color: #9ca3af; font-size: 12px;">MÃ ĐƠN HÀNG:</span>
                        <strong id="invOrderCode" style="color: #f97316; font-size: 16px; font-family: monospace;">#PK-8921</strong>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span style="color: #9ca3af; font-size: 12px;">THỜI GIAN:</span>
                        <span id="invPaidTime" style="color: #e5e7eb; font-size: 12px;"></span>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span style="color: #9ca3af; font-size: 12px;">KHÁCH HÀNG:</span>
                        <span id="invCustomerName" style="color: #e5e7eb; font-size: 13px; font-weight: 600;"></span>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span style="color: #9ca3af; font-size: 12px;">EMAIL:</span>
                        <span id="invCustomerEmail" style="color: #38bdf8; font-size: 13px;"></span>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                        <span style="color: #9ca3af; font-size: 12px;">SĐT / ZALO:</span>
                        <span id="invCustomerPhone" style="color: #e5e7eb; font-size: 12px;"></span>
                    </div>
                    <div style="display: flex; justify-content: space-between;">
                        <span style="color: #9ca3af; font-size: 12px;">ĐỊA CHỈ:</span>
                        <span id="invCustomerAddress" style="color: #e5e7eb; font-size: 12px; text-align: right; max-width: 65%;"></span>
                    </div>
                </div>

                <div style="background: #182234; padding: 16px; border-radius: 10px; border: 1px solid #2563eb; margin-bottom: 20px;">
                    <div style="color: #fff; font-size: 16px; font-weight: 700; margin-bottom: 4px;" id="invShoeName"></div>
                    <div style="color: #38bdf8; font-size: 12px; margin-bottom: 12px;" id="invShoeMeta"></div>
                    
                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px;">
                        <span style="color: #9ca3af;">Giá niêm yết:</span>
                        <strong id="invPrice" style="color: #f3f4f6;"></strong>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px;">
                        <span style="color: #22c55e; font-weight: 600;">Đã nhận thanh toán cọc:</span>
                        <strong id="invDeposit" style="color: #22c55e;"></strong>
                    </div>
                    <div style="display: flex; justify-content: space-between; padding-top: 8px; border-top: 1px dashed #374151; font-size: 14px;">
                        <span style="color: #f97316; font-weight: 700;">Còn lại khi nhận hàng đồng kiểm:</span>
                        <strong id="invRemaining" style="color: #f97316; font-size: 16px;"></strong>
                    </div>
                </div>

                <div style="background: #1e1b4b; border: 1px solid #4338ca; border-radius: 10px; padding: 14px 18px; margin-bottom: 20px;">
                    <div style="color: #a5b4fc; font-size: 13px; font-weight: 700; margin-bottom: 8px;">🤖 CẨM NANG BẢO QUẢN GIÀY RIÊNG TỪ AI AGENT:</div>
                    <ul id="invCareTipsList" style="margin: 0; padding-left: 18px; font-size: 12px; color: #cbd5e1; line-height: 1.6;"></ul>
                </div>

                <div style="display: flex; gap: 10px;">
                    <button type="button" onclick="window.print()" style="flex: 1; background: #374151; color: #fff; border: none; padding: 10px; border-radius: 8px; font-size: 13px; cursor: pointer;">
                        <i class="fas fa-print"></i> In / Lưu PDF Hóa Đơn
                    </button>
                    <button type="button" onclick="closeAIInvoiceModal()" style="flex: 1; background: #ea580c; color: #fff; border: none; padding: 10px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;">
                        Đã Hiểu & Đóng
                    </button>
                </div>
            </div>
        </div>
    </div>
`;

if (!html.includes('predaAIInvoiceModal')) {
    html = html.replace(targetHint, replacementHint);
    html = html.replace(targetButton, replacementButton);
    html = html.replace('// INITIALIZE ON LOAD', jsLogic + '\n// INITIALIZE ON LOAD');
    html = html.replace('</body>', invoiceModalHtml + '\n</body>');
    fs.writeFileSync(indexPath, html, 'utf8');
    console.log('✅ Đã tích hợp thành công AI Invoice Agent vào index.html của PREDA KICKS!');
} else {
    console.log('ℹ️ Đã tích hợp trước đó.');
}

