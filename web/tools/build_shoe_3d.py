"""Dựng mô hình GLB 3D có khối thật cho từng đôi giày từ ảnh chụp ngang (cutout PNG) của đúng sản phẩm.

Cách làm (photo-driven reconstruction, không cần GPU):
  1. Đọc đường bao (alpha) của ảnh mặt ngoài -> chiều dài, đỉnh cổ giày, đáy đế theo từng cột.
  2. Ghép với khuôn bàn chân chuẩn (độ rộng mũi / bè / eo / gót) để có mặt cắt ngang bo tròn:
     đế phẳng, thành đế, thân giày vòm, cổ giày khoét lỗ xỏ chân có lớp lót và lót đế trong.
  3. Chiếu ảnh sản phẩm lên mặt ngoài (giữ đúng pixel ảnh), mặt trong dùng bản đối xứng làm mờ
     (tránh logo bị ngược quá rõ), đế ngoài sinh vân gai từ màu đế thật.
  4. Xuất GLB 2.0, Y-up, tâm giữa giày, texture nhúng.

Giới hạn: một ảnh mặt ngoài không chứa thông tin mặt trong / mặt đế thật; các phần đó là suy đoán.

Mẫu nào có bộ ảnh nhiều góc (assets/references/<thư-mục>/views.json) sẽ dựng bằng build_shoe_3d_mv.py.

Chạy:  .venv/Scripts/python tools/build_shoe_3d.py            (tất cả)
       .venv/Scripts/python tools/build_shoe_3d.py 1 9 14     (chỉ các id)
"""
import gc
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from scipy.interpolate import PchipInterpolator

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'assets' / 'models' / 'generated'
CUT = 'assets/shoes/cutout/'

# id catalog -> (tên catalog, ảnh nguồn, vùng cắt tùy chọn [left, top, right, bottom] theo tỉ lệ)
SHOES = {
    1: ("Anta KAI 1 'Artist on Court'", CUT + 'anta-kai-1-artist-on-court.png'),
    2: ("Li-Ning Wade All City 12 'Announcement'", CUT + 'wade-all-city-12-announcement.png'),
    3: ("Li-Ning Wade 808 3 Ultra 'White Gold'", CUT + 'wade-808-3-ultra.png'),
    4: ("Li-Ning Way of Wade 10 'Test R1'", CUT + 'way-of-wade-10.png'),
    5: ("Rigorer AR1 'Ice Cream' (Austin Reaves)", CUT + 'rigorer-ar1-icecream.png'),
    7: ("Anta KT 9 'Splash Party' (Klay Thompson)", CUT + 'anta-kt-9.png'),
    8: ("Nike Kobe 5 Protro 'Bruce Lee'", CUT + 'nike-kobe-5-protro-bruce-lee.png'),
    9: ("Nike Kobe 6 Protro 'Reverse Grinch'", CUT + 'nike-kobe-6-reverse-grinch.png'),
    10: ("Nike Kobe 8 Protro 'Court Purple'", CUT + 'nike-kobe-8-court-purple.png'),
    11: ("Nike Kobe 8 Protro 'Venice Beach'", CUT + 'nike-kobe-8-protro-venice-beach.png'),
    12: ("Nike Kobe 4 Protro 'Mambacita'", CUT + 'nike-kobe-4-mambacita.png'),
    13: ("Nike Kobe 4 Protro 'Girl Dad'", CUT + 'nike-kobe-4-protro-girl-dad.png'),
    14: ("Nike Sabrina 2 'Court Vision'", CUT + 'sabrina-2-colour-vision-ep-basketball-shoes-w6qwqm.png'),
    15: ("Nike Sabrina 1 'Dedication'", CUT + 'sabrina-1-dedication-ep-basketball-shoes-tstbvg.png'),
    16: ("Nike G.T. Cut 3 'Blueprint'", CUT + 'nike-gt-cut-3-ep-blueprint.png'),
    17: ("Nike Book 1 'Mirage' (Devin Booker)", CUT + 'nike-book-1-mirage.png'),
    18: ("Nike Ja 2 'Nightmare' (Ja Morant)", CUT + 'nike-ja-2-nightmare.png'),
    19: ("Nike Ja 1 'Zombie / Halloween'", CUT + 'nike-ja-1-zombie.png'),
    20: ("Jordan Luka 2 'Lake Bled'", CUT + 'jordan-luka-2-lake-bled.png'),
    21: ("Jordan Tatum 2 'Sidewalk Chalk'", CUT + 'tatum-2-sidewalk-chalk-pf.png'),
    22: ("Jordan Tatum 1 'Barbershop'", CUT + 'jordan-tatum-1-barbershop.png'),
    23: ("Air Jordan XXXVIII Low PF", CUT + 'air-jordan-xxxviii-low-pf.png'),
    24: ("Nike LeBron XXI 'Aragonite'", CUT + 'lebron-xxi-aragonite-ep-basketball-shoes-0hgnkb.png'),
    25: ("Nike LeBron NXXT Gen AMPD", CUT + 'lebron-nxxt-gen-ampd-ep-basketball-shoes-g2xh7f.png'),
    26: ("361° Big3 5.0 Quick Pro", CUT + '361-big3-quick-pro.png'),
    27: ("Adidas Trae Young 3 'Arctic Fusion'", CUT + 'trae_young_3.png'),
    28: ("Adidas Dame 8 Extply (Damian Lillard)", CUT + 'dame_8_extply.png'),
    29: ("Adidas Adizero Select 2.0 Low", CUT + 'adizero_select_2.0_low_trainers_black_ig6619_01_standard.png'),
    30: ("Under Armour Curry Flow (Stephen Curry)", CUT + 'ua-steph.png'),
}
# id 6 (Rigorer AR1 'Year of the Dragon') không có ảnh cutout một góc: ảnh catalog là một đôi giày Anta KT "Splash"
# chụp chính diện (không phải AR1). Mô hình dựng từ bộ ảnh chính hãng rigorer.com trong assets/references/006-*/.
CROPS = {}
# Tên catalog của mẫu chỉ có bộ ảnh nhiều góc (không có ảnh cutout một góc ở trên).
CATALOG_NAMES = {6: "Rigorer AR1 'Year of the Dragon'"}

