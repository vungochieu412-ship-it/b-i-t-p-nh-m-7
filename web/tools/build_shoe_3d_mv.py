"""Dựng GLB từ BỘ ẢNH NHIỀU GÓC của đúng một mẫu giày (photo-driven multi-view reconstruction, chạy CPU).

Khác bản một ảnh (build_shoe_3d.py):
  * Hình khối: chiều dài/chiều cao lấy từ đường bao ảnh ngang; bề ngang mỗi bên (ngoài/trong, không đối xứng)
    lấy từ đường bao ảnh mặt trên và mặt đế thay cho khuôn chân chuẩn.
  * Texture: nướng (bake) vào một atlas tới 4096 px. Mỗi điểm bề mặt lấy màu từ các ảnh nhìn thấy nó
    (ngang ngoài, ngang trong, trên, đế, gót, mũi), trọng số theo góc nhìn, có kiểm tra che khuất (z-buffer),
    nội suy bậc 3 để giữ nét. Không còn kéo giãn một ảnh ngang lên mũi/gót/mặt trên.

Bộ ảnh khai báo trong assets/references/<thư-mục>/views.json:
  {
    "id": 9,
    "views": {
      "lateral": {"file": "raw/01.png"},                        # bắt buộc: ảnh ngang mặt ngoài
      "medial":  {"file": "raw/03.png"},                        # ảnh ngang mặt trong (chiếc cùng bên hoặc chiếc kia)
      "top":     {"file": "raw/04.png", "toe": "down"},         # nhìn từ trên; "toe": mũi giày hướng nào trong ảnh
      "sole":    {"file": "raw/02.png", "toe": "left"},         # nhìn mặt đế
      "back":    {"file": "raw/05.png"},                        # nhìn từ gót
      "front":   {"file": "raw/06.png"}                         # nhìn từ mũi
    }
  }
  Tùy chọn mỗi ảnh: "pick": "left"|"right"|"largest" (ảnh chụp cả đôi), "mirror": true|false (ghi đè tự nhận),
  "crop": [l, t, r, b] theo tỉ lệ.

Chạy qua build_shoe_3d.py (tự dùng bộ nhiều góc nếu có views.json) hoặc trực tiếp:
  .venv/Scripts/python tools/build_shoe_3d_mv.py 9
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_shoe_3d import LENGTH_M, OUT_DIR, ROOT, column_profile, to_jpeg, write_glb  # noqa: E402

REF_DIR = ROOT / 'assets' / 'references'
RINGS = 220
TEX_MAX = 4096
DENSITY_MAX = 12000          # texel/m tối đa (giới hạn dung lượng)
BLEND_POWER = 5              # độ gắt khi chuyển giữa các ảnh (cao = chuyển nhanh, ít bóng mờ)
DEPTH_EPS = 0.004            # dung sai che khuất (m)
TOE_DIRS = {'left': (-1, 0), 'right': (1, 0), 'up': (0, -1), 'down': (0, 1)}


def find_viewsets():
    out = {}
    for p in sorted(REF_DIR.glob('*/views.json')):
        cfg = json.loads(p.read_text('utf-8'))
        out[int(cfg['id'])] = p.parent
    return out


# ---------------------------------------------------------------- ảnh & tách nền
def segment(rgb):
    """Tách nền ảnh studio không có kênh alpha: thử rembg (nếu có model sẵn), nếu không dùng màu nền viền ảnh."""
    try:
        from rembg import new_session, remove
        session = new_session('isnet-general-use')
        a = np.asarray(remove(Image.fromarray(rgb), session=session, only_mask=True))
        return a > 127
    except Exception:
        pass
    border = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)]).astype(np.float32)
    bg = np.median(border, 0)
    dist = np.linalg.norm(rgb.astype(np.float32) - bg, axis=2)
    thr = max(22.0, np.percentile(np.linalg.norm(border - bg, axis=1), 99) * 1.5)
    mask = ndimage.binary_opening(dist > thr, iterations=2)
    return ndimage.binary_fill_holes(ndimage.binary_closing(mask, iterations=3))


class View:
    """Một ảnh: màu (đã lan màu ra ngoài biên), mặt nạ, và phép chiếu từ tọa độ mô hình sang pixel."""

    def __init__(self, folder, kind, cfg):
        self.kind, self.cfg = kind, cfg
        path = ROOT / cfg['file'] if cfg['file'].startswith('assets/') else folder / cfg['file']
        im = ImageOps.exif_transpose(Image.open(path)).convert('RGBA')
        if cfg.get('crop'):
            w, h = im.size
            l, t, r, b = cfg['crop']
            im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h)))
        rgba = np.asarray(im)
        alpha = rgba[..., 3]
        rgb = rgba[..., :3]
        if (alpha < 250).mean() > 0.05:
            # ảnh gốc có nền trong suốt (Nike...): bóng đổ dưới mũi/gót là điểm bán trong suốt (alpha 160–249, ~2,5% diện tích)
            # mà lấy vào thì lưới mọc "mảng" lấp khe hở dưới mũi giày -> chỉ lấy điểm đặc, nới 1 px cho viền khử răng cưa
            mask = ndimage.binary_dilation(alpha >= 250, iterations=1) & (alpha > 160)
        else:
            mask = segment(rgb)
        labels, n = ndimage.label(mask)
        if n > 1:
            sizes = ndimage.sum(mask, labels, range(1, n + 1))
            big = [k + 1 for k in range(n) if sizes[k] > 0.25 * sizes.max()]
            pick = cfg.get('pick', 'auto' if kind in ('top', 'sole', 'back', 'front') else 'largest')
            if len(big) > 1 and pick in ('left', 'right'):
                cx = {k: np.nonzero(labels == k)[1].mean() for k in big}
                chosen = min(cx, key=cx.get) if pick == 'left' else max(cx, key=cx.get)
            elif len(big) > 1 and pick == 'auto':
                self.pair = big
                chosen = None
            else:
                chosen = 1 + int(np.argmax(sizes))
            if chosen is not None:
                mask = labels == chosen
            else:
                mask = np.isin(labels, big)
            labels = np.where(mask, labels, 0)
        # cắt sát vùng giày (giảm bộ nhớ nhiều lần); mọi tọa độ pixel sau đây tính trong ảnh đã cắt
        ys, xs = np.nonzero(mask)
        pad = 24
        y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, mask.shape[0])
        x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, mask.shape[1])
        mask, rgb, labels = mask[y0:y1, x0:x1], rgb[y0:y1, x0:x1], labels[y0:y1, x0:x1]
        self.labels = labels
        self.mask = ndimage.binary_fill_holes(mask)
        ys, xs = np.nonzero(self.mask)
        self.bbox = (ys.min(), ys.max(), xs.min(), xs.max())
        # vùng lấy màu tin cậy: co mặt nạ 2 px để không lẫn viền nền; màu lan ra ngoài để nội suy không ăn nền
        # bỏ viền tối do khử răng cưa của ảnh cutout; ảnh cutout cũ còn quầng nền trắng dày (tới ~40 px) thì đặt
        # "erode" lớn hơn trong views.json để màu viền lấy từ thân giày, không kéo vệt trắng lên mặt trên/mũi
        self.erode = max(2, round(cfg.get('erode', 0.004) * max(self.mask.shape)))
        self.valid = ndimage.binary_erosion(self.mask, iterations=self.erode)
        iy, ix = ndimage.distance_transform_edt(~self.valid, return_distances=False, return_indices=True)
        filled = rgb[iy, ix].astype(np.float32)
        del iy, ix
        self.coef = [ndimage.spline_filter(filled[..., c], order=3, output=np.float32) for c in range(3)]
        self.shape = self.mask.shape
        self.rgb = rgb                          # ảnh gốc đã cắt (dùng khi xuất ảnh cho dịch vụ AI)
        self.mirrored = False

    def choose_pair(self, prefer):
        """Ảnh cả đôi: chọn chiếc theo vị trí ('left'/'right' trong ảnh)."""
        if not hasattr(self, 'pair'):
            return
        cx = {k: np.nonzero(self.labels == k)[1].mean() for k in self.pair}
        k = min(cx, key=cx.get) if prefer == 'left' else max(cx, key=cx.get)
        self.mask = ndimage.binary_fill_holes(self.labels == k)
        ys, xs = np.nonzero(self.mask)
        self.bbox = (ys.min(), ys.max(), xs.min(), xs.max())
        self.valid = ndimage.binary_erosion(self.mask, iterations=self.erode)

    def sample(self, rows, cols):
        rgb = np.stack([ndimage.map_coordinates(c, [rows, cols], order=3, prefilter=False, mode='nearest') for c in self.coef], -1)
        ok = ndimage.map_coordinates(self.valid.astype(np.float32), [rows, cols], order=1, mode='constant', cval=0) > 0.99
        return np.clip(rgb, 0, 255), ok


# ---------------------------------------------------------------- căn chỉnh từng loại ảnh
def side_setup(v):
    """Ảnh ngang: đường bao theo cột, hướng mũi (điểm cao nhất của đường bao là cổ gót)."""
    y0, y1, x0, x1 = v.bbox
    sub = v.mask[:, x0:x1 + 1]
    top, bot, u0, u1 = column_profile(sub)
    span = u1 - u0
    highest = int(u0 + np.argmin(top[int(u0):int(u1) + 1]))
    v.toe_left = bool(highest > u0 + span / 2)
    v.u0, v.u1, v.x0 = u0 + x0, u1 + x0, x0
    v.top, v.bot = top, bot
    v.scale = LENGTH_M / span
    v.ground = np.percentile(bot[int(u0):int(u1) + 1], 90)
    v.sgn = 1.0 if v.toe_left else -1.0      # X = sgn * (u - c) * scale, mũi luôn ở -X


def side_project(v, P):
    # Chiếu dọc trục Z nên cột chỉ phụ thuộc X: ảnh của chiếc kia vẫn khớp hình học, chỉ có chữ bị ngược.
    cols = (v.u0 + v.u1) / 2 + v.sgn * P[..., 0] / v.scale
    rows = v.ground - P[..., 1] / v.scale
    return rows, cols


def wide_end(mask):
    """Hướng (ảnh) từ gót tới mũi theo trục dài: phía bè chân (mũi) rộng hơn phía gót."""
    ys, xs = np.nonzero(mask)
    pts = np.stack([xs, ys], 1).astype(np.float64)
    pts -= pts.mean(0)
    e = np.linalg.eigh(np.cov(pts.T))[1][:, -1]
    a, b = pts @ e, pts @ np.array([-e[1], e[0]])
    lo, hi = a.min(), a.max()
    width = lambda f: np.ptp(b[np.abs(a - (lo + f * (hi - lo))) < 0.03 * (hi - lo)])
    return e if width(0.72) > width(0.28) else -e


def plan_setup(v, foot_sign, length=LENGTH_M):
    """Ảnh mặt trên / mặt đế: xoay về trục dài, mũi sang trái (q-frame), tính bề ngang theo X."""
    if 'toe' in v.cfg:
        toe = np.array(TOE_DIRS[v.cfg['toe']], float)
    else:
        one = v.labels == v.pair[0] if hasattr(v, 'pair') else v.mask
        toe = wide_end(one)
        v.toe_auto = [round(float(t), 2) for t in toe]
    if hasattr(v, 'pair'):
        # Chụp cả đôi như đang mang: mũi hướng xuống -> chiếc trái nằm bên phải ảnh, và ngược lại
        # (ảnh đế chụp từ dưới lên thì đảo). Chọn sai chiếc vẫn được sửa bằng bước tự lật bên dưới.
        left_on_right = toe[1] >= 0
        if v.kind == 'sole':
            left_on_right = not left_on_right
        v.choose_pair('right' if ((foot_sign > 0) == left_on_right) else 'left')
    ys, xs = np.nonzero(v.mask)
    pts = np.stack([xs, ys], 1).astype(np.float64)
    c = pts.mean(0)
    cov = np.cov((pts - c).T)
    e = np.linalg.eigh(cov)[1][:, -1]
    if e @ toe < 0:
        e = -e
    phi = np.arctan2(e[1], e[0])
    a = np.pi - phi
    R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    q = (pts - c) @ R.T
    qmin, qmax = q[:, 0].min(), q[:, 0].max()
    v.c, v.R = c, R
    v.qc = (qmin + qmax) / 2
    v.scale = length / (qmax - qmin)
    # z theo khung q: ảnh mặt trên với mũi bên trái -> phía dưới ảnh là +Z; mặt đế -> phía trên ảnh là +Z
    v.zsgn = 1.0 if v.kind == 'top' else -1.0
    X = (q[:, 0] - v.qc) * v.scale
    Z = q[:, 1] * v.scale * v.zsgn
    bins = np.linspace(-length / 2, length / 2, 241)
    idx = np.clip(np.digitize(X, bins) - 1, 0, 239)
    zmax = np.full(240, np.nan)
    zmin = np.full(240, np.nan)
    np.fmax.at(zmax, idx, Z)
    np.fmin.at(zmin, idx, Z)
    xc = (bins[:-1] + bins[1:]) / 2
    ok = ~np.isnan(zmax)
    zmax, zmin = np.interp(xc, xc[ok], zmax[ok]), np.interp(xc, xc[ok], zmin[ok])
    # Mũi giày lệch về phía ngón cái (mặt trong). Mặt trong phải nằm ở phía -foot_sign; sai thì lật ảnh.
    mid = (zmax + zmin) / 2
    tip = mid[:12].mean() - np.median(mid[60:200])            # 5% đầu mũi so với đường giữa thân
    auto_mirror = np.sign(tip) == foot_sign
    mirror = v.cfg.get('mirror', bool(auto_mirror))
    if mirror:
        v.zsgn = -v.zsgn
        zmax, zmin = -zmin, -zmax
        mid = -mid
    v.mirrored = bool(mirror)
    center = float(np.mean(mid[24:216]))
    v.zoff = -center
    v.xc, v.zmax, v.zmin = xc, zmax - center, zmin - center
    v.tip_offset_mm = round(float(abs(tip)) * 1000, 1)


def plan_project(v, P):
    qx = P[..., 0] / v.scale + v.qc
    qy = (P[..., 2] - v.zoff) / (v.scale * v.zsgn)
    # q = R (p - c)  ->  p = c + R^T q
    cols = v.c[0] + v.R[0, 0] * qx + v.R[1, 0] * qy
    rows = v.c[1] + v.R[0, 1] * qx + v.R[1, 1] * qy
    return rows, cols


def end_setup(v, foot_sign, height, zcenter):
    """Ảnh gót / mũi: căn chiều cao theo ảnh ngang, tâm ngang theo bề ngang vùng gót/mũi."""
    if hasattr(v, 'pair'):
        # gót: camera sau lưng người mang -> chiếc trái bên trái ảnh; mũi: ngược lại
        left_img = foot_sign > 0
        if v.kind == 'front':
            left_img = not left_img
        v.choose_pair('left' if left_img else 'right')
    y0, y1, x0, x1 = v.bbox
    cols = np.nonzero(v.mask.any(0))[0]
    v.ccol = (cols.min() + cols.max()) / 2
    v.ground = np.percentile(np.nonzero(v.mask[:, int(v.ccol) - 5:int(v.ccol) + 6])[0], 99)
    v.scale = height / max(v.ground - y0, 1)
    # gót (camera ở +X): phải ảnh = -Z; mũi (camera ở -X): phải ảnh = +Z
    v.zs = -1.0 if v.kind == 'back' else 1.0
    if v.cfg.get('mirror'):
        v.zs = -v.zs
        v.mirrored = True
    v.zcenter = zcenter


def end_project(v, P):
    cols = v.ccol + v.zs * (P[..., 2] - v.zcenter) / v.scale
    rows = v.ground - P[..., 1] / v.scale
    return rows, cols


def synth_sole(lat):
    """Thiếu ảnh mặt đế: 'ảnh' đế tổng hợp (vân gai, màu lấy ở dải đế sát sàn của ảnh ngang), trọng số rất thấp."""
    span = lat.u1 - lat.u0
    cols = np.linspace(lat.u0 + 0.15 * span, lat.u1 - 0.15 * span, 200)
    rows = np.full_like(cols, lat.ground - 0.006 / lat.scale)
    rgb, ok = lat.sample(rows, cols)
    base = np.median(rgb[ok] if ok.sum() > 20 else rgb, 0)
    size = 1024
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    herring = np.abs(((xx * 0.7 + np.abs((yy % 96) - 48) * 1.3) % 30) - 15) < 3.5
    tex = base[None, None] * np.where(herring, 0.74, 1.0)[..., None] * (np.random.default_rng(7).random((size, size, 1)) * 0.05 + 0.975)
    v = View.__new__(View)
    v.kind, v.cfg, v.mirrored, v.shape = 'sole', {}, False, (size, size)
    v.coef = [ndimage.spline_filter(tex[..., c].astype(np.float32), order=3, output=np.float32) for c in range(3)]
    v.valid = np.ones((size, size), bool)
    v.dir = np.array([0, -1.0, 0])
    v.project = lambda P: ((P[..., 2] / (0.4 * LENGTH_M) + 0.5) * (size - 1), (P[..., 0] / LENGTH_M + 0.5) * (size - 1))
    v.priority = 1e-3
    return v


# ---------------------------------------------------------------- hình khối
def build_rings(lat, widths_plus, widths_minus, sole_plus, sole_minus):
    """Mặt cắt ngang theo chiều dài: cao từ ảnh ngang, rộng từng bên từ ảnh mặt trên / đế.

    Đường bao trên của ảnh ngang = thân giày + phần nhô hẹp (lưỡi gà, quai gót). Tách hai phần:
    'đường thân' = đường bao đã xóa đỉnh hẹp; phần nhô dựng thành lưỡi hẹp bo tròn ở giữa,
    lỗ xỏ chân chạy từ gót tới ngay sau lưỡi gà.
    """
    span = lat.u1 - lat.u0
    k = np.arange(RINGS)
    s = 0.5 - 0.5 * np.cos(np.pi * k / (RINGS - 1))
    X = (s - 0.5) * LENGTH_M                                   # mũi ở -X
    u = (lat.u0 + lat.u1) / 2 + lat.sgn * X / lat.scale - lat.x0
    t = 1 - (X + LENGTH_M / 2) / LENGTH_M                      # t: 0 gót -> 1 mũi
    body_rows = ndimage.grey_closing(lat.top, size=max(3, int(0.16 * span)))
    grid = np.arange(len(lat.top))
    yt = np.interp(u, grid, lat.top)
    yc = np.interp(u, grid, body_rows)
    yb = np.interp(u, grid, lat.bot)
    sc = lat.scale
    L = LENGTH_M
    fin = np.maximum(yc - yt, 0) * sc                          # độ nhô trên đường thân (m)
    # lỗ xỏ chân: từ gót tới chỗ lưỡi gà bắt đầu nhô (đi từ đỉnh lưỡi gà về phía gót)
    zone = (t > 0.1) & (t < 0.62)
    t0, t1 = 0.035, 0.435
    if zone.any() and fin[zone].max() > 0.004:
        ip = np.flatnonzero(zone)[np.argmax(fin[zone])]
        i = ip
        while i < RINGS - 1 and fin[i] > 0.002:
            i += 1
        t1 = float(np.clip(t[i] + 0.01, 0.2, 0.5))
    c, a = (t0 + t1) / 2, (t1 - t0) / 2
    nb, nw, nf, ni = 8, 34, 10, 12
    rings = []
    for i in range(RINGS):
        H = max((yb[i] - yc[i]) * sc, 1e-4)
        ybot = (lat.ground - yb[i]) * sc
        ytop = ybot + H
        sole = min(L * (0.078 - 0.028 * t[i]), 0.55 * H)
        edge = min(0.012 * L, 0.3 * sole)
        hs, he = sole / H, edge / H
        e = max(0.0, 1 - ((t[i] - c) / a) ** 2) ** 0.5
        F = fin[i] if e < 0.05 else 0.0
        y_ins = ybot + sole + 0.008 * L
        D = max(ytop - y_ins, 0) * e ** 0.35
        halves = []
        for W, Ws in ((widths_plus[i], sole_plus[i]), (widths_minus[i], sole_minus[i])):
            W = max(W, 1e-5)
            rs = float(np.clip(Ws / W, 0.6, 1.0))
            O = 0.7 * W * e
            r = max(O / W, 0.3 * min(1.0, F / 0.012))          # đỉnh thân rộng dần theo độ cao lưỡi gà
            lip = min(0.01 * L, 0.35 * O)
            pts, parts = [], []
            for j in range(nb):
                pts.append((W * rs * 0.92 * j / (nb - 1), ybot)); parts.append('outsole')
            for j in range(1, nw + 1):
                h = (j / nw) ** 1.15
                if h < he:
                    f = rs * 0.92 + (1 - rs * 0.92) * np.sin(np.pi / 2 * h / he)
                elif h <= hs:
                    f = 1.0
                else:
                    q = (h - hs) / max(1 - hs, 1e-6)
                    f = r + (1 - r) * max(0.0, 1 - q ** 2.2) ** 0.5
                pts.append((W * f, ybot + h * H)); parts.append('upper')
            for j in range(1, nf + 1):                         # lưỡi gà / quai gót (suy biến nếu F = 0)
                q = j / nf
                pts.append((W * r * (1 - q ** 2) ** 0.5 if F > 0 else W * r, ytop + F * q)); parts.append('upper')
            for j in range(1, ni + 1):
                q = j / ni
                if e <= 0:
                    pts.append(pts[-1]); parts.append('lining')
                    continue
                if q <= 0.6:
                    qq = q / 0.6
                    pts.append((max(O - lip, 0) * (1 - 0.06 * qq), ytop - D * qq ** 0.8))
                else:
                    qq = (q - 0.6) / 0.4
                    pts.append((max(O - lip, 0) * 0.94 * (1 - qq), ytop - D))
                parts.append('lining')
            halves.append((pts, parts))
        rings.append((X[i], halves))
    return rings


def assemble(rings):
    """Vòng kín: nửa +Z đi từ đáy giữa lên đỉnh, nửa -Z đi ngược về; thêm cột seam để UV không bị gập."""
    (pp, parts_p), (pm, _) = rings[0][1]
    nh = len(pp)
    M = 2 * nh - 2
    P = np.zeros((RINGS, M, 3))
    part = parts_p + parts_p[-2:0:-1]
    for i, (x, ((pp, _), (pm, _))) in enumerate(rings):
        ring = [(z, y) for z, y in pp] + [(-z, y) for z, y in pm[-2:0:-1]]
        for j, (z, y) in enumerate(ring):
            P[i, j] = (x, y, z)
    return P, part


def grid_normals(P):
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
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    n = n.reshape(R, M, 3)
    # pháp tuyến phải hướng ra ngoài: điểm giữa thân bên +Z có n_z > 0
    if n[R // 2, M // 8, 2] < 0:
        n = -n
    return n


# ---------------------------------------------------------------- nướng texture
def lerp_grid(G, fi, fj):
    i0 = np.clip(np.floor(fi).astype(int), 0, G.shape[0] - 2)
    j0 = np.clip(np.floor(fj).astype(int), 0, G.shape[1] - 2)
    di, dj = (fi - i0)[..., None], (fj - j0)[..., None]
    return ((1 - di) * (1 - dj) * G[i0, j0] + di * (1 - dj) * G[i0 + 1, j0]
            + (1 - di) * dj * G[i0, j0 + 1] + di * dj * G[i0 + 1, j0 + 1])


def bake(P, N, views, tex_w, tex_h, ui, vj, lining_cols, chunk=256):
    """Mỗi texel -> điểm 3D trên lưới -> lấy màu từ mọi ảnh thấy nó, trộn theo góc nhìn và che khuất."""
    R, M, _ = P.shape
    texel_i = lambda u: np.interp(u, ui, np.arange(R))
    texel_j = lambda v: np.interp(v, vj, np.arange(M))
    # z-buffer mỗi ảnh (độ phân giải 1/3 ảnh) từ lưới điểm dày bằng 1/2 atlas
    for v in views:
        v.zf = 3
        v.zb = np.full((v.shape[0] // v.zf + 1) * (v.shape[1] // v.zf + 1), -np.inf, np.float32)
    us = (np.arange(tex_w // 2) + 0.5) / (tex_w // 2)
    fi_half = texel_i(us)
    nv = tex_h // 2
    for y0 in range(0, nv, chunk):
        vs = (np.arange(y0, min(y0 + chunk, nv)) + 0.5) / nv
        fi, fj = np.meshgrid(fi_half, texel_j(vs), indexing='xy')
        Pd = lerp_grid(P, fi, fj).reshape(-1, 3)
        for v in views:
            rows, cols = v.project(Pd)
            H, W = v.shape[0] // v.zf + 1, v.shape[1] // v.zf + 1
            r, c = np.round(rows / v.zf).astype(int), np.round(cols / v.zf).astype(int)
            ok = (r >= 0) & (r < H) & (c >= 0) & (c < W)
            depth = (Pd[ok] @ v.dir).astype(np.float32)
            lin = r[ok] * W + c[ok]
            order = np.argsort(depth)
            cur = np.full(H * W, -np.inf, np.float32)
            cur[lin[order]] = depth[order]          # gán trùng chỉ số: giá trị cuối (lớn nhất) thắng
            np.maximum(v.zb, cur, out=v.zb)
    for v in views:
        H, W = v.shape[0] // v.zf + 1, v.shape[1] // v.zf + 1
        v.zb = ndimage.grey_dilation(v.zb.reshape(H, W), size=3)

    color = np.zeros((tex_h, tex_w, 3), np.float32)
    weight = np.zeros((tex_h, tex_w), np.float32)
    us = (np.arange(tex_w) + 0.5) / tex_w
    fi_row = texel_i(us)
    for y0 in range(0, tex_h, chunk):
        vs = (np.arange(y0, min(y0 + chunk, tex_h)) + 0.5) / tex_h
        fi, fj = np.meshgrid(fi_row, texel_j(vs), indexing='xy')
        Pc, Nc = lerp_grid(P, fi, fj), lerp_grid(N, fi, fj)
        Nc /= np.maximum(np.linalg.norm(Nc, axis=-1, keepdims=True), 1e-9)
        acc = np.zeros(Pc.shape[:2] + (3,), np.float32)
        wsum = np.zeros(Pc.shape[:2], np.float32)
        lining = lining_cols[np.clip(np.round(fj).astype(int), 0, len(lining_cols) - 1)]
        for v in views:
            facing = Nc @ v.dir
            w = np.clip(facing, 0, 1) ** BLEND_POWER * v.priority
            # lòng giày: chỉ nhận ảnh mặt trên khi nhìn gần thẳng (lót đế); vách trong không lấy ảnh nào
            w = np.where(lining, w * ((v.kind == 'top') & (facing > 0.6)), w)
            live = w > 1e-4
            if not live.any():
                continue
            rows, cols = v.project(Pc[live])
            rgb, ok = v.sample(rows, cols)
            r = np.clip(np.round(rows / v.zf).astype(int), 0, v.zb.shape[0] - 1)
            c = np.clip(np.round(cols / v.zf).astype(int), 0, v.zb.shape[1] - 1)
            seen = Pc[live] @ v.dir >= v.zb[r, c] - DEPTH_EPS
            wl = w[live] * ok * seen
            acc[live] += rgb * wl[:, None]
            wsum[live] += wl
        color[y0:y0 + len(vs)] = acc
        weight[y0:y0 + len(vs)] = wsum
    return color, weight


def finish_texture(color, weight, lining_rows):
    have = weight > 1e-7                  # ảnh mặt trong mô phỏng có trọng số ~1e-3, vẫn tính là có màu
    out = np.where(have[..., None], color / np.maximum(weight, 1e-9)[..., None], 0)
    # vách lót không ảnh nào thấy: tô màu lót (trung vị phần lót đế thấy được, tối hơn chút), không kéo sọc
    lin = np.zeros_like(have)
    lin[lining_rows] = True
    seen = lin & have
    tone = np.median(out[seen], 0) * 0.8 if seen.sum() > 500 else np.array([28.0, 28.0, 30.0])
    # thân giày không ảnh nào thấy (sống giày khi chỉ có ảnh ngang...): lấp từ texel thân giày thật gần nhất,
    # không lấy từ dải lót (tránh vệt tối chạy dọc sống giày)
    gap = ~have & ~lin
    if gap.any():
        iy, ix = ndimage.distance_transform_edt(~(have & ~lin), return_distances=False, return_indices=True)
        filled = out[iy, ix]
        del iy, ix
        soft = np.stack([ndimage.gaussian_filter(filled[..., c], 6) for c in range(3)], -1)
        out = np.where(gap[..., None], soft, out)
    out[lin & ~have] = tone
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------- dựng
def build_mv(shoe_id, name, folder):
    cfg = json.loads((folder / 'views.json').read_text('utf-8'))
    vc = cfg['views']
    report = {}
    lat = View(folder, 'lateral', vc['lateral'])
    side_setup(lat)
    foot_sign = 1.0 if lat.toe_left else -1.0                  # +1: mặt ngoài nhìn từ +Z (giày trái)
    lat.dir = np.array([0, 0, foot_sign])
    lat.project = lambda P, v=lat: side_project(v, P)
    lat.priority = 1.0
    views = [lat]
    report['lateral'] = {'toe': 'left' if lat.toe_left else 'right'}

    if 'medial' in vc:
        med = View(folder, 'medial', vc['medial'])
        side_setup(med)
        # mặt trong cùng chiếc: mũi ngược hướng ảnh mặt ngoài. Cùng hướng -> ảnh của chiếc kia (chữ bị ngược).
        med.mirrored = bool(med.toe_left == lat.toe_left)
        med.dir = np.array([0, 0, -foot_sign])
        med.project = lambda P, v=med: side_project(v, P)
        med.priority = 1.0
        views.append(med)
        report['medial'] = {'mirrored': med.mirrored}
    else:
        # thiếu ảnh mặt trong: dùng ảnh mặt ngoài lật ngang với trọng số rất thấp (chỉ lấp chỗ trống)
        med = lat.__class__.__new__(lat.__class__)
        med.__dict__.update(lat.__dict__)
        med.mirrored = True
        med.dir = np.array([0, 0, -foot_sign])
        med.project = lambda P, v=med: side_project(v, P)
        med.priority = 1e-3
        views.append(med)
        report['medial'] = 'simulated-from-lateral'

    # bề ngang mỗi bên theo X (mặc định: khuôn chân chuẩn nếu thiếu ảnh mặt trên/đế)
    xs = np.linspace(-LENGTH_M / 2, LENGTH_M / 2, 240)
    from build_shoe_3d import FOOT
    default_w = FOOT(1 - (xs + LENGTH_M / 2) / LENGTH_M) * LENGTH_M
    w_plus = w_minus = default_w
    s_plus = s_minus = default_w * 0.92
    for kind in ('top', 'sole'):
        if kind not in vc:
            continue
        v = View(folder, kind, vc[kind])
        plan_setup(v, foot_sign)
        v.dir = np.array([0, 1.0 if kind == 'top' else -1.0, 0])
        v.project = lambda P, v=v: plan_project(v, P)
        v.priority = 1.0
        views.append(v)
        report[kind] = {'mirrored': v.mirrored, 'toeOffsetMm': v.tip_offset_mm, 'toeAuto': getattr(v, 'toe_auto', None)}
        if kind == 'top':
            w_plus, w_minus = np.maximum(v.zmax, 0), np.maximum(-v.zmin, 0)
            if 'sole' not in vc:
                s_plus, s_minus = w_plus * 0.92, w_minus * 0.92
        else:
            s_plus, s_minus = np.maximum(v.zmax, 0), np.maximum(-v.zmin, 0)
            if 'top' not in vc:
                w_plus, w_minus = s_plus, s_minus
    # ảnh mặt trên và mặt đế có thể lệch tâm nhau: đã căn cùng đường giữa ở plan_setup
    sm = lambda a: ndimage.gaussian_filter1d(a, 2)
    w_plus, w_minus, s_plus, s_minus = map(sm, (w_plus, w_minus, s_plus, s_minus))
    k = np.arange(RINGS)
    Xr = (0.5 - 0.5 * np.cos(np.pi * k / (RINGS - 1)) - 0.5) * LENGTH_M
    ip = lambda a: np.interp(Xr, xs, a)
    wp, wm, sp, smn = ip(w_plus), ip(w_minus), ip(s_plus), ip(s_minus)
    wp[[0, -1]] = wm[[0, -1]] = sp[[0, -1]] = smn[[0, -1]] = 1e-4

    rings = build_rings(lat, wp, wm, sp, smn)
    P, part = assemble(rings)
    N = grid_normals(P)
    R, M, _ = P.shape
    height = float(P[..., 1].max() - P[..., 1].min())

    for kind in ('back', 'front'):
        if kind not in vc:
            continue
        v = View(folder, kind, vc[kind])
        region = Xr > 0.3 * LENGTH_M if kind == 'back' else Xr < -0.3 * LENGTH_M
        zc = float(np.mean((wp[region] - wm[region]) / 2))
        end_setup(v, foot_sign, height, zc)
        v.dir = np.array([1.0 if kind == 'back' else -1.0, 0, 0])
        v.project = lambda P, v=v: end_project(v, P)
        v.priority = 1.0
        views.append(v)
        report[kind] = {'mirrored': v.mirrored}

    if 'sole' not in vc:
        views.append(synth_sole(lat))
        report['sole'] = 'simulated-tread'

    # UV theo độ dài cung (mũi/gót không bị dồn texel), thêm cột seam j = M
    Pc = np.concatenate([P, P[:, :1]], 1)
    Nc = np.concatenate([N, N[:, :1]], 1)
    du = np.linalg.norm(np.diff(Pc, axis=0), axis=2).mean(1)
    dv = np.linalg.norm(np.diff(Pc, axis=1), axis=2).mean(0)
    ui = np.concatenate([[0], np.cumsum(du)])
    vj = np.concatenate([[0], np.cumsum(dv)])
    len_u, len_v = ui[-1], vj[-1]
    ui, vj = ui / len_u, vj / len_v
    density = min(DENSITY_MAX, 1.0 / lat.scale * 1.1)          # không vượt độ phân giải ảnh nguồn quá nhiều
    tex_w = int(min(TEX_MAX, max(1024, round(len_u * density / 64) * 64)))
    tex_h = int(min(TEX_MAX, max(1024, round(len_v * density / 64) * 64)))
    lining_cols = np.array([pp == 'lining' for pp in part + [part[0]]])
    color, weight = bake(Pc, Nc, views, tex_w, tex_h, ui, vj, lining_cols)
    tex_j = np.interp((np.arange(tex_h) + 0.5) / tex_h, vj, np.arange(M + 1))
    atlas = finish_texture(color, weight, lining_cols[np.round(tex_j).astype(int)])

    # tam giác + phần (đế / thân / lót) để gán độ nhám
    idx = np.arange(R * (M + 1)).reshape(R, M + 1)
    a, b = idx[:-1, :-1], idx[1:, :-1]
    a1, b1 = idx[:-1, 1:], idx[1:, 1:]
    tris = np.concatenate([np.stack([a, a1, b], -1).reshape(-1, 3), np.stack([a1, b1, b], -1).reshape(-1, 3)])
    V = Pc.reshape(-1, 3)
    fn = np.cross(V[tris[:, 1]] - V[tris[:, 0]], V[tris[:, 2]] - V[tris[:, 0]])
    vn = Nc.reshape(-1, 3)
    flip = (fn * vn[tris[:, 0]]).sum(1) < 0
    tris[flip] = tris[flip][:, [0, 2, 1]]
    area = np.linalg.norm(fn, axis=1)
    keep = area > 1e-12
    part_col = np.array(part + [part[0]])
    tri_part = part_col[tris[:, 0] % (M + 1)]
    UV = np.stack(np.meshgrid(ui, vj, indexing='ij'), -1).reshape(-1, 2)

    prims = []
    for pname, rough in (('upper', 0.78), ('outsole', 0.9), ('lining', 0.95)):
        t = tris[keep & (tri_part == pname)]
        if not len(t):
            continue
        uniq, inv = np.unique(t.reshape(-1), return_inverse=True)
        prims.append({'name': pname, 'pos': V[uniq], 'nor': vn[uniq], 'uv': UV[uniq], 'idx': inv.reshape(-1, 3),
                      'texture': 0, 'roughness': rough, 'specular': 0.3})
    # Web coi mặt ngoài là +Z. Ảnh chiếc phải (mặt ngoài ở -Z): xoay 180° quanh Y (không lật gương) -> mũi ở +X.
    toe_axis = -1
    if foot_sign < 0:
        flip = np.array([-1.0, 1.0, -1.0])
        for p in prims:
            p['pos'], p['nor'] = p['pos'] * flip, p['nor'] * flip
        toe_axis = 1
    allp = np.concatenate([p['pos'] for p in prims])
    lo, hi = allp.min(0), allp.max(0)
    shift = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
    for p in prims:
        p['pos'] = p['pos'] + shift

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f'shoe-{shoe_id}.glb'
    write_glb(out, prims, [to_jpeg(atlas, 90)], 'PREDA KICKS multi-view photo shoe builder 2.0')
    coverage = float((weight > 1e-3).mean())             # phần atlas lấy từ ảnh thật (không tính mô phỏng)
    tri_count = sum(len(p['idx']) for p in prims)
    meta = {'id': shoe_id, 'catalogName': name, 'src': f'assets/models/generated/shoe-{shoe_id}.glb',
            'method': 'multi-view', 'referenceDir': str(folder.relative_to(ROOT)).replace('\\', '/'),
            'views': sorted(vc), 'viewReport': report, 'texture': [tex_w, tex_h], 'photoCoverage': round(coverage, 3),
            'sourceUrl': cfg.get('source'), 'product': cfg.get('product'), 'enhanced': cfg.get('enhanced'), 'toeAxis': toe_axis, 'triangles': int(tri_count), 'bytes': out.stat().st_size,
            'size_m': [round(float(x), 3) for x in (hi - lo)]}
    print(json.dumps(meta, ensure_ascii=False))
    return meta


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    from build_shoe_3d import SHOES
    sets = find_viewsets()
    for a in sys.argv[1:]:
        i = int(a)
        build_mv(i, SHOES.get(i, (f'shoe {i}',))[0], sets[i])
