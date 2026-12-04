import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { Agent, Store, assert, parseCsv, safeUrl } from './engine.mjs';
import { readPlan, convertPlan, applyPlan, SHEET_GID, SHEET_NAME } from './sheets.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULTS = {
  mode: 'demo', pageName: 'Preda Kicks', pageId: '61596037210771', graphVersion: 'v27.0', model: 'gpt-6.2-sol',
  audience: 'Người chơi bóng rổ 22–30 tuổi, cần chọn giày theo mặt sân, form và nhu cầu thực tế',
  tone: 'Tiếng Việt tự nhiên, tư vấn rõ ràng; không bịa trải nghiệm, giá, ưu đãi hoặc tồn kho. Tập trung giày bóng rổ.',
  allowedDomains: [], minSources: 2, autoApprove: false, publishingEnabled: false,
  openaiApiKey: '', facebookPageToken: '', googleServiceAccount: '', googleSheetId: process.env.PREDA_GOOGLE_SHEET_ID || '',
  sheetAutoSync: Boolean(process.env.PREDA_GOOGLE_SHEET_ID), postTime: '20:00', reelTime: '20:30'
};
export function validateConfig(c) {
  assert(['demo', 'live'].includes(c.mode), 'Chế độ không hợp lệ.');
  for (const k of ['autoApprove', 'publishingEnabled', 'sheetAutoSync']) assert(typeof c[k] === 'boolean', `Cấu hình ${k} phải là bật/tắt.`);
  assert(Number.isInteger(c.minSources) && c.minSources >= 2 && c.minSources <= 5, 'Số nguồn cần từ 2 đến 5.');
  assert(Array.isArray(c.allowedDomains) && c.allowedDomains.length <= 100 && c.allowedDomains.every(d => typeof d === 'string' && /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)), 'Tên miền nguồn phải viết thường, không có https:// hoặc đường dẫn.');
  for (const k of ['pageName', 'pageId', 'graphVersion', 'model', 'audience', 'tone', 'openaiApiKey', 'facebookPageToken', 'googleServiceAccount']) assert(typeof c[k] === 'string' && c[k].length <= 20000, `Cấu hình ${k} không hợp lệ.`);
  for (const k of ['postTime', 'reelTime']) assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(c[k]), 'Giờ cần có dạng HH:mm.');
  assert(/^v\d+\.\d+$/.test(c.graphVersion), 'Phiên bản Meta phải có dạng v27.0.');
  assert(/^[a-zA-Z0-9_.-]{1,100}$/.test(c.model), 'Tên model không hợp lệ.');
  assert(c.googleSheetId === '' || /^[a-zA-Z0-9_-]+$/.test(c.googleSheetId), 'ID Google Sheets không hợp lệ.');
  if (c.googleServiceAccount) { try { const a = JSON.parse(c.googleServiceAccount); assert(a.client_email && a.private_key, 'Thiếu trường.'); } catch { throw Error('File service account không hợp lệ.'); } }
  if (c.mode === 'live') assert(c.openaiApiKey.trim(), 'Cần OpenAI API key để tìm nguồn và viết bài thật.');
  if (c.publishingEnabled) assert(c.mode === 'live' && /^\d+$/.test(c.pageId) && c.facebookPageToken, 'Đăng thật cần chế độ thật, Page ID và Page Access Token.');
  return c;
}
export function publicConfig(c) {
  const { openaiApiKey, facebookPageToken, googleServiceAccount, ...safe } = c;
  return { ...safe, hasOpenaiKey: Boolean(openaiApiKey), hasFacebookToken: Boolean(facebookPageToken), hasGoogleAccount: Boolean(googleServiceAccount) };
}
export function createApplication({ directory = ROOT, port = 8787, fetcher = fetch } = {}) {
  const dataDir = path.join(directory, 'data'); fs.mkdirSync(dataDir, { recursive: true });
  const configPath = path.join(directory, 'config.json');
  let config = validateConfig({ ...DEFAULTS, ...(fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '')) : {}) });
  const store = new Store(path.join(dataDir, 'agent.sqlite'));
  const csrf = randomBytes(32).toString('hex');
  const pageHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8').replace('__CSRF_TOKEN__', csrf);
  let interval, ticking = false, syncBusy = false, lastSyncAttempt = 0;
  let syncState = { source: 'Chưa đồng bộ', lastSuccess: null, error: '', report: null };
  let livePlanAvailable = false;
  const agent = new Agent(store, () => {
    if (config.sheetAutoSync && (!livePlanAvailable || syncBusy)) return { ...config, publishingEnabled: false };
    return config;
  }, fetcher);
  const lockPath = path.join(dataDir, 'instance.lock'); let ownsLock = false;
  const addressPath = path.join(dataDir, 'dashboard.json');
  const instanceId = randomBytes(16).toString('hex');
  function releaseLock() {
    if (!ownsLock) return;
    fs.rmSync(addressPath, { force: true });
    fs.rmSync(lockPath, { force: true });
    ownsLock = false;
  }
  async function sync({ snapshot = false } = {}) {
    assert(!syncBusy && !agent.busy, 'Agent đang xử lý. Thử đồng bộ sau khi hoàn tất.');
    syncBusy = true;
    if (!snapshot) lastSyncAttempt = Date.now();
    try {
      const syncConfig = config;
      const values = snapshot ? JSON.parse(fs.readFileSync(path.join(ROOT, 'plan-snapshot.json'), 'utf8')).values : await readPlan(syncConfig, fetcher);
      assert(syncConfig.googleSheetId === config.googleSheetId && syncConfig.googleServiceAccount === config.googleServiceAccount && syncConfig.postTime === config.postTime && syncConfig.reelTime === config.reelTime, 'Thiết lập bảng vừa thay đổi. Cần đọc lại bảng.');
      const plan = convertPlan(values, config);
      const report = applyPlan(store, plan);
      livePlanAvailable = !snapshot;
      syncState = { source: snapshot ? 'Lịch minh họa 19/11/2026; chưa phải đồng bộ trực tiếp' : 'Google Sheets trực tiếp (chỉ đọc)', lastSuccess: new Date().toISOString(), error: '', report };
      return syncState;
    } catch (e) { livePlanAvailable = false; syncState.error = e.message; throw e; }
    finally { syncBusy = false; }
  }
  async function cycle() {
    if (ticking || syncBusy) return; ticking = true;
    try {
      if (config.sheetAutoSync && Date.now() - lastSyncAttempt >= 300000) { try { await sync(); } catch {} }
      await agent.tick();
    } finally { ticking = false; }
  }
  function json(res, status, obj) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const actualPort = server.address()?.port || port;
    const hosts = [`127.0.0.1:${actualPort}`, `localhost:${actualPort}`];
    const route = req.url.split('?')[0];
    const opensDashboard = req.method === 'GET' && route === '/' && req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document';
    if (!hosts.includes(req.headers.host) || (req.headers['sec-fetch-site'] === 'cross-site' && !opensDashboard)) return json(res, 403, { error: 'Chỉ truy cập từ máy cục bộ.' });
    try {
      if (req.method === 'GET' && route === '/api/health') return json(res, 200, { application: 'preda-content-agent', instanceId });
      if (req.method === 'GET' && route === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(pageHtml); }
      if (req.method === 'GET' && route === '/api/state') return json(res, 200, { config: publicConfig(config), jobs: store.all(), busy: agent.busy || syncBusy, error: agent.lastError, sync: syncState, sheetUrl: config.googleSheetId ? `https://docs.google.com/spreadsheets/d/${config.googleSheetId}/edit#gid=${SHEET_GID}` : null, sheetName: SHEET_NAME });
      if (req.method !== 'POST' || !route.startsWith('/api/')) return json(res, 404, { error: 'Không tìm thấy.' });
      assert(req.headers['x-agent-token'] === csrf, 'Phiên không hợp lệ. Tải lại trang.');
      if (req.headers.origin) assert(hosts.some(h => req.headers.origin === `http://${h}`), 'Nguồn yêu cầu không hợp lệ.');
      assert(req.headers['content-type']?.startsWith('application/json'), 'Yêu cầu cần JSON.');
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; assert(size <= 2_000_000, 'Dữ liệu tối đa 2 MB.'); chunks.push(chunk); }
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (route === '/api/config') {
        const next = { ...config };
        for (const k of Object.keys(DEFAULTS)) if (k in data) {
          if (['openaiApiKey', 'facebookPageToken', 'googleServiceAccount'].includes(k) && !data[k]) continue;
          next[k] = data[k];
        }
        const planChanged = ['postTime', 'reelTime', 'googleServiceAccount', 'sheetAutoSync'].some(k => next[k] !== config[k]);
        validateConfig(next); fs.writeFileSync(configPath + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 }); fs.renameSync(configPath + '.tmp', configPath); config = next;
        if (planChanged) { lastSyncAttempt = 0; livePlanAvailable = false; }
        return json(res, 200, { config: publicConfig(config) });
      }
      if (route === '/api/import') { assert(typeof data.csv === 'string', 'Thiếu CSV.'); return json(res, 200, store.import(parseCsv(data.csv))); }
      if (route === '/api/sync') return json(res, 200, await sync({ snapshot: data.snapshot === true }));
      if (route === '/api/page-check') return json(res, 200, await agent.verifyPage(config));
      if (route === '/api/run') {
        if (ticking || syncBusy) return json(res, 200, { accepted: false, message: 'Agent đang xử lý. Hàng đợi sẽ tự cập nhật.' });
        void cycle();
        return json(res, 202, { accepted: true, message: config.mode === 'demo' ? 'Đang chạy thử. Để soạn nội dung có nguồn, nhập OpenAI API key, chọn chế độ Thật và lưu thiết lập.' : 'Agent đang kiểm tra hàng đợi nội dung.' });
      }
      if (route === '/api/job') {
        const job = store.get(data.id);
        if (data.action === 'approve') {
          assert(job.status === 'review' && !job.demo && job.page_id === config.pageId && /^\d+$/.test(job.page_id), 'Chỉ duyệt bản thật cho đúng Page đã cấu hình.');
          if (job.issues.length) assert(data.acknowledge === true, 'Cần xác nhận đã kiểm tra các vấn đề AI nêu.');
          store.patch(job.id, { status: 'ready', error: '' }, 'review');
        } else if (data.action === 'edit') {
          assert(job.status === 'review', 'Chỉ sửa bài đang chờ duyệt.');
          assert(typeof data.content === 'string' && data.content.trim().length >= 40 && data.content.length <= 16000, 'Bài cần từ 40 đến 16000 ký tự.');
          store.patch(job.id, { content: data.content.trim(), issues: [...job.issues, 'Đã sửa thủ công; cần kiểm tra lại dữ kiện và nguồn.'] }, 'review');
        } else if (data.action === 'assets') {
          assert(['review', 'ready'].includes(job.status) && !job.video_id, 'Chỉ thêm tư liệu trước khi tải lên Facebook.');
          assert(Array.isArray(data.urls) && data.urls.length <= 10 && data.urls.every(u => typeof u === 'string' && u.length <= 3000 && safeUrl(u)), 'Cần tối đa 10 link HTTPS trực tiếp tới ảnh/video.');
          assert(data.rightsConfirmed === true, 'Cần xác nhận có quyền dùng ảnh/video.');
          if (job.format === 'Reel' || job.format === 'Ảnh đơn') assert(data.urls.length === 1, 'Định dạng này cần đúng một ảnh/video.');
          if (job.format === 'Carousel') assert(data.urls.length >= 2, 'Carousel cần ít nhất hai ảnh.');
          store.patch(job.id, { assets: data.urls, media_ai: data.aiGenerated === true ? 1 : 0, status: 'review', error: '' }, job.status);
        } else if (data.action === 'retry') {
          assert(job.status === 'error' || (job.status === 'review' && job.demo), 'Chỉ thử lại lỗi xác định hoặc bản mẫu.');
          store.patch(job.id, { status: 'planned', content: '', production: '', research: '', sources: [], issues: [], error: '', demo: 0, page_id: '', post_id: '', video_id: '' }, job.status);
        } else if (data.action === 'cancel') {
          assert(['planned', 'review', 'ready', 'error', 'missed'].includes(job.status), 'Bài đã gửi hoặc đang xử lý; quản lý trên Meta Business Suite.');
          store.patch(job.id, { status: 'cancelled' }, job.status);
        } else if (data.action === 'reconcile') {
          assert(job.status === 'uncertain', 'Bài không ở trạng thái cần đối chiếu.');
          if (job.format === 'Reel' && job.video_id) {
            const result = await agent.observe(job, config); assert(['scheduled', 'published'].includes(result), 'Chưa xác nhận được lịch Reel. Kiểm tra Meta Business Suite.');
            store.patch(job.id, { status: result, post_id: job.video_id, error: '' }, 'uncertain');
          } else {
            assert(typeof data.postId === 'string' && data.postId.startsWith(job.page_id + '_') && /^\d+_\d+$/.test(data.postId), 'Post ID cần dạng PageID_PostID của đúng Page.');
            const remote = await agent.graph(config, `${data.postId}?fields=id,message,scheduled_publish_time,is_published`);
            assert(remote.message === job.content && (remote.is_published === true || Number(remote.scheduled_publish_time) === Math.floor(job.scheduled_at / 1000)), 'Nội dung hoặc lịch Facebook không khớp.');
            store.patch(job.id, { status: remote.is_published ? 'published' : 'scheduled', post_id: remote.id, error: '' }, 'uncertain');
          }
        } else throw Error('Thao tác không hợp lệ.');
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'Không tìm thấy.' });
    } catch (e) { json(res, 400, { error: e instanceof SyntaxError ? 'Dữ liệu JSON không hợp lệ.' : e.message }); }
  });
  server.requestTimeout = 200000; server.headersTimeout = 10000;
  return { server, store, agent, sync, cycle,
    async start({ runWorker = true, fallbackPort = false } = {}) {
      if (fs.existsSync(lockPath)) {
        const pid = Number(fs.readFileSync(lockPath, 'utf8')); let alive = true;
        try { process.kill(pid, 0); } catch (e) { alive = e.code !== 'ESRCH'; }
        if (alive) {
          const error = new Error('Đã có một agent dùng thư mục dữ liệu này.');
          error.code = 'AGENT_RUNNING';
          throw error;
        }
        fs.unlinkSync(lockPath);
      }
      fs.writeFileSync(lockPath, String(process.pid), { flag: 'wx' }); ownsLock = true;
      const listen = listenPort => new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(listenPort, '127.0.0.1', () => { server.off('error', reject); resolve(); });
      });
      try {
        try { await listen(port); } catch (e) {
          if (e.code !== 'EADDRINUSE' || !fallbackPort) throw e;
          await listen(0);
        }
        store.recover();
        if (!store.all().length && fs.existsSync(path.join(ROOT, 'plan-snapshot.json'))) await sync({ snapshot: true });
        fs.writeFileSync(addressPath, JSON.stringify({ pid: process.pid, port: server.address().port, instanceId }));
      } catch (e) {
        if (server.listening) await new Promise(resolve => server.close(resolve));
        releaseLock(); throw e;
      }
      if (runWorker) { interval = setInterval(() => void cycle(), 30000); interval.unref(); void cycle(); }
    },
    async close() { clearInterval(interval); while (ticking || agent.busy || syncBusy) await new Promise(r => setTimeout(r, 100)); await new Promise(resolve => server.close(resolve)); store.db.close(); releaseLock(); }
  };
}
export async function findDashboard(directory, request = fetch) {
  const dataDir = path.join(directory, 'data');
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const pid = Number(fs.readFileSync(path.join(dataDir, 'instance.lock'), 'utf8'));
      const info = JSON.parse(fs.readFileSync(path.join(dataDir, 'dashboard.json'), 'utf8'));
      assert(pid > 0 && pid === info.pid && /^[a-f0-9]{32}$/.test(info.instanceId), 'Phiên chưa sẵn sàng.');
      assert(Number.isInteger(info.port) && info.port > 0 && info.port <= 65535, 'Cổng không hợp lệ.');
      const url = `http://127.0.0.1:${info.port}`;
      const response = await request(url + '/api/health', { redirect: 'error', signal: AbortSignal.timeout(900) });
      const health = await response.json();
      if (response.ok && health.application === 'preda-content-agent' && health.instanceId === info.instanceId) return url;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw Error('Chưa kết nối được với phiên đang giữ hàng đợi. Nếu đang mở cửa sổ agent phiên bản cũ, đóng cửa sổ đó rồi mở lại start.cmd.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 8787);
  const app = createApplication({ port });
  async function launch() {
    let url;
    try {
      await app.start({ fallbackPort: true });
      url = `http://127.0.0.1:${app.server.address().port}`;
      console.log(`Preda Content Pilot: ${url}\nGiữ cửa sổ này mở khi sử dụng agent.`);
    } catch (e) {
      if (e.code !== 'AGENT_RUNNING') throw e;
      url = await findDashboard(ROOT);
      app.store.db.close();
      console.log(`Mở lại dashboard đang chạy: ${url}`);
    }
    if (process.platform === 'win32' && process.argv.includes('--open')) {
      const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true, stdio: 'ignore' });
      browser.on('error', () => console.log(`Mở trình duyệt và truy cập ${url}`));
      browser.unref();
    }
  }
  launch().catch(e => {
    console.error(e.code === 'EADDRINUSE' ? `Cổng ${port} đang được sử dụng. Kiểm tra cửa sổ agent đang mở.` : `Không khởi động được: ${e.message}`);
    app.store.db.close(); process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void app.close().then(() => process.exit(0)); });
}
