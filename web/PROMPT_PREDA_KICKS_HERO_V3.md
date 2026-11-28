# PROMPT: NÂNG CẤP TRANG CHỦ PREDA KICKS (HERO V3 + TƯ VẤN LỐI CHƠI + ANIMATION)

> Dán nguyên văn vào Claude Code / Antigravity / Cursor, mở sẵn thư mục `D:\PREDA KICKS`.
> Làm theo thứ tự Phase 0 → 6. Xong mỗi Phase phải tự kiểm tra theo mục "Nghiệm thu" rồi mới sang Phase sau.

---

## 0. VAI TRÒ & BỐI CẢNH

Bạn là front-end engineer kiêm motion designer, đang nâng cấp website bán giày bóng rổ order **Preda Kicks** (tiếng Việt, đối tượng anh em baller Việt Nam).

**Hiện trạng file**
- `index.html` (~254 KB): bản MỚI, đang chạy tại `http://localhost:3456/` (server: `scratch/dev_server.js`). Đây là file cần sửa.
- `PREDA-KICKS-GUI-BAN-BE.html` (~481 KB, 12.227 dòng): bản CŨ, chỉ để THAM CHIẾU giọng văn và hiệu ứng. KHÔNG sửa, KHÔNG copy nguyên khối.
- `index.html.bak_hero`: bản sao lưu trước lần chỉnh hero gần nhất.
- `scratch/*.js`: các script đã dùng để sinh/patch `index.html` (ví dụ `build_hero_section.js`, `generate_preda_v2.js`). **Trước khi sửa, đọc xem script nào còn ghi đè `index.html`. Không chạy lại script nào có thể ghi đè công việc của bạn.**
- Stack: một file HTML, vanilla JS, không build step, font Be Vietnam Pro + Unbounded, Font Awesome 6.5.1. Dữ liệu nằm trong `SHOP_CONFIG`, `KICKS_CATALOG` (30 mẫu), `HERO_COLORWAYS` (6 mẫu: kai1, kobe6, wow12, ja2, ar1, sabrina2), `PLAYSTYLE_DATA`.

**Quy tắc làm việc**
1. Trước khi sửa: `copy index.html index.html.bak_v3`.
2. Giữ kiến trúc một file + CDN có ghim phiên bản. Không đưa framework (React/Vue/Tailwind) vào.
3. Không xoá dữ liệu sản phẩm, không đổi `id` sản phẩm, không đổi key của `HERO_COLORWAYS`.
4. Mọi chuỗi chèn vào DOM từ dữ liệu phải qua `escapeHtml()` như code hiện tại.
5. `localStorage` luôn bọc try/catch.
6. Tôn trọng `prefers-reduced-motion: reduce` cho TẤT CẢ animation mới.
7. Cuối mỗi Phase báo cáo ngắn: file/dòng đã đổi, cái gì chưa chắc.

---

## 1. NHỮNG GÌ ĐÃ KIỂM TRA TRÊN BẢN MỚI (đừng làm lại, hãy dùng làm đầu vào)

