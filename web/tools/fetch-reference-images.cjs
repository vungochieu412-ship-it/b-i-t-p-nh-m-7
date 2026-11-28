// Tải bộ ảnh nhiều góc của một mẫu giày từ bài viết / trang sản phẩm (Nice Kicks, Sneaker Freaker, trang hãng...)
// rồi để tools/contact_sheet.py ghép bảng xem nhanh có đánh số để chọn góc chụp.
//
// Chạy:  node tools/fetch-reference-images.cjs <thư-mục> <url-trang | url-ảnh | nike:MÃ-MÀU> [...]
//        ví dụ: node tools/fetch-reference-images.cjs 009-kobe6-reverse-grinch https://www.nicekicks.com/...
//               node tools/fetch-reference-images.cjs 022-tatum1-barbershop nike:DX5571-180
//        "nike:MÃ-MÀU" tra product feed công khai của nike.com theo mã kiểu dáng-màu (vẫn còn ảnh khi trang bán đã gỡ).
// Kết quả: assets/references/<thư-mục>/raw/NN.<ext> và sources.json (ghi nguồn từng ảnh).
//
// Chỉ đọc trang truy cập công khai; trang trả 401/403 (chặn bot, cần đăng nhập) được bỏ qua, không vượt chặn.
// Chỉ giữ ảnh có cạnh dài >= 1000 px. Ảnh WordPress dạng "-1200x800.jpg" được thử lấy bản gốc trước.
// Ảnh tải về là dữ liệu tham chiếu để dựng mô hình, không phải giấy phép dùng lại.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';
const MIN_SIDE = Number(process.env.MIN_SIDE) || 1000;   // MIN_SIDE=700 khi hãng chỉ đăng ảnh 750 px (làm nét sau bằng tools/upscale_esrgan.py)
const WP_SIZE = /-\d{2,4}x\d{2,4}(?=\.(?:jpe?g|png|webp)$)/i;
const SKIP = /logo|avatar|icon|sprite|banner|placeholder|gravatar|emoji|favicon|\/ads?\//i;
const URL_RE = /https?:(?:\/\/|\\\/\\\/)[^\s"'<>()]+?\.(?:jpe?g|png|webp)(?:\?[^\s"'<>()]*)?/gi;

function imageSize(buf) {
    if (buf[0] === 0x89 && buf[1] === 0x50) return [buf.readUInt32BE(16), buf.readUInt32BE(20), 'png'];
    if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') {
        const kind = buf.slice(12, 16).toString();
        if (kind === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3), 'webp'];
        if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff), 'webp']; }
        return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff, 'webp'];
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
        let i = 2;
        while (i + 9 < buf.length) {
            if (buf[i] !== 0xff) { i++; continue; }
            const marker = buf[i + 1];
            if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5), 'jpg'];
            i += 2 + buf.readUInt16BE(i + 2);
        }
    }
    return null;
}

async function get(url, referer) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9', ...(referer ? { Referer: referer } : {}) }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' };
}

