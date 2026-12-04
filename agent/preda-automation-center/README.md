# Preda Kicks Automation Center V1.2

Ứng dụng local độc lập với n8n. Không cần LLM hoặc Assistant credits. Đọc kết quả bài đăng Facebook và cập nhật các cột kết quả trong Google Sheets.

## Windows
1. Giải nén và chạy `start.bat`. Nếu có uv, lần chạy đầu sẽ dùng Python 3.12 (tự tải nếu cần). Nếu chỉ có Python, cần bản 3.11 trở lên với lệnh `python` hoặc `py`. Trình khởi chạy dùng lại `.venv`, cài các thư viện trong `requirements.txt` và chỉ sao chép `.env.example` khi chưa có `.env`. Cần Internet để tải Python hoặc thư viện còn thiếu.
2. Dùng Notepad mở .env; điền `FB_PAGE_TOKEN` bằng Page Access Token và `SPREADSHEET_ID` bằng ID nằm giữa `/d/` và `/edit` trong link Google Sheets. Kiểm tra `FB_PAGE_ID` và tên tab `SHEET_NAME` khớp với tài khoản và bảng đang sử dụng. Không gửi token vào chat, GitHub hoặc file chia sẻ. Nếu token từng lộ, thu hồi và thay mới.
3. Google Sheets: tạo hoặc dùng service account của Google Cloud đã có, bật Google Sheets API, tải JSON key về thư mục ứng dụng với tên google-service-account.json. Chia sẻ đúng bảng tính cho client_email của service account với quyền Editor. Không cấp quyền toàn bộ Drive. OAuth credential trong n8n không tự chuyển sang ứng dụng này.
4. Chạy lại start.bat sau khi hoàn tất cấu hình. Mở http://127.0.0.1:8791 trong trình duyệt. Không công khai port này.
5. Nhấn Kiểm tra kết nối để xác thực từng API độc lập (chỉ đọc). Sau đó nhấn Kiểm thử dữ liệu thật. Đọc JSON và kiểm tra các dòng ghép, số liệu đối chiếu với Business Suite. Giữ nguyên N5 là Reach. Quy ước nội bộ: Reach = tổng Views, không phải người tiếp cận duy nhất. Nên sao lưu và rà soát số liệu cũ nếu trước đây đo Reach theo nghĩa khác. Agent không đổi tiêu đề.
6. Nhấn Đồng bộ vào Sheet khi kết quả đúng. Bản duyệt thủ công có hiệu lực 15 phút. Agent kiểm tra lại dòng trước khi ghi. Tránh chỉnh hoặc sắp xếp Sheet trong lúc chạy.

## Vận hành hằng ngày

Sau khi kiểm tra bản xem trước và xác nhận số liệu, tạo tác vụ hằng ngày trong Windows Task Scheduler, chẳng hạn lúc 08:00 giờ Việt Nam. Tại mục Action, dùng đường dẫn đầy đủ đến `.venv\Scripts\python.exe` và truyền đường dẫn đầy đủ đến `scheduled_sync.py` làm đối số. Đặt thư mục ứng dụng tại mục Start in. Lần chạy này thực hiện đồng bộ thật, nên dùng đúng bảng và quyền đã kiểm tra. Có thể đóng giao diện sau khi tạo tác vụ.

Mỗi lần ghi một dòng, Agent lưu các giá trị gốc theo địa chỉ ô trong `backups/`, sau đó đọc lại các ô đã ghi. Giá trị null trong bản sao lưu biểu thị ô trống. Xem `scheduled-sync.log` để kiểm tra kết quả tác vụ và lỗi API, `run-log.jsonl` để xem chi tiết theo bài.

## Quy tắc
- Chỉ Facebook, đọc A6:R31, ghi riêng ô L/M/N/O, giữ nguyên P/Q và cột kế hoạch. N = tổng Views; O = Reactions + Comments + Shares; Q = O/N theo công thức có sẵn.
- Ghép ngày đăng giờ Việt Nam + loại thường/Reel; mặc định ngày chính xác, không phân tích nội dung. ADJACENT_DAYS=1 cho phép lệch một ngày nếu bạn muốn. Xung đột không tự chọn bài sớm nhất; ưu tiên permalink trùng chính xác. Không thêm dòng.
- Link và trạng thái ngay khi ghép; chỉ số sau 7 ngày thực tế, lấy tích lũy mới nhất, không phải snapshot D7.
- Views ứng viên post_media_view và blue_reels_play_count; cần đối chiếu định nghĩa và kết quả thật. Có thể đổi FB_POST_VIEWS_METRIC và FB_REEL_VIEWS_METRIC trong .env khi đã xác minh. Không thay bằng người xem duy nhất.
- O cộng các chỉ số cảm xúc, bình luận và chia sẻ khả dụng. Số 0 hợp lệ. Khi thiếu cả ba, Agent giữ giá trị cũ.
- /video_reels và trường permalink_url cần kiểm thử trên tài khoản thật; nếu endpoint không hỗ trợ, lần đồng bộ dừng an toàn. Tách bài Reel khỏi danh sách post bằng URL và attachment target khi có; cần kiểm tra trường hợp API không cung cấp liên kết giữa video và post.
- Nhật ký cục bộ run-log.jsonl, không lưu token. Không tự tạo số liệu. Không bảo đảm chống mọi thay đổi đồng thời từ người chỉnh Sheet khác; kiểm tra lại dòng ngay trước khi ghi.

## Kiểm thử
`python -m unittest discover -v` sau khi cài dependencies. Kiểm thử logic bằng fixture, không phải dữ liệu live. API Meta và Google cần credentials thật mới kiểm tra end-to-end được.

Tài liệu Meta: https://developers.facebook.com/docs/graph-api/reference/insights/ và https://developers.facebook.com/docs/graph-api/reference/video/video_insights/

## Thay đổi V1.2
- Máy chủ giao diện cục bộ dùng thư viện chuẩn Python; không cần Flask/APScheduler.
- Nút kiểm tra kết nối riêng cho Facebook và Sheets. Không xác nhận quyền ghi khi chỉ kiểm tra đọc.
- Ghi thủ công chỉ sau dry-run hợp lệ và xác nhận trong giao diện, không chạy lại phép ghép khi ghi.
- Kiểm thử unit với fixture; máy chủ HTTP đã kiểm tra phản hồi trang, trạng thái thiếu credentials, từ chối ghi khi chưa duyệt, từ chối POST thiếu khóa phiên. Chưa kiểm thử API live.

## Chạy trên GitHub Actions

[Ví dụ cấu hình cho kho riêng tư](examples/preda-daily.yml) dùng cùng mã nguồn. Mẫu nằm ngoài thư mục workflow để kho nhóm công khai không tự chạy tác vụ. Chỉ dùng workflow có sao lưu dữ liệu trong kho riêng tư. Xem [cách cấu hình](CLOUD_SETUP.md).
