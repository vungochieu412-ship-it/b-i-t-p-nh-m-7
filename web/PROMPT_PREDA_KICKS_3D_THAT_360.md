# Prompt nghiệp vụ — mô hình giày thật trong không gian XYZ, xoay 360°

Ngày đối chiếu nguồn: 25/10/2026. File làm việc: `D:\PREDA KICKS\PREDA-KICKS-GUI-BAN-BE_3.html`.

## 1. Vai trò và kết quả cần đạt

Bạn là kỹ sư WebGL/glTF kết hợp nghệ sĩ dựng sản phẩm 3D. Hoàn thiện chức năng xem giày của PREDA KICKS: khi khách bấm một sản phẩm, mở đúng mô hình của mẫu giày và phối màu đó, quan sát được mặt ngoài, mặt trong, mũi, gót, mặt trên và mặt đế. Khách kéo chuột hoặc vuốt để xoay liên tục 360°, lật giày theo XYZ, zoom, dừng/tự xoay và đặt lại góc nhìn.

Điều kiện quan trọng nhất là **đúng hình học và đúng sản phẩm**. Ảnh 2D quay bằng CSS, nhiều ảnh xếp lớp, hình hộp dán ảnh, hoặc mặt phẳng xuất thành GLB đều không đạt yêu cầu. Một mô hình sneaker chung đổi màu theo ảnh sản phẩm cũng không đạt.

Mục tiêu hoàn tất là catalog có mô hình được đối chiếu từng sản phẩm. Nếu còn thiếu tài nguyên, bàn giao rõ số lượng hoàn thành và thiếu; không thông báo “đã xong 3D thật” chỉ vì bộ xem đã chạy.

## 2. Bối cảnh đã xác minh

- Catalog hiện có 30 sản phẩm, định nghĩa trong `KICKS_CATALOG` của đúng file HTML nêu trên.
- Bản trước dùng `shoe-3d-volumetric-stack` gồm 12 lớp ảnh, giới hạn xoay ngang ±24°, dọc ±14°.
- Toàn bộ `assets/models/shoe-1.glb` đến `shoe-30.glb` đã kiểm tra: 24 đỉnh, 36 chỉ số, không vật liệu, không texture; tên generator `PredaKicks 3D Shoe Extruder v1.0`. Không sử dụng chúng làm mô hình sản phẩm.
- Đã thay engine bằng `assets/js/preda-3d-showroom.js`, CSS tại `assets/css/preda-3d-showroom.css` và bảng ánh xạ tại `assets/models/catalog-3d.js`.
- Bộ xem hiện dùng Google model-viewer 3.5.0 được lưu trong `assets/vendor/`, tải khi có GLB cần xem. Có kéo xoay camera, thanh XYZ, các góc soi đế/mặt trên/gót/mũi, zoom và xử lý lỗi.
- Các sản phẩm hiện có trạng thái `needs_model`. Không sửa trạng thái thành `verified` trước khi có GLB thực và đối chiếu các mặt.
- `?preview3d=1` mở công cụ nhập GLB từ máy để xem thử. File thử chỉ đọc trong trình duyệt, không tự gắn vào catalog. Kiểm tra hình học không chứng minh file đó đúng thương hiệu hoặc phối màu.
- Mô hình Shopify/Khronos trong `scratch/3d-verification/MaterialsVariantsShoe.glb` chỉ là tài nguyên kiểm thử bộ xem, không phải bất kỳ mẫu nào trong catalog.
- HTML gốc có nhiều khối HTML/CSS lặp. Chỉ thay phần liên quan nhiệm vụ và kiểm tra hồi quy; không chạy lại các script `scratch/build_*` hoặc `generate_*` cũ có thể ghi đè trang.

## 3. Nguồn GitHub và vai trò của từng nguồn

