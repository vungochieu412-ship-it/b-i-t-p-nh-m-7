# Bàn giao bộ xem 3D PREDA KICKS — cập nhật 26/10/2026 (rà soát kích thước & hiển thị)

**30/30 mẫu đã có mô hình 3D: màu, đường bao và kích thước lấy từ ảnh của chính mẫu và phối màu đó (10 mẫu mượn lưới khối của mẫu dáng gần nhất rồi nắn theo ảnh của mình). Không có mô hình chung đổi màu. Chưa mẫu nào được gắn `verified`, vì ảnh nguồn của hãng chưa có giấy phép dùng lại thương mại.**

## Tóm tắt

- **21 mẫu** có đủ 5 mặt ảnh chính hãng (ngoài, trong, trên, đế, gót). **1 mẫu** có 3 mặt (KAI 1). **8 mẫu** chỉ có 1 ảnh catalog: 3, 4, 7, 26, 27, 28, 29, 30.
- **Cả 30 mẫu** dùng hình khối AI rồi nướng ảnh thật lên: 20 mẫu có lưới AI riêng (Hunyuan3D-2mv dựng từ chính ảnh của mẫu), 10 mẫu chưa có lưới riêng nên mượn lưới của mẫu dáng gần nhất (ghi rõ trong catalog, trường `geometryFrom`). Màu luôn lấy từ ảnh thật, không dùng texture do AI vẽ.
- **Mọi mô hình đã nắn đúng kích thước theo ảnh:** dài 30 cm; bề ngang lệch ảnh mặt trên/đế tối đa 2,4% (trung vị 0,9%); đường bao ngang khớp ảnh với IoU trung vị 0,976.
- Web hiện nhãn đúng số ảnh đã dùng và chỉ rõ mặt nào là mô phỏng, ví dụ "MÔ HÌNH 3D TỪ 5 ẢNH SẢN PHẨM • Đủ 5 mặt chính".
- Rà soát từng ảnh phát hiện **6 mẫu lệch tên ↔ ảnh catalog**, cần chủ shop quyết định (xem mục riêng).

## Rà soát kích thước và hiển thị (26/10/2026, tối)

Đo lại cả 30 mô hình (kích thước, tỉ lệ, đường bao so với ảnh, màu so với ảnh) và chụp từng mẫu 7 góc. Lỗi tìm thấy và cách sửa:

| Lỗi | Nguyên nhân | Đã sửa |
|---|---|---|
| Giày béo, lùn, "phồng" (Kobe 8 béo hơn ảnh 19%, Book 1 23,5%, Trae Young 3 rộng 14 cm) | Lưới AI tự đoán bề ngang và chiều cao; trước đây chỉ căn chiều dài | Bước **nắn theo ảnh** (`conform` trong `tools/bake_photos_to_mesh.py`): dài 30 cm, từng lát dọc thân giày khớp đỉnh/đáy ảnh ngang và bề ngang ảnh mặt trên/đế. Mẫu 1 ảnh: bề ngang theo tỉ lệ chuẩn 0,362 × dài (trung vị của 22 mẫu có ảnh mặt trên/đế) |
| "Mảng" phẳng màu dưới mũi giày (Kobe 6) | Ảnh Nike có bóng đổ bán trong suốt dưới mũi; mặt nạ cũ (alpha > 160) lấy cả bóng, AI dựng luôn bóng thành khối | Mặt nạ chỉ lấy điểm đặc (alpha ≥ 250); bước nắn ép phần thừa về đúng đường bao |
| Mũi giày vuông như hộp, gót nhọn như nêm, đế là khối phẳng (3, 4, 7, 29, 30 và 2, 5, 22, 23, 24) | Các mẫu này dựng khối từ đường bao ảnh (chưa có lưới AI) | Mượn lưới AI của mẫu dáng gần nhất (`tools/pick_template.py` chọn theo đường bao), nắn theo ảnh của chính mẫu. #5 'Ice Cream' mượn lưới #6 — cùng mẫu Rigorer AR1 |
| Vệt loang lổ trắng/màu ở mặt trên, mũi, gót của mẫu thiếu ảnh | Mặt không ảnh nào thấy lấy màu điểm gần nhất trong 3D (hay rơi vào lòng giày); ảnh cutout cũ còn quầng nền trắng dày tới ~40 px | Chiếu thẳng ảnh ngang lên các mặt đó; `"erode": 0.012` trong `views.json` cho 4 ảnh có quầng trắng (3, 4, 7, 26) |
| Màu tươi bị nhạt (Ja 1 'Zombie' xanh chuối thành xanh bạc hà, ΔE 23 so với ảnh) | model-viewer mặc định tone-mapping ACES, làm nhạt màu bão hòa | `tone-mapping="neutral"` (Khronos PBR Neutral, dành cho ảnh sản phẩm). ΔE trung vị 30 mẫu còn 4,7 |
| Nhìn từ dưới sàn lên, mặt đế trông như một mảng loang | Camera xoay được xuống dưới mặt sàn | Xoay tự do dừng ở ngang mặt sàn; chỉ nút "Mặt đế" mới đưa camera xuống dưới |
| Zoom sát thì giày bị cắt, camera chui vào trong giày | Bán kính tối thiểu 35% của giá trị `auto` (~0,13 m), nhỏ hơn bán kính khối giày (~0,18 m) | Bán kính tối thiểu `auto` (model-viewer tính theo từng mẫu, ~0,36 m). Nút zoom vẫn phóng to bằng góc nhìn |

