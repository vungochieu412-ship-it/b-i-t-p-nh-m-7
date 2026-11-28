"""Hình học AI + ảnh thật: lấy lưới giày do dịch vụ image-to-3D dựng (Hunyuan3D-2mv, TRELLIS, Meshy, Tripo...)
rồi nướng (bake) bộ ảnh chính hãng nhiều góc của đúng mẫu lên lưới đó.

Kết quả có hình khối chi tiết của AI (dây giày, lưỡi gà, lỗ cổ giày, gót) và texture là ảnh thật sắc nét,
không phải texture do AI "vẽ lại".

Các bước:
  1. Đọc GLB (mọi node/primitive), gộp thành một lưới.
  2. Căn hướng tự động: thử các tổ hợp trục, chọn tổ hợp có đường bao trùng ảnh ngang nhiều nhất (IoU);
     ảnh mặt trên/đế quyết định chiếc trái/phải (lật gương nếu AI dựng nhầm chiếc); tinh chỉnh dịch/tỉ lệ.
  2b. Nắn theo kích thước ảnh (conform): dài 0,30 m; từng lát dọc thân giày khớp đỉnh/đáy ảnh ngang và bề ngang ảnh
     mặt trên/đế (lưới AI thường béo hơn 8–24%, cao hơn 4–9%). Tắt bằng --no-conform.
  3. Giảm lưới (fast-simplification), trải UV (xatlas).
  4. Raster tam giác trong không gian UV -> tọa độ 3D + pháp tuyến của từng texel.
  5. Mỗi texel lấy màu từ các ảnh nhìn thấy nó (cùng phép chiếu với build_shoe_3d_mv.py), có z-buffer che khuất.
     Thiếu mặt ảnh (dưới 5 ảnh): texel không ảnh nào thấy lấy màu chiếu thẳng từ ảnh ngang.
     Còn sót (lòng giày sâu...) lấy màu texel thật gần nhất trong không gian 3D.
  Mẫu chưa có lưới AI riêng: dùng lưới của mẫu dáng gần nhất (tools/pick_template.py) với --template-of <id>.

Chạy:  .venv/Scripts/python tools/bake_photos_to_mesh.py <id> <lưới.glb> [--faces 60000] [--write-catalog]
       (lưới thường lấy từ tools/ai_image_to_3d.py, ví dụ assets/models/ai-raw/shoe-9-hunyuan-mv.glb)
"""
import argparse
import json
import struct
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_shoe_3d_mv as mv  # noqa: E402
from build_shoe_3d import LENGTH_M, OUT_DIR, ROOT, to_jpeg, write_glb  # noqa: E402

TEX = 4096
MIN_FACING = 0.2           # dưới ngưỡng này ảnh nhìn quá xiên, không lấy màu (tránh kéo sọc)


