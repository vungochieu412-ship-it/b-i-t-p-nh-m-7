"""Chạy hàng loạt "hình khối AI + ảnh thật" cho nhiều mẫu.

Với mỗi id: lấy lưới Hunyuan3D-2mv (tools/ai_image_to_3d.py, bỏ qua nếu đã có trong assets/models/ai-raw/),
rồi nướng ảnh thật (tools/bake_photos_to_mesh.py --write-catalog). Mẫu nào AI lỗi / hết hạn mức, hoặc lưới lệch
đường bao ảnh (IoU < ngưỡng) thì giữ nguyên mô hình dựng từ ảnh. Kết quả ghi ở assets/models/ai-raw/batch-log.json.

Chạy:  .venv/Scripts/python tools/build_hybrid_all.py            (mọi mẫu có views.json)
       .venv/Scripts/python tools/build_hybrid_all.py 8 10 11
"""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable
RAW = ROOT / 'assets' / 'models' / 'ai-raw'


def run(args, timeout):
    try:
        r = subprocess.run([PY, '-u', *args], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout)
        return r.returncode, (r.stdout + r.stderr)[-1500:]
    except subprocess.TimeoutExpired:
        return -1, 'timeout'


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    sys.path.insert(0, str(ROOT / 'tools'))
    from build_shoe_3d_mv import find_viewsets
    sets = find_viewsets()
    ids = [int(a) for a in sys.argv[1:]] or sorted(sets)
    log_path = RAW / 'batch-log.json'
    RAW.mkdir(parents=True, exist_ok=True)
    log = json.loads(log_path.read_text('utf-8')) if log_path.exists() else {}
    quota = None                                          # Space báo hết hạn mức ZeroGPU: không gọi AI cho các mẫu sau nữa
    for i in ids:
        mesh = RAW / f'shoe-{i}-hunyuan-mv.glb'
        entry = {'time': time.strftime('%Y-%m-%d %H:%M:%S')}
        if not mesh.exists():
            if quota:
                code, out = 1, quota
            else:
                for attempt in range(3):                  # Space công khai đôi khi timeout mạng: chờ rồi thử lại
                    code, out = run(['tools/ai_image_to_3d.py', str(i), '--provider', 'hunyuan-mv'], 900)
                    if mesh.exists() or not any(s in out for s in ('Timeout', 'timed out', 'ConnectError')):
                        break
                    time.sleep(60)
                if 'ZeroGPU quota' in out:
                    quota = 'hết hạn mức ZeroGPU — chạy lại sau khi hạn mức hồi, hoặc đăng nhập `hf auth login`'
            entry['ai'] = 'ok' if code == 0 and mesh.exists() else 'lỗi: ' + out.strip().splitlines()[-1][:300] if out.strip() else 'lỗi'
            if not mesh.exists():
                print(f'#{i}: AI không trả lưới -> giữ mô hình dựng từ ảnh ({entry["ai"]})', flush=True)
                log[str(i)] = entry
                log_path.write_text(json.dumps(log, ensure_ascii=False, indent=2), 'utf-8')
                continue
        else:
            entry['ai'] = 'đã có'
        code, out = run(['tools/bake_photos_to_mesh.py', str(i), str(mesh.relative_to(ROOT)), '--write-catalog'], 1800)
        iou = next((l for l in out.splitlines() if 'căn hướng' in l), '')
        entry['bake'] = {0: 'ok — đã ghi catalog', 2: 'IoU thấp — giữ mô hình dựng từ ảnh', 3: 'độ phủ ảnh thấp — giữ mô hình dựng từ ảnh'}.get(code, f'lỗi ({code}): ' + out.strip().splitlines()[-1][:300] if out.strip() else 'lỗi')
        entry['align'] = iou.split('căn hướng:')[-1].strip() if iou else None
        print(f'#{i}: {entry["bake"]} {entry["align"] or ""}', flush=True)
        log[str(i)] = entry
        log_path.write_text(json.dumps(log, ensure_ascii=False, indent=2), 'utf-8')


if __name__ == '__main__':
    main()
