# Kịch bản trình bày bộ skills

## 1. Từ lịch nội dung đến kiểm tra lịch đăng

**Yêu cầu demo** — “Từ một dòng Facebook trong lịch Preda Kicks, chuẩn bị brief Reel và kiểm tra điều kiện gửi lịch.”

1. Mở `preda-hang-doi.html` trong thư mục dự án để xem bản chụp hàng đợi. Chọn Reel “Minh họa lau bụi đế và làm khô theo hướng dẫn”. Đây là kế hoạch tại thời điểm lưu bản chụp, dùng để minh họa khung giờ 20:30.
2. Minh họa skill lên lịch với tình huống bài chưa có video. Kết quả mong đợi là **Chờ tư liệu**. Trường hợp thử gửi mà mất phản hồi thì kết quả là **Cần đối chiếu**.
3. Minh chứng bằng bộ kiểm thử hiện có. Mở terminal trong `facebook-content-agent` và chạy `node --test agent.test.mjs`. Bộ kiểm thử bao gồm bản mẫu, kiểm tra thiếu tư liệu, lên lịch qua API giả lập và xử lý mất phản hồi. Trong buổi trình bày, ghi rõ môi trường kiểm thử.

**Đầu ra minh họa · BẢN MẪU**

- **Caption** — “Vừa về từ sân? Dành một phút kiểm tra đế giày. Xem cách tụi mình lau bụi và để giày khô trong video. Bạn thường chơi sân trong nhà hay sân ngoài trời?”
- **Kịch bản 35 giây** — 0–5 giây quay cận đế giày sau buổi chơi. 5–18 giây minh họa lau bụi bằng khăn. 18–28 giây minh họa để giày khô theo hướng dẫn của hãng. 28–35 giây hiện câu hỏi ở cuối caption.
- **Điểm cần duyệt** — Kiểm tra hướng dẫn bảo quản của hãng theo đúng mẫu giày trước khi dùng bản thật. Demo chưa nghiên cứu nguồn và chưa có video.

## 2. Đối chiếu KPI sau đăng

**Tình huống giả định** — Một Reel ghép đúng permalink, đã đăng 8 ngày. Dữ liệu minh họa gồm 1.200 lượt xem, 30 cảm xúc, 5 bình luận và 2 chia sẻ. Một bài khác mới đăng 3 ngày.

**Kết quả mong đợi** — Dòng Reel có 1.200 lượt xem và 37 tương tác lũy kế tại thời điểm đọc. Bài mới chỉ có link/trạng thái nếu ghép được. Kịch bản dừng ở bảng xem trước, với số liệu được gắn nhãn minh họa.

## 3. Lập báo cáo đơn hàng

**Yêu cầu demo** — “Lọc đơn của tháng 11/2026 và giải thích cách tính doanh thu và số đơn đang xử lý.”

Mở `Preda-Kicks-Dashboard.html` trong thư mục dự án. Dữ liệu mặc định có 120 đơn giả định. Có thể lọc kênh trực tiếp, hoặc sao chép bảng minh họa dưới đây vào một tệp CSV UTF-8 và nhập vào bản sao của dashboard.

```csv
ma_don,ngay_dat,kenh,mau_giay,size_eu,gia_tri_vnd,trang_thai
DEMO-001,2026-11-20,Website,Nike Sabrina 2,41,2100000,Đã giao
DEMO-002,2026-11-21,Facebook,adidas AE 1,42,2300000,Đã cọc
DEMO-003,2026-11-22,Facebook,Li-Ning All City 12,43,1900000,Đang vận chuyển
DEMO-004,2026-11-23,Website,Nike LeBron NXXT Gen,42,2500000,Đã hủy
```

**Kết quả mong đợi khi nhập bốn đơn và chọn tất cả kênh** — 4 đơn, 1 đã giao, 2 đang xử lý, 1 đã hủy. Doanh thu **2.100.000 ₫**, AOV **2.100.000 ₫**. Doanh thu chỉ ghi nhận đơn đã giao.