# ---------------------------------------------------------------- đọc GLB
def read_glb(path):
    data = Path(path).read_bytes()
    jlen = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + jlen])
    bin_off = 20 + jlen + 8
    blob = data[bin_off:]
    types = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

    def accessor(i):
        a = gltf['accessors'][i]
        bv = gltf['bufferViews'][a['bufferView']]
        dt = np.dtype(types[a['componentType']])
        n, k = a['count'], ncomp[a['type']]
        start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', 0) or dt.itemsize * k
        raw = np.frombuffer(blob, dtype=np.uint8, count=stride * (n - 1) + dt.itemsize * k, offset=start)
        rows = np.lib.stride_tricks.as_strided(raw, shape=(n, dt.itemsize * k), strides=(stride, 1))
        return np.ascontiguousarray(rows).view(dt).reshape(n, k)

    def node_matrix(node):
        if 'matrix' in node:
            return np.array(node['matrix'], float).reshape(4, 4).T
        T = np.eye(4)
        if 'scale' in node:
            T = np.diag(list(node['scale']) + [1.0]) @ T
        if 'rotation' in node:
            x, y, z, w = node['rotation']
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            M = np.eye(4); M[:3, :3] = R
            T = M @ T
        if 'translation' in node:
            M = np.eye(4); M[:3, 3] = node['translation']
            T = M @ T
        return T

    verts, faces, base = [], [], 0

    def walk(ni, parent):
        nonlocal base
        node = gltf['nodes'][ni]
        M = parent @ node_matrix(node)
        if 'mesh' in node:
            for prim in gltf['meshes'][node['mesh']]['primitives']:
                if prim.get('mode', 4) != 4:
                    continue
                P = accessor(prim['attributes']['POSITION']).astype(np.float64)
                P = (np.c_[P, np.ones(len(P))] @ M.T)[:, :3]
                idx = accessor(prim['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in prim else np.arange(len(P)).reshape(-1, 3)
                verts.append(P); faces.append(idx + base); base += len(P)
        for c in node.get('children', []):
            walk(c, M)

    scene = gltf['scenes'][gltf.get('scene', 0)]
    for ni in scene['nodes']:
        walk(ni, np.eye(4))
    return np.concatenate(verts), np.concatenate(faces)


def clean_mesh(V, F):
    """Gộp đỉnh trùng vị trí, bỏ mặt suy biến/trùng và đỉnh thừa (lưới marching-cubes của AI có rất nhiều)."""
    q = np.round(V / 1e-6).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    F = inv.reshape(-1)[F]
    V = V[first]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    _, keep = np.unique(np.sort(F, 1), axis=0, return_index=True)
    F = F[np.sort(keep)]
    used = np.unique(F)
    remap = -np.ones(len(V), np.int64)
    remap[used] = np.arange(len(used))
    return V[used], remap[F]


# ---------------------------------------------------------------- căn hướng
def silhouette_grid(a, b, res, extent):
    """Đường bao (chiếu trực giao) của các điểm (a,b) trên lưới res, khung extent=(a0,a1,b0,b1)."""
    a0, a1, b0, b1 = extent
    H = int(round(res * (b1 - b0) / (a1 - a0)))
    i = np.clip(((a - a0) / (a1 - a0) * res).astype(int), 0, res - 1)
    j = np.clip(((b1 - b) / (b1 - b0) * H).astype(int), 0, H - 1)
    g = np.zeros((H, res), bool)
    g[j, i] = True
    return ndimage.binary_fill_holes(ndimage.binary_closing(g, iterations=2))


def photo_side_grid(lat, res, extent):
    a0, a1, b0, b1 = extent
    H = int(round(res * (b1 - b0) / (a1 - a0)))
    X = a0 + (np.arange(res) + 0.5) / res * (a1 - a0)
    Y = b1 - (np.arange(H) + 0.5) / H * (b1 - b0)
    XX, YY = np.meshgrid(X, Y)
    rows, cols = mv.side_project(lat, np.stack([XX, YY, np.zeros_like(XX)], -1))
    return ndimage.map_coordinates(lat.mask.astype(np.float32), [rows, cols], order=1, cval=0) > 0.5


def iou(a, b):
    return (a & b).sum() / max((a | b).sum(), 1)


def align(V, lat, plan, foot_sign):
    """Trả về V trong khung mô hình: X dài (mũi ở -X), Y lên (đế y=0), mặt ngoài ở +Z*foot_sign."""
    c = V.mean(0)
    sub = V[np.random.default_rng(0).choice(len(V), min(len(V), 60000), replace=False)] - c
    ext = (-0.17, 0.17, -0.01, 0.2)
    target = photo_side_grid(lat, 340, ext)

    def score(R):
        P = sub @ R.T
        L = np.ptp(P[:, 0])
        P = P * (LENGTH_M / L)
        P[:, 0] -= (P[:, 0].min() + P[:, 0].max()) / 2
        P[:, 1] -= P[:, 1].min()
        return iou(silhouette_grid(P[:, 0], P[:, 1], 340, ext), target), LENGTH_M / L

    def rot(axis, deg):
        a = np.radians(deg); c_, s_ = np.cos(a), np.sin(a)
        i, j = [(1, 2), (2, 0), (0, 1)][axis]
        M = np.eye(3); M[i, i] = M[j, j] = c_; M[i, j] = -s_; M[j, i] = s_
        return M

    # Lưới AI thường đã thẳng trục (dài / cao / rộng); chiều cao và rộng của giày gần bằng nhau nên không dùng PCA.
    axes = np.eye(3)
    long_i = int(np.argmax(np.ptp(V, 0)))
    best = None
    for sx in (1, -1):
        for up_i in [k for k in range(3) if k != long_i]:
            for su in (1, -1):
                ex, ey = sx * axes[long_i], su * axes[up_i]
                R = np.stack([ex, ey, np.cross(ex, ey)])
                sc, s = score(R)
                if best is None or sc > best[0]:
                    best = (sc, R, s)
    # tinh chỉnh góc lăn (quanh X), chúi (quanh Z), lệch (quanh Y) vài độ
    sc0, R0, _ = best
    for roll in range(-12, 13, 3):
        for pitch in range(-6, 7, 2):
            for yaw in range(-6, 7, 3):
                R = rot(0, roll) @ rot(2, pitch) @ rot(1, yaw) @ R0
                sc, s = score(R)
                if sc > best[0]:
                    best = (sc, R, s)
    score, R, s = best
    P = (V - c) @ R.T * s
    P[:, 0] -= (P[:, 0].min() + P[:, 0].max()) / 2
    P[:, 1] -= P[:, 1].min()
    # tinh chỉnh dịch X/Y và tỉ lệ để khớp đường bao ảnh ngang
    ext = (-0.17, 0.17, -0.01, 0.2)
    target = photo_side_grid(lat, 340, ext)
    sub_idx = np.random.default_rng(1).choice(len(P), min(len(P), 60000), replace=False)
    fine = (score, 0.0, 0.0, 1.0)
    for k in (1.0, 0.98, 1.02, 0.96, 1.04):
        for dx in np.linspace(-0.008, 0.008, 5):
            for dy in np.linspace(-0.006, 0.006, 5):
                Q = P[sub_idx] * k
                sc = iou(silhouette_grid(Q[:, 0] + dx, Q[:, 1] + dy, 340, ext), target)
                if sc > fine[0]:
                    fine = (sc, dx, dy, k)
    _, dx, dy, k = fine
    P = P * k
    P[:, 0] += dx
    P[:, 1] += dy
    mirrored = False
    if plan is not None:
        # chiếc trái/phải: so bề ngang từng bên theo X với ảnh mặt trên/đế
        def profile(sign):
            Z = P[:, 2] * sign
            bins = np.clip(np.digitize(P[:, 0], plan.xc) - 1, 0, len(plan.xc) - 1)
            zmax = np.full(len(plan.xc), np.nan); zmin = np.full(len(plan.xc), np.nan)
            np.fmax.at(zmax, bins, Z); np.fmin.at(zmin, bins, Z)
            ok = ~np.isnan(zmax)
            mid = np.nanmean(((zmax + zmin) / 2)[ok][len(plan.xc) // 10: -len(plan.xc) // 10])
            return np.nanmean(np.abs((zmax - mid)[ok] - plan.zmax[ok]) + np.abs((zmin - mid)[ok] - plan.zmin[ok])), mid
        e_keep, mid_keep = profile(1)
        e_flip, mid_flip = profile(-1)
        if e_flip < e_keep:
            P[:, 2] = -P[:, 2]
            mirrored = True
        P[:, 2] -= mid_flip if mirrored else mid_keep
    return P, {'silhouetteIoU': round(float(fine[0]), 3), 'mirroredMesh': mirrored, 'scaleTweak': k}


# ---------------------------------------------------------------- nắn theo kích thước ảnh
WIDTH_RATIO = 0.362         # bề ngang / chiều dài: trung vị 22 mẫu có ảnh mặt trên/đế chính hãng (0,343–0,386)


def conform(P, lat, plan, width_ratio=WIDTH_RATIO, bins=240):
    """Lưới AI thường béo hơn 8–24% và cao hơn 4–9% so với ảnh. Nắn lại cho đúng kích thước thật:
    dài đúng LENGTH_M; theo từng lát dọc thân giày, đỉnh/đáy khớp đường bao ảnh ngang, mép trong/ngoài khớp
    đường bao ảnh mặt trên/đế. Không có ảnh mặt trên/đế thì co giãn bề ngang về width_ratio."""
    P = P.copy()
    x0, x1 = P[:, 0].min(), P[:, 0].max()
    P[:, 0] = (P[:, 0] - (x0 + x1) / 2) * (LENGTH_M / (x1 - x0))
    edges = np.linspace(-LENGTH_M / 2, LENGTH_M / 2, bins + 1)
    xc = (edges[:-1] + edges[1:]) / 2
    b = np.clip(np.digitize(P[:, 0], edges) - 1, 0, bins - 1)

    def extent(vals):
        hi = np.full(bins, np.nan); lo = np.full(bins, np.nan)
        np.fmax.at(hi, b, vals); np.fmin.at(lo, b, vals)
        ok = ~np.isnan(hi)
        return (ndimage.uniform_filter1d(np.interp(xc, xc[ok], hi[ok]), 5),
                ndimage.uniform_filter1d(np.interp(xc, xc[ok], lo[ok]), 5))

    def remap(vals, m_hi, m_lo, t_hi, t_lo):
        s = np.clip((t_hi - t_lo) / np.maximum(m_hi - m_lo, 1e-4), 0.6, 1.6)
        o = t_lo - m_lo * s
        s, o = ndimage.uniform_filter1d(s, 5), ndimage.uniform_filter1d(o, 5)
        return vals * np.interp(P[:, 0], xc, s) + np.interp(P[:, 0], xc, o)

    # đường bao ảnh ngang (mặt nạ gốc, giữ cả quai kéo gót) đổi sang tọa độ mô hình
    cols = np.flatnonzero(lat.mask.any(0))
    top = lat.mask[:, cols].argmax(0)
    bot = lat.mask.shape[0] - 1 - lat.mask[::-1, cols].argmax(0)
    Xp = lat.sgn * (cols - (lat.u0 + lat.u1) / 2) * lat.scale
    order = np.argsort(Xp)
    t_top = ndimage.uniform_filter1d(np.interp(xc, Xp[order], ((lat.ground - top) * lat.scale)[order]), 5)
    t_bot = ndimage.uniform_filter1d(np.interp(xc, Xp[order], ((lat.ground - bot) * lat.scale)[order]), 5)
    m_top, m_bot = extent(P[:, 1])
    P[:, 1] = remap(P[:, 1], m_top, m_bot, t_top, t_bot)    # giữ y=0 tại mặt sàn của ảnh (không đặt lại đáy) để chiếu ảnh khớp

    m_hi, m_lo = extent(P[:, 2])
    if plan is not None:
        P[:, 2] = remap(P[:, 2], m_hi, m_lo, np.interp(xc, plan.xc, plan.zmax), np.interp(xc, plan.xc, plan.zmin))
        how = 'ảnh ' + plan.kind
    else:
        w = P[:, 2].max() - P[:, 2].min()
        mid = (P[:, 2].max() + P[:, 2].min()) / 2
        P[:, 2] = (P[:, 2] - mid) * (width_ratio * LENGTH_M / w)
        how = f'tỉ lệ chuẩn {width_ratio}'
    sub = P[np.random.default_rng(2).choice(len(P), min(len(P), 60000), replace=False)]
    ext = (-0.17, 0.17, -0.01, 0.2)
    after = iou(silhouette_grid(sub[:, 0], sub[:, 1], 340, ext), photo_side_grid(lat, 340, ext))
    lo, hi = P.min(0), P.max(0)
    return P, {'silhouetteIoU': round(float(after), 3), 'width': how,
               'size_cm': [round(float(v) * 100, 1) for v in (hi - lo)]}


# ---------------------------------------------------------------- UV raster
def raster_uv(uv_px, P, N, faces, W, H, chunk_texels=3_000_000):
    """Mỗi texel nằm trong một tam giác UV -> vị trí/pháp tuyến nội suy. Trả về mặt nạ + mảng (H,W,3)."""
    pos = np.zeros((H, W, 3), np.float32)
    nor = np.zeros((H, W, 3), np.float32)
    hit = np.zeros((H, W), bool)
    A, B, C = uv_px[faces[:, 0]], uv_px[faces[:, 1]], uv_px[faces[:, 2]]
    x0 = np.floor(np.minimum(np.minimum(A[:, 0], B[:, 0]), C[:, 0]) - 0.5).astype(int).clip(0, W - 1)
    x1 = np.ceil(np.maximum(np.maximum(A[:, 0], B[:, 0]), C[:, 0]) - 0.5).astype(int).clip(0, W - 1)
    y0 = np.floor(np.minimum(np.minimum(A[:, 1], B[:, 1]), C[:, 1]) - 0.5).astype(int).clip(0, H - 1)
    y1 = np.ceil(np.maximum(np.maximum(A[:, 1], B[:, 1]), C[:, 1]) - 0.5).astype(int).clip(0, H - 1)
    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    sizes = bw * bh
    order = np.cumsum(sizes)
    start = 0
    while start < len(faces):
        end = int(np.searchsorted(order, (order[start - 1] if start else 0) + chunk_texels)) + 1
        end = min(max(end, start + 1), len(faces))
        f = np.arange(start, end)
        rep = np.repeat(f, sizes[f])
        local = np.arange(len(rep)) - np.repeat(np.cumsum(sizes[f]) - sizes[f], sizes[f])
        px = x0[rep] + local % bw[rep]
        py = y0[rep] + local // bw[rep]
        cx, cy = px + 0.5, py + 0.5
        a, b, c = A[rep], B[rep], C[rep]
        d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
        d = np.where(np.abs(d) < 1e-12, 1e-12, d)
        l0 = ((b[:, 1] - c[:, 1]) * (cx - c[:, 0]) + (c[:, 0] - b[:, 0]) * (cy - c[:, 1])) / d
        l1 = ((c[:, 1] - a[:, 1]) * (cx - c[:, 0]) + (a[:, 0] - c[:, 0]) * (cy - c[:, 1])) / d
        l2 = 1 - l0 - l1
        inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        r, fi = rep[inside], None
        w = np.stack([l0[inside], l1[inside], l2[inside]], 1)
        tri = faces[r]
        pos[py[inside], px[inside]] = (P[tri] * w[..., None]).sum(1)
        nor[py[inside], px[inside]] = (N[tri] * w[..., None]).sum(1)
        hit[py[inside], px[inside]] = True
        start = end
    return hit, pos, nor


def vertex_normals(P, F):
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    n = np.zeros_like(P)
    for k in range(3):
        np.add.at(n, F[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


# ---------------------------------------------------------------- nướng
def bake_points(Pt, Nt, views):
    for v in views:
        v.zf = 3
        H, W = v.shape[0] // v.zf + 1, v.shape[1] // v.zf + 1
        rows, cols = v.project(Pt)
        r, c = np.round(rows / v.zf).astype(int), np.round(cols / v.zf).astype(int)
        ok = (r >= 0) & (r < H) & (c >= 0) & (c < W)
        depth = (Pt[ok] @ v.dir).astype(np.float32)
        lin = r[ok] * W + c[ok]
        order = np.argsort(depth)
        zb = np.full(H * W, -np.inf, np.float32)
        zb[lin[order]] = depth[order]
        v.zb = ndimage.grey_dilation(zb.reshape(H, W), size=3)
    acc = np.zeros((len(Pt), 3), np.float32)
    wsum = np.zeros(len(Pt), np.float32)
    real = np.zeros(len(Pt), np.float32)
    for v in views:
        facing = Nt @ v.dir
        w = np.where(facing > MIN_FACING, np.clip(facing, 0, 1) ** mv.BLEND_POWER, 0) * v.priority
        live = np.flatnonzero(w > 1e-6)
        for s in range(0, len(live), 2_000_000):
            idx = live[s:s + 2_000_000]
            rows, cols = v.project(Pt[idx])
            rgb, ok = v.sample(rows, cols)
            r = np.clip(np.round(rows / v.zf).astype(int), 0, v.zb.shape[0] - 1)
            c = np.clip(np.round(cols / v.zf).astype(int), 0, v.zb.shape[1] - 1)
            seen = Pt[idx] @ v.dir >= v.zb[r, c] - mv.DEPTH_EPS
            wl = w[idx] * ok * seen
            acc[idx] += rgb * wl[:, None]
            wsum[idx] += wl
            if v.priority >= 1:
                real[idx] += wl
    have = wsum > 1e-7
    col = np.where(have[:, None], acc / np.maximum(wsum, 1e-9)[:, None], 0)
    for v in views:
        # Thiếu ảnh mặt trên/mũi/gót: chiếu thẳng ảnh ngang (bỏ qua góc nhìn và che khuất) thay vì lấy màu điểm gần nhất,
        # vì điểm gần nhất trong không gian 3D hay rơi vào lòng giày/mặt bên kia -> loang lổ.
        if getattr(v, 'fill', False) and (~have).any():
            idx = np.flatnonzero(~have)
            rgb, ok = v.sample(*v.project(Pt[idx]))
            col[idx[ok]] = rgb[ok]
            have[idx[ok]] = True
    if (~have).any() and have.any():
        # gom điểm đã có màu theo voxel 1,5 mm (cây KD trên hàng triệu điểm dày đặc rất chậm)
        key = np.floor(Pt[have] / 0.0015).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.reshape(-1)
        cnt = np.bincount(inv)
        vcol = np.stack([np.bincount(inv, col[have][:, k]) / cnt for k in range(3)], 1)
        tree = cKDTree(Pt[have][first], balanced_tree=False, compact_nodes=False)
        _, nn = tree.query(Pt[~have], k=4, workers=-1)
        col[~have] = vcol[nn].mean(1)
    return col, float((real > 1e-3).mean())


T0 = time.time()


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('id', type=int)
    ap.add_argument('mesh')
    ap.add_argument('--faces', type=int, default=45000)
    ap.add_argument('--min-iou', type=float, default=0.88, help='đường bao lưới AI khớp ảnh ngang dưới ngưỡng này thì không ghi catalog')
    ap.add_argument('--write-catalog', action='store_true', help='ghi vào manifest.json + catalog-3d.js (thay bản dựng từ ảnh)')
    ap.add_argument('--no-conform', action='store_true', help='giữ nguyên tỉ lệ lưới AI (không nắn theo kích thước ảnh)')
    ap.add_argument('--width-ratio', type=float, default=WIDTH_RATIO, help='bề ngang/dài khi không có ảnh mặt trên/đế')
    ap.add_argument('--template-of', type=int, help='lưới là của mẫu khác (dáng gần nhất, xem tools/pick_template.py); ghi rõ vào catalog')
    a = ap.parse_args()
    import fast_simplification
    import xatlas

    folder = mv.find_viewsets()[a.id]
    cfg = json.loads((folder / 'views.json').read_text('utf-8'))
    vc = cfg['views']
    V, F = read_glb(ROOT / a.mesh if not Path(a.mesh).is_absolute() else a.mesh)
    log(f'lưới AI: {len(V)} đỉnh, {len(F)} mặt')
    V, F = clean_mesh(V, F)
    log(f'sau làm sạch: {len(V)} đỉnh, {len(F)} mặt')

    lat = mv.View(folder, 'lateral', vc['lateral'])
    mv.side_setup(lat)
    foot = 1.0 if lat.toe_left else -1.0
    lat.dir = np.array([0, 0, foot]); lat.priority = 1.0
    lat.project = lambda P, v=lat: mv.side_project(v, P)
    views = [lat]
    plan = None
    for kind in ('top', 'sole'):
        if kind in vc:
            v = mv.View(folder, kind, vc[kind])
            mv.plan_setup(v, foot)
            v.dir = np.array([0, 1.0 if kind == 'top' else -1.0, 0]); v.priority = 1.0
            v.project = lambda P, v=v: mv.plan_project(v, P)
            views.append(v)
            plan = plan or v
    P, info = align(V, lat, plan, foot)
    log('căn hướng:', info)
    min_iou = 0.8 if a.template_of else a.min_iou            # lưới mẫu khác: chỉ cần cùng dáng, bước nắn lo phần còn lại
    if a.write_catalog and info['silhouetteIoU'] < min_iou:
        log(f"IoU {info['silhouetteIoU']} < {min_iou}: lưới AI lệch hình so với ảnh, giữ mô hình dựng từ ảnh")
        sys.exit(2)
    if not a.no_conform:
        P, info['conform'] = conform(P, lat, plan, a.width_ratio)
        log('nắn theo kích thước ảnh:', info['conform'])
    if info['mirroredMesh']:
        F = F[:, [0, 2, 1]]                                   # lật gương -> đảo thứ tự đỉnh để pháp tuyến vẫn hướng ra ngoài

    if len(F) > a.faces:
        P, F = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int32), target_reduction=1 - a.faces / len(F))
        P, F = P.astype(np.float64), F.astype(np.int64)
    log(f'sau giảm lưới: {len(P)} đỉnh, {len(F)} mặt')
    vn = vertex_normals(P, F)
    if np.mean(np.sum(vn * (P - P.mean(0)), 1)) < 0:          # lưới quấn ngược chiều: pháp tuyến phải hướng ra ngoài
        F = F[:, [0, 2, 1]]
        log('đảo chiều tam giác (pháp tuyến đang hướng vào trong)')

    if 'medial' in vc:
        med = mv.View(folder, 'medial', vc['medial'])
        mv.side_setup(med)
        med.mirrored = bool(med.toe_left == lat.toe_left)
        med.priority = 1.0
    else:
        med = mv.View.__new__(mv.View); med.__dict__.update(lat.__dict__); med.mirrored = True; med.priority = 1e-3
    med.dir = np.array([0, 0, -foot])
    med.project = lambda Q, v=med: mv.side_project(v, Q)
    views.append(med)
    height = float(P[:, 1].max())
    for kind in ('back', 'front'):
        if kind in vc:
            v = mv.View(folder, kind, vc[kind])
            region = P[:, 0] > 0.11 if kind == 'back' else P[:, 0] < -0.11
            zc = float((P[region, 2].max() + P[region, 2].min()) / 2)
            mv.end_setup(v, foot, height, zc)
            v.dir = np.array([1.0 if kind == 'back' else -1.0, 0, 0]); v.priority = 1.0
            v.project = lambda Q, v=v: mv.end_project(v, Q)
            views.append(v)
    if 'sole' not in vc:
        views.append(mv.synth_sole(lat))
    lat.fill = len(vc) < 5

    log('trải UV (xatlas)...')
    atlas = xatlas.Atlas()
    atlas.add_mesh(P.astype(np.float32), F.astype(np.uint32))
    co = xatlas.ChartOptions(); co.max_iterations = 1
    po = xatlas.PackOptions(); po.resolution = TEX; po.padding = 4; po.bilinear = True
    atlas.generate(co, po)
    if atlas.atlas_count != 1:
        sys.exit(f'xatlas tạo {atlas.atlas_count} trang atlas; giảm --faces hoặc tăng TEX')
    vmap, F2, UV = atlas[0]
    log(f'xatlas: {atlas.chart_count} chart, atlas {atlas.width}x{atlas.height}')
    P2 = P[vmap]
    N2 = vertex_normals(P, F)[vmap]
    uv_px = UV * np.array([TEX, TEX])
    hit, pos, nor = raster_uv(uv_px, P2, N2, F2.astype(np.int64), TEX, TEX)
    log(f'texel phủ: {hit.mean():.1%}')
    Pt, Nt = pos[hit].astype(np.float64), nor[hit].astype(np.float64)
    Nt /= np.maximum(np.linalg.norm(Nt, axis=1, keepdims=True), 1e-9)
    log(f'{len(Pt)} texel, nướng ảnh...')
    col, coverage = bake_points(Pt, Nt, views)
    log('xong nướng ảnh')
    img = np.zeros((TEX, TEX, 3), np.float32)
    img[hit] = col
    iy, ix = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    img = img[iy, ix]                                         # lan màu ra viền chart (mipmap không lộ nền đen)
    atlas_img = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

    need = 0.5 if len(vc) >= 4 else 0.15
    if a.write_catalog and coverage < need:
        log(f'độ phủ ảnh thật {coverage:.2f} < {need}: kết quả nướng không đạt, giữ mô hình dựng từ ảnh')
        sys.exit(3)
    pos_out, nor_out = P2.copy(), N2.copy()
    toe_axis = -1
    if foot < 0:
        flip = np.array([-1.0, 1.0, -1.0])
        pos_out, nor_out, toe_axis = pos_out * flip, nor_out * flip, 1
    lo, hi = pos_out.min(0), pos_out.max(0)
    pos_out -= np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    prim = {'name': 'shoe', 'pos': pos_out, 'nor': nor_out, 'uv': UV, 'idx': F2.astype(np.uint32),
            'texture': 0, 'roughness': 0.78, 'specular': 0.3}
    out = OUT_DIR / f'shoe-{a.id}.glb' if a.write_catalog else ROOT / 'assets' / 'models' / 'ai-raw' / f'shoe-{a.id}-hybrid.glb'
    write_glb(out, [prim], [to_jpeg(atlas_img, 90)], 'PREDA KICKS AI geometry + photo bake 1.0')
    meta = {'id': a.id, 'catalogName': None, 'src': str(out.relative_to(ROOT)).replace('\\', '/'), 'method': 'ai-geometry+photo-bake',
            'geometry': a.mesh.replace('\\', '/'), 'referenceDir': str(folder.relative_to(ROOT)).replace('\\', '/'),
            'views': sorted(vc), 'align': info, 'photoCoverage': round(coverage, 3), 'texture': [TEX, TEX],
            'sourceUrl': cfg.get('source'), 'product': cfg.get('product'), 'enhanced': cfg.get('enhanced'), 'toeAxis': toe_axis,
            'triangles': int(len(F2)), 'bytes': out.stat().st_size, 'size_m': [round(float(x), 3) for x in (hi - lo)]}
    if a.template_of:
        meta['geometryFrom'] = a.template_of
    print(json.dumps(meta, ensure_ascii=False))
    if a.write_catalog:
        from build_shoe_3d import SHOES, CATALOG_NAMES, write_catalog
        meta['catalogName'] = SHOES[a.id][0] if a.id in SHOES else CATALOG_NAMES[a.id]
        mpath = OUT_DIR / 'manifest.json'
        manifest = json.loads(mpath.read_text('utf-8'))
        manifest[str(a.id)] = meta
        mpath.write_text(json.dumps(dict(sorted(manifest.items(), key=lambda kv: int(kv[0]))), ensure_ascii=False, indent=2), 'utf-8')
        write_catalog(manifest)


if __name__ == '__main__':
    main()
