"""Đề xuất views.json cho một thư mục ảnh tham chiếu: đoán ảnh nào là ngang ngoài / ngang trong / trên / đế / gót
từ hình dạng đường bao. Luôn xem lại contact.jpg và ảnh render trước khi dùng; đây chỉ là gợi ý.

Chạy:  .venv/Scripts/python -I tools/propose_views.py <thư-mục> <id> [--write]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent


def silhouette(path):
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGBA')
    im.thumbnail((800, 800))
    rgba = np.asarray(im)
    a = rgba[..., 3]
    if (a < 250).mean() > 0.05:
        mask = a > 160
    else:
        rgb = rgba[..., :3].astype(np.float32)
        border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3), rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
        bg = np.median(border, 0)
        if np.linalg.norm(border - bg, axis=1).mean() > 18:      # nền không đồng nhất (ảnh đời thường) -> bỏ
            return None
        mask = ndimage.binary_opening(np.linalg.norm(rgb - bg, axis=2) > 24, iterations=2)
    mask = ndimage.binary_fill_holes(mask)
    labels, n = ndimage.label(mask)
    if not n:
        return None
    sizes = ndimage.sum(mask, labels, range(1, n + 1))
    big = [k + 1 for k in range(n) if sizes[k] > 0.25 * sizes.max() and sizes[k] > 0.01 * mask.size]
    blobs = []
    for k in big:
        ys, xs = np.nonzero(labels == k)
        blobs.append({'h': np.ptp(ys) + 1, 'w': np.ptp(xs) + 1, 'cx': xs.mean(), 'y1': ys.max(), 'mask': labels == k})
    # chạm mép ảnh = ảnh cận cảnh / cắt khung
    touches = mask[:3].any() or mask[-3:].any() or mask[:, :3].any() or mask[:, -3:].any()
    return {'blobs': blobs, 'touches': touches, 'size': mask.shape}


def side_metrics(m):
    ys, xs = np.nonzero(m)
    x0, x1 = xs.min(), xs.max()
    cols = np.arange(x0, x1 + 1)
    top = np.array([np.argmax(m[:, c]) for c in cols], float)
    bot = np.array([m.shape[0] - 1 - np.argmax(m[::-1, c]) for c in cols], float)
    h = bot.max() - top.min()
    inner = slice(int(0.15 * len(cols)), int(0.85 * len(cols)))
    flat_bottom = np.std(bot[inner]) / h                       # ảnh ngang: đáy gần thẳng
    top_range = (top[inner].max() - top[inner].min()) / h       # ảnh ngang: mép trên lên xuống nhiều (cổ, lưỡi gà)
    highest = int(np.argmin(top))
    toe_left = highest > len(cols) / 2
    return flat_bottom, top_range, toe_left


def classify(path):
    s = silhouette(path)
    if s is None or s['touches']:
        return None, 'bỏ (nền rối hoặc cắt khung)'
    b = s['blobs']
    if len(b) == 2:
        ar = np.mean([x['h'] / x['w'] for x in b])
        if ar > 1.9:
            # mũi giày hướng lên hay xuống: đầu hẹp hơn là gót
            m = b[0]['mask']
            ys = np.nonzero(m)[0]
            y0, y1 = ys.min(), ys.max()
            w_top = m[y0:y0 + (y1 - y0) // 5].sum(1).mean()
            w_bot = m[y1 - (y1 - y0) // 5:y1].sum(1).mean()
            return ('top', 'down' if w_bot > w_top else 'up'), f'cả đôi nhìn từ trên (h/w={ar:.1f})'
        if 1.0 < ar <= 1.9:
            return ('back', None), f'cả đôi nhìn từ gót/mũi (h/w={ar:.1f})'
        return None, f'cả đôi, góc nghiêng (h/w={ar:.1f})'
    if len(b) != 1:
        return None, f'{len(b)} vật thể'
    x = b[0]
    ar = x['w'] / x['h']
    if ar < 1.5:
        if x['h'] / x['w'] > 1.9:
            return ('top1', None), f'một chiếc nhìn từ trên (h/w={x["h"] / x["w"]:.1f})'
        return None, f'góc nghiêng / cận cảnh (w/h={ar:.1f})'
    flat, top_range, toe_left = side_metrics(x['mask'])
    if flat < 0.06 and top_range > 0.3:
        return ('side', 'left' if toe_left else 'right'), f'ảnh ngang, mũi {"trái" if toe_left else "phải"} (đáy {flat:.2f}, mép trên {top_range:.2f})'
    if flat < 0.1:
        return ('sole', None), f'có thể là mặt đế (đáy {flat:.2f}, mép trên {top_range:.2f})'
    return None, f'không rõ góc (đáy {flat:.2f}, mép trên {top_range:.2f})'


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    folder = ROOT / 'assets' / 'references' / sys.argv[1]
    sid = int(sys.argv[2])
    files = sorted(p for p in (folder / 'raw').iterdir() if p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp'))
    found = {}
    for f in files:
        kind, note = classify(f)
        print(f'{f.name:10s} {note}')
        if kind:
            found.setdefault(kind[0], []).append((f, kind[1]))
    views = {}
    sides = found.get('side', [])
    if sides:
        lat = sides[0]
        views['lateral'] = {'file': f'raw/{lat[0].name}'}
        other = [s for s in sides[1:] if s[1] != lat[1]] or sides[1:2]
        if other:
            views['medial'] = {'file': f'raw/{other[0][0].name}'}
    if found.get('sole'):
        views['sole'] = {'file': f'raw/{found["sole"][0][0].name}'}
    if found.get('top'):
        views['top'] = {'file': f'raw/{found["top"][0][0].name}'}
    elif found.get('top1'):
        views['top'] = {'file': f'raw/{found["top1"][0][0].name}'}
    if found.get('back'):
        views['back'] = {'file': f'raw/{found["back"][0][0].name}'}
    src = json.loads((folder / 'sources.json').read_text('utf-8')) if (folder / 'sources.json').exists() else []
    cfg = {'id': sid, 'product': '', 'source': src[0]['page'] if src else '', 'views': views}
    print(json.dumps(cfg, ensure_ascii=False, indent=2))
    if '--write' in sys.argv:
        (folder / 'views.json').write_text(json.dumps(cfg, ensure_ascii=False, indent=2), 'utf-8')


if __name__ == '__main__':
    main()
