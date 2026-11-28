const fs = require('fs');

function updateToast(fname) {
  let content = fs.readFileSync(fname, 'utf8');
  const target = `    // Gọi trực tiếp Vercel Serverless API /api/send-invoice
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
    }`;

  const replacement = `    // Gọi trực tiếp Vercel Serverless API /api/send-invoice
    fetch('/api/send-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload)
    }).then(res => res.json()).then(resData => {
        if (resData && resData.success) {
            console.log('✅ Serverless Invoice Agent response:', resData);
            if (resData.message) {
                showToast(resData.message);
            }
        }
    }).catch(err => {
        console.warn('Fallback notice:', err.message);
    });

    if (!silentMode) {
        setTimeout(() => {
            openAIInvoiceModal(orderPayload);
        }, 600);
    }`;

  if (content.includes(target)) {
    content = content.replace(target, replacement);
    fs.writeFileSync(fname, content, 'utf8');
    console.log(`✅ Updated toast logic in ${fname}`);
  } else {
    // Try with CRLF
    const targetCRLF = target.replace(/\n/g, '\r\n');
    const replacementCRLF = replacement.replace(/\n/g, '\r\n');
    if (content.includes(targetCRLF)) {
      content = content.replace(targetCRLF, replacementCRLF);
      fs.writeFileSync(fname, content, 'utf8');
      console.log(`✅ Updated toast logic in ${fname} (CRLF)`);
    } else {
      console.warn(`⚠️ Target not found in ${fname}`);
    }
  }
}

updateToast('PREDA-KICKS-GUI-BAN-BE_3.html');
updateToast('index.html');

