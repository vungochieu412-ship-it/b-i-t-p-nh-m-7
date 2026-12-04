# Đồng bộ trên GitHub Actions

Mẫu này dành cho kho riêng tư vì các bản sao lưu chứa dữ liệu Sheets. Để dùng, đặt mã nguồn Automation Center ở gốc kho riêng và chép `examples/preda-daily.yml` vào `.github/workflows/`.

1. Cấu hình Actions secrets `FB_PAGE_TOKEN`, `GOOGLE_SERVICE_ACCOUNT_JSON` và `PREDA_SPREADSHEET_ID`. Kiểm tra Page ID và tên tab trong workflow.
2. Đặt biến Actions `CLOUD_WRITE_ENABLED=false`. Chạy thủ công ở chế độ xem trước và kiểm tra bản ghép cùng các ô dự kiến ghi.
3. Nếu chuyển lịch ghi từ Windows sang Actions, tắt tác vụ Windows trước khi đặt `CLOUD_WRITE_ENABLED=true`. Ghi thử bằng lần chạy thủ công với lựa chọn write, rồi đối chiếu kết quả trên Sheets.
4. Lịch mẫu chạy lúc 08:00 giờ Việt Nam. Khi có lỗi, tắt chức năng ghi trong Actions trước khi bật lại tác vụ Windows.

Các bản sao lưu dùng để đối chiếu và khôi phục. Giữ quyền truy cập artifact giới hạn trong kho riêng tư.