LENGTH_M = 0.30          # chiều dài giày chuẩn hóa (m)
RINGS = 200              # số mặt cắt dọc thân giày
TEX_MAX = 2048

# Khuôn nửa bề ngang bàn chân (tỉ lệ theo chiều dài), t: 0 = gót, 1 = mũi.
FOOT_T = [0, 0.012, 0.04, 0.1, 0.22, 0.36, 0.48, 0.62, 0.73, 0.84, 0.92, 0.965, 0.99, 1]
FOOT_W = [0, 0.06, 0.098, 0.118, 0.124, 0.126, 0.138, 0.162, 0.17, 0.162, 0.135, 0.1, 0.055, 0]
FOOT = PchipInterpolator(FOOT_T, FOOT_W)


def load_cutout(path, crop):
    im = Image.open(ROOT / path).convert('RGBA')
    if crop:
        w, h = im.size
        im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    rgba = np.asarray(im).astype(np.float32)
    alpha = rgba[..., 3] > 127
    # chỉ giữ mảng lớn nhất (bỏ bóng/mẩu rời)
    labels, n = ndimage.label(alpha)
    if n > 1:
        sizes = ndimage.sum(alpha, labels, range(1, n + 1))
        alpha = labels == (1 + int(np.argmax(sizes)))
    alpha = ndimage.binary_fill_holes(alpha)
    ys, xs = np.nonzero(alpha)
    pad = 4
    y0, y1, x0, x1 = max(ys.min() - pad, 0), ys.max() + pad + 1, max(xs.min() - pad, 0), xs.max() + pad + 1
    rgb = rgba[y0:y1, x0:x1, :3]
    alpha = alpha[y0:y1, x0:x1]
    # lan màu biên ra vùng trong suốt để texture không lẫn nền khi chiếu sát mép
    _, (iy, ix) = ndimage.distance_transform_edt(~alpha, return_indices=True)
    rgb = rgb[iy, ix]
    return rgb.astype(np.uint8), alpha


