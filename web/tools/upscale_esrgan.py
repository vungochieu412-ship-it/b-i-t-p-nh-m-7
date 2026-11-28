"""Phóng ảnh sản phẩm độ phân giải thấp lên x4 bằng Real-ESRGAN x4plus (ONNX, chạy CPU qua onnxruntime).

Model: Qualcomm AI Hub, bản ONNX của Real-ESRGAN x4plus (xinntao/Real-ESRGAN, BSD-3-Clause), đặt tại
tools/models/real-esrgan-x4plus/. Model nhận ô 128x128 cố định nên ảnh được cắt ô chồng mép rồi ghép trộn mềm.
Ảnh có kênh trong suốt: màu được lan ra vùng trong suốt trước khi phóng; alpha phóng bằng Lanczos.

Ảnh phóng là ảnh AI làm nét (có thể "bịa" chi tiết nhỏ), chỉ dùng làm texture dựng 3D, không thay ảnh sản phẩm.

Chạy:  .venv/Scripts/python -I tools/upscale_esrgan.py <ảnh-vào> <ảnh-ra.png> [cạnh-dài-tối-đa] [--cutout]
       --cutout: ảnh nền studio (không alpha) được tách nền bằng rembg isnet-general-use và cắt sát giày trước khi phóng
       (ít ô hơn, alpha sạch kể cả giày trắng trên nền trắng).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

MODEL = Path(__file__).resolve().parent / 'models' / 'real-esrgan-x4plus' / 'real_esrgan_x4plus-onnx-float' / 'real_esrgan_x4plus.onnx'
TILE, PAD, SCALE = 128, 12, 4


def upscale_rgb(rgb, session, log=None):
    h, w, _ = rgb.shape
    step = TILE - 2 * PAD
    ny, nx = max(1, -(-(h - 2 * PAD) // step)), max(1, -(-(w - 2 * PAD) // step))
    H, W = max(h, (ny - 1) * step + TILE), max(w, (nx - 1) * step + TILE)
    src = np.pad(rgb.astype(np.float32) / 255.0, ((0, H - h), (0, W - w), (0, 0)), mode='reflect')
    out = np.zeros((H * SCALE, W * SCALE, 3), np.float32)
    acc = np.zeros((H * SCALE, W * SCALE, 1), np.float32)
    # trọng số hình chóp: giữa ô = 1, giảm dần về mép -> ghép không lộ đường nối
    ramp = np.minimum(np.arange(TILE * SCALE) + 0.5, TILE * SCALE - np.arange(TILE * SCALE) - 0.5)
    ramp = np.clip(ramp / (PAD * SCALE * 2), 0.02, 1.0)
    wtile = (ramp[:, None] * ramp[None, :])[..., None]
    name = session.get_inputs()[0].name
    total = ny * nx
    for k, (y, x) in enumerate((y, x) for y in range(ny) for x in range(nx)):
        y0, x0 = min(y * step, H - TILE), min(x * step, W - TILE)
        tile = src[y0:y0 + TILE, x0:x0 + TILE].transpose(2, 0, 1)[None]
        res = session.run(None, {name: tile})[0][0].transpose(1, 2, 0)
        out[y0 * SCALE:(y0 + TILE) * SCALE, x0 * SCALE:(x0 + TILE) * SCALE] += res * wtile
        acc[y0 * SCALE:(y0 + TILE) * SCALE, x0 * SCALE:(x0 + TILE) * SCALE] += wtile
        if log and (k + 1) % 20 == 0:
            log(f'  {k + 1}/{total} ô')
    out = out / np.maximum(acc, 1e-6)
    return np.clip(out[:h * SCALE, :w * SCALE] * 255 + 0.5, 0, 255).astype(np.uint8)


def cutout(im, margin=0.04):
    """Tách nền (rembg isnet-general-use) và cắt sát vật + lề; trả RGBA với alpha là mặt nạ mềm."""
    from rembg import new_session, remove
    rgb = im.convert('RGB')
    m = np.asarray(remove(rgb, session=new_session('isnet-general-use'), only_mask=True))
    ys, xs = np.nonzero(m > 127)
    pad = int(margin * max(m.shape))
    y0, y1 = max(0, ys.min() - pad), min(m.shape[0], ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(m.shape[1], xs.max() + pad + 1)
    return Image.fromarray(np.dstack([np.asarray(rgb), m])[y0:y1, x0:x1], 'RGBA')


def upscale_file(src, dst, max_side=None, log=print, cut=False):
    import onnxruntime as ort
    session = ort.InferenceSession(str(MODEL), providers=['CPUExecutionProvider'])
    im = Image.open(src).convert('RGBA')
    if cut:
        im = cutout(im)
    rgba = np.asarray(im)
    alpha = rgba[..., 3]
    rgb = rgba[..., :3]
    has_alpha = (alpha < 250).mean() > 0.01
    if has_alpha:
        solid = alpha > 200
        iy, ix = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        rgb = rgb[iy, ix]
    big = upscale_rgb(rgb, session, log)
    out = Image.fromarray(big)
    if has_alpha:
        a = Image.fromarray(alpha).resize(out.size, Image.LANCZOS)
        out = Image.merge('RGBA', (*out.split(), a))
    if max_side and max(out.size) > max_side:
        f = max_side / max(out.size)
        out = out.resize((round(out.width * f), round(out.height * f)), Image.LANCZOS)
    out.save(dst)
    return out.size


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    args = [a for a in sys.argv[1:] if a != '--cutout']
    if len(args) < 2:
        sys.exit(__doc__)
    Path(args[1]).parent.mkdir(parents=True, exist_ok=True)
    size = upscale_file(args[0], args[1], int(args[2]) if len(args) > 2 else None, cut='--cutout' in sys.argv)
    print('->', args[1], size)
