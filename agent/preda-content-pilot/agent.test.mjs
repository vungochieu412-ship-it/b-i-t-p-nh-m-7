import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import net from 'node:net';
import { Readable } from 'node:stream';
import { Store, Agent, ApiError, MINUTE, DAY, parseTime, parseCsv, csvRows, collectSources, requestJson } from './engine.mjs';
import { convertPlan, applyPlan } from './sheets.mjs';
import { DEFAULTS, publicConfig, validateConfig, createApplication, findDashboard } from './server.mjs';

const fixed = Date.parse('2026-11-19T08:00:00Z');
const snapshot = JSON.parse(fs.readFileSync(new URL('./plan-snapshot.json', import.meta.url), 'utf8')).values;
const response = body => ({ ok: true, status: 200, json: async () => body });
const config = () => ({ ...DEFAULTS, mode: 'live', pageId: '123', openaiApiKey: 'fake-openai', facebookPageToken: 'fake-meta', publishingEnabled: true, autoApprove: true, sheetAutoSync: false });
function job(store, fields = {}) {
  const row = { id: 'one', topic: 'Chọn giày theo sân', brief: 'Nội dung cần nghiên cứu', scheduled_at: new Date(Date.now() + DAY).toISOString(), ...fields };
  store.import([row]); return store.get(row.id);
}
function ready(store, fields = {}) { const j = job(store, fields); store.patch(j.id, { status: 'ready', page_id: '123', content: 'Bài viết gốc, hữu ích cho người chơi bóng rổ. Có nguồn tham khảo.', demo: 0 }); return store.get(j.id); }

