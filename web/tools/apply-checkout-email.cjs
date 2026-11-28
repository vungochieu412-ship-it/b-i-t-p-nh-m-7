const fs = require('fs');
const path = require('path');

function patchFile(fileName) {
  const filePath = path.join(__dirname, '..', fileName);
  if (!fs.existsSync(filePath)) {
    console.log(`File ${fileName} not found, skipping.`);
    return;
  }
  let code = fs.readFileSync(filePath, 'utf8');
  console.log(`\n========================================\nPatching ${fileName} (length: ${code.length})...`);

  // 1. Add email field into Modal Order Form HTML
  const modalEmailHtml = `

                            <div class="rhf-form-group">
                                <label class="rhf-label" for="modalEmail">
                                    <span>Email Nhận Hóa Đơn Điện Tử & Cẩm Nang Giày <span class="required-star">*</span></span>
                                </label>
                                <div class="rhf-input-wrap">
                                    <input type="email" id="modalEmail" class="rhf-input" placeholder="Ví dụ: ballervip@gmail.com" oninput="onModalInputChange('email', this.value)" onblur="onModalInputBlur('email')">
                                    <i class="fas fa-check-circle rhf-valid-icon"></i>
                                </div>
                                <div class="rhf-error-msg" id="modalErrEmail"><i class="fas fa-exclamation-circle"></i> <span></span></div>
                            </div>`;

  if (!code.includes('id="modalEmail"')) {
    const modalRegex = /(<div class="rhf-error-msg" id="modalErrFullName">[\s\S]*?<\/div>\r?\n\s*<\/div>)/;
    if (modalRegex.test(code)) {
      code = code.replace(modalRegex, `$1${modalEmailHtml}`);
      console.log('✅ Added modalEmail input');
    } else {
      console.warn('⚠️ Could not find modalFullName anchor for modalEmail');
    }
  } else {
    console.log('ℹ️ modalEmail already present');
  }

  // 2. Add email field into Calculator Form HTML
  const calcEmailHtml = `

                        <div class="rhf-form-group">
                            <label class="rhf-label" for="calcEmail">
                                <span>Email nhận hóa đơn điện tử & cẩm nang giày <span class="required-star" aria-hidden="true">*</span></span>
                            </label>
                            <div class="rhf-input-wrap">
                                <input type="email" id="calcEmail" class="rhf-input" placeholder="Ví dụ: nguyenvana@gmail.com" autocomplete="email" aria-required="true" aria-describedby="calcErrEmail" oninput="onCalcInputChange('email', this.value)" onblur="onCalcInputBlur('email')">
                                <i class="fas fa-check-circle rhf-valid-icon"></i>
                            </div>
                            <div class="rhf-error-msg" id="calcErrEmail"><i class="fas fa-exclamation-circle"></i> <span></span></div>
                        </div>`;

  if (!code.includes('id="calcEmail"')) {
    const calcRegex = /(<div class="rhf-error-msg" id="calcErrFullName">[\s\S]*?<\/div>\r?\n\s*<\/div>)/g;
    if (calcRegex.test(code)) {
      code = code.replace(calcRegex, `$1${calcEmailHtml}`);
      console.log('✅ Added calcEmail input');
    } else {
      console.warn('⚠️ Could not find calcFullName anchor for calcEmail');
    }
  } else {
    console.log('ℹ️ calcEmail already present');
  }

  // 3. Update VietQR Modal: Replace manual email input with confirmed display card
  const oldQrInputRegex = /<!-- Email nhận hóa đơn AI -->[\s\S]*?<input type="email" id="qrCustomerEmailInput"[\s\S]*?<\/div>[\s\S]*?<\/div>/;
  const newQrDisplayCard = `<!-- Email nhận hóa đơn AI (Tự động hiển thị từ thông tin khách hàng) -->
                        <div class="bank-field-card" style="border-left: 3px solid #10b981; background: rgba(16, 185, 129, 0.08); margin-bottom: 12px; padding: 12px 14px; border-radius: 8px;">
                            <div class="field-label" style="color: #10b981; font-weight: 700; font-size: 11px; letter-spacing: 0.5px;">✉️ EMAIL NHẬN HÓA ĐƠN & CẨM NANG BẢO QUẢN GIÀY</div>
                            <div class="field-val-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between;">
                                <span class="field-val font-mono" id="qrDisplayEmail" style="color: #38bdf8; font-size: 13.5px; font-weight: 600;">(Đang cập nhật)</span>
                                <span style="font-size: 11px; color: #10b981; background: rgba(16, 185, 129, 0.2); padding: 3px 8px; border-radius: 4px; font-weight: 600;"><i class="fas fa-robot"></i> Tự động gửi</span>
                            </div>
                        </div>`;

  if (oldQrInputRegex.test(code)) {
    code = code.replace(oldQrInputRegex, newQrDisplayCard);
    console.log('✅ Replaced VietQR email input with confirmed display card');
  } else {
    console.log('ℹ️ Old VietQR email input not matched or already updated');
  }

  // 4. Update Validation Rules in JavaScript: add email rule
  const validationRegex = /const RHF_VALIDATION_RULES = \{\r?\n\s+fullName: \{\r?\n\s+required: "Vui lòng nhập họ và tên của bạn",\r?\n\s+minLength: \{ value: 2, message: "Họ và tên tối thiểu 2 ký tự" \}\r?\n\s+\},/;
  const newValidationRules = `const RHF_VALIDATION_RULES = {
    fullName: {
        required: "Vui lòng nhập họ và tên của bạn",
        minLength: { value: 2, message: "Họ và tên tối thiểu 2 ký tự" }
    },
    email: {
        required: "Vui lòng nhập địa chỉ email nhận hóa đơn điện tử",
        pattern: { value: /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/, message: "Địa chỉ email không hợp lệ (ví dụ: name@gmail.com)" }
    },`;

  if (validationRegex.test(code)) {
    code = code.replace(validationRegex, newValidationRules);
    console.log('✅ Added email to RHF_VALIDATION_RULES');
  } else {
    console.log('ℹ️ RHF_VALIDATION_RULES already updated or pattern not found');
  }

  // 5. Update modalFormState and calcFormState: include email: ''
  code = code.replace(
    /let modalFormState = \{\r?\n\s+shoe: null,\r?\n\s+size: '42',\r?\n\s+footType: 'standard',\r?\n\s+depositRate: 0\.3,\r?\n\s+fullName: '',/g,
    `let modalFormState = {\n    shoe: null,\n    size: '42',\n    footType: 'standard',\n    depositRate: 0.3,\n    fullName: '',\n    email: '',`
  );

  code = code.replace(
    /let calcFormState = \{\r?\n\s+shoe: null,\r?\n\s+size: '42',\r?\n\s+footType: 'standard',\r?\n\s+depositRate: 0\.3,\r?\n\s+fullName: '',/g,
    `let calcFormState = {\n    shoe: null,\n    size: '42',\n    footType: 'standard',\n    depositRate: 0.3,\n    fullName: '',\n    email: '',`
  );

  // 6. Update initModalOrderForm: reset email input
  const nameElResetRegex = /if \(nameEl\) \{ nameEl\.value = modalFormState\.fullName; nameEl\.classList\.remove\('is-invalid', 'is-valid'\); \}/;
  const emailElReset = `if (nameEl) { nameEl.value = modalFormState.fullName; nameEl.classList.remove('is-invalid', 'is-valid'); }
    const emailEl = document.getElementById('modalEmail');
    if (emailEl) { emailEl.value = modalFormState.email || ''; emailEl.classList.remove('is-invalid', 'is-valid'); }`;
  if (nameElResetRegex.test(code) && !code.includes("document.getElementById('modalEmail')")) {
    code = code.replace(nameElResetRegex, emailElReset);
    console.log('✅ Added emailEl reset to initModalOrderForm');
  }

  // 7. Update checkModalFormValid and checkCalcFormValid to validate email
  code = code.replace(
    /for \(const key of \['fullName', 'phone', 'city', 'address'\]\) \{/g,
    `for (const key of ['fullName', 'email', 'phone', 'city', 'address']) {`
  );

  code = code.replace(
    /\['fullName', 'phone', 'city', 'address'\]\.find/g,
    `['fullName', 'email', 'phone', 'city', 'address'].find`
  );

  // 8. Update submitModalOrder and submitCalcOrder to pass email to openVietQRPaymentModal
  code = code.replace(
    /orderCode: modalFormState\.orderCode,\r?\n\s+fullName: modalFormState\.fullName,\r?\n\s+phone: modalFormState\.phone,/g,
    `orderCode: modalFormState.orderCode,\n            fullName: modalFormState.fullName,\n            email: modalFormState.email,\n            phone: modalFormState.phone,`
  );

  code = code.replace(
    /orderCode: calcFormState\.orderCode,\r?\n\s+fullName: calcFormState\.fullName,\r?\n\s+phone: calcFormState\.phone,/g,
    `orderCode: calcFormState.orderCode,\n            fullName: calcFormState.fullName,\n            email: calcFormState.email,\n            phone: calcFormState.phone,`
  );

  // 9. Update openVietQRPaymentModal to fill qrDisplayEmail
  const remElRegex = /if \(remEl\) remEl\.textContent = `Còn lại khi nhận hàng: \${orderData\.remainingDisplay}`;/;
  const emailDisplayInject = `if (remEl) remEl.textContent = \`Còn lại khi nhận hàng: \${orderData.remainingDisplay}\`;
    const displayEmailEl = document.getElementById('qrDisplayEmail');
    if (displayEmailEl) {
        displayEmailEl.textContent = orderData.email || 'Chưa cung cấp email';
    }`;
  if (remElRegex.test(code) && !code.includes('displayEmailEl.textContent = orderData.email')) {
    code = code.replace(remElRegex, emailDisplayInject);
    console.log('✅ Injected displayEmail update into openVietQRPaymentModal');
  }

  // 10. Update confirmVietQROrderMessenger to automatically trigger invoice agent
  const confirmMessengerRegex = /function confirmVietQROrderMessenger\(\) \{\r?\n\s+if \(!currentActiveOrderTicket\) return;\r?\n\s+const ticket = currentActiveOrderTicket;/;
  const confirmMessengerReplace = `function confirmVietQROrderMessenger() {
    if (!currentActiveOrderTicket) return;
    const ticket = currentActiveOrderTicket;

    // Tự động kích hoạt AI Agent gửi hóa đơn và cẩm nang về email khách hàng khi xác nhận thanh toán
    if (ticket.email) {
        triggerPredaAIInvoiceAgent(true);
    }`;

  if (confirmMessengerRegex.test(code) && !code.includes('// Tự động kích hoạt AI Agent gửi hóa đơn và cẩm nang')) {
    code = code.replace(confirmMessengerRegex, confirmMessengerReplace);
    console.log('✅ Added auto-trigger AI invoice on confirmVietQROrderMessenger');
  }

  // 11. Update triggerPredaAIInvoiceAgent to support silent mode and read ticket.email directly
  const oldTriggerRegex = /function triggerPredaAIInvoiceAgent\(\) \{[\s\S]*?setTimeout\(\(\) => \{[\s\S]*?openAIInvoiceModal\(orderPayload\);[\s\S]*?\}, 700\);\r?\n\}/;
  const newTriggerFunc = `function triggerPredaAIInvoiceAgent(silentMode = false) {
    if (!currentActiveOrderTicket) return;
    const ticket = currentActiveOrderTicket;
    const email = (ticket.email || '').trim();

    if (!email || !email.includes('@')) {
        if (!silentMode) {
            alert('⚠️ Đơn hàng chưa có địa chỉ Email hợp lệ để gửi Hóa đơn điện tử!');
        }
        return;
    }

    if (!silentMode) {
        showToast('🤖 AI Agent PREDA KICKS đang lập hóa đơn và gửi email cho bạn...');
    } else {
        showToast('✉️ AI Agent đang tự động gửi hóa đơn điện tử về: ' + email);
    }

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

    // Gọi trực tiếp Vercel Serverless API /api/send-invoice
    fetch('/api/send-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
    }).then(res => res.json()).then(resData => {
        if (resData && resData.success) {
            console.log('✅ Serverless Invoice Agent response:', resData);
        }
    }).catch(err => {
        console.warn('Fallback notice:', err.message);
    });

    if (!silentMode) {
        setTimeout(() => {
            showToast('✅ Đã gửi Hóa đơn điện tử & Cẩm nang bảo quản giày về: ' + email);
            openAIInvoiceModal(orderPayload);
        }, 700);
    }
}`;

  if (oldTriggerRegex.test(code)) {
    code = code.replace(oldTriggerRegex, newTriggerFunc);
    console.log('✅ Updated triggerPredaAIInvoiceAgent with silentMode & direct ticket.email reading');
  }

  fs.writeFileSync(filePath, code, 'utf8');
  console.log(`🎉 Finished patching ${fileName} successfully!`);
}

patchFile('PREDA-KICKS-GUI-BAN-BE_3.html');
patchFile('index.html');