def column_profile(alpha):
    h, w = alpha.shape
    cols = np.arange(w)
    has = alpha.any(axis=0)
    top = np.where(has, alpha.argmax(axis=0), np.nan).astype(float)
    bot = np.where(has, h - 1 - alpha[::-1].argmax(axis=0), np.nan).astype(float)
    valid = cols[has]
    u0, u1 = valid.min(), valid.max()
    top = ndimage.uniform_filter1d(np.interp(cols, valid, top[has]), 5)
    bot = ndimage.uniform_filter1d(np.interp(cols, valid, bot[has]), 9)
    # Quai kéo gót là gai mảnh trên đường bao; dựng nguyên sẽ thành hai "sừng" hai bên lỗ cổ giày.
    # Đóng hình thái (bỏ cực tiểu hẹp của 'top') ở 22% mỗi đầu để giữ phần cổ gót liền mạch.
    span = u1 - u0
    closed = ndimage.grey_closing(top, size=max(3, int(0.09 * span)))
    ends = (cols < u0 + 0.22 * span) | (cols > u1 - 0.22 * span)
    top = np.where(ends, np.maximum(top, closed), top)
    return top, bot, u0, u1


def build_rings(top, bot, u0, u1, toe_left):
    length_px = u1 - u0
    scale = LENGTH_M / length_px
    k = np.arange(RINGS)
    s = 0.5 - 0.5 * np.cos(np.pi * k / (RINGS - 1))              # dày hơn ở mũi và gót
    u = u0 + 0.5 + s * (length_px - 1)
    t = 1 - s if toe_left else s                                   # t: 0 gót -> 1 mũi
    yt = np.interp(u, np.arange(len(top)), top)
    yb = np.interp(u, np.arange(len(bot)), bot)
    ground = np.percentile(bot[int(u0):int(u1) + 1], 90)           # mặt sàn = đáy đế phổ biến

    nb, nw, ni = 7, 30, 10
    half = []
    for i in range(RINGS):
        L = LENGTH_M
        W = float(FOOT(t[i])) * L
        H = max((yb[i] - yt[i]) * scale, 1e-4)
        ybot = (ground - yb[i]) * scale                            # 0 ở mặt sàn, mũi cong lên
        ytop = ybot + H
        sole = min(L * (0.078 - 0.028 * t[i]), 0.55 * H)
        edge = min(0.012 * L, 0.3 * sole)
        hs, he = sole / H, edge / H
        # lỗ xỏ chân: elip theo chiều dọc ở nửa sau thân giày
        c, a = 0.235, 0.2
        e = max(0.0, 1 - ((t[i] - c) / a) ** 2) ** 0.5
        O = 0.7 * W * e
        r = O / W if W > 1e-6 else 0
        y_ins = ybot + sole + 0.008 * L
        D = max(ytop - y_ins, 0) * e ** 0.35
        lip = min(0.01 * L, 0.35 * O)

        pts, parts = [], []
        for j in range(nb):                                        # đáy (đế ngoài)
            pts.append((W * 0.9 * j / (nb - 1), ybot)); parts.append('outsole')
        for j in range(1, nw + 1):                                 # thành đế + thân giày
            h = (j / nw) ** 1.15
            if h < he:
                f = 0.9 + 0.1 * np.sin(np.pi / 2 * h / he)
            elif h <= hs:
                f = 1.0 + 0.015 * np.sin(np.pi * (h - he) / max(hs - he, 1e-6))
            else:
                q = (h - hs) / max(1 - hs, 1e-6)
                f = r + (1 - r) * max(0.0, 1 - q ** 2.2) ** 0.5
            pts.append((W * f, ybot + h * H)); parts.append('upper')
        for j in range(1, ni + 1):                                 # lót cổ giày + lót đế trong
            q = j / ni
            if q <= 0.6:
                qq = q / 0.6
                pts.append((max(O - lip, 0) * (1 - 0.06 * qq), ytop - D * qq ** 0.8))
            else:
                qq = (q - 0.6) / 0.4
                pts.append((max(O - lip, 0) * 0.94 * (1 - qq), ytop - D))
            parts.append('lining')
        x = (u[i] - (u0 + u1) / 2) * scale
        half.append((x, pts, parts, ybot, H))
    return half, scale