test('Vietnam local datetime, explicit offset, invalid calendar and 24-hour rollover', () => {
  assert.equal(parseTime('2026-11-21T20:00'), Date.parse('2026-11-21T13:00:00Z'));
  assert.equal(parseTime('2026-11-21T20:00+07:00'), parseTime('2026-11-21T20:00'));
  for (const s of ['2026-02-30T20:00', '2026-11-21T24:00', '2026-11-21T20:99', '21/11/2026']) assert.throws(() => parseTime(s));
});
test('CSV preserves quoted commas, multiline cells, BOM and escaped quotes', () => {
  const r = parseCsv('\uFEFFid,topic,brief,scheduled_at\r\none,"A, B","line 1\nline ""2""",2026-11-21T20:00');
  assert.equal(r[0].topic, 'A, B'); assert.equal(r[0].brief, 'line 1\nline "2"');
  assert.throws(() => csvRows('"unclosed'));
});
test('CSV import is idempotent and a conflicting import rolls back the batch', () => {
  const s = new Store(':memory:'); const first = job(s);
  const row = { id: first.id, topic: first.topic, brief: first.brief, scheduled_at: new Date(first.scheduled_at).toISOString() };
  assert.equal(s.import([row]).skipped, 1);
  assert.throws(() => s.import([{ ...row, id: 'new' }, { ...row, topic: 'Conflict' }]));
  assert.equal(s.all().length, 1); s.db.close();
});
test('snapshot maps exact future sheet rows and retains original media formats', () => {
  const p = convertPlan(snapshot, DEFAULTS, fixed);
  assert.equal(p.rows.length, 12); assert.equal(p.skippedPosted, 6); assert.equal(p.skippedPast, 8);
  assert.equal(p.rows[0].source_row, 20); assert.equal(p.rows[0].scheduled_at, '2026-11-19T20:00:00+07:00');
  assert.equal(p.rows[1].format, 'Reel'); assert.equal(p.rows[1].scheduled_at, '2026-11-19T20:30:00+07:00');
  assert.equal(p.rows.filter(r => r.format === 'Carousel').length, 2);
  assert(p.rows[4].brief.includes('bảng size')); // 23 November single image
});
test('sheet sync is idempotent; unsent edits reset the draft and sent edits become conflicts', () => {
  const s = new Store(':memory:'); let p = convertPlan(snapshot, DEFAULTS, fixed);
  assert.equal(applyPlan(s, p, fixed).added, 12); assert.equal(applyPlan(s, p, fixed).unchanged, 12);
  const id = p.rows[0].id; s.patch(id, { status: 'review', content: 'old draft' });
  const changed = structuredClone(snapshot); changed[19][6] = 'Chủ đề đã sửa';
  p = convertPlan(changed, DEFAULTS, fixed); assert.equal(applyPlan(s, p, fixed).updated, 1); assert.equal(s.get(id).content, '');
  s.patch(id, { status: 'scheduled', post_id: '123_999' }); changed[19][6] = 'Sửa lần nữa';
  const r = applyPlan(s, convertPlan(changed, DEFAULTS, fixed), fixed); assert.equal(r.conflicts.length, 1); assert.equal(s.get(id).topic, 'Chủ đề đã sửa'); s.db.close();
});
test('removed unsent sheet rows are cancelled and malformed sheet dates stop the entire sync', () => {
  const s = new Store(':memory:'); const p = convertPlan(snapshot, DEFAULTS, fixed); applyPlan(s, p, fixed);
  const edited = structuredClone(snapshot); edited[19][11] = 'Đã đăng';
  assert.equal(applyPlan(s, convertPlan(edited, DEFAULTS, fixed), fixed).cancelled, 1);
  edited[20][0] = 'bad-date'; assert.throws(() => convertPlan(edited, DEFAULTS, fixed)); s.db.close();
});
test('source extraction only admits HTTPS and exact allowed domain boundaries', () => {
  const r = { output: [{ content: [{ annotations: [{ type: 'url_citation', url: 'https://nike.com/a', title: 'Nike' }, { type: 'url_citation', url: 'https://evilnike.com/fake' }, { type: 'url_citation', url: 'javascript:alert(1)' }] }], action: { sources: [{ url: 'https://nike.com/a' }, { url: 'https://news.nike.com/b' }] } }] };
  assert.equal(collectSources(r, ['nike.com']).length, 2);
});
test('API timeouts and 5xx are uncertain; definite 4xx errors redact provider messages', async () => {
  await assert.rejects(requestJson('https://example.com', {}, async () => { throw Error('secret'); }), e => e.uncertain && !e.message.includes('secret'));
  await assert.rejects(requestJson('https://example.com', {}, async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 190, message: 'SECRET TOKEN' } }) })), e => !e.uncertain && !e.message.includes('SECRET'));
});
test('demo never calls a remote API and demo jobs cannot be scheduled', async () => {
  const s = new Store(':memory:'); job(s); const a = new Agent(s, () => DEFAULTS, async () => { throw Error('must not call'); });
  await a.tick(); assert.equal(s.get('one').demo, 1); assert.equal(s.get('one').status, 'review'); s.db.close();
});
test('AI research requires web search, retains real result URLs and separates caption from production script', async () => {
  const s = new Store(':memory:'); const j = job(s, { format: 'Reel' }); let calls = 0;
  const a = new Agent(s, config, async (url, opts) => {
    calls++; const b = JSON.parse(opts.body); assert.equal(b.store, false);
    if (calls === 1) { assert.equal(b.tool_choice, 'required'); assert.equal(b.tools[0].type, 'web_search'); return response({ status: 'completed', output: [{ type: 'web_search_call', action: { sources: [{ url: 'https://nike.com/guide', title: 'Nike' }, { url: 'https://adidas.com/guide', title: 'Adidas' }] } }, { content: [{ type: 'output_text', text: 'Ghi chú nghiên cứu có nguồn chính thức, không bịa số liệu.' }] }] }); }
    assert.equal(b.text.format.strict, true);
    return response({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ content: 'Chọn giày cần xem sân chơi, độ vừa chân và nhu cầu thực tế của bạn.', production: 'Cảnh 1: quay mặt đế; Cảnh 2: giải thích tiêu chí.', source_urls: ['https://nike.com/guide', 'https://adidas.com/guide'], issues: [] }) }] }] });
  });
  const draft = await a.research(j, config()); assert.equal(calls, 2); assert.equal(draft.sources.length, 2); assert(draft.production.includes('Cảnh 1')); assert(!draft.content.includes('Cảnh 1')); assert(draft.content.includes('https://nike.com/guide')); s.db.close();
});
test('insufficient research sources stops before drafting', async () => {
  const s = new Store(':memory:'); const j = job(s); let calls = 0;
  const a = new Agent(s, config, async () => { calls++; return response({ status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Chưa có cơ sở.' }] }] }); });
  await assert.rejects(a.research(j, config()), /Không đủ nguồn/); assert.equal(calls, 1); s.db.close();
});
test('auto-approval keeps drafts with unresolved research issues in review', async () => {
  const s = new Store(':memory:'); job(s); let writes = 0; const a = new Agent(s, config, async () => { writes++; return response({}); });
  a.research = async () => ({ content: 'Bản nháp cần kiểm tra mẫu và số liệu trước khi đăng.', production: '', sources: [], issues: ['Thiếu mã mẫu để đối chiếu.'], research: '', demo: 0 });
  await a.tick(); assert.equal(s.get('one').status, 'review'); assert.equal(writes, 0); s.db.close();
});
test('native text scheduling uses unpublished flag and timestamp; repeated ticks do not resend', async () => {
  const s = new Store(':memory:'); ready(s); let posts = 0;
  const a = new Agent(s, config, async (url, opts) => {
    if (opts.method === 'POST') { posts++; const body = new URLSearchParams(opts.body); assert.equal(body.get('published'), 'false'); assert.equal(body.get('scheduled_publish_time'), String(Math.floor(s.get('one').scheduled_at / 1000))); return response({ id: '123_999' }); }
    return response({ id: '123', name: 'Preda' });
  });
  await a.tick(); await a.tick(); assert.equal(posts, 1); assert.equal(s.get('one').status, 'scheduled'); s.db.close();
});
test('lost response is held uncertain and never retried automatically', async () => {
  const s = new Store(':memory:'); ready(s); let writes = 0;
  const a = new Agent(s, config, async (url, opts) => { if (opts.method === 'POST') { writes++; throw Error('timeout'); } return response({ id: '123' }); });
  await a.tick(); await a.tick(); assert.equal(s.get('one').status, 'uncertain'); assert.equal(writes, 1); s.db.close();
});
test('pause or cancellation during Page verification prevents dispatch', async () => {
  for (const action of ['pause', 'cancel']) {
    const s = new Store(':memory:'); ready(s); const c = config(); let writes = 0;
    const a = new Agent(s, () => c, async (url, opts) => { if (opts.method === 'POST') writes++; else if (action === 'pause') c.publishingEnabled = false; else s.patch('one', { status: 'cancelled' }, 'ready'); return response({ id: '123' }); });
    await a.tick(); assert.equal(writes, 0); s.db.close();
  }
});
test('missing media keeps image/Carousel/Reel out of Facebook', async () => {
  for (const format of ['Ảnh đơn', 'Carousel', 'Reel']) {
    const s = new Store(':memory:'); ready(s, { format }); let calls = 0;
    await new Agent(s, config, async () => { calls++; return response({}); }).tick();
    assert.equal(calls, 0); assert.equal(s.get('one').status, 'ready'); s.db.close();
  }
});
test('Carousel uploads unpublished temporary photos before creating one scheduled feed post', async () => {
  const s = new Store(':memory:'); ready(s, { format: 'Carousel' }); s.patch('one', { assets: ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg'] });
  let photos = 0, feeds = 0;
  const a = new Agent(s, config, async (url, opts) => {
    if (url.includes('/photos')) { photos++; const b = new URLSearchParams(opts.body); assert.equal(b.get('temporary'), 'true'); assert.equal(b.get('published'), 'false'); return response({ id: String(100 + photos) }); }
    if (url.includes('/feed')) { feeds++; const b = new URLSearchParams(opts.body); assert.equal(JSON.parse(b.get('attached_media')).length, 2); return response({ id: '123_900' }); }
    return response({ id: '123' });
  });
  await a.tick(); assert.equal(photos, 2); assert.equal(feeds, 1); assert.equal(s.get('one').status, 'scheduled'); s.db.close();
});
test('Reel persists video ID, waits for processing, and finishes with SCHEDULED state', async () => {
  const s = new Store(':memory:'); ready(s, { format: 'Reel' }); s.patch('one', { assets: ['https://cdn.example/video.mp4'], media_ai: 1 }); let finishes = 0;
  const a = new Agent(s, config, async (url, opts) => {
    if (url.startsWith('https://rupload.facebook.com')) { assert.equal(opts.headers.Authorization, 'OAuth fake-meta'); assert.equal(opts.headers.file_url, 'https://cdn.example/video.mp4'); return response({ success: true }); }
    if (url.includes('/video_reels')) { const b = new URLSearchParams(opts.body); if (b.get('upload_phase') === 'start') return response({ video_id: '888', upload_url: 'https://rupload.facebook.com/video-upload/v27.0/888' }); finishes++; assert.equal(b.get('video_state'), 'SCHEDULED'); assert.equal(b.get('is_ai_generated'), 'true'); return response({ success: true }); }
    if (url.includes('/888?')) return response({ id: '888', status: { video_status: 'ready', publishing_phase: { publish_status: 'draft' } } });
    return response({ id: '123' });
  });
  await a.tick(); assert.equal(s.get('one').status, 'processing'); assert.equal(s.get('one').video_id, '888');
  await a.tick(); assert.equal(s.get('one').status, 'scheduled'); assert.equal(finishes, 1); s.db.close();
});
test('Reel upload credentials never go to an untrusted upload host', async () => {
  const s = new Store(':memory:'); ready(s, { format: 'Reel' }); s.patch('one', { assets: ['https://cdn.example/video.mp4'] }); let leaked = false;
  await new Agent(s, config, async (url, opts) => { if (url.includes('evil.example')) leaked = true; return response(url.includes('/video_reels') ? { video_id: '888', upload_url: 'https://evil.example/upload' } : { id: '123' }); }).tick();
  assert.equal(leaked, false); assert.equal(s.get('one').status, 'uncertain'); s.db.close();
});
test('missed schedules never turn into immediate public posts', async () => {
  const s = new Store(':memory:'); const r = ready(s); let calls = 0;
  await new Agent(s, config, async () => { calls++; return response({}); }).tick(r.scheduled_at + MINUTE);
  assert.equal(s.get('one').status, 'missed'); assert.equal(calls, 0); s.db.close();
});
test('restart holds interrupted writes for reconciliation', () => {
  const s = new Store(':memory:'); ready(s); s.patch('one', { status: 'dispatching' }); s.recover(); assert.equal(s.get('one').status, 'uncertain'); s.db.close();
});
test('config API projection excludes every private key and validates unsafe configurations', () => {
  const safe = publicConfig({ ...config(), googleServiceAccount: 'PRIVATE' });
  assert(!JSON.stringify(safe).includes('fake-')); assert(!('googleServiceAccount' in safe));
  assert.throws(() => validateConfig({ ...DEFAULTS, publishingEnabled: true }));
  assert.throws(() => validateConfig({ ...DEFAULTS, allowedDomains: ['https://nike.com'] }));
});
test('dashboard JavaScript parses and includes all operator controls', () => {
  const html = fs.readFileSync(new URL('./public/index.html', import.meta.url), 'utf8');
  new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  for (const control of ['sheetAutoSync', 'publishingEnabled', 'assetUrls', 'rights', 'postTime', 'reelTime']) assert(html.includes(`id="${control}"`));
});
test('HTTP handlers bind loopback, reject invalid CSRF/Host, and never serve config.json', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preda-agent-test-'));
  const app = createApplication({ directory: dir, port: 0 });
  await app.start({ runWorker: false });
  try {
    // Invoke the real Node HTTP request handler directly. This environment
    // denies client socket connections, including loopback, with EACCES.
    assert.equal(app.server.address().address, '127.0.0.1');
    const invoke = (url, opts = {}) => new Promise(resolve => {
      const req = Readable.from([Buffer.from(opts.body || '')]); req.url = url; req.method = opts.method || 'GET'; req.headers = { host: `127.0.0.1:${app.server.address().port}`, ...opts.headers };
      const res = { headers: {}, status: 200, setHeader(k, v) { this.headers[k] = v; }, writeHead(status) { this.status = status; }, end(body) { resolve({ status: this.status, body: String(body || '') }); } };
      app.server.emit('request', req, res);
    });
    const html = (await invoke('/')).body; const token = html.match(/const csrf='([a-f0-9]+)'/)[1];
    const externalNavigation = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' };
    assert.equal((await invoke('/', { headers: externalNavigation })).status, 200);
    assert.equal((await invoke('/api/state', { headers: externalNavigation })).status, 403);
    assert.equal((await invoke('/', { headers: { ...externalNavigation, 'sec-fetch-dest': 'iframe' } })).status, 403);
    const health = JSON.parse((await invoke('/api/health')).body);
    const actualUrl = await findDashboard(dir, async url => {
      assert.equal(url, `http://127.0.0.1:${app.server.address().port}/api/health`);
      return response(health);
    });
    assert.equal(actualUrl, `http://127.0.0.1:${app.server.address().port}`);
    assert.equal((await invoke('/config.json')).status, 404);
    assert.equal((await invoke('/api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    const saved = await invoke('/api/config', { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-token': token }, body: JSON.stringify({ openaiApiKey: 'not-a-real-key', sheetAutoSync: false }) });
    assert.equal(saved.status, 200); const safe = (await invoke('/api/state')).body; assert(!safe.includes('not-a-real-key'));
    const wrong = await invoke('/api/state', { headers: { host: 'evil.example' } }); assert.equal(wrong.status, 403);
  } finally { await app.close(); assert(path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep)); fs.rmSync(dir, { recursive: true }); }
});
test('occupied port selects an available loopback port and second launch preserves the active queue', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preda-launch-'));
  const occupied = net.createServer();
  await new Promise(resolve => occupied.listen(0, '127.0.0.1', resolve));
  const app = createApplication({ directory: dir, port: occupied.address().port });
  try {
    await app.start({ runWorker: false, fallbackPort: true });
    const address = app.server.address();
    assert.notEqual(address.port, occupied.address().port);
    assert.equal(address.address, '127.0.0.1');
    const info = JSON.parse(fs.readFileSync(path.join(dir, 'data/dashboard.json'), 'utf8'));
    assert.equal(info.port, address.port);
    const second = createApplication({ directory: dir, port: 0 });
    try { await assert.rejects(second.start({ runWorker: false }), { code: 'AGENT_RUNNING' }); }
    finally { second.store.db.close(); }
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'data/dashboard.json'), 'utf8')).instanceId, info.instanceId);
  } finally {
    await app.close();
    await new Promise(resolve => occupied.close(resolve));
    assert(!fs.existsSync(path.join(dir, 'data/instance.lock')));
    assert(!fs.existsSync(path.join(dir, 'data/dashboard.json')));
    fs.rmSync(dir, { recursive: true });
  }
});
test('a snapshot permits live drafting while keeping all Facebook writes paused', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preda-agent-test-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ ...config(), sheetAutoSync: true, googleSheetId: 'fixture-sheet-id' }));
  const requested = [];
  const app = createApplication({ directory: dir, port: 0, fetcher: async url => { requested.push(url); throw Error('Offline'); } });
  await app.start({ runWorker: false });
  try {
    app.store.db.exec('DELETE FROM jobs');
    job(app.store);
    app.agent.research = async () => ({ content: 'Nội dung có nguồn để biên tập viên kiểm tra.', production: '', research: '', sources: [], issues: [], demo: 0 });
    await app.cycle();
    assert.equal(app.store.get('one').status, 'ready');
    assert.equal(requested.length, 1);
    assert.equal(new URL(requested[0]).hostname, 'docs.google.com');
    assert.match(requested[0], /fixture-sheet-id/);
  }
  finally { await app.close(); assert(path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep)); fs.rmSync(dir, { recursive: true }); }
});
test('switching to live researches a saved demo and holds the replacement for review', async () => {
  const s = new Store(':memory:');
  try {
    job(s);
    await new Agent(s, () => DEFAULTS).tick();
    assert.equal(s.get('one').demo, 1);
    const a = new Agent(s, config, async () => assert.fail('Unexpected external request'));
    let drafts = 0;
    a.research = async () => {
      drafts++;
      return { content: 'Nội dung đã soạn lại theo kế hoạch.', production: '', research: '', sources: [], issues: [], demo: 0 };
    };
    await a.tick(); await a.tick();
    assert.equal(drafts, 1);
    assert.equal(s.get('one').demo, 0);
    assert.equal(s.get('one').status, 'review');
  } finally { s.db.close(); }
});