Ảnh chụp lỗi người dùng gửi (Kobe 6 có mảng đỏ dưới mũi; Way of Wade 10 có khối xám kẻ sọc; Wade 808 3 Ultra loang trắng) đều thuộc các lỗi trên. 30 GLB cũ đã được sao lưu trước khi dựng lại.

## Vì sao trước đây bị mờ và đã sửa gì

| Nguyên nhân | Đã sửa |
|---|---|
| Chỉ có một ảnh catalog nhỏ (585–1500 px), kéo phủ cả khối | Tìm bộ ảnh chính hãng nhiều góc 1500–3144 px. Ảnh dưới 1000 px được làm nét x4 bằng Real-ESRGAN |
| Texture chiếu từ một phía, mặt khuất bị kéo giãn | Atlas tới 4096 px, nướng từ mọi ảnh nhìn thấy điểm đó (có z-buffer, nội suy bậc 3) |
| Khối dựng theo khuôn chân chuẩn, không giống dáng giày | Hình khối AI dựng từ chính các ảnh, căn theo đường bao ảnh ngang (chỉ nhận khi IoU ≥ 0,88) |
| model-viewer tự hạ độ phân giải render tới 50% khi máy chậm | Đặt `minimumRenderScale = 1` trong `assets/js/preda-3d-showroom.js` |

## Thay đổi trên trang web

- `assets/models/generated/shoe-<id>.glb` và `assets/models/catalog-3d.js`: 30 mô hình dựng lại. Mỗi mục ghi các mặt có ảnh thật (`photoViews`), các mặt mô phỏng (`simulatedFaces`), nguồn ảnh, cách dựng, và `geometryFrom` nếu mượn lưới của mẫu khác.
- `assets/js/preda-3d-showroom.js`: render luôn ở 100% độ phân giải; nhãn theo đúng số ảnh thật; `tone-mapping="neutral"`; camera không xuống dưới mặt sàn (trừ nút "Mặt đế"); bán kính zoom tối thiểu `auto`. File GLB tải với `cache: 'no-cache'` (hỏi lại máy chủ bằng ETag: mô hình mới được dùng ngay, file không đổi thì không tải lại). Rớt mạng giữa chừng khi tải GLB thì tự thử lại một lần trước khi báo lỗi (đã gặp 1 lần "Failed to fetch" khi thử trên Vercel).
- `PREDA-KICKS-GUI-BAN-BE_3.html`: 3 thẻ CSS/JS của bộ xem 3D mang `?v=20261027` để trình duyệt khách không giữ bản cũ. Bản sao lặp 3 lần của cả trang (có sẵn từ trước) đã được bỏ: 1,22 MB → 668 KB. Chưa đổi nội dung catalog nào.
- `vercel.json` (trang gốc `/` hiển thị file này, `/index.html` chuyển về `/`) và `.vercelignore` (không đưa lên dữ liệu dựng 3D, công cụ, bản sao lưu, `.env*`).

