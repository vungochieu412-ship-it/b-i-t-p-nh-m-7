# Preda Kicks — Agent và báo cáo vận hành

Phần này của dự án Preda Kicks phụ trách ba việc chính: chuẩn bị nội dung Facebook, cập nhật kết quả bài đăng vào Google Sheets và theo dõi đơn hàng qua dashboard. Bộ skills đi kèm mô tả cách thực hiện và kiểm tra từng quy trình.

## ✨ Tính năng chính

- **Agent tự điền Google Sheets** đối chiếu bài Facebook và Reel với lịch nội dung rồi cập nhật trạng thái, liên kết, lượt xem và tương tác ở các cột L–O. Agent lấy số liệu cho bài đã đăng đủ 7 ngày và có bước xem trước kết quả. [Mã nguồn Automation Center](https://github.com/vungochieu412-ship-it/b-i-t-p-nh-m-7/tree/main/agent/preda-automation-center)
- **Agent nội dung Facebook** đọc lịch, soạn caption và kịch bản, đưa bản nháp vào hàng đợi để duyệt và hỗ trợ lên lịch đăng sau khi kết nối Facebook. [Mã nguồn Content Pilot](https://github.com/vungochieu412-ship-it/b-i-t-p-nh-m-7/tree/main/agent/preda-content-pilot)
- **Dashboard đơn hàng** hiển thị 120 đơn giả định, lọc theo ngày và kênh, tính doanh thu từ đơn đã giao và hỗ trợ nhập, xuất CSV. [Tệp dashboard](Preda-Kicks-Dashboard.html)
- **Bộ 4 skills** hướng dẫn soạn nội dung, lên lịch Facebook, đối chiếu KPI và báo cáo đơn hàng. [Bộ skills](Preda-Kicks-Skills/README.md) · [Kịch bản demo](Preda-Kicks-Skills/DEMO.md)

## 🛠️ Công nghệ sử dụng

- **Automation Center** dùng Python 3.11+, Meta Graph API, Google Sheets API và Windows Task Scheduler.
- **Content Pilot** dùng Node.js 24+, SQLite, OpenAI Responses API và Meta Graph API.
- **Dashboard** dùng HTML, CSS và JavaScript. Dữ liệu CSV được lưu trong trình duyệt đang sử dụng.

## 🚀 Hướng dẫn chạy và demo

1. **Agent tự điền Google Sheets.** Clone kho nhóm ở nhánh `main`, vào `agent/preda-automation-center` và chạy `start.bat` trên Windows. Cấu hình thông tin kết nối trên máy, mở `http://127.0.0.1:8791` và kiểm tra bản xem trước trước khi bật ghi tự động. [Hướng dẫn Automation Center](https://github.com/vungochieu412-ship-it/b-i-t-p-nh-m-7/blob/main/agent/preda-automation-center/README.md)
2. **Agent nội dung Facebook.** Từ bản clone nhánh `main`, vào `agent/preda-content-pilot`, chạy `start.cmd` và mở `http://127.0.0.1:8787`. Có thể bắt đầu ở chế độ chạy thử bằng lịch minh họa hoặc nhập CSV với giờ đăng trong tương lai. [Hướng dẫn Content Pilot](https://github.com/vungochieu412-ship-it/b-i-t-p-nh-m-7/blob/main/agent/preda-content-pilot/README.md)
3. **Dashboard và bộ skills.** Tải tệp `Preda-Kicks-Dashboard.html` từ nhánh này rồi mở bằng trình duyệt. Dùng số liệu mẫu để trình bày cách lọc và tính doanh thu theo kịch bản. [Kịch bản demo](Preda-Kicks-Skills/DEMO.md)

## ✅ Kết quả kiểm thử

Automation Center đạt **29/29** kiểm thử và Content Pilot đạt **27/27** kiểm thử trên dữ liệu giả lập. Bản demo dashboard dùng đơn mẫu. Vận hành thật cần cấu hình quyền Meta và Google Sheets trên máy hoặc môi trường triển khai riêng.
