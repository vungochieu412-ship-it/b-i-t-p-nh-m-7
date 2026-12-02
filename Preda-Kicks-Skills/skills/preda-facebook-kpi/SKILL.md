---
name: preda-facebook-kpi
description: Đối chiếu bài Facebook thật với lịch Preda Kicks và kiểm tra lượt xem, tương tác trước khi đồng bộ bằng Automation Center V1. Dùng khi cần xem trước số liệu hoặc xử lý dòng ghép chưa chắc chắn.
---

# Đối chiếu KPI Facebook với Google Sheets

**Đầu vào** gồm lịch `B3_Lịch nội dung`, các bài Facebook của Page, permalink và chỉ số có thể xác minh từ Meta.

1. Dùng Automation Center V1 ở chế độ xem trước. Công cụ đọc phạm vi A6:S, ghép Facebook theo ngày đăng giờ Việt Nam và loại bài thường/Reel. Ưu tiên permalink trùng chính xác. Khi nhiều bài cùng khớp, ghi để người vận hành đối chiếu. Chỉ dùng ngày liền kề khi cấu hình đã bật và có căn cứ.
2. Khi ghép được, chuẩn bị link và trạng thái. Chỉ lấy chỉ số với bài đã qua ít nhất 7 ngày kể từ lúc đăng thật. Ghi rõ đó là chỉ số lũy kế tại thời điểm đọc.
3. Đối chiếu định nghĩa **Views** với Meta Business Suite trước khi dùng cột O, nhất là khi cột đang chứa **Reach**. Tính tương tác bằng cảm xúc + bình luận + chia sẻ khi có đủ ba thành phần. Giữ trống số liệu thiếu và chỉ dùng 0 khi nguồn thực sự trả về 0.
4. Bàn giao bảng xem trước với số dòng, link, trạng thái, tuổi bài, lượt xem, tương tác và lý do loại trừ. Khi đã được phép ghi, dùng thao tác đồng bộ của Automation Center V1. Công cụ chỉ ghi các ô L/N/O/P của dòng ghép, giữ Q/R và cột kế hoạch. Kiểm tra lại dòng trước khi ghi nếu bảng vừa được chỉnh.

Nếu chưa truy cập được Meta hoặc Sheets, trình bày kết quả dựa trên dữ liệu minh họa đã gắn nhãn và nêu phần còn chờ xác minh.