def assemble(half):
    nh = len(half[0][1])
    M = 2 * nh - 2                                                 # bỏ trùng điểm giữa đáy và đỉnh
    P = np.zeros((RINGS, M, 3))
    side = np.zeros(M, dtype=int)                                  # +1 mặt ngoài, -1 mặt trong
    part = [None] * M
    for i, (x, pts, parts, _, _) in enumerate(half):
        ring = [(z, y, p, 1) for (z, y), p in zip(pts, parts)]
        ring += [(-z, y, p, -1) for (z, y), p in list(zip(pts, parts))[-2:0:-1]]
        for j, (z, y, p, sd) in enumerate(ring):
            P[i, j] = (x, y, z)
            part[j], side[j] = p, sd
    return P, side, part


def tri_normals(P):
    """Pháp tuyến đỉnh trung bình theo diện tích tam giác của lưới vòng (ring) khép kín."""
    R, M, _ = P.shape
    idx = np.arange(R * M).reshape(R, M)
    a, b = idx[:-1], idx[1:]
    a1, b1 = np.roll(a, -1, 1), np.roll(b, -1, 1)
    tris = np.concatenate([np.stack([a, a1, b], -1).reshape(-1, 3), np.stack([a1, b1, b], -1).reshape(-1, 3)])
    V = P.reshape(-1, 3)
    fn = np.cross(V[tris[:, 1]] - V[tris[:, 0]], V[tris[:, 2]] - V[tris[:, 0]])
    n = np.zeros_like(V)
    for c in range(3):
        np.add.at(n, tris[:, c], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True)
    return (n / np.maximum(l, 1e-12)).reshape(R, M, 3), tris


def outsole_texture(rgb, alpha):
    # Màu đế: dải sát đáy (bỏ mép tối/bóng đổ), ở 70% giữa chiều dài giày.
    ys, xs = np.nonzero(alpha)
    x_lo, x_hi = np.percentile(xs, 15), np.percentile(xs, 85)
    band = (ys > np.percentile(ys, 86)) & (ys < np.percentile(ys, 95)) & (xs > x_lo) & (xs < x_hi)
    base = np.median(rgb[ys[band], xs[band]], axis=0)
    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    herring = np.abs(((xx * 0.7 + np.abs((yy % 64) - 32) * 1.3) % 22) - 11) < 2.6
    shade = np.where(herring, 0.72, 1.0)[..., None]
    noise = (np.random.default_rng(7).random((size, size, 1)) * 0.06 + 0.97)
    tex = np.clip(base[None, None] * shade * noise, 0, 255).astype(np.uint8)
    return Image.fromarray(tex)


def to_jpeg(im, quality=88):
    buf = io.BytesIO()
    im.convert('RGB').save(buf, 'JPEG', quality=quality, optimize=True)
    return buf.getvalue()


