"""Gửi bộ ảnh nhiều góc của một mẫu giày tới dịch vụ image-to-3D AI để lấy hình học sát thật hơn (dây, lưỡi gà...).

Nhà cung cấp (chọn bằng --provider):
  Hugging Face Spaces (miễn phí, cần đăng nhập để có hạn mức ZeroGPU: `hf auth login` hoặc biến HF_TOKEN):
    hunyuan-mv   tencent/Hunyuan3D-2mv   - nhận 4 góc (trước/sau/trái/phải) -> dùng ảnh ngoài, trong, gót, mũi
    hunyuan21    tencent/Hunyuan3D-2.1   - 1 ảnh hoặc nhiều góc
    trellis2     microsoft/TRELLIS.2     - 1 ảnh, có texture
    triposg      VAST-AI/TripoSG         - 1 ảnh, hình học
    sf3d         stabilityai/stable-fast-3d - 1 ảnh, nhanh
  API trả phí (cần khóa trong biến môi trường):
    meshy        Meshy multi-image-to-3d (MESHY_API_KEY) - tối đa 4 ảnh, texture tới 4K
    tripo        Tripo v3 multiview-to-model (TRIPO_API_KEY) - trước/trái/sau/phải

Kết quả: assets/models/ai-raw/shoe-<id>-<provider>.glb (+ .json ghi nguồn, tham số). Đây là BẢN NHÁP: hướng/tỉ lệ
tùy dịch vụ, chưa gắn vào catalog. Xem thử bằng ?preview3d=1 trên web, đối chiếu rồi mới thay file trong generated/.

Chạy:  .venv/Scripts/python tools/ai_image_to_3d.py <id> --provider hunyuan-mv [--texture]
"""
import argparse
import base64
import io
import json
import os
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_shoe_3d_mv as mv  # noqa: E402

ROOT = mv.ROOT
OUT = ROOT / 'assets' / 'models' / 'ai-raw'


def cutouts(shoe_id, work):
    """Ảnh RGBA nền trong suốt, một chiếc, vuông, theo góc: lateral, medial, back, front, top, sole."""
    folder = mv.find_viewsets()[shoe_id]
    cfg = json.loads((folder / 'views.json').read_text('utf-8'))['views']
    lat = mv.View(folder, 'lateral', cfg['lateral'])
    mv.side_setup(lat)
    foot = 1.0 if lat.toe_left else -1.0
    out = {}
    for kind, vcfg in cfg.items():
        v = lat if kind == 'lateral' else mv.View(folder, kind, vcfg)
        if hasattr(v, 'pair'):
            if kind in ('top', 'sole'):
                mv.plan_setup(v, foot)
            else:
                mv.end_setup(v, foot, 0.15, 0.0)
        y0, y1, x0, x1 = v.bbox
        rgba = np.dstack([v.rgb, v.mask.astype(np.uint8) * 255])[y0:y1 + 1, x0:x1 + 1]
        im = Image.fromarray(rgba, 'RGBA')
        side = int(max(im.size) * 1.1)
        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        sq.thumbnail((1024, 1024), Image.LANCZOS)
        path = Path(work) / f'{kind}.png'
        sq.save(path)
        out[kind] = path
    return out, foot