// Bản lớn nhất mà CDN của hãng trả về: [khóa gộp trùng, ...url thử lần lượt].
// Nike SNKRS/PDP lưu gốc PNG nền trong suốt (~3000 px); Shopify/WordPress/Scene7 bỏ tham số thu nhỏ.
function upgrade(u) {
    const base = u.split('?')[0];
    let m = base.match(/^https:\/\/static\.nike\.com\/a\/images\/(?:[^/]*[_,][^/]*\/)*([0-9a-f-]{36}\/[^/]+)$/i);
    if (m) return [m[1], `https://static.nike.com/a/images/f_png,w_4000,c_limit/${m[1]}`, `https://static.nike.com/a/images/q_100,w_4000,c_limit/${m[1]}`];
    m = base.match(/^https:\/\/assets\.adidas\.com\/images\/(?:[^/]*[_,][^/]*\/)?([0-9a-f]{32}\/[^/]+)$/i);
    if (m) return [m[1], `https://assets.adidas.com/images/w_3000,f_png,q_100/${m[1]}`, `https://assets.adidas.com/images/${m[1]}`];
    if (/\.scene7\.com\/is\/image\//i.test(base)) return [base, `${base}?wid=3000&hei=3000&fmt=png-alpha`, base];
    if (/cdn\.shopify\.com|\/cdn\/shop\//i.test(base)) {
        const key = base.replace(/_(?:\d+x\d*|\d*x\d+|small|medium|large|grande|master)(?=\.(?:jpe?g|png|webp)$)/i, '');
        return [key, key, u];
    }
    const key = base.replace(WP_SIZE, '');
    return [key, ...(key !== base ? [key] : []), u];
}

function candidates(pageUrl, text) {
    const groups = new Map();
    for (const raw of text.match(URL_RE) || []) {
        let u = raw.replace(/\\\//g, '/').replace(/&amp;/g, '&').replace(/\\u0026/g, '&');
        try { u = new URL(u, pageUrl).href; } catch { continue; }
        if (SKIP.test(u)) continue;
        const [key, ...tries] = upgrade(u);
        if (!groups.has(key)) groups.set(key, new Set());
        tries.forEach(t => groups.get(key).add(t));
    }
    return [...groups.values()].map(s => [...s]);
}

// Product feed mà nike.com dùng để hiển thị trang sản phẩm; thử vài thị trường đến khi có ảnh.
async function nikeFeed(styleColor) {
    for (const market of ['US', 'GB', 'JP', 'SG', 'VN', 'MY', 'PH', 'IN', 'ID', 'TH', 'AU', 'KR', 'CN']) {
        const url = `https://api.nike.com/product_feed/threads/v2/?filter=marketplace(${market})&filter=language(en)`
            + `&filter=channelId(d9a5bc42-4b9c-4976-858a-f159cf99c647)&filter=productInfo.merchProduct.styleColor(${styleColor})`;
        try {
            const text = (await get(url)).buf.toString('utf8');
            if (/static\.nike\.com\/a\/images/.test(text)) return { url, text };
        } catch { /* thử thị trường khác */ }
    }
    return null;
}

(async () => {
    const [folder, ...pages] = process.argv.slice(2);
    if (!folder || !pages.length) { console.log('node tools/fetch-reference-images.cjs <thư-mục> <url> [url ...]'); process.exit(1); }
    const out = path.join(ROOT, 'assets', 'references', folder);
    fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
    const metaPath = path.join(out, 'sources.json');
    const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : [];
    const hashes = new Set(meta.map(m => m.sha1));
    for (const url of pages) {
        let groups;
        if (/\.(jpe?g|png|webp)(\?|$)/i.test(url)) groups = [upgrade(url).slice(1)];
        else if (/^nike:/i.test(url)) {
            const feed = await nikeFeed(url.slice(5).toUpperCase());
            if (!feed) { console.log(`  ! không thấy ${url} trong product feed của nike.com`); continue; }
            groups = candidates(feed.url, feed.text);
            console.log(`${url}: ${groups.length} ảnh ứng viên`);
        } else {
            try { groups = candidates(url, (await get(url)).buf.toString('utf8')); }
            catch (e) { console.log(`  ! bỏ qua ${url}: ${e.message}`); continue; }
            console.log(`${url}: ${groups.length} ảnh ứng viên`);
        }
        for (const options of groups) {
            for (const u of options) {
                let buf;
                try { buf = (await get(u, url)).buf; } catch { continue; }
                const size = imageSize(buf);
                if (!size) continue;
                if (Math.max(size[0], size[1]) < MIN_SIDE) break;
                const sha1 = crypto.createHash('sha1').update(buf).digest('hex');
                if (hashes.has(sha1)) break;
                hashes.add(sha1);
                const name = `${String(meta.length + 1).padStart(2, '0')}.${size[2]}`;
                fs.writeFileSync(path.join(out, 'raw', name), buf);
                meta.push({ file: `raw/${name}`, url: u, page: url, size: size.slice(0, 2), sha1 });
                console.log(`  + ${name} ${size[0]}x${size[1]} ${u}`);
                break;
            }
        }
    }
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
    console.log(`${meta.length} ảnh trong ${path.relative(ROOT, out)}`);
})();
