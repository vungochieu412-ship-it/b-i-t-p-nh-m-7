# Mô hình 3D dựng từ ảnh sản phẩm

Mỗi `shoe-<id>.glb` là mô hình của **đúng đôi giày đó**, dựng từ ảnh của chính mẫu và phối màu ấy. Không có mô hình chung đổi màu. `catalog-3d.js` ghi các mẫu này ở trạng thái `generated`, kèm `photoViews` (các mặt có ảnh thật) và `simulatedFaces` (các mặt còn mô phỏng). Web hiện nhãn theo đúng số ảnh, ví dụ "MÔ HÌNH 3D TỪ 5 ẢNH SẢN PHẨM • Đủ 5 mặt chính".

## Ba cách dựng (ghi ở trường `method` trong `manifest.json`)

| method | Công cụ | Hình khối | Texture |
|---|---|---|---|
| `multi-view` | `tools/build_shoe_3d_mv.py` | Đường bao ảnh ngang (cao) + ảnh trên/đế (rộng từng bên); lưỡi gà dựng riêng | Atlas tới 4096 px, nướng từ mọi ảnh thấy điểm đó, có z-buffer, nội suy bậc 3 |
| `ai-geometry+photo-bake` | `tools/ai_image_to_3d.py` → `tools/bake_photos_to_mesh.py` | Lưới AI (Hunyuan3D-2mv…) đã căn hướng theo đường bao ảnh, rồi **nắn đúng dài/rộng/cao theo ảnh** (`align.conform` trong manifest). Mẫu chưa có lưới riêng mượn lưới của mẫu dáng gần nhất (`geometryFrom`) | Ảnh thật nướng lên lưới (không dùng texture AI vẽ) |
| (cũ) một ảnh | `tools/build_shoe_3d.py` khi không có `views.json` | Khuôn chân chuẩn | Một ảnh ngang |

Bộ ảnh nằm ở `assets/references/<id>-<tên>/` (xem README ở đó, có kết quả rà soát từng ảnh).

## Dựng lại

```
.venv/Scripts/python tools/build_shoe_3d.py            # tất cả
.venv/Scripts/python tools/build_shoe_3d.py 9 14       # một số id
```

Hình học AI + ảnh thật cho một mẫu:

```
.venv/Scripts/python tools/ai_image_to_3d.py 9 --provider hunyuan-mv        # lưới AI -> assets/models/ai-raw/
.venv/Scripts/python tools/bake_photos_to_mesh.py 9 assets/models/ai-raw/shoe-9-hunyuan-mv.glb --write-catalog
```

Chạy hàng loạt (lấy lưới AI nếu chưa có, rồi nướng ảnh và ghi catalog):

```
.venv/Scripts/python tools/build_hybrid_all.py            # mọi mẫu có views.json
.venv/Scripts/python tools/build_hybrid_all.py 18 22 23
```

Mẫu chưa có lưới AI riêng (chỉ có 1 ảnh, hoặc hết hạn mức dịch vụ AI): chọn lưới mẫu dáng gần nhất rồi nướng bằng lưới đó

```
.venv/Scripts/python tools/pick_template.py 3,22              # in ra lưới khớp đường bao ảnh ngang nhất cho từng id
.venv/Scripts/python tools/bake_photos_to_mesh.py 22 assets/models/ai-raw/shoe-13-hunyuan-mv.glb --template-of 13 --write-catalog
```

Bước nắn (conform) đưa chiều dài về 30 cm, khớp đỉnh/đáy từng lát dọc thân giày với ảnh ngang và bề ngang với ảnh mặt trên/đế; không có ảnh mặt trên/đế thì bề ngang theo tỉ lệ chuẩn 0,362 × dài (trung vị 22 mẫu có ảnh). Lưới AI chưa nắn thường béo hơn ảnh 8–24% và cao hơn 4–9%. `--no-conform` để giữ nguyên.

Mẫu nào AI không trả lưới (lỗi mạng được thử lại 3 lần), lưới lệch đường bao ảnh (IoU < 0,88) hoặc độ phủ ảnh thật quá thấp thì giữ bản `multi-view`. Kết quả từng mẫu ghi ở `assets/models/ai-raw/batch-log.json`.

Hugging Face Space ẩn danh hiện vẫn cho chạy phần dựng hình của Hunyuan3D-2mv (khoảng 6 giây GPU mỗi lượt), nhưng hay timeout khi mạng chậm. Muốn ổn định hơn hoặc chạy TRELLIS.2 thì đăng nhập (`hf auth login`). Meshy và Tripo cần `MESHY_API_KEY` và `TRIPO_API_KEY`.

Mẫu chỉ có 1 ảnh vẫn dựng được hình khối AI (Hunyuan đoán phần không thấy, hoặc mượn lưới mẫu dáng gần nhất), nhưng mặt trên, mặt trong, gót vẫn là mô phỏng: màu ở đó chiếu thẳng từ ảnh mặt ngoài (mặt trong là ảnh ngoài lật gương).

## Giới hạn

- Mặt nào không có ảnh thì là mô phỏng: lấy ảnh mặt ngoài lật gương với trọng số rất thấp, chiếu thẳng ảnh ngang lên mặt trên/mũi/gót, hoặc dùng vân đế tổng hợp. Nhãn trên web nêu rõ những mặt đó.
- Ảnh nền trong suốt (Nike…) có bóng đổ bán trong suốt dưới mũi/gót; mặt nạ chỉ lấy điểm đặc (alpha ≥ 250, nới 1 px) để lưới không mọc "mảng" lấp khe dưới mũi giày.
- Ảnh mặt trong lấy từ chiếc kia của đôi (khi hãng không chụp mặt trong của cùng chiếc) sẽ có chữ bị ngược. `viewReport.medial.mirrored` ghi lại trường hợp này.
- Ảnh gốc của hãng chưa có giấy phép dùng lại thương mại, nên `commercialUseApproved: false`.