## Tối ưu hiển thị trên điện thoại (26/10/2026, khuya)

Lỗi chính: menu ngang 5 mục (744 px) không bị ẩn trên điện thoại vì CSS cũ ẩn class `.nav-links` trong khi menu dùng `.nav-pill-capsule`. Trang bị kéo rộng tới 1114 px ở **mọi màn hình dưới 1280 px** (cả iPad), nên Zalo/Safari thu nhỏ cả trang, nội dung dồn sang trái.

Đã sửa (khối CSS "TỐI ƯU ĐIỆN THOẠI & MÁY TÍNH BẢNG" cuối thẻ `<style id="predaMasterStyles">`):

- Menu ngang chỉ hiện khi màn hình ≥ 1280 px; hẹp hơn dùng ngăn kéo ☰ có sẵn. `overflow-x: clip` làm lưới an toàn (không phá header sticky).
- Header 60 px, nút 44 px; dải thông báo 1 dòng; bỏ chữ trang trí và hình vạch sân đè lên nút ở hero; thẻ "Công nghệ đệm" không còn nằm dưới nút tim (cả desktop).
- Khối Spotlight không còn tràn 410 px (cột `minmax(0, 1fr)`); bộ lọc Kho Giày: ô chọn rộng hết hàng (ô "Cầu thủ" từng giãn theo tên dài nhất); nút chữ dài xuống dòng ở màn 320 px.
- Lưới sản phẩm **2 cột** trên điện thoại (Kho Giày dài 23.600 px → 11.500 px); 6 ô mẫu ở hero xếp đều 2 cột.
- Vùng an toàn iPhone: `viewport-fit=cover` + `env(safe-area-inset-*)` cho thanh nút dưới đáy, ngăn kéo menu, modal; ô nhập 16 px để iOS không tự phóng to khi gõ.
- Modal chi tiết thành tấm trượt từ đáy, rộng hết màn hình; khung 3D thấp hơn (280–340 px) để thấy giá và size sớm hơn; nút góc nhìn xếp lưới đều.
- Ẩn nút nổi "Thống Kê Web (GA4)" / "Heatmap" trên điện thoại (công cụ của chủ shop, đè lên nội dung); vẫn mở được ở chân trang.
- Ảnh: 6 ô mẫu dùng ảnh nhỏ `assets/shoes/thumbs/` (3–4 KB, trước 24 KB–1,1 MB — lý do vài ô hiện trống khi mạng chậm); ảnh tĩnh PNG/JPG nặng đổi sang `assets/shoes/web/*.webp`; ảnh dưới màn hình đầu tải lười. 8 thư viện JS chuyển từ `<head>` xuống cuối `<body>` (không chặn lần vẽ đầu; thứ tự chạy với mã trang giữ nguyên).

Kiểm tra (`scratch/3d-verification/`): `overflow_widths.cjs` — bề rộng trang bằng đúng màn hình ở 10 cỡ (320–1366 px) × 5 mục; `overflow_offenders.cjs`, `mobile_pages.cjs`, `mobile_modal.cjs` (chụp iPhone 13); `verify_all_30.cjs` 30/30; `smoke_page.cjs` đạt. Lighthouse mobile (`npx lighthouse`, 2 lần mỗi bản): dung lượng tải 5,1 MB → 1,77 MB; LCP 16–19 s → 9–10 s; điểm Hiệu năng vẫn quanh 40–45 vì JavaScript (mã nội tuyến 2,2 s, GSAP + ScrollTrigger 1,7 s) và tính toán bố cục (2,5 s) trên CPU giả lập chậm gấp 4. Giảm tiếp cần tái cấu trúc phần hiệu ứng cuộn.