| Nguồn | Dùng cho việc gì | Điều cần phân biệt |
| --- | --- | --- |
| [google/model-viewer](https://github.com/google/model-viewer) | Bộ xem GLB/glTF, camera, ánh sáng, tải mô hình, trạng thái lỗi | Apache-2.0; thư viện không cung cấp sẵn mọi đôi giày của shop |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | Tham khảo WebGL, GLTFLoader, OrbitControls/TrackballControls nếu cần tương tác tự do hơn | Chỉ chuyển engine nếu yêu cầu vượt khả năng bộ xem hiện tại; tránh tải hai engine cùng lúc |
| [drcmda/floating-shoe](https://github.com/drcmda/floating-shoe) | Tham khảo cách trình bày một mesh giày, chia vật liệu và tương tác | Demo khác sản phẩm; không chép model vào catalog và gọi đó là KAI/Kobe/Sabrina |
| [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | Tối ưu mesh, texture, đóng gói và giảm dung lượng GLB | Đây là công cụ tối ưu tài nguyên đã có, không phải công cụ suy ra mặt đế từ ảnh |
| [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | Tạo bản dựng ban đầu từ ảnh khi chưa có mesh | README công bố code/model MIT, yêu cầu GPU NVIDIA ít nhất 24 GB cho chạy cục bộ; phụ thuộc có giấy phép riêng |
| [microsoft/TRELLIS](https://github.com/microsoft/TRELLIS) | Tham khảo quy trình image-to-3D và conditioning nhiều ảnh | README lưu ý nhiều ảnh không bảo đảm luôn tốt; vẫn phải kiểm tra sản phẩm |
| [Khronos glTF Sample Assets — MaterialsVariantsShoe](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe) | Kiểm thử bộ xem bằng mesh có khối và vật liệu thật | © 2021 Shopify, CC BY 4.0; chỉ dùng làm mẫu kỹ thuật có ghi công |

Đọc giấy phép của **code, trọng số mô hình, ảnh và tài nguyên 3D** riêng biệt. Giấy phép của thư viện không xác nhận quyền sử dụng mọi mesh/ảnh tìm được trên Internet. Ghi URL, tác giả, giấy phép, ngày kiểm tra và thay đổi đã thực hiện cho từng tài nguyên được đưa vào sản phẩm.

## 4. Xác định đúng đôi giày trước khi tìm hoặc dựng

Với mỗi `shoe.id`, lập hồ sơ gồm tên đầy đủ, hãng, đời giày, phối màu, mã SKU nếu có nguồn xác thực, ảnh hiện có và các ảnh tham chiếu ngoài web.

Mẫu ưu tiên để làm bản đầu tiên: `id: 1`, `Anta KAI 1 'Artist on Court'`.

- Nguồn hãng: https://anta.com/products/anta-kai-1-artist-on-court
- Hãng công bố mã `8124B1102S-7`, màu Purple/Pink/Grey.
- Ảnh local: `assets/shoes/anta-kai-1-artist-on-court.jpg` và bản cắt nền `assets/shoes/cutout/anta-kai-1-artist-on-court.png`.
- Đối chiếu rõ thân tím, các mảng hồng/xám, quai ngang, cổ, lưỡi gà, hình đế và các họa tiết nhận diện.

Một nguồn khác đã tìm thấy: [Kobe 6 Protro Reverse-Grinch của ScanMaster3D](https://www.cgtrader.com/3d-models/character/clothing/nike-kobe-6-protro-reverse-grinch). Trang niêm yết có GLB/glTF và ghi **Editorial License (no AI)** tại thời điểm kiểm tra. Đây là ứng viên cần làm rõ quyền dùng cho trang bán hàng, chưa phải tài nguyên đã được nhập hoặc chấp thuận.

Tìm bằng tổ hợp hãng + tên mẫu + phối màu + SKU + “GLB”, “glTF”, “3D scan”, “3D model”. Ưu tiên tài nguyên từ hãng/nhà sản xuất hoặc tác giả công bố quyền phù hợp. Không dùng số sao GitHub làm bằng chứng rằng một mesh đúng sản phẩm.

## 5. Nhánh A — đã có mô hình đúng mẫu

1. Mở file thực tế, kiểm tra cả sáu hướng. Không chỉ nhìn ảnh thumbnail của trang bán model.
2. So sánh tỉ lệ mũi–gót, độ cao cổ, độ dày đế, quai/dây, logo, họa tiết và vùng màu với ảnh của đúng SKU.
3. Kiểm tra mặt trong và mặt ngoài riêng. Không phản chiếu logo hoặc sao chép một mặt cho cả hai bên.
4. Xác nhận file có hình học giày, normals, UV, texture và vật liệu phù hợp; sửa lỗi bằng công cụ dựng 3D.
5. Lưu bản nguồn, bản tối ưu cho web, thông tin nguồn và bằng chứng đối chiếu.
6. Chỉ gắn vào `shoe.id` sau khi kiểm tra hình học, hình ảnh và quyền sử dụng.

## 6. Nhánh B — chưa có mô hình: dựng từ ảnh đúng sản phẩm

Thu thập ảnh rõ nét của cùng một SKU: mặt ngoài, mặt trong, trước, sau, trên, dưới và hai góc chéo. Tách ảnh gốc với ảnh đã chỉnh/cắt nền. Một ảnh gốc và bản cắt nền của chính ảnh đó không được tính là hai góc nhìn.

Nếu có bộ ảnh chụp liên tục đủ góc, dùng quang trắc hoặc quy trình dựng được kiểm soát. Nếu chỉ có ít ảnh thương mại, dùng image-to-3D tạo bản nháp rồi sửa trong Blender theo tham chiếu. Giữ lại dữ liệu đầu vào, phiên bản generator, seed, cấu hình và nguồn tham chiếu.

Các chi tiết cần có hình học thật: thân giày cong có bề rộng, phần mũi, gót, lòng cổ có độ sâu, lưỡi gà, dây/quai, thành đế và bề mặt đế. Các bề mặt sẽ khuất/hiện đúng theo camera; không biến mất thành một đường khi nhìn ngang cạnh ảnh.

Một ảnh đơn không chứng minh được chi tiết ở mặt bị che. Đánh dấu các phần suy đoán và tiếp tục đối chiếu/sửa. Không chứng nhận bản dựng AI là bản sao 1:1 hoặc mô hình đúng tất cả các mặt khi chưa có bằng chứng.

Prompt cho công đoạn dựng/sửa bằng công cụ có nhận prompt:

> Dựng một chiếc giày Anta KAI 1 “Artist on Court”, SKU 8124B1102S-7, theo bộ ảnh tham chiếu được cung cấp. Tái tạo hình học đầy đủ của upper, mũi, gót, lòng cổ, lưỡi gà, dây và quai ngang; có midsole, outsole và mặt đế thật. Giữ tỉ lệ, phân vùng màu tím/hồng/xám, vật liệu lưới/TPU và họa tiết theo tham chiếu. Dùng hình học có thể quan sát từ mọi phía trong không gian XYZ, UV và PBR textures nhất quán. Xuất GLB 2.0 có texture nhúng, đặt tâm xoay giữa giày, trục Y hướng lên. Không tạo billboard, plane dán ảnh, khối hộp giả giày, ảnh xếp lớp hoặc mô hình sneaker chung đổi màu. Không tự thêm logo/chi tiết không có bằng chứng. Đánh dấu riêng phần mặt trong/mặt đế chưa được ảnh tham chiếu xác nhận và giữ trạng thái bản nháp cho đến khi đối chiếu đủ.

TRELLIS.2 bản demo là image-to-3D: prompt trên là yêu cầu nghiệp vụ cho toàn pipeline/artist, không có nghĩa API hiện tại nhận tham số text prompt. Dùng ảnh đầu vào và tham số đúng schema công cụ.

Tại phiên làm việc 25/10/2026, demo đã xử lý ảnh KAI 1 nhưng bước `extract_glb` bị chặn bởi hạn mức ZeroGPU. **Chưa có GLB KAI 1 để bàn giao.** Script thử nghiệm nằm ở `scratch/generate_kai1_trellis.cjs`. Không dùng ảnh preview của generator để thay thế file mesh. Không né hạn mức bằng tài khoản khác; cần quyền truy cập/tài nguyên GPU phù hợp để chạy lại và xuất tài nguyên.

## 7. Chuẩn hóa tài nguyên web

- GLB 2.0, texture/buffer nhúng, không phụ thuộc đường dẫn trên máy tác giả.
- Chọn một quy ước cố định: glTF Y-up, tâm xoay giữa giày; chuẩn hóa hướng mũi/gót để preset hoạt động đúng với từng file.
- Mesh có volume, normals đúng, UV không kéo giãn bất thường; vật liệu PBR, màu baseColor và roughness hợp lý.
- Đặt ngân sách ban đầu khoảng 30–100 nghìn tam giác cho một giày, texture 1K–2K; điều chỉnh theo chất lượng thực tế. Đây là ngân sách đề xuất, không phải bằng chứng đạt hình dáng.
- Mục tiêu tải xuống khoảng 3–8 MB/mẫu cho mobile, đo thực tế. Runtime hiện chặn file trên 25 MB; không dùng giới hạn đó làm mục tiêu tối ưu.
- Nếu dùng Draco/Meshopt/KTX2, đóng gói decoder tương thích, ghi phiên bản và kiểm tra cả online/offline; không nén rồi bỏ quên decoder.
- Không tải 30 mô hình khi mở trang. Chỉ tải mô hình được chọn; hủy tải khi đóng hoặc chuyển sản phẩm; bỏ kết quả cũ đến muộn.

## 8. Gắn dữ liệu đúng sản phẩm

Bổ sung vào `assets/models/catalog-3d.js`, giữ nguyên ID của catalog:

```js
window.PREDA_3D_ASSETS['1'] = {
    catalogName: "Anta KAI 1 'Artist on Court'",
    status: 'verified',
    src: 'assets/models/verified/anta-kai-1-artist-on-court.glb',
    sourceUrl: 'URL tài nguyên thực tế hoặc hồ sơ nguồn của bản tự dựng',
    license: 'Giấy phép thực tế đã kiểm tra',
    commercialUseApproved: true
};
```

Đây là **mẫu cấu trúc**, không phải dữ liệu có thể copy để bật ngay: đường dẫn, URL, giấy phép và kết quả đối chiếu phải có thật. Nếu chưa đủ, giữ `needs_model` và các trường chưa biết là `null`/`false`.

Nếu cần trình diễn bản tái dựng chưa duyệt, dùng chế độ xem thử và nhãn rõ ràng. Không đưa một model chung làm fallback của mọi sản phẩm. Gallery 2D tiếp tục dùng ảnh đúng đôi đang chọn.

## 9. Hành vi tương tác và UX

1. Khi mở sản phẩm, ưu tiên model đúng SKU đã được kiểm tra; có trạng thái tải rõ, không hiển thị ảnh poster như thể model đã tải xong.
2. Kéo ngang quay camera đủ vòng, kéo dọc xem cả phía trên và phía dưới. Cấu hình `min-camera-orbit`/`max-camera-orbit` không khóa mặt đế.
3. Thanh X/Y/Z từ -180° đến +180° phải thay đổi hình học/model orientation thực. Với model-viewer 3.5.0, thuộc tính `orientation` nhận thứ tự roll/pitch/yaw, tương ứng giá trị Z/X/Y; không truyền X/Y/Z theo thứ tự chuỗi một cách máy móc.
4. Các nút góc mũi/gót/đế/trên phải được hiệu chỉnh bằng quan sát file đã chuẩn hóa. Nút “Soi mặt đế” phải thấy đáy giày, không chỉ nghiêng ảnh mặt ngoài.
5. Có nút zoom và reset để người không kéo/scroll vẫn thao tác được; slider dùng bàn phím được và có nhãn.
6. Tự xoay là lựa chọn của khách; dừng khi người dùng tương tác, chuyển ảnh, đóng modal hoặc tab ẩn. Tôn trọng reduced motion.
7. Trên điện thoại, modal một cột, nội dung không bị ép vào nửa màn hình; nút cao ít nhất 44px, chữ không cắt.
8. Mô hình lỗi/mất file/WebGL không khả dụng: hiện thông báo, nút thử lại nếu phù hợp, và ảnh đúng sản phẩm. Không khởi động lại hiệu ứng ảnh giả 3D.
9. Chỉ ghi sự kiện model loaded sau khi GLB thực tải thành công. Tách thao tác preview khỏi số liệu xem model sản phẩm đã được đối chiếu.
10. Nếu thêm hotspot, vị trí phải gắn với tọa độ trên mesh thật và được kiểm tra với từng model; không đặt pin bằng tọa độ phần trăm trên ảnh.

## 10. Nghiệm thu

- Chụp/render sáu mặt cho mỗi model, đặt cạnh ảnh tham chiếu và ghi kết quả khớp/chưa khớp; xác minh riêng mặt trong và mặt đế.
- Xoay ngang ít nhất hai vòng, lật nhìn đáy và xoay roll Z. Phải thấy thay đổi hình khối và che khuất đúng, không thấy tấm ảnh mỏng.
- Đổi qua lại sản phẩm nhanh khi model đang tải; không được lóe model đôi trước.
- Thử GLB lỗi, mất file, placeholder cũ, mạng chậm, đóng modal trong khi tải và mở lại.
- Kiểm tra ở 1440px, 768px, 390px; kéo chuột, touch/pinch, bàn phím, zoom, reset, reduced motion và đổi tab.
- Đo thời gian tải, dung lượng, FPS trên thiết bị mục tiêu và lỗi console; báo số đo thực, không tự ghi “60 FPS” hoặc “dưới 2 giây”.
- Kiểm tra chọn size, giá, CTA đặt hàng và gallery còn hoạt động.
- Không xem việc GLB tải thành công, có nhiều đỉnh hoặc vượt qua validator là bằng chứng sản phẩm chính xác. Đó chỉ là kiểm tra kỹ thuật.

## 11. Bàn giao

HTML đã sửa cùng thư mục assets, source dựng 3D, GLB tối ưu, hồ sơ nguồn, bảng ánh xạ ID/SKU, bảng đối chiếu sáu mặt, ảnh/video thao tác và kết quả kiểm thử. Nêu rõ bao nhiêu/30 sản phẩm có model thật đã duyệt, bao nhiêu là bản nháp, bao nhiêu chưa có.

Chạy trang local bằng `npm run preview:3d`, mở `http://127.0.0.1:8094/?preview3d=1`. Chạy kiểm thử hiện có bằng `node scratch/verify_true_3d.cjs`.

### Quy trình Blender → web

- Blender là công cụ chỉnh sửa/source; trang web dùng GLB, không tải `.blend` và không truy cập cổng điều khiển Blender.
- Xuất glTF Binary `.glb`, chỉ **Selected Objects + Active Scene**, texture nhúng. Để xem nháp, xuất vào `assets/models/drafts/blender-preview.glb`, sau đó bấm **Tải bản xuất từ Blender** trong phần xem thử. Nút phải đọc bản xuất mới, báo lỗi nếu chưa có file, giữ nhãn chưa đối chiếu và không sửa catalog.
- Chỉnh trong Blender không tự cập nhật web; cần xuất lại và bấm tải. Không quảng cáo đây là live sync nếu chưa triển khai và kiểm thử cơ chế đó.
- File Blender/GLB mẫu đã bàn giao chỉ chứng minh luồng hoạt động, không chứng minh đúng SKU. Giữ trạng thái `needs_model` cho đến khi có model phù hợp và xác minh nguồn, quyền dùng, đủ các góc ảnh.
- Hướng dẫn thao tác nằm ở `blender/HUONG_DAN_BLENDER_WEB.md`; hồ sơ bản thử ở `assets/models/drafts/README.md`.

Không tự deploy, không commit/push, không sửa giá/tồn kho/chính sách và không ghi đè các bản HTML khác khi chưa có yêu cầu tương ứng.
