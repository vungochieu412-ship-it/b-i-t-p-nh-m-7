"""Mẫu chưa có lưới AI riêng (chỉ có 1 ảnh, hoặc hết hạn mức dịch vụ AI): chọn lưới AI của mẫu khác có dáng gần nhất.

Mỗi lưới trong assets/models/ai-raw/shoe-<id>-hunyuan-mv.glb được căn theo ảnh ngang của mẫu đích (cùng bước align()
của bake_photos_to_mesh.py); điểm = IoU đường bao ngang trước khi nắn. Lưới điểm cao nhất có cổ giày, mũi, gót ở vị trí
gần ảnh nhất, nên sau bước conform() các chi tiết khối (lỗ cổ giày, lưỡi gà) rơi đúng chỗ trên ảnh.

Chạy:  .venv/Scripts/python tools/pick_template.py 3,4,7,29,30
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_shoe_3d_mv as mv  # noqa: E402
from bake_photos_to_mesh import align, clean_mesh, read_glb  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'assets' / 'models' / 'ai-raw'


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    targets = [int(x) for x in sys.argv[1].split(',')]
    sets = mv.find_viewsets()
    # chỉ dùng lưới AI dựng từ nhiều ảnh (lưới từ 1 ảnh tự nó đã là phỏng đoán)
    cands = {}
    for p in sorted(RAW.glob('shoe-*-hunyuan-mv.glb')):
        cid = int(p.name.split('-')[1])
        meta = p.with_suffix('.json')
        if meta.exists() and len(json.loads(meta.read_text('utf-8')).get('views', {})) < 3:
            continue
        cands[cid] = clean_mesh(*read_glb(p))
    out = {}
    for t in targets:
        cfg = json.loads((sets[t] / 'views.json').read_text('utf-8'))
        lat = mv.View(sets[t], 'lateral', cfg['views']['lateral'])
        mv.side_setup(lat)
        foot = 1.0 if lat.toe_left else -1.0
        scores = []
        for cid, (V, F) in cands.items():
            if cid == t:
                continue
            _, info = align(V, lat, None, foot)
            scores.append((info['silhouetteIoU'], cid))
        scores.sort(reverse=True)
        out[t] = scores[:4]
        print(t, 'top:', ', '.join(f'#{c} {s:.3f}' for s, c in scores[:4]), flush=True)
    print(json.dumps({t: s[0][1] for t, s in out.items()}))


if __name__ == '__main__':
    main()
