const fs = require('fs');

function checkFile(fname) {
  const content = fs.readFileSync(fname, 'utf8');
  console.log('=== Checking:', fname, '===');
  console.log('modalEmail input present:', content.includes('id="modalEmail"'));
  console.log('calcEmail input present:', content.includes('id="calcEmail"'));
  console.log('qrCustomerEmailInput removed:', !content.includes('id="qrCustomerEmailInput"'));
  console.log('qrDisplayEmail present:', content.includes('id="qrDisplayEmail"'));
  console.log('RHF_VALIDATION_RULES has email:', content.includes('email: {'));
  console.log('modalFormState has email:', content.includes("email: '',"));
  console.log('calcFormState has email:', content.includes("email: '',"));
  console.log('auto trigger invoice on confirm present:', content.includes('triggerPredaAIInvoiceAgent(true)'));
}

checkFile('PREDA-KICKS-GUI-BAN-BE_3.html');
checkFile('index.html');

