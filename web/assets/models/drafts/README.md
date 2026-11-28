# Blender web preview — NOT approved catalog models

`blender-preview.glb` is the fixed preview export slot. The web loads it only when the user explicitly clicks “Tải bản xuất từ Blender” in `?preview3d=1` mode. It is never registered in `catalog-3d.js` automatically.

The initial included model is **Materials Variants Shoe**, © 2021 Shopify, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Original source and attribution](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe).

Changes: imported the original GLB into Blender 5.2.3 and exported its selected shoe mesh and materials into a single embedded GLB. This is a technical round-trip test, not an ANTA KAI, Kobe, Sabrina, or other PREDA catalog product. No endorsement is implied.

If you replace this file with your own shoe model, update its source/license record. Keep it a preview until SKU, colorway, all six sides, and usage rights are reviewed. Preserve the correct 2D product photographs throughout.

## shoe-20-lake-bled.glb — phương án cho id 20 (chưa gắn vào catalog)

Catalog ghi id 20 là "Jordan Luka 2 'Lake Bled'", nhưng ảnh catalog đang hiển thị phối **'Caves'** (DX9034-008), nên mô hình chính thức `generated/shoe-20.glb` dựng theo 'Caves'. File này là bản 'Lake Bled' thật (DX9034-400, xanh hồ), dựng bằng `tools/build_shoe_3d_mv.py` từ 5 ảnh chính hãng (ngoài 01, trong 05, đế 03, trên 07, gót 11) trong `assets/references/020-luka2-lake-bled-BLUE-khac-anh-catalog/`. Cấu hình góc nằm ở `views.lake-bled.json` trong thư mục đó; file không tên `views.json` để không trùng id 20 với bộ 'Caves'.

Nếu chủ shop bán đúng 'Lake Bled' (và thay ảnh catalog cho khớp):

1. Đổi `assets/references/020-luka2-caves-grey/views.json` thành `views.caves.json`.
2. Đổi `views.lake-bled.json` trong thư mục Lake Bled thành `views.json`.
3. Chạy `.venv/Scripts/python tools/bake_photos_to_mesh.py 20 assets/models/ai-raw/shoe-20-hunyuan-mv.glb --write-catalog`. Lưới AI của id 20 dùng lại được vì cùng dáng Luka 2; bước nắn kích thước và nướng màu sẽ theo 5 ảnh 'Lake Bled'. (File nháp ở đây dựng bằng cách cũ — đường bao ảnh — nên khối thô hơn bản chạy theo lệnh này.)

Ảnh nguồn chưa có giấy phép dùng lại thương mại.