def write_glb(path, prims, images, generator):
    bin_chunks, views, accessors = [], [], []

    def add_view(data, target=None):
        off = sum(len(c) for c in bin_chunks)
        pad = (-len(data)) % 4
        bin_chunks.append(data + b'\0' * pad)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            v['target'] = target
        views.append(v)
        return len(views) - 1

    def add_acc(arr, ctype, gltf_type, target, minmax=False):
        view = add_view(arr.tobytes(), target)
        acc = {'bufferView': view, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': gltf_type}
        if minmax:
            acc['min'] = arr.min(0).tolist()
            acc['max'] = arr.max(0).tolist()
        accessors.append(acc)
        return len(accessors) - 1

    gl_images, textures = [], []
    for data in images:
        gl_images.append({'bufferView': add_view(data), 'mimeType': 'image/jpeg'})
        textures.append({'source': len(gl_images) - 1, 'sampler': 0})

    materials, primitives = [], []
    for p in prims:
        mat = {'name': p['name'], 'doubleSided': True,
               'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': p['roughness']}}
        if p.get('specular') is not None:
            # Ảnh chụp đã chứa ánh sáng studio: giảm phản xạ gương để màu không bị bạc/ngả lam.
            mat['extensions'] = {'KHR_materials_specular': {'specularFactor': p['specular']}}
        if p.get('texture') is not None:
            mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': p['texture']}
        else:
            mat['pbrMetallicRoughness']['baseColorFactor'] = p['color']
        materials.append(mat)
        attrs = {'POSITION': add_acc(p['pos'].astype(np.float32), 5126, 'VEC3', 34962, True),
                 'NORMAL': add_acc(p['nor'].astype(np.float32), 5126, 'VEC3', 34962)}
        if p.get('uv') is not None:
            attrs['TEXCOORD_0'] = add_acc(p['uv'].astype(np.float32), 5126, 'VEC2', 34962)
        ind = add_acc(p['idx'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963)
        primitives.append({'attributes': attrs, 'indices': ind, 'material': len(materials) - 1})

    blob = b''.join(bin_chunks)
    gltf = {
        'asset': {'version': '2.0', 'generator': generator},
        **({'extensionsUsed': ['KHR_materials_specular']} if any(m.get('extensions') for m in materials) else {}),
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': 'shoe'}],
        'meshes': [{'name': 'shoe', 'primitives': primitives}],
        'materials': materials, 'textures': textures, 'images': gl_images,
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
    }
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + blob)


