const fs = require('fs');
const vm = require('vm');

function checkJsSyntax(fname) {
  console.log(`Checking syntax of JS in ${fname}...`);
  const html = fs.readFileSync(fname, 'utf8');
  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  let passed = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    const attrs = match[1];
    const js = match[2];
    if (attrs.includes('application/ld+json') || attrs.includes('type="text/plain"')) {
      continue;
    }
    if (!js.trim() || attrs.includes('src=')) continue;
    try {
      new vm.Script(js, { filename: `${fname}_script_${count}.js` });
      passed++;
    } catch (e) {
      console.error(`❌ Syntax error in ${fname} script #${count} (line around ${html.slice(0, match.index).split('\n').length}):`, e.message);
      return false;
    }
  }
  console.log(`✅ All ${passed} JS scripts in ${fname} passed syntax check!`);
  return true;
}

checkJsSyntax('PREDA-KICKS-GUI-BAN-BE_3.html');
checkJsSyntax('index.html');
