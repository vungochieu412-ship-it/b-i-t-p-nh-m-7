# Bộ skills Preda Kicks

Bộ skills mô tả cách vận hành nội dung Facebook và theo dõi đơn hàng cho cửa hàng giày bóng rổ Preda Kicks. Mỗi thư mục chứa một `SKILL.md` với đầu vào, các bước xử lý và kết quả cần bàn giao.

| Skill | Hệ thống đang dùng | Kết quả đầu ra |
| --- | --- | --- |
| [Soạn nội dung từ lịch](skills/preda-content-draft/SKILL.md) | Preda Content Pilot, Google Sheets | Caption, hướng dẫn sản xuất, nguồn và điểm cần duyệt |
| [Duyệt và lên lịch Facebook](skills/preda-facebook-schedule/SKILL.md) | Preda Content Pilot, Meta Business Suite | Kết quả kiểm tra tư liệu, trạng thái lịch và mã bài nếu Meta xác nhận |
| [Đối chiếu KPI Facebook](skills/preda-facebook-kpi/SKILL.md) | Preda Kicks Automation Center V1, Google Sheets | Bảng xem trước các dòng ghép, số liệu và lỗi cần xử lý |
| [Theo dõi đơn hàng](skills/preda-order-report/SKILL.md) | Dashboard kinh doanh Preda Kicks | Bảng đơn đã kiểm tra và báo cáo theo kỳ |

## Sử dụng

Trong Codex, thêm thư mục dự án vào phiên làm việc và yêu cầu đọc `SKILL.md` tương ứng trước khi thực hiện. Tên từng thư mục trùng tên khai báo trong tệp để có thể cài riêng khi cần. Các chức năng có giao diện chạy trong ứng dụng hiện có, với thao tác được mô tả ở từng skill.

[Kịch bản trình bày](DEMO.md) có ví dụ, dữ liệu minh họa và cách tái hiện kết quả. Nếu báo cáo yêu cầu minh chứng bằng hệ thống thực tế, cần bổ sung xác nhận lịch từ Meta hoặc dữ liệu đơn thật đã được phép sử dụng.

## Nguồn triển khai

- **Preda Content Pilot** nằm trong `facebook-content-agent/`. Tài liệu vận hành ở `README.md`, kiểm thử ở `agent.test.mjs`.
- **Preda Kicks Automation Center V1** nằm trong `preda-agent/` ở thư mục mã nguồn gốc `PREDA KICKS`. Xem `preda-agent/README.md`.
- **Dashboard đơn hàng** là `preda-kicks-dashboard/dist/index.html`, có bản cùng nội dung mang tên `Preda-Kicks-Dashboard.html`.
- Quy trình tư vấn, xác nhận mẫu/size/giá trước khi cọc và thực hiện đơn lấy từ `CLAUDE.md` của dự án.