| # | Phát hiện | Bằng chứng |
|---|-----------|-----------|
| A | 3/6 đôi ở hero còn **nền đục**, hiện thành khung vuông thay vì giày nổi: `kai1` (id 1, nền xám ~233), `wow12` (id 2, nền trắng), `sabrina2` (id 14, nền ~245). Đã chụp màn hình thấy All City 12 nằm trong hộp trắng. Kobe 6, Ja 2, AR1 Ice Cream đã là PNG trong suốt nên đẹp. | Quét alpha 4 góc của 30 ảnh trong trình duyệt |
| B | Toàn catalog: **15/30 ảnh trong suốt**, **15/30 còn nền đục**. Id cần cắt nền: `1, 2, 6, 14, 15, 16, 21, 23, 24, 25, 26, 27, 28, 29, 30`. (id 6 Rigorer Dragon nền xanh đục; id 21 và 23 nền tím nhạt.) Một số ảnh là dọc 1728×2160 nên cần cắt sát viền giày. | Như trên |
| C | Hiệu ứng nghiêng/nổi **đã có** nhưng nhạt: `floatingHero` xoay -4° → -1.5°, bóng đất `shadowPulse`, parallax chuột `initHeroParallax`. Bản cũ nghiêng -6° → -3°, bóng đổ đậm hơn nên "ra chất" hơn. | `index.html` dòng ~722 (`floatingHero`) và hàm `initHeroParallax`; bản cũ dòng ~887 |
| D | Nút hero **"Tư Vấn Chọn Giày" là link chết**: trỏ `#game-quiz` nhưng section đó `display:none` do `showPlaystyleQuiz:false`. Mục menu cũng bị ẩn. | `getComputedStyle(#game-quiz).display === "none"` |
| E | **Lỗi flag**: `applyShopConfig()` tìm `#heroTrustBadges` và `#heroTechCard` nhưng HTML không có id này, nên 2 flag `showHeroTrustBadges` và `showHeroTechCard` không có tác dụng; badge "Bao check trọn đời / Freeship / Tặng vớ" vẫn hiện dù flag = false. | `index.html` dòng ~7398–7402 |
| F | Nút chính ghi cứng **"Khám Phá Kho Giày (50+ Mẫu)"** nhưng catalog chỉ có **30** mẫu. Bản cũ ghi "30+". | `KICKS_CATALOG.length === 30` |
| G | Quiz hiện gợi ý bằng danh sách id gõ tay (`PLAYSTYLE_DATA.shoeIds`) và trường `position` là chuỗi tự do khác nhau ở cả 30 mẫu, nên không thể lọc/chấm điểm trên đó. Lời "khuyên từ chủ shop" là câu trích dẫn do dev viết sẵn. | `PLAYSTYLE_DATA`, `KICKS_CATALOG[*].position` |
| H | Console sạch lỗi JS. Bản mới nhẹ hơn bản cũ ~47%, không còn Lottie/Plausible. | Đọc console, so dung lượng |

Chưa kiểm tra (hãy kiểm tra ở Phase 0): các section phía dưới trang, mobile thật, điểm Lighthouse.

---

## 2. NGUỒN GITHUB ĐƯỢC CHỌN (đã duyệt giấy phép)

| Dùng cho | Repo | Giấy phép | Ghi chú bắt buộc |
|----------|------|-----------|------------------|
| **Cắt nền ảnh giày (chạy offline 1 lần trên máy)** | `github.com/danielgatis/rembg` (~24,6k sao) | MIT | Cài `pip install "rembg[cpu,cli]"`. **Luôn chỉ định `-m isnet-general-use`**. Model mặc định của bản hiện tại là `bria-rmbg` và README ghi cần **thỏa thuận trả phí nếu dùng thương mại**, nên KHÔNG dùng mặc định. Batch: `rembg p -m isnet-general-use <thư_mục_vào> <thư_mục_ra>`. README khuyên thử `-dc` trước khi dùng alpha matting `-a`. |
| Animation timeline, SplitText, ScrollTrigger | `github.com/greensock/GSAP` (~29,4k sao) | Miễn phí kể cả thương mại, gồm cả plugin bonus (README ghi "100% FREE") | CDN jsDelivr: `https://cdn.jsdelivr.net/npm/gsap@3.15/dist/gsap.min.js` (+ `ScrollTrigger.min.js`, `SplitText.min.js`). **Ghim đúng số phiên bản vá (3.15.x) mới nhất lúc làm, không dùng `@latest`.** Đọc lại trang license GSAP trước khi chốt. |
| Cuộn mượt | `github.com/darkroomengineering/lenis` (~16,7k sao) | MIT | CDN unpkg theo README: `lenis@1.3.27/dist/lenis.min.js` + `lenis.css`. Tích hợp ScrollTrigger: gọi `ScrollTrigger.update` trong sự kiện `scroll` của Lenis, chạy `lenis.raf` từ `gsap.ticker`, và `gsap.ticker.lagSmoothing(0)`. |
| Nghiêng 3D khi rê chuột / gyroscope điện thoại cho thẻ sản phẩm | `github.com/micku7zu/vanilla-tilt.js` (~4k sao) | MIT | Không phụ thuộc jQuery, nhẹ. (Bản `hanford/vanilla-tilt.js` chỉ là fork, KHÔNG dùng.) Ghim phiên bản 1.x mới nhất. |

**Cấm dùng:** `@imgly/background-removal` (giấy phép **AGPL-3.0**, sẽ kéo theo nghĩa vụ mở mã nguồn site) và bất kỳ API cắt nền trả phí/upload ảnh lên dịch vụ ngoài.

