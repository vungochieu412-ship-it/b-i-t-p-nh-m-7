import { createHash, createSign } from 'node:crypto';
import { assert, csvRows, parseTime, requestJson, MINUTE } from './engine.mjs';

export const SHEET_NAME = 'B3_Lịch nội dung';
export const SHEET_GID = 1342969562;
export function convertPlan(values, config, now = Date.now()) {
  assert(Array.isArray(values) && values.length <= 1000, 'Bảng cần tối đa 1000 dòng.');
  const header = values.findIndex(r => String(r[0]).trim() === 'Ngày đăng' && r.some(c => String(c).trim() === 'Chủ đề'));
  assert(header >= 0, 'Không tìm thấy hàng tiêu đề Ngày đăng / Chủ đề.');
  const names = values[header].map(s => String(s || '').trim());
  const col = name => { const i = names.indexOf(name); assert(i >= 0, `Thiếu cột ${name}.`); return i; };
  const fields = Object.fromEntries(['Ngày đăng', 'Kênh', 'Trụ cột', 'Giai đoạn phễu', 'Loại 4-1-1', 'Chủ đề', 'Hook (câu mở đầu)', 'Định dạng', 'CTA', 'Người phụ trách', 'Trạng thái', 'Nội dung', 'Lưu ý triển khai'].map(n => [n, col(n)]));
  const result = { rows: [], skippedPosted: 0, skippedPast: 0, skippedOther: 0, warnings: [] };
  values.slice(header + 1).forEach((row, index) => {
    const rowNumber = header + index + 2;
    const get = key => String(row[fields[key]] || '').trim();
    if (!get('Ngày đăng') && !get('Chủ đề')) return;
    const status = get('Trạng thái').toLowerCase();
    if (status === 'đã đăng') { result.skippedPosted++; return; }
    if (get('Kênh').toLowerCase() !== 'facebook' || ['hủy', 'đã hủy', 'tạm dừng'].includes(status)) { result.skippedOther++; return; }
    const m = get('Ngày đăng').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) { result.warnings.push(`Dòng ${rowNumber}: ngày không hợp lệ.`); return; }
    const format = get('Định dạng');
    if (!['Bài viết', 'Ảnh đơn', 'Carousel', 'Reel'].includes(format)) { result.warnings.push(`Dòng ${rowNumber}: định dạng chưa hỗ trợ: ${format}.`); return; }
    const at = `${m[3]}-${m[2]}-${m[1]}T${format === 'Reel' ? config.reelTime : config.postTime}:00+07:00`;
    let scheduled;
    try { scheduled = parseTime(at); } catch { result.warnings.push(`Dòng ${rowNumber}: ngày giờ không tồn tại.`); return; }
    if (scheduled <= now + 15 * MINUTE) { result.skippedPast++; return; }
    if (!['ý tưởng', 'đang viết', 'chờ duyệt', 'đã duyệt', ''].includes(status)) { result.warnings.push(`Dòng ${rowNumber}: chưa nhận diện trạng thái ${get('Trạng thái')}.`); return; }
    const brief = ['Trụ cột', 'Giai đoạn phễu', 'Loại 4-1-1', 'Hook (câu mở đầu)', 'CTA', 'Người phụ trách', 'Lưu ý triển khai', 'Nội dung'].map(k => get(k) ? `${k}: ${get(k)}` : '').filter(Boolean).join('\n');
    result.rows.push({ id: `sheet-${SHEET_GID}-r${rowNumber}`, topic: get('Chủ đề'), brief, format, scheduled_at: at,
      source_row: rowNumber, source_hash: createHash('sha256').update(JSON.stringify({ topic: get('Chủ đề'), brief, format, at })).digest('hex') });
  });
  assert(!result.warnings.length, result.warnings.join('\n'));
  return result;
}
let cachedToken;
async function googleToken(serviceAccount, fetcher) {
  const a = typeof serviceAccount === 'string' ? JSON.parse(serviceAccount) : serviceAccount;
  assert(a?.client_email && a?.private_key, 'File service account thiếu client_email hoặc private_key.');
  if (cachedToken?.email === a.client_email && cachedToken.key === a.private_key && cachedToken.until > Date.now()) return cachedToken.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const signature = createSign('RSA-SHA256').update(unsigned).sign(a.private_key, 'base64url');
  const r = await requestJson('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature }).toString() }, fetcher);
  assert(r.access_token, 'Google chưa trả access token.');
  cachedToken = { email: a.client_email, key: a.private_key, token: r.access_token, until: Date.now() + 50 * MINUTE };
  return r.access_token;
}
export async function readPlan(config, fetcher = fetch) {
  const sheetId = config.googleSheetId;
  assert(/^[a-zA-Z0-9_-]+$/.test(sheetId || ''), 'Cần cấu hình ID Google Sheets hợp lệ.');
  if (config.googleServiceAccount) {
    const token = await googleToken(config.googleServiceAccount, fetcher);
    const range = encodeURIComponent(`'${SHEET_NAME}'!A1:S1000`);
    const r = await requestJson(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueRenderOption=FORMATTED_VALUE`, { headers: { Authorization: `Bearer ${token}` } }, fetcher);
    assert(Array.isArray(r.values), 'Google chưa trả các dòng nội dung.'); return r.values;
  }
  let r;
  try { r = await fetcher(`https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${SHEET_GID}`, { signal: AbortSignal.timeout(20000) }); }
  catch { throw new Error('Chưa đọc được Google Sheets từ ứng dụng. Kiểm tra mạng hoặc thêm service account chỉ đọc.'); }
  assert(r.ok && !r.headers.get('content-type')?.includes('text/html'), 'Google Sheets yêu cầu quyền đọc. Thêm service account đã được chia sẻ quyền Người xem.');
  const text = await r.text(); assert(text.length <= 2_000_000, 'Bảng vượt 2 MB.'); return csvRows(text);
}
export function applyPlan(store, plan, now = Date.now()) {
  let added = 0, updated = 0, unchanged = 0, cancelled = 0; const conflicts = [];
  const active = new Set(plan.rows.map(r => r.id));
  const locked = ['scheduled', 'published', 'uncertain', 'dispatching', 'processing', 'researching'];
  store.db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of plan.rows) {
      let old; try { old = store.get(row.id); } catch {}
      if (!old) {
        const at = parseTime(row.scheduled_at);
        store.db.prepare('INSERT INTO jobs(id,topic,brief,scheduled_at,format,source_row,source_hash,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(row.id, row.topic, row.brief, at, row.format, row.source_row, row.source_hash, now); added++; continue;
      }
      if (old.source_hash === row.source_hash) { unchanged++; continue; }
      if (locked.includes(old.status) || old.status === 'cancelled') {
        conflicts.push(`Dòng ${row.source_row}: đã thay đổi sau khi bài được xử lý/hủy. Cần đối chiếu thủ công.`); continue;
      }
      store.patch(row.id, { topic: row.topic, brief: row.brief, scheduled_at: parseTime(row.scheduled_at), format: row.format,
        source_hash: row.source_hash, status: 'planned', content: '', production: '', research: '', sources: [], issues: [], assets: [], video_id: '', post_id: '', demo: 0, page_id: '', error: '' }, old.status); updated++;
    }
    for (const old of store.all().filter(r => r.source_row && !active.has(r.id) && !['cancelled', 'published'].includes(r.status))) {
      if (old.status === 'scheduled' && old.scheduled_at <= now + 15 * MINUTE) continue;
      if (locked.includes(old.status)) { conflicts.push(`Dòng ${old.source_row}: lịch đã xử lý nhưng dòng nguồn không còn đủ điều kiện. Kiểm tra Meta Business Suite.`); continue; }
      store.patch(old.id, { status: 'cancelled', error: 'Dòng kế hoạch đã bỏ, đã đăng hoặc không còn lịch tương lai. Không gửi bài mới.' }, old.status); cancelled++;
    }
    store.db.exec('COMMIT'); return { added, updated, unchanged, cancelled, conflicts, skippedPosted: plan.skippedPosted, skippedPast: plan.skippedPast };
  } catch (e) { store.db.exec('ROLLBACK'); throw e; }
}
