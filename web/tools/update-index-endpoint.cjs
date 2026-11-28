const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const oldCode = "fetch('http://localhost:5678/webhook/preda-kicks-order-paid', {";
const newCode = "fetch('/api/send-invoice', {";

if (html.includes(oldCode)) {
  html = html.replace(oldCode, newCode);
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log('✅ Updated index.html fetch endpoint to /api/send-invoice');
} else {
  console.log('ℹ️ index.html already points to /api/send-invoice');
}