Tham khảo: [Front-End-Checklist](https://github.com/thedaviddias/Front-End-Checklist) (viewport, không cuộn ngang, cỡ chữ, tải lười), [Lighthouse](https://github.com/GoogleChrome/lighthouse), ghi chú WebKit về `safe-area-inset` ([bug 190771](https://bugs.webkit.org/show_bug.cgi?id=190771)), WCAG 2.2 Target Size.

## Trạng thái từng mẫu

| id | Mẫu | Ảnh thật (mặt) | Nguồn ảnh | Hình khối | Dài × rộng × cao (cm) | Lệch rộng so với ảnh trên | Khớp đường bao ngang (IoU) | Lệch màu ΔE | MB |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Anta KAI 1 'Artist on Court' | 3: ngoài, trên, đế | anta.com | lưới AI riêng | 30 × 10.8 × 14.5 | +0.3% | 0.977 | 6.4 | 6.4 |
| 2 | Li-Ning Wade All City 12 'Announcement' | 5: ngoài, trong, trên, đế, gót | wayofwade.com | lưới AI của #6 | 30 × 11.1 × 14.7 | +0.7% | 0.963 | 3.6 | 4.6 |
| 3 | Li-Ning Wade 808 3 Ultra 'White Gold' | 1: ngoài | ảnh catalog, làm nét AI | lưới AI của #18 | 30 × 10.9 × 13.9 | không có ảnh (tỉ lệ chuẩn) | 0.907 | 3.6 | 4.5 |
| 4 | Li-Ning Way of Wade 10 'Test R1' | 1: ngoài | ảnh catalog, làm nét AI | lưới AI của #25 | 30 × 10.9 × 16.6 | không có ảnh (tỉ lệ chuẩn) | 0.964 | 4.5 | 4.5 |
| 5 | Rigorer AR1 'Ice Cream' (Austin Reaves) | 5: ngoài, trong, trên, đế, gót | rigorer.com, làm nét AI | lưới AI của #6 | 30 × 11.5 × 14.6 | +0.6% | 0.985 | 1.9 | 4.4 |
| 6 | Rigorer AR1 'Year of the Dragon' | 5: ngoài, trong, trên, đế, gót | rigorer.com, làm nét AI | lưới AI riêng | 30 × 11.6 × 14.6 | +0.8% | 0.972 | 4.4 | 5.7 |
| 7 | Anta KT 9 'Splash Party' (Klay Thompson) | 1: ngoài | ảnh catalog, làm nét AI | lưới AI của #25 | 30 × 10.9 × 16.3 | không có ảnh (tỉ lệ chuẩn) | 0.896 | 4.0 | 5.1 |
| 8 | Nike Kobe 5 Protro 'Bruce Lee' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.3 × 14.7 | +2.2% | 0.980 | 3.4 | 5.1 |
| 9 | Nike Kobe 6 Protro 'Reverse Grinch' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.1 × 16.0 | +0.6% | 0.970 | 5.9 | 5.7 |
| 10 | Nike Kobe 8 Protro 'Court Purple' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 10.7 × 12.5 | +0.5% | 0.972 | 7.1 | 4.9 |
| 11 | Nike Kobe 8 Protro 'Venice Beach' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 10.6 × 12.2 | +1.8% | 0.970 | 5.9 | 5.6 |
| 12 | Nike Kobe 4 Protro 'Mambacita' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.0 × 14.8 | +1.9% | 0.981 | 3.1 | 4.6 |
| 13 | Nike Kobe 4 Protro 'Girl Dad' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 10.9 × 14.1 | +1.0% | 0.985 | 2.7 | 4.8 |
| 14 | Nike Sabrina 2 'Court Vision' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.3 × 14.9 | +0.4% | 0.984 | 5.0 | 5.7 |
| 15 | Nike Sabrina 1 'Dedication' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.7 × 14.7 | +1.0% | 0.979 | 4.7 | 5.3 |
| 16 | Nike G.T. Cut 3 'Blueprint' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.0 × 15.3 | +0.6% | 0.964 | 3.3 | 4.4 |
| 17 | Nike Book 1 'Mirage' (Devin Booker) | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 10.5 × 12.9 | +0.9% | 0.974 | 5.4 | 4.3 |
| 18 | Nike Ja 2 'Nightmare' (Ja Morant) | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.3 × 14.0 | +1.2% | 0.982 | 4.1 | 5.4 |
| 19 | Nike Ja 1 'Zombie / Halloween' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.3 × 14.3 | +1.1% | 0.976 | 3.7 | 5.7 |
| 20 | Jordan Luka 2 'Lake Bled' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 10.8 × 18.5 | +1.6% | 0.973 | 5.1 | 5.5 |
| 21 | Jordan Tatum 2 'Sidewalk Chalk' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 11.0 × 15.4 | +1.7% | 0.987 | 6.1 | 5.6 |
| 22 | Jordan Tatum 1 'Barbershop' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI của #13 | 30 × 10.4 × 13.9 | +0.6% | 0.979 | 4.5 | 5.3 |
| 23 | Air Jordan XXXVIII Low PF | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI của #12 | 30 × 11.0 × 15.5 | +2.4% | 0.980 | 5.4 | 5.9 |
| 24 | Nike LeBron XXI 'Aragonite' | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI của #18 | 30 × 11.1 × 14.4 | +0.7% | 0.978 | 7.1 | 6.1 |
| 25 | Nike LeBron NXXT Gen AMPD | 5: ngoài, trong, trên, đế, gót | nike.com | lưới AI riêng | 30 × 10.8 × 14.4 | +0.7% | 0.983 | 11.0 | 5.5 |
| 26 | 361° Big3 5.0 Quick Pro | 1: ngoài | ảnh catalog, làm nét AI | lưới AI riêng | 30 × 10.9 × 14.6 | không có ảnh (tỉ lệ chuẩn) | 0.974 | 6.4 | 5.0 |
| 27 | Adidas Trae Young 3 'Arctic Fusion' | 1: ngoài | ảnh catalog, làm nét AI | lưới AI riêng | 30 × 10.9 × 15.7 | không có ảnh (tỉ lệ chuẩn) | 0.975 | 2.8 | 5.4 |
| 28 | Adidas Dame 8 Extply (Damian Lillard) | 1: ngoài | ảnh catalog, làm nét AI | lưới AI riêng | 30 × 10.9 × 15.6 | không có ảnh (tỉ lệ chuẩn) | 0.983 | 6.4 | 5.0 |
| 29 | Adidas Adizero Select 2.0 Low | 1: ngoài | ảnh catalog, làm nét AI | lưới AI của #14 | 30 × 10.9 × 15.5 | không có ảnh (tỉ lệ chuẩn) | 0.985 | 3.6 | 4.7 |
| 30 | Under Armour Curry Flow (Stephen Curry) | 1: ngoài | ảnh catalog, làm nét AI | lưới AI của #14 | 30 × 10.9 × 16.8 | không có ảnh (tỉ lệ chuẩn) | 0.959 | 8.5 | 6.6 |

Mẫu 3, 4, 6, 7, 20, 30: tên và ảnh catalog chưa khớp, xem mục "Cần chủ shop quyết định".

- "Lệch rộng": bề ngang lớn nhất của mô hình so với ảnh mặt trên/đế chính hãng (cùng chiều dài 30 cm). Trước khi nắn, lưới AI lệch tới +23,5%.
- "IoU": độ trùng đường bao ngang của mô hình với ảnh mặt ngoài (1 = trùng hoàn toàn). Phần lệch còn lại chủ yếu là mép mũi/gót sát sàn và gai cổ giày mảnh.
- "ΔE": chênh màu trung bình mặt ngoài giữa ảnh chụp mô hình (tone-mapping neutral) và ảnh gốc, thang CIELAB; dưới khoảng 5 thì mắt khó phân biệt. #25 màu tím gần màu nền dùng khi đo nên số đo kém tin cậy hơn.

## Cần chủ shop quyết định

1. **id 6 — Rigorer AR1 'Year of the Dragon'.** Ảnh catalog `assets/shoes/rigorer-ar1-dragon.png` là một đôi **Anta** xanh ngọc/hồng: lưỡi gà in chữ "Splash", đế mang logo tam giác Anta. Đó không phải AR1. Tên, mô tả "họa tiết vảy rồng", tag "Tết Giáp Thìn", hãng và cầu thủ đều chỉ AR1 'Year of the Dragon', nên mô hình 3D dựng từ 5 ảnh chính hãng rigorer.com (Z323360104-16, navy/đỏ/cam). **Nên thay ảnh catalog** bằng ảnh trong `assets/references/006-rigorer-ar1-year-of-dragon/raw/`. Trước khi thay, khách sẽ thấy ảnh và mô hình 3D khác nhau.
2. **id 20 — Luka 2 'Lake Bled'.** Ảnh catalog là phối **'Caves'** DX9034-008 (xám). Mô hình chính thức dựng theo ảnh đang hiển thị ('Caves'). Bản 'Lake Bled' thật (DX9034-400) đã dựng sẵn ở `assets/models/drafts/shoe-20-lake-bled.glb`. Cách chuyển: `assets/models/drafts/README.md`.
3. **id 3 — Wade 808 3 Ultra 'White Gold'.** Ảnh là đôi đen/xanh navy. Không tìm thấy phối 808 3 Ultra nào tên "White Gold".
4. **id 4 — Way of Wade 10 'Test R1'.** Theo GOAT, phối này là White/Black/Bull Red, còn ảnh là trắng/xám/xanh.
5. **id 7 — Anta KT9 'Splash Party'.** Không tìm thấy phối KT9 nào tên này (anta.com Mỹ chỉ có Panama Breeze, Coastal Dawn, Clay). "Splash Party" là phối **UA Curry Flow 10** 3026271-100. Ảnh catalog là KT9 cam/trắng/xanh, mô hình dựng theo ảnh.
6. **id 30 — UA Curry Flow.** Ảnh là Curry Flow 10 thân xanh royal kẻ ô vàng/đỏ, đế trắng lấm tấm. Chưa xác định được mã màu, nên chưa tìm được ảnh nhiều góc.

Đã xác nhận, không cần đổi:

- id 2: ảnh catalog chính là ảnh mặt ngoài của "Wade All City 12 Encore 'Announcement'" ABAU029-2 trên wayofwade.com.
- id 5: rigorer.com ghi AR1 'White/Pink' Z323360104-037. Đây cùng thiết kế với 'Ice Cream' (KICKS CREW bán mã -032; đã đối chiếu ảnh 'Ice Cream' của Sneaker Freaker) và trùng ảnh catalog.
- id 14 dùng ảnh bản EP 'Colour Vision' FZ1517-500, khớp tên file ảnh catalog. id 24 dùng ảnh bản thường HF5467-300, catalog bán bản EP HF5466-300 (cùng phối màu).

## Nguồn ảnh

| Nguồn | Mẫu |
|---|---|
| nike.com: trang SNKRS và product feed công khai (PNG nền trong suốt 3144 px) | 8–25 |
| wayofwade.com, cửa hàng chính hãng Li-Ning Way of Wade (1500 px) | 2 |
| rigorer.com, cửa hàng chính hãng Rigorer (750 px, đã làm nét x4 và tách nền) | 5, 6 |
| anta.com (2000 px) | 1 |
| Ảnh catalog hiện có (đã làm nét x4) | 3, 4, 7, 26–30 |

Dùng để đối chiếu: bài AR1 'Ice Cream' của Sneaker Freaker, ảnh Curry Flow 10 'Splash Party' trên CDN Scene7 của Under Armour, blog KT9 của anta.com. Trang chặn truy cập tự động (KICKS CREW, GOAT, StockX, Sneaker News, adidas.com, underarmour.com) được bỏ qua, không vượt chặn. Mọi ảnh, nguồn và SHA-1 ghi trong `assets/references/<id>-*/sources.json`. Kết quả rà soát từng ảnh: `assets/references/README.md`.

## Công cụ (thư mục `tools/`)

| File | Việc |
|---|---|
| `fetch-reference-images.cjs` | Tải bộ ảnh: `nike:MÃ-MÀU`, URL trang hoặc URL ảnh. `MIN_SIDE=700` để nhận ảnh 750 px |
| `contact_sheet.py`, `propose_views.py` | Bảng ảnh đánh số, đề xuất góc cho `views.json` |
| `upscale_esrgan.py` | Real-ESRGAN x4 trên CPU. `--cutout` tách nền bằng rembg trước khi phóng |
| `build_shoe_3d.py` | Dựng từ ảnh (gọi `build_shoe_3d_mv.py` khi có `views.json`), ghi `manifest.json` và `catalog-3d.js` |
| `ai_image_to_3d.py` | Lấy lưới AI: Hunyuan3D-2mv, Hunyuan3D-2.1, TRELLIS.2, TripoSG, SF3D (Hugging Face), Meshy, Tripo (cần khóa API) |
| `bake_photos_to_mesh.py` | Căn lưới AI theo đường bao ảnh, nắn đúng dài/rộng/cao theo ảnh, giảm lưới, trải UV, nướng ảnh thật. `--template-of <id>` khi dùng lưới của mẫu khác |
| `pick_template.py` | Mẫu chưa có lưới AI riêng: chọn lưới của mẫu dáng gần nhất theo đường bao ảnh ngang |
| `build_hybrid_all.py` | Chạy hàng loạt hai bước trên, thử lại khi lỗi mạng, ghi `assets/models/ai-raw/batch-log.json` |

Cách chạy chi tiết: `assets/models/generated/README.md` và `assets/references/README.md`.

## Kiểm thử đã chạy

Script nằm trong `scratch/3d-verification/`.

- `geom_audit.py`: kích thước, tỉ lệ, IoU đường bao, vành thừa dưới đế, số mảnh rời của cả 30 GLB (kết quả ở bảng trên). Không mẫu nào có vành thừa; 3 mẫu có 1 mảnh rời rất nhỏ (dưới 0,03% số mặt).
- `shots.cjs` + `sheet.py`: chụp 7 góc (ngoài, trong, mũi chéo, gót, trên, đế, thấp) từng mẫu, so trước/sau bằng mắt cạnh ảnh gốc.
- `color_check.py`: so màu mặt ngoài với ảnh gốc (ΔE). Đã dùng để chọn tone-mapping: Ja 1 'Zombie' ACES 23,1 → neutral 3,7.
- `modal_shots.cjs`: mở modal cả 30 mẫu trên trang thật ở 3 cỡ màn hình (1366×768, 1536×864, 390×844): 90/90 lần ở trạng thái `ready`, không mẫu nào bị cắt khung (lề nhỏ nhất 4,8%), giày chiếm 75–83% bề ngang khung, nên cỡ hiển thị đồng đều giữa các mẫu.
- `retry_test.cjs`: giả lập rớt mạng lần tải GLB đầu → tự tải lại và hiện mô hình; máy chủ trả 404 → báo "Không tìm thấy file mô hình" ngay, không thử lại.
- `camera_limits.cjs`: kéo camera xuống dưới sàn dừng ở 90°; zoom sát dừng ở 0,36 m; nút "Mặt đế" xuống được 180°; "Đặt lại" trả giới hạn.
- `verify_all_30.cjs`: 30/30 `ready`, nhãn đúng số ảnh, không lỗi JavaScript hay tài nguyên. `smoke_page.cjs`: 5 mục, 30 thẻ sản phẩm, form tính cọc, bảng thống kê đều chạy; lỗi duy nhất là `/favicon.ico` 404 (trang chưa khai báo icon), không liên quan bộ xem 3D.
- `manifest.json`, `catalog-3d.js` và 30 file GLB khớp nhau (đường dẫn, dung lượng, cách dựng, `commercialUseApproved: false`).

Chưa đo FPS, chưa chạy Lighthouse và chưa thử trên điện thoại thật.

## Giới hạn

- **Bản quyền ảnh:** ảnh của hãng chỉ dùng làm dữ liệu dựng mô hình. Mọi mục để `commercialUseApproved: false` cho tới khi có xác nhận quyền sử dụng.
- **Giấy phép hình khối AI:** lưới Hunyuan3D-2mv theo *Tencent Hunyuan 3D 2.0 Community License*. Giấy phép không áp dụng ở EU, Anh, Hàn Quốc và cấm dùng hoặc hiển thị kết quả ngoài vùng đó. Trên 1 triệu người dùng/tháng phải xin giấy phép riêng. Cả 30 mẫu hiện dùng lưới Hunyuan. Nếu shop phục vụ khách ở các vùng bị loại trừ, dùng bản `multi-view` (`tools/build_shoe_3d.py <id>`) thay cho bản AI (khối thô hơn).
- **Mẫu chỉ có 1 ảnh:** mặt trên, mặt trong và gót là mô phỏng. Màu ở đó chiếu từ ảnh mặt ngoài (mặt trong là ảnh ngoài lật gương nên chữ bị ngược). Nhãn trên web nêu rõ điều này.
- **Ảnh làm nét bằng AI** có thể "bịa" chi tiết rất nhỏ. Trường `enhanced` ghi lại mẫu nào đã làm nét.
- **Dung lượng:** 4,3–6,6 MB mỗi mẫu, tổng 157 MB (texture tới 4096 px). File chỉ tải khi mở modal.
- **10 mẫu mượn lưới của mẫu khác** (2, 3, 4, 5, 7, 22, 23, 24, 29, 30): dáng khối đã nắn theo ảnh của chính mẫu, nhưng chi tiết khối nhỏ (dây, lưỡi gà, gờ đế) là của mẫu cho mượn. Hạn mức GPU miễn phí của Hugging Face đã hết trong lượt này (khoảng 21 giờ sau mới hồi). Khi hạn mức hồi hoặc sau khi đăng nhập (`hf auth login`), chạy `.venv/Scripts/python tools/build_hybrid_all.py 2 3 4 5 7 22 23 24 29 30` để mỗi mẫu có lưới riêng.
- **Mẫu chỉ có 1 ảnh** không có ảnh mặt trên/đế, nên bề ngang theo tỉ lệ chuẩn chứ không đo được.

## Mở để xem

1. Chạy `npm run preview:3d` trong thư mục dự án. Máy chủ chỉ nghe trên 127.0.0.1:8094.
2. Mở `http://127.0.0.1:8094/PREDA-KICKS-GUI-BAN-BE_3.html` và bấm một sản phẩm.

Phải giữ thư mục `assets` cạnh HTML. Mở bằng `file:` thì không tải được GLB.

## Mã nguồn mở đã dùng

- [google/model-viewer](https://github.com/google/model-viewer) 3.5.0: bộ xem 3D trên web.
- [Tencent-Hunyuan/Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2): Hunyuan3D-2mv qua Space Hugging Face, chỉ lấy hình khối.
- [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (BSD-3), bản ONNX của Qualcomm AI Hub: làm nét ảnh.
- [danielgatis/rembg](https://github.com/danielgatis/rembg) với IS-Net: tách nền ảnh studio.
- [xatlas](https://github.com/jpcy/xatlas) (python: `xatlas`), [fast-simplification](https://github.com/pyvista/fast-simplification): trải UV, giảm lưới.
- [gradio_client](https://github.com/gradio-app/gradio): gọi Space Hugging Face.
- [microsoft/TRELLIS.2](https://github.com/microsoft/TRELLIS.2): đã thử ở lượt trước.

## Luồng Blender (đã bàn giao ở lượt trước, vẫn dùng được)

- Cảnh dựng thử: `blender/PREDA_WEB_PREVIEW.blend`. Bản xuất: `assets/models/drafts/blender-preview.glb`, chỉ tải khi bấm nút trong chế độ `?preview3d=1` và luôn ghi nhãn xem thử.
- Hướng dẫn: `blender/HUONG_DAN_BLENDER_WEB.md`. Nguồn và giấy phép của mesh thử (MaterialsVariantsShoe, Shopify, CC BY 4.0): `assets/models/drafts/README.md`.