Các CDN cho phép: jsDelivr, unpkg, cdnjs. Nên thêm `integrity` (SRI) + `crossorigin="anonymous"` cho script ghim cứng. Nếu CDN lỗi, trang vẫn phải dùng được (animation tắt, nội dung hiện đủ): bọc `if (window.gsap) {...}`.

---

## 3. PHASE 0 — CHUẨN BỊ (10 phút)

1. Sao lưu `index.html` → `index.html.bak_v3`.
2. Đọc `scratch/dev_server.js`, xác nhận `npm`/`node` chạy được và trang mở ở `localhost:3456`.
3. Xác nhận lại bảng "Phát hiện" ở mục 1 bằng đo thực tế. Nếu khác, ghi rõ trong báo cáo.
4. Đo baseline: Lighthouse mobile (Performance, LCP) và kích thước `assets/shoes`. Lưu vào `scratch/baseline.txt`.

**Nghiệm thu:** có file backup, baseline, báo cáo khác biệt (nếu có).

---

## 4. PHASE 1 — CẮT NỀN 15 ẢNH & NÂNG `img` LÊN `imgCut`

**Mục tiêu:** mọi đôi giày ở hero và thẻ sản phẩm là PNG/WebP trong suốt, cắt sát, cùng "khung nhìn" để đổi đôi không bị nhảy kích thước.

1. Tạo `scratch/cutout.py` (Python 3, Pillow, rembg):
   - Đầu vào: 15 file theo id ở mục 1B, đọc từ `assets/shoes/`. **Không ghi đè ảnh gốc.**
   - Chạy rembg với model `isnet-general-use`. Chạy thử trước trên 3 ảnh hero (id 1, 2, 14), xem kết quả, rồi mới chạy cả 15. Nếu viền còn răng cưa/quầng sáng thì thử `-dc`, sau cùng mới `-a`.
   - Sau khi cắt: `getbbox()` theo kênh alpha, cắt sát với đệm 4%, đưa về canvas **tỉ lệ 3:2**, giày canh giữa, chiều rộng tối đa 1200 px.
   - Xuất `assets/shoes/cutout/<tên-gốc>.webp` (chất lượng ~85, giữ alpha) **và** `.png` dự phòng cho trình duyệt cũ.
   - In bảng: tên file, kích thước trước/sau, % pixel trong suốt.
