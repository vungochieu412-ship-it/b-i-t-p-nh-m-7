---
name: preda-order-report
description: Kiểm tra dữ liệu đơn đặt giày Preda Kicks, nhập hoặc xuất CSV và lập báo cáo doanh thu, kênh bán, tiến độ đơn trên dashboard. Dùng khi tổng hợp dữ liệu mẫu hoặc dữ liệu do shop xác nhận.
---

# Kiểm tra và báo cáo đơn hàng

**Đầu vào** gồm bảng đơn do shop cung cấp hoặc dữ liệu demo, kèm kỳ báo cáo và kênh cần lọc. Ghi rõ nguồn ngay trên báo cáo.

1. Phân biệt các bước nghiệp vụ khi đọc dữ liệu: khách gửi nhu cầu, shop xác nhận mẫu/size/giá và tình trạng hàng, sau đó mới hướng dẫn cọc. Chỉ ghi **Đã cọc** sau khi shop xác nhận tiền cọc. Phiếu, mã QR hoặc việc mở Messenger chưa đủ để xác nhận cọc.
2. Dùng CSV UTF-8 theo thứ tự cột dưới đây. Mỗi mã đơn ứng với một đôi giày, có đủ trường và duy nhất. Ngày đặt theo `YYYY-MM-DD`, giá trị là số đồng nguyên không âm, không có dấu phân cách. Trạng thái là **Đã cọc**, **Đang vận chuyển**, **Đã giao** hoặc **Đã hủy**. Khi dữ liệu nhiều đôi trên một mã hoặc chưa xác định trạng thái, yêu cầu đối chiếu trước khi nhập. Loại thông tin liên hệ cá nhân khỏi bản nộp.

   ```text
   ma_don,ngay_dat,kenh,mau_giay,size_eu,gia_tri_vnd,trang_thai
   ```

3. Trong dashboard, lọc theo ngày đặt và kênh. Nếu thay dữ liệu, dùng **Xuất CSV toàn bộ đơn** để giữ bản hiện tại, vì dashboard sẽ thay cả bảng bằng CSV mới và lưu trên trình duyệt đang dùng. Kiểm tra số dòng và trạng thái sau khi nhập.
4. Tính doanh thu bằng tổng giá trị đơn **Đã giao** trong kỳ. AOV bằng doanh thu chia số đơn **Đã giao**. Nếu chưa có đơn giao, ghi AOV chưa áp dụng. Đơn đang xử lý gồm **Đã cọc** và **Đang vận chuyển**. Thống kê mẫu bán chạy dựa trên số đơn đã giao.

**Bàn giao** kỳ báo cáo, bộ lọc, nguồn dữ liệu, tổng số đơn, số đã giao, số đang xử lý, doanh thu, AOV và các dòng cần đối chiếu. Dashboard hiện nhận dữ liệu qua CSV, nên chỉ xác nhận dữ liệu đơn thật khi có nguồn do shop cung cấp.