def build(shoe_id):
    name, src = SHOES[shoe_id]
    rgb, alpha = load_cutout(src, CROPS.get(shoe_id))
    top, bot, u0, u1 = column_profile(alpha)
    # Điểm cao nhất của đường bao là cổ/gót giày: nằm nửa nào thì nửa đó là gót.
    span = u1 - u0
    highest = int(u0 + np.argmin(top[int(u0):int(u1) + 1]))
    toe_left = highest > u0 + span / 2

    half, scale = build_rings(top, bot, u0, u1, toe_left)
    P, side, part = assemble(half)
    N, tris = tri_normals(P)
    R, M, _ = P.shape
    # Mặt chụp (mặt ngoài) phải nhìn về +Z; nếu thứ tự đỉnh làm pháp tuyến quay vào trong thì đảo lại.
    mid = M // 6
    if N[R // 2, mid, 2] < 0:
        tris = tris[:, [0, 2, 1]]
        N = -N

    # UV ảnh: mặt ngoài -> nửa trên atlas (ảnh gốc), mặt trong -> nửa dưới (ảnh làm mờ nhẹ).
    h, w = alpha.shape
    ground_px = np.percentile(bot[int(u0):int(u1) + 1], 90)
    img_u = P[..., 0] / scale + (u0 + u1) / 2
    img_v = ground_px - P[..., 1] / scale
    sharp = Image.fromarray(rgb)
    soft = sharp.filter(ImageFilter.GaussianBlur(max(2, w / 260)))
    atlas = Image.new('RGB', (w, 2 * h))
    atlas.paste(sharp, (0, 0))
    atlas.paste(soft, (0, h))
    if atlas.width > TEX_MAX:
        atlas = atlas.resize((TEX_MAX, round(atlas.height * TEX_MAX / atlas.width)), Image.LANCZOS)

    prims = []
    idx = np.arange(R * M).reshape(R, M)
    flatP, flatN = P.reshape(-1, 3), N.reshape(-1, 3)
    part_arr = np.array(part)
    tri_part = part_arr[tris % M]
    tri_side = side[tris % M]
    # gán tam giác cho phần có số đỉnh chiếm đa số
    def majority(rows):
        out = []
        for r in rows:
            vals, counts = np.unique(r, return_counts=True)
            out.append(vals[np.argmax(counts)])
        return np.array(out)
    tpart = majority(tri_part)
    tside = np.sign(tri_side.sum(1))
    V = flatP
    area = np.linalg.norm(np.cross(V[tris[:, 1]] - V[tris[:, 0]], V[tris[:, 2]] - V[tris[:, 0]]), axis=1)
    keep = area > 1e-12

    def emit(mask, uv_fn, **mat):
        t = tris[mask & keep]
        if not len(t):
            return
        uniq, inv = np.unique(t.reshape(-1), return_inverse=True)
        prim = {'pos': flatP[uniq], 'nor': flatN[uniq], 'idx': inv.reshape(-1, 3)}
        prim['uv'] = uv_fn(uniq) if uv_fn else None
        prim.update(mat)
        prims.append(prim)

    iu, iv = img_u.reshape(-1), img_v.reshape(-1)
    emit((tpart == 'upper') & (tside >= 0), lambda q: np.stack([iu[q] / w, iv[q] / h * 0.5], 1),
         name='upper-lateral', texture=0, roughness=0.62)
    emit((tpart == 'upper') & (tside < 0), lambda q: np.stack([iu[q] / w, 0.5 + iv[q] / h * 0.5], 1),
         name='upper-medial', texture=0, roughness=0.62)
    zx = flatP[:, [0, 2]]
    emit(tpart == 'outsole', lambda q: np.stack([zx[q, 0] / LENGTH_M + 0.5, zx[q, 1] / (0.4 * LENGTH_M) + 0.5], 1),
         name='outsole', texture=1, roughness=0.9)
    emit(tpart == 'lining', None, name='lining', color=[0.09, 0.09, 0.1, 1.0], roughness=0.95)

    # căn tâm và đặt đế chạm sàn
    allp = np.concatenate([p['pos'] for p in prims])
    lo, hi = allp.min(0), allp.max(0)
    shift = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    for p in prims:
        p['pos'] = p['pos'] + shift

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f'shoe-{shoe_id}.glb'
    images = [to_jpeg(atlas), to_jpeg(outsole_texture(rgb, alpha), 85)]
    write_glb(out, prims, images, 'PREDA KICKS photo-driven shoe builder 1.0')
    tri_count = sum(len(p['idx']) for p in prims)
    meta = {'id': shoe_id, 'catalogName': name, 'src': f'assets/models/generated/shoe-{shoe_id}.glb',
            'sourceImage': src, 'crop': CROPS.get(shoe_id), 'toeAxis': -1 if toe_left else 1,
            'triangles': int(tri_count), 'bytes': out.stat().st_size,
            'size_m': [round(float(v), 3) for v in (hi - lo)]}
    print(json.dumps(meta, ensure_ascii=False))
    return meta


# Các mặt cần ảnh thật; thiếu mặt nào thì web ghi mặt đó là mô phỏng. Mũi được ảnh trên + ảnh ngang phủ.
FACES = {'lateral': 'mặt ngoài', 'medial': 'mặt trong', 'top': 'mặt trên', 'sole': 'mặt đế', 'back': 'gót'}


def write_catalog(manifest):
    """Cập nhật assets/models/catalog-3d.js: id có GLB dựng từ ảnh -> status 'generated'.
    Không đụng tới mục đã 'verified' (mô hình đã đối chiếu thủ công)."""
    path = ROOT / 'assets' / 'models' / 'catalog-3d.js'
    text = path.read_text('utf-8')
    data = json.loads(text[text.index('{'):text.rindex('}') + 1])
    for key, meta in manifest.items():
        entry = data.get(key, {})
        if entry.get('status') == 'verified':
            continue
        if meta.get('method') in ('multi-view', 'ai-geometry+photo-bake'):
            hybrid = meta['method'] == 'ai-geometry+photo-bake'
            photo = [f for f in FACES if f in meta['views']]
            simulated = [FACES[f] for f in FACES if f not in meta['views']]
            data[key] = {
                'catalogName': meta['catalogName'], 'status': 'generated', 'src': meta['src'],
                'toeAxis': meta['toeAxis'], 'referenceDir': meta['referenceDir'],
                'method': ('tools/bake_photos_to_mesh.py — hình khối AI (' + meta.get('geometry', '') + ') + nướng ảnh thật từng mặt'
                           if hybrid else 'tools/build_shoe_3d_mv.py — dựng khối từ đường bao nhiều góc + nướng texture từ ảnh từng mặt'),
                'photoViews': photo, 'simulatedFaces': simulated,
                'sourceUrl': meta.get('sourceUrl'), 'license': None, 'commercialUseApproved': False,
                'reason': ('Dựng từ %d ảnh sản phẩm (%s)' % (len(photo), ', '.join(FACES[f] for f in photo))
                           + ('; %s là mô phỏng.' % ', '.join(simulated) if simulated else '.')
                           + (' Ảnh nguồn độ phân giải thấp đã được làm nét bằng AI (%s).' % meta['enhanced'] if meta.get('enhanced') else '')
                           + ' Ảnh nguồn chưa có giấy phép dùng lại thương mại.')
            }
            if meta.get('enhanced'):
                data[key]['enhanced'] = meta['enhanced']
            if hybrid:
                data[key]['geometry'] = meta.get('geometry')
                sized = ' và nắn đúng dài/rộng/cao theo ảnh' if meta.get('align', {}).get('conform') else ''
                if meta.get('geometryFrom'):
                    data[key]['geometryFrom'] = meta['geometryFrom']
                    data[key]['method'] = ('tools/bake_photos_to_mesh.py — hình khối mượn lưới AI của mẫu #%d (' % meta['geometryFrom']
                                           + meta.get('geometry', '') + ') nắn theo đường bao ảnh + nướng ảnh thật')
                    data[key]['reason'] += (' Mẫu chưa có lưới AI riêng nên hình khối mượn lưới AI của mẫu #%d (dáng gần nhất),'
                                            ' đã căn theo đường bao ảnh%s.' % (meta['geometryFrom'], sized))
                else:
                    data[key]['reason'] += ' Hình khối do AI (Hunyuan3D-2mv) dựng từ chính các ảnh này, đã căn theo đường bao ảnh%s.' % sized
            continue
        data[key] = {
            'catalogName': meta['catalogName'], 'status': 'generated', 'src': meta['src'],
            'toeAxis': meta['toeAxis'], 'sourceImage': meta['sourceImage'],
            'method': 'tools/build_shoe_3d.py — dựng khối từ đường bao ảnh mặt ngoài + chiếu ảnh làm texture',
            'photoViews': ['lateral'], 'simulatedFaces': [FACES[f] for f in FACES if f != 'lateral'],
            'sourceUrl': None, 'license': None, 'commercialUseApproved': False,
            'reason': 'Mặt ngoài lấy đúng ảnh sản phẩm; mặt trong, mặt đế và bề ngang là mô phỏng, chưa đối chiếu 6 mặt.'
        }
    body = json.dumps(dict(sorted(data.items(), key=lambda kv: int(kv[0]))), ensure_ascii=False, indent=2)
    path.write_text('window.PREDA_3D_ASSETS = ' + body + ';\n', 'utf-8')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    # Mẫu có bộ ảnh nhiều góc (assets/references/*/views.json) dùng build_shoe_3d_mv; còn lại dựng từ một ảnh.
    from build_shoe_3d_mv import build_mv, find_viewsets
    viewsets = find_viewsets()
    ids = [int(a) for a in sys.argv[1:]] or sorted(set(SHOES) | set(viewsets))
    manifest_path = OUT_DIR / 'manifest.json'
    built = {}
    for i in ids:
        if i in viewsets:
            built[str(i)] = build_mv(i, SHOES[i][0] if i in SHOES else CATALOG_NAMES[i], viewsets[i])
        else:
            built[str(i)] = build(i)
        gc.collect()                    # bộ nhiều góc dùng vài GB RAM mỗi mẫu; giải phóng trước mẫu sau
    # đọc lại ngay trước khi ghi: bake_photos_to_mesh.py chạy song song có thể vừa cập nhật mẫu khác
    manifest = json.loads(manifest_path.read_text('utf-8')) if manifest_path.exists() else {}
    manifest.update(built)
    manifest = dict(sorted(manifest.items(), key=lambda kv: int(kv[0])))
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), 'utf-8')
    write_catalog(manifest)