2. Kiểm tra bằng mắt: ghép từng ảnh lên nền kem (#faf8f5), nền đen và nền màu accent. Ảnh nào còn viền trắng/xám, mất dây giày, hoặc mất phần đế thì xử lý lại hoặc ghi vào "danh sách cần làm tay" (không tự bịa).
3. Thêm trường `imgCut` cho 15 mẫu trong `KICKS_CATALOG`. Tạo hàm `shoeSrc(shoe) => shoe.imgCut || shoe.img` và dùng ở: hero (`switchHeroColorway`, ảnh khởi tạo), thẻ `drop-card`, kết quả quiz, modal. Giữ `img` làm ảnh gốc cho modal/gallery.
4. Thẻ chỉ dùng ảnh trong suốt thì thêm `filter: drop-shadow(0 12px 18px rgba(0,0,0,.14))` thay cho nền xám cũ. Không dùng `mix-blend-mode: multiply` với ảnh đã cắt.

**Nghiệm thu:** đổi qua cả 6 đôi hero, không còn khung vuông nào; Lighthouse LCP không xấu hơn baseline; ảnh gốc còn nguyên.

---

## 5. PHASE 2 — HERO V3 (NGHIÊNG, CHUYỂN ĐỘNG, BẮT MẮT)

Giữ bố cục 2 cột, H1 "CHỌN ĐÚNG LỐI CHƠI, CHỌN ĐÚNG {TÊN GIÀY}." (đã tốt), chip hãng, 6 colorway, đường kẻ sân bóng rổ SVG. Chỉ nâng phần giày và chuyển động.

**5.1 Tư thế giày (kế thừa chất "nghiêng" của bản cũ)**
- Khung `#heroShoeCanvas` có `perspective: 1100px`. Giày nghiêng nền **-8°** (mũi hướng lên), bay nổi `translateY` 0 → -18px chu kỳ 4.8 s, góc dao động -8° ↔ -4°.
- Bóng đất `.hero-shoe-ground-shadow` co/giãn ngược pha với độ cao giày (giày lên → bóng nhỏ và nhạt; giày xuống → bóng to và đậm).
- `drop-shadow` 2 lớp: một lớp gần (0 10px 14px, .18) và một lớp xa (0 30px 40px, .16). Màu bóng hơi ngả sang `--accent-soft` của đôi đang chọn.
- Quầng sáng `.hero-shoe-radial` đổi màu theo accent (đã có), thêm nhịp "thở" scale 1 → 1.08.

**5.2 Parallax 4 lớp theo chuột (desktop) và gyroscope (mobile, hỏi quyền đúng chuẩn)**
| Lớp | Phần tử | Biên độ |
|-----|---------|---------|
| 1 | Chữ khổng lồ `#heroWatermarkBg` | ±12px, ngược hướng chuột |
| 2 | Quầng sáng + đường sân SVG | ±20px |
| 3 | Giày | ±34px + nghiêng `rotateY ±10°`, `rotateX ±6°` |
| 4 | Thẻ nổi (giá, đệm) | ±48px |
Dùng `gsap.quickTo` để mượt; ngắt hoàn toàn khi `prefers-reduced-motion` hoặc thiết bị cảm ứng không cấp quyền gyroscope.

**5.3 Đổi colorway bằng timeline (thay cho đổi opacity hiện tại)**
- Giày cũ: bay ra trái `x:-140, rotate:-24, opacity:0` (0.35 s, `power2.in`). Giày mới: vào từ phải `x:160, rotate:-22` về tư thế nghỉ (0.7 s, `back.out(1.4)`).
- Tiêu đề accent (KOBE 6. / KAI 1. ...) tách theo ký tự bằng SplitText, stagger 0.03 s, đi lên từ mask.
- Chữ watermark trượt ngang 40px khi đổi. Biến CSS `--accent-color`, `--accent-soft` chuyển màu 0.5 s.
- Chặn bấm liên tiếp: khoá nút đến khi timeline xong.

**5.4 Tự động xoay vòng**
- Tự chuyển đôi mỗi 6 s; **tạm dừng** khi chuột đang ở hero, khi tab ẩn (`visibilitychange`), khi người dùng vừa bấm tay (nghỉ 12 s), và khi reduced-motion (tắt hẳn).
- Chấm `.dot` đang chọn có vòng tiến độ chạy theo thời gian còn lại.

**5.5 Vào trang (chạy một lần, tổng ≤ 1.2 s, không chặn LCP)**
- Pill trạng thái → H1 từng dòng → mô tả → nhóm nút → badge: stagger 0.08 s, `y:24 → 0`.
- Đường SVG sân bóng rổ tự "vẽ" bằng `stroke-dashoffset` 1.4 s.
- Giày rơi nhẹ từ trên xuống `y:-60 → 0` kèm bóng đất bung ra. Ảnh hero giữ `fetchpriority="high"`, KHÔNG ẩn ảnh bằng `opacity:0` trong CSS (chỉ animate bằng JS sau khi ảnh đã decode), tránh làm LCP tệ đi.

**5.6 Nút & chi tiết**
- Nút chính (CTA) có hiệu ứng "nam châm" nhẹ theo chuột (±6px) và vệt sáng quét qua khi hover.
- Nút tim: animation `heartBeat` kế thừa từ bản cũ (dòng ~672 file cũ).
- Chữ chạy `marquee` (đã có CSS `marqueeScroll`) dùng cho dải "AUTHENTIC • BAO CHECK • ĐỒNG KIỂM • ..." dưới hero, bật bằng flag `showMarquee`.

**Nghiệm thu Phase 2:** 60 fps khi rê chuột trên máy trung bình (Performance panel: không có Long Task > 50 ms do animation); đổi đôi 20 lần liên tiếp không rò rỉ listener hay lệch vị trí; tắt hiệu ứng khi bật reduced-motion; mobile 390×844 không tràn ngang, giày không đè chữ.

---

## 6. PHASE 3 — SỬA LỖI ĐÃ PHÁT HIỆN (nhỏ nhưng làm mất uy tín)

1. Thêm `id="heroTrustBadges"` cho `.hero-trust-badges` và `id="heroTechCard"` cho `.hero-card-top` để flag hoạt động (hoặc đổi selector trong `applyShopConfig`). Kiểm tra từng flag bật/tắt.
2. Chữ nút "Khám Phá Kho Giày (**50+** Mẫu)" → sinh động từ `KICKS_CATALOG.length` (ví dụ `30+ Mẫu`). Rà toàn file tìm mọi con số "50+" / "30+" / "6 mẫu" gõ cứng.
3. Mọi link/anchor trong hero phải tới đúng đích đang hiển thị (không được trỏ vào section `display:none`).
4. Cuộn tới anchor có `scroll-margin-top` bằng chiều cao navbar.

---

## 7. PHASE 4 — TƯ VẤN LỐI CHƠI: **GIỮ**, NHƯNG LÀM LẠI CHO ĐÚNG

**Quyết định:** giữ. Lý do: H1 của cả trang là "CHỌN ĐÚNG LỐI CHƠI, CHỌN ĐÚNG ..." — đó là lời hứa thương hiệu; bỏ quiz thì lời hứa không có công cụ nào thực hiện, và nút CTA đang chết. Catalog đã có sẵn dữ liệu (`cut`, `cushion`, `traction`, `fit`, `surface`, `position`) để gợi ý thật.

**Làm lại:**
1. Bật `showPlaystyleQuiz: true`. Đặt section ngay sau "Hàng mới về" (không còn `display:none`), mục menu "Tư Vấn Lối Chơi" (desktop + mobile). Nút hero cuộn mượt tới đây và focus vào câu hỏi đầu.
2. Đổi từ "chọn 1 trong 4 thẻ rồi hiện danh sách gõ tay" sang **3 bước, mỗi bước 1 màn hình nhỏ, có thanh tiến độ**:
   - Bước 1 — Vị trí: Hậu vệ (PG/SG) / Cánh (SF) / Tiền đạo – Trung phong (PF/C) / Chơi tất cả.
   - Bước 2 — Lối chơi (giữ nguyên 4 tên của bản cũ): `LỐI CHƠI TỐC ĐỘ (SPEED)`, `BẬT NHẢY NÉM RỔ (JUMP)`, `TÌ ĐÈ DƯỚI RỔ (POWER)`, `TOÀN NĂNG CÀY SÂN (ALL-ROUND)`.
   - Bước 3 — Mặt sân: Sân bê tông ngoài trời / Sân gỗ trong nhà / Cả hai. (Tuỳ chọn Bước 4: chân bè hay thon, vì bản cũ nhấn mạnh "chân thon hay chân bè".)
3. **Chấm điểm bằng dữ liệu, không gõ tay id:** thêm vào mỗi sản phẩm các trường có cấu trúc `playstyles: []`, `courts: []`, `positions: []`, `wideFoot: true|false|null`. Suy ra từ `cut`, `cushion`, `traction`, `fit`, `surface`, `position` hiện có bằng bảng quy đổi rõ ràng; **mẫu nào không đủ cơ sở thì để `null` và đánh dấu `needsReview: true`, không tự bịa thông số.** Xuất danh sách `needsReview` để chủ shop duyệt.
4. Kết quả: **top 3** thẻ sản phẩm (dùng ảnh `imgCut`), mỗi thẻ có **1 dòng lý do sinh từ dữ liệu** (ví dụ "Đế bám tốt cho sân bê tông, cổ thấp linh hoạt cho đảo gót"). Có nút "Xem chi tiết & chọn size" (mở modal hiện có), nút "Làm lại", và nút Messenger "Nhắn shop tư vấn size riêng".
5. Bỏ ô trích dẫn "Lời khuyên từ chủ shop Preda Kicks: ..." do dev viết sẵn. Thay bằng nhãn trung tính "Gợi ý từ Preda Kicks". Chỉ dùng lời trích của chủ shop khi chủ shop cung cấp và đồng ý.
6. Lưu lựa chọn gần nhất vào `localStorage` (try/catch) để lần sau mở lại có sẵn. Không gửi dữ liệu đi đâu.
7. Truy cập được bằng bàn phím: `role="radiogroup"`, mũi tên chuyển lựa chọn, `aria-live="polite"` cho vùng kết quả.

**Nghiệm thu:** 4 lối chơi × 3 loại sân đều ra đủ 3 gợi ý không trùng bất thường và không rỗng; mọi gợi ý lấy từ dữ liệu; nút hero dẫn đúng vào quiz.

---

## 8. PHASE 5 — GIỌNG VĂN: TRỞ LẠI CHẤT BALLER CỦA BẢN CŨ

Bản mới đã bỏ nhiều câu có hồn của bản cũ. Khôi phục **giọng** (xưng "anh em baller", "cày sân", "lên rổ", "chốt size"), viết ngắn, dứt khoát, ít khoa trương.

**Ngân hàng từ ngữ lấy từ bản cũ (dùng lại, được chỉnh nhẹ cho khớp bản mới)**
- Thẻ dọc hero: `GIÀY CHÍNH HÃNG • ĐAM MÊ BÓNG RỔ • BAO CHECK TRỌN ĐỜI`
- Chữ khổng lồ nền: `TÌM LỐI CHƠI. CHỌN ĐÔI GIÀY CỦA BẠN.` (hiện chữ nền đang là tên đôi giày; có thể đổi luân phiên 2 kiểu)
- Mô tả hero mặc định: `Chuyên nhận order giày bóng rổ chính hãng từ Anta, Li-Ning, Nike, Jordan về tay anh em baller sau 10–14 ngày. Cam kết hàng chuẩn authentic, hỗ trợ kiểm tra trước khi nhận và đổi size linh hoạt.`
- Nút: `Khám Phá Kho Giày`, `Tư Vấn Chọn Giày`, `Tính Tiền Cọc`
- 4 cam kết: `100% Authentic Bao Check` • `Cọc Minh Bạch & An Toàn` • `Bay Air 10 – 14 Ngày` • `Đồng Kiểm & Tặng Vớ NBA`
- Nhãn section: `MẪU MỚI VỀ • SẴN SIZE THI ĐẤU` • `TOP GIÀY BÓNG RỔ HOT TUẦN NÀY` • `KHÁM PHÁ THEO NHU CẦU` / `BẠN CẦN TÌM GÌ HÔM NAY?` • `HÀNG MỚI CẬP BẾN` • `KHO GIÀY BÓNG RỔ CHÍNH HÃNG` • `CẨM NANG BALLER` • `TRỢ LÝ TÌM GIÀY THEO LỐI CHƠI` • `BÍ KÍP CHỌN SIZE` • `QUY TRÌNH ĐẶT GIÀY 4 BƯỚC ĐƠN GIẢN` • `GÓC ANH EM BALLER & HÀNG VỀ THỰC TẾ`
- 4 bước đặt hàng: `Gửi Ảnh Mẫu & Size` → `Báo Giá & Tư Vấn Size` (tư vấn theo "dáng chân thon hay chân bè") → `Hàng Về Sau 10–14 Ngày` → `Đồng Kiểm & Nhận Quà`
- Tag trạng thái hero: `🔥 MẪU HOT TUẦN NÀY • ANTA KAI 1`, `🔴 PHIÊN BẢN DI SẢN • KOBE 6 PROTRO` (đang dùng, giữ)

**Quy tắc viết**
- Mô tả từng đôi: 1–2 câu, nói **lợi ích trên sân** (bám, êm, nhẹ, bền sân bê tông) trước, công nghệ sau. Không dùng "tuyệt đỉnh", "siêu phẩm" lặp lại; không câu nào quá 28 từ.
- Mỗi đôi ở `HERO_COLORWAYS` có `status`, `desc`, `techName` đúng với sản phẩm; không gán công nghệ cho đôi không có.
- **Cam kết kinh doanh** (10–14 ngày, bao check trọn đời, tặng vớ, đổi size 7 ngày, tỉ lệ cọc, số Zalo ở phần "how-to-order" của file cũ): đưa vào `SHOP_CONFIG` (`orderDays`, `trust`, `deposit`, `shipping`, `contact.zalo`) và bật flag tương ứng, NHƯNG bản mới từng để `null` có chủ ý ("chỉ điền khi shop xác nhận"). Vì vậy: nạp giá trị từ bản cũ làm mặc định, ghi chú `// CHỦ SHOP XÁC NHẬN` bên cạnh mỗi giá trị, và liệt kê trong báo cáo để chủ shop duyệt trước khi public.
- Không dùng số liệu, đánh giá khách hàng, "đơn đang về LIVE" nếu không có dữ liệu thật (giữ `showCommunity`, `showLiveTicker` = false).

---

## 9. PHASE 6 — ANIMATION TOÀN TRANG (nhẹ, có chủ đích)

| Vị trí | Hiệu ứng | Công cụ |
|--------|----------|---------|
| Toàn trang | Cuộn mượt, neo anchor mượt | Lenis + ScrollTrigger |
| Tiêu đề section | Chữ trồi lên từ mask, 0.6 s | GSAP SplitText |
| Lưới sản phẩm | Hiện lần lượt (stagger 0.06 s) khi vào khung nhìn, chỉ chạy 1 lần | ScrollTrigger.batch |
| Thẻ sản phẩm | Nghiêng 3D khi rê (`max:8`, `scale:1.03`, `glare:false` vì ảnh đã cắt nền) + ảnh giày nhích lên 8px; trên cảm ứng tắt tilt | vanilla-tilt |
| Bộ lọc hãng/giá | Thẻ đổi chỗ mượt khi lọc (FLIP) | GSAP Flip hoặc CSS view transition |
| Quiz | Chuyển bước trượt ngang 0.35 s; 3 thẻ kết quả bật lên lần lượt | GSAP |
| Modal sản phẩm | Mở bằng scale 0.96 → 1 + mờ nền, đóng bằng Esc | CSS |
| Dải chữ chạy | `marqueeScroll` tốc độ chậm, tạm dừng khi hover | CSS |
| Navbar | Thu nhỏ + đổ bóng nhẹ sau khi cuộn 40px | CSS + ScrollTrigger |

Ngân sách: tổng JS thêm vào không quá ~120 KB (nén gzip còn thấp hơn nhiều); chỉ animate `transform` và `opacity`; `will-change` chỉ đặt khi đang chạy; mọi ScrollTrigger gọi `kill()` khi không cần.

---

## 10. KIỂM TRA CUỐI (BẮT BUỘC TRƯỚC KHI BÁO XONG)

Thực hiện trên `localhost:3456` ở 3 cỡ: 1440×900, 768×1024, 390×844.
- [ ] 6 đôi hero đều trong suốt, không khung vuông; đổi đôi mượt; tự xoay dừng đúng lúc.
- [ ] 15 ảnh đã cắt nền xem được trên nền kem/tối; ảnh gốc còn nguyên; có `imgCut` đúng id.
- [ ] Không còn link chết; mọi nút hero dẫn tới section đang hiển thị.
- [ ] Mỗi flag trong `SHOP_CONFIG.flags` bật/tắt đều đúng (đặc biệt `showHeroTrustBadges`, `showHeroTechCard`, `showPlaystyleQuiz`).
- [ ] Quiz: 4 lối chơi × 3 loại sân đều cho 3 gợi ý hợp lý.
- [ ] Console không lỗi; không cảnh báo mixed content; CDN lỗi vẫn dùng được trang.
- [ ] Bật `prefers-reduced-motion`: không còn chuyển động trang trí, nội dung hiện đủ.
- [ ] Điều hướng bằng bàn phím được toàn bộ hero, quiz, modal (focus nhìn thấy).
- [ ] Lighthouse mobile: Performance và LCP **không tệ hơn** baseline; CLS < 0.1.
- [ ] Không có ảnh/âm thanh/đoạn code lấy từ nguồn không rõ giấy phép.

## 11. BÀN GIAO

1. `index.html` đã sửa + `index.html.bak_v3`.
2. `assets/shoes/cutout/*` và `scratch/cutout.py`.
3. `scratch/REPORT_V3.md`: danh sách thay đổi theo Phase, bảng `needsReview`, bảng giá trị cam kết cần chủ shop xác nhận, danh sách ảnh phải cắt tay, điểm Lighthouse trước/sau, và những gì bạn **chưa kiểm tra được**.
4. Tóm tắt 10 dòng cho người không rành kỹ thuật.

**Không làm:** không bịa đánh giá khách hàng, số đơn, tồn kho, thông số kỹ thuật; không ghi đè ảnh gốc; không commit/push nếu tôi chưa yêu cầu; không xoá thư mục `scratch/ref_backend`, `scratch/ref_frontend`.
