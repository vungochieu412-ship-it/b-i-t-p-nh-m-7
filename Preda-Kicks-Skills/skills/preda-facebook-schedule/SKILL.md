---
name: preda-facebook-schedule
description: Kiểm tra bản đã duyệt, tư liệu và giờ đăng để lên lịch Facebook của Preda Kicks bằng Content Pilot. Dùng khi cần xem khả năng gửi lịch, gửi lịch đã được phép hoặc đối chiếu trạng thái bài trên Meta.
---

# Duyệt và lên lịch Facebook

**Đầu vào** gồm ID bài trong Content Pilot, bản cuối, định dạng, giờ Việt Nam và Page đích.

1. Kiểm tra bài đã được duyệt, đúng Page, đúng giờ và còn đủ tư liệu. Bản mẫu dừng ở bước kiểm tra. Ảnh đơn cần một URL ảnh HTTPS trực tiếp. Carousel cần 2–10 URL ảnh theo thứ tự. Reel cần URL video trực tiếp Meta có thể tải, cùng thông tin quyền sử dụng và khai báo AI nếu áp dụng. Đưa bài về chờ duyệt khi thay tư liệu.
2. Với gửi lịch thật đã được người dùng cho phép, kiểm tra chế độ Thật, tình trạng đọc bảng nếu bật tự đồng bộ và tùy chọn gửi lịch. Dùng nút **Kiểm tra Page** để đối chiếu tên Page đích. Xác nhận quyền tạo lịch bằng phản hồi từ lần gửi.
3. Dùng cửa sổ gửi theo Content Pilot: tối đa 29 ngày cho bài thường, tối đa 28 ngày cho Reel. Bài xa hơn tiếp tục nằm trong hàng đợi. Khi sát ngưỡng 12 phút hoặc đã lỡ lịch, để agent báo lỡ lịch và lấy giờ mới đã được duyệt.
4. Ghi **Đã lên lịch** khi nhận xác nhận và mã từ Meta. Sau giờ đăng, ghi **Đã đăng** khi trạng thái được xác minh trên Meta. Nếu phản hồi bị mất hoặc trạng thái gửi chưa rõ, giữ **Cần đối chiếu**, tra trong Meta Business Suite theo giờ, định dạng, nội dung và mã bài/video nếu có. Xử lý lần gửi tiếp theo sau khi xác định tình trạng lịch cũ.

**Bàn giao** chủ đề/ID, Page, dạng bài, giờ Việt Nam, trạng thái, mã bài/video nếu có và lý do nếu đang chờ tư liệu, duyệt hoặc đối chiếu.