def save(shoe_id, provider, glb_bytes_or_path, meta):
    OUT.mkdir(parents=True, exist_ok=True)
    dst = OUT / f'shoe-{shoe_id}-{provider}.glb'
    if isinstance(glb_bytes_or_path, (str, Path)):
        data = Path(glb_bytes_or_path).read_bytes()
    else:
        data = glb_bytes_or_path
    dst.write_bytes(data)
    meta.update({'id': shoe_id, 'provider': provider, 'file': str(dst.relative_to(ROOT)).replace('\\', '/'),
                 'bytes': len(data), 'createdAt': time.strftime('%Y-%m-%d %H:%M:%S'),
                 'status': 'draft — chưa đối chiếu, chưa căn hướng/tỉ lệ'})
    dst.with_suffix('.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2), 'utf-8')
    print('->', dst, len(data), 'bytes')


# ---------------------------------------------------------------- Hugging Face Spaces
def hf_client(space):
    from gradio_client import Client
    token = os.environ.get('HF_TOKEN')
    if not token:
        try:
            from huggingface_hub import get_token
            token = get_token()
        except Exception:
            token = None
    if not token:
        print('! Chưa đăng nhập Hugging Face: Space ZeroGPU thường từ chối người dùng ẩn danh. Chạy `hf auth login`.')
    import httpx
    # httpx mặc định chờ 5 giây mỗi thao tác: mạng chậm là tải ảnh lên / đọc kết quả bị WriteTimeout, ReadTimeout
    kw = dict(verbose=False, httpx_kwargs={'timeout': httpx.Timeout(120.0, connect=30.0)})
    return Client(space, token=token, **kw) if token else Client(space, **kw)


def run_hunyuan(shoe_id, imgs, texture, space, multiview_caption=True):
    from gradio_client import handle_file
    c = hf_client(space)
    f = lambda k: handle_file(str(imgs[k])) if k in imgs else None
    # Quy ước 4 góc quanh vật: trước = mặt ngoài, sau = mặt trong, trái/phải = gót/mũi (camera ở bên trái/phải của vật).
    args = dict(image=None, mv_image_front=f('lateral'), mv_image_back=f('medial'),
                mv_image_left=f('back'), mv_image_right=f('front'), steps=30, guidance_scale=5.0, seed=1234,
                octree_resolution=256, check_box_rembg=False, num_chunks=8000, randomize_seed=False)
    if multiview_caption:
        args['caption'] = None
    api = '/generation_all' if texture else '/shape_generation'
    # predict() chờ vô hạn nếu luồng SSE đứt ngầm (hàng đợi Space trống mà vẫn treo): đặt giới hạn rồi hủy.
    job = c.submit(**args, api_name=api)
    try:
        res = job.result(timeout=360)
    except TimeoutError:
        job.cancel()
        # luồng của gradio_client vẫn chờ SSE sẽ chặn lúc thoát tiến trình: báo lỗi rồi thoát hẳn
        print('TimeoutError: Space không trả kết quả sau 6 phút (timed out)', file=sys.stderr, flush=True)
        os._exit(1)
    mesh = res[1] if texture else res[0]                  # GLB trả về trực tiếp (white_mesh.glb / textured_mesh.glb)
    path = mesh['value'] if isinstance(mesh, dict) else mesh
    stats = next((r for r in res if isinstance(r, dict) and 'number_of_faces' in r), {})
    save(shoe_id, 'hunyuan-mv' if '2mv' in space else 'hunyuan21', path,
         {'space': space, 'endpoint': api, 'views': {k: str(v.name) for k, v in imgs.items()},
          'faces': stats.get('number_of_faces'), 'model': stats.get('model')})


def run_trellis2(shoe_id, imgs):
    from gradio_client import handle_file
    c = hf_client('microsoft/TRELLIS.2')
    c.predict(api_name='/start_session')
    pre = c.predict(input=handle_file(str(imgs['lateral'])), api_name='/preprocess_image')
    c.predict(image=pre, seed=0, resolution='1024', ss_guidance_strength=7.5, ss_guidance_rescale=0.7, ss_sampling_steps=12,
              ss_rescale_t=5, shape_slat_guidance_strength=7.5, shape_slat_guidance_rescale=0.5, shape_slat_sampling_steps=12,
              shape_slat_rescale_t=3, tex_slat_guidance_strength=1, tex_slat_guidance_rescale=0, tex_slat_sampling_steps=12,
              tex_slat_rescale_t=3, api_name='/image_to_3d')
    glb = c.predict(decimation_target=200000, texture_size=2048, api_name='/extract_glb')
    path = glb[0] if isinstance(glb, (list, tuple)) else glb
    save(shoe_id, 'trellis2', path['value'] if isinstance(path, dict) else path, {'space': 'microsoft/TRELLIS.2'})


def run_triposg(shoe_id, imgs, texture):
    from gradio_client import handle_file
    c = hf_client('VAST-AI/TripoSG')
    c.predict(api_name='/start_session')
    seg = c.predict(image=handle_file(str(imgs['lateral'])), api_name='/run_segmentation')
    mesh = c.predict(image=seg, seed=0, num_inference_steps=50, guidance_scale=7.0, simplify=True, target_face_num=100000,
                     api_name='/image_to_3d')
    if texture:
        mesh = c.predict(image=seg, mesh_path=mesh, seed=0, api_name='/run_texture')
    save(shoe_id, 'triposg', mesh['value'] if isinstance(mesh, dict) else mesh, {'space': 'VAST-AI/TripoSG'})


def run_sf3d(shoe_id, imgs):
    from gradio_client import handle_file
    c = hf_client('stabilityai/stable-fast-3d')
    res = c.predict(input_image=handle_file(str(imgs['lateral'])), foreground_ratio=0.85, remesh_option='None',
                    vertex_count=-1, texture_size=2048, api_name='/run_button')
    path = res[1] if isinstance(res, (list, tuple)) else res
    save(shoe_id, 'sf3d', path['value'] if isinstance(path, dict) else path, {'space': 'stabilityai/stable-fast-3d'})


# ---------------------------------------------------------------- API trả phí
def http_json(method, url, key, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json', **(headers or {})})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def data_uri(path):
    return 'data:image/png;base64,' + base64.b64encode(Path(path).read_bytes()).decode()


def run_meshy(shoe_id, imgs):
    key = os.environ.get('MESHY_API_KEY') or sys.exit('Cần biến môi trường MESHY_API_KEY')
    order = [k for k in ('lateral', 'medial', 'back', 'top', 'front', 'sole') if k in imgs][:4]   # ảnh đầu = mặt trước
    body = {'image_urls': [data_uri(imgs[k]) for k in order], 'ai_model': 'latest', 'should_texture': True,
            'texture_resolution': '4k', 'enable_pbr': False, 'should_remesh': False, 'target_formats': ['glb']}
    task = http_json('POST', 'https://api.meshy.ai/openapi/v1/multi-image-to-3d', key, body)['result']
    while True:
        t = http_json('GET', f'https://api.meshy.ai/openapi/v1/multi-image-to-3d/{task}', key)
        print(f"  Meshy {t['status']} {t.get('progress', 0)}%")
        if t['status'] in ('SUCCEEDED', 'FAILED', 'CANCELED'):
            break
        time.sleep(10)
    if t['status'] != 'SUCCEEDED':
        sys.exit('Meshy thất bại: ' + json.dumps(t.get('task_error'), ensure_ascii=False))
    with urllib.request.urlopen(t['model_urls']['glb'], timeout=300) as r:
        save(shoe_id, 'meshy', r.read(), {'api': 'meshy multi-image-to-3d', 'task': task, 'views': order,
                                          'credits': t.get('consumed_credits')})


def run_tripo(shoe_id, imgs):
    key = os.environ.get('TRIPO_API_KEY') or sys.exit('Cần biến môi trường TRIPO_API_KEY')
    base = 'https://openapi.tripo3d.com/v3'

    def upload(path):
        boundary = '----preda' + str(int(time.time() * 1000))
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{Path(path).name}"\r\n'
                'Content-Type: image/png\r\n\r\n').encode() + Path(path).read_bytes() + f'\r\n--{boundary}--\r\n'.encode()
        req = urllib.request.Request(base + '/files', data=body, method='POST',
                                     headers={'Authorization': f'Bearer {key}', 'Content-Type': f'multipart/form-data; boundary={boundary}'})
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())['data']['file_token']

    # trước = mặt ngoài, trái/phải = gót/mũi, sau = mặt trong (cùng quy ước với Hunyuan3D-2mv)
    mapping = {'front': 'lateral', 'left': 'back', 'back': 'medial', 'right': 'front'}
    inputs = [{view: {'file_token': upload(imgs[k])}} for view, k in mapping.items() if k in imgs]
    task = http_json('POST', base + '/generation/multiview-to-model', key,
                     {'inputs': inputs, 'texture': True, 'pbr': False, 'texture_quality': 'detailed'})['data']['task_id']
    while True:
        t = http_json('GET', f'{base}/tasks/{task}', key)['data']
        print(f"  Tripo {t['status']} {t.get('progress', 0)}%")
        if t['status'] in ('success', 'failed', 'cancelled'):
            break
        time.sleep(10)
    if t['status'] != 'success':
        sys.exit('Tripo thất bại: ' + json.dumps(t, ensure_ascii=False)[:500])
    with urllib.request.urlopen(t['output']['model_url'], timeout=300) as r:
        save(shoe_id, 'tripo', r.read(), {'api': 'tripo v3 multiview-to-model', 'task': task,
                                          'views': {v: k for v, k in mapping.items() if k in imgs}})


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('id', type=int)
    ap.add_argument('--provider', required=True, choices=['hunyuan-mv', 'hunyuan21', 'trellis2', 'triposg', 'sf3d', 'meshy', 'tripo'])
    ap.add_argument('--texture', action='store_true', help='yêu cầu dịch vụ dựng cả texture (chậm hơn, tốn hạn mức hơn)')
    a = ap.parse_args()
    with tempfile.TemporaryDirectory() as work:
        imgs, _ = cutouts(a.id, work)
        print('ảnh gửi đi:', ', '.join(imgs))
        if a.provider == 'hunyuan-mv':
            run_hunyuan(a.id, imgs, a.texture, 'tencent/Hunyuan3D-2mv')
        elif a.provider == 'hunyuan21':
            run_hunyuan(a.id, imgs, a.texture, 'tencent/Hunyuan3D-2.1', multiview_caption=False)
        elif a.provider == 'trellis2':
            run_trellis2(a.id, imgs)
        elif a.provider == 'triposg':
            run_triposg(a.id, imgs, a.texture)
        elif a.provider == 'sf3d':
            run_sf3d(a.id, imgs)
        elif a.provider == 'meshy':
            run_meshy(a.id, imgs)
        else:
            run_tripo(a.id, imgs)


if __name__ == '__main__':
    main()
