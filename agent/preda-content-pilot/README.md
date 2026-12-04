# Preda Content Pilot

Agent chạy trên máy: đọc kế hoạch Facebook Preda Kicks, tìm nguồn, soạn caption và kịch bản/nội dung ảnh, chuyển lịch đăng sang Facebook và theo dõi kết quả.

## Mở ứng dụng

1. Cài Node.js 24 trở lên nếu máy chưa có. Máy phát triển hiện có Node 24.20.0.
2. Giải nén toàn bộ thư mục. Mở `start.cmd`, giữ cửa sổ chương trình hoạt động.
3. Trên Windows, trình duyệt tự mở sau khi máy chủ sẵn sàng. Nếu cần, mở **http://127.0.0.1:8787**. Không cần `npm install`.
4. Ban đầu ứng dụng ở chế độ **Chạy thử**, tắt đăng thật. Nhãn BẢN MẪU là nội dung minh họa chưa nghiên cứu.

Mở `start.cmd` trên Windows mỗi khi cần dùng dashboard. Nếu một phiên của bản này đang dùng cùng thư mục dữ liệu, chương trình kiểm tra danh tính và mở lại địa chỉ của phiên đó. Nếu cổng mặc định đang bận, chương trình chọn cổng trống và in địa chỉ thực tế trong cửa sổ. Khi nâng cấp từ bản cũ, đóng cửa sổ agent cũ trước khi mở bản mới.

## Kế hoạch đã nối

- Để nối bảng thật, đặt biến môi trường `PREDA_GOOGLE_SHEET_ID` bằng phần ID nằm sau `/d/` trong URL Google Sheets rồi mở agent. Bật đồng bộ trong phần thiết lập.
- Tab: `B3_Lịch nội dung`, hàng tiêu đề 5; dữ liệu bắt đầu hàng 6.
- ID lấy từ link Facebook: `61596037210771`; cần xác minh bằng Page token, chưa xác minh đây là Page có quyền đăng.
- Giờ bạn chọn: **20:00 bài viết/ảnh**, **20:30 Reel**, theo giờ Việt Nam.
- Bảng gốc có múi giờ Los Angeles. Agent đọc ngày dạng `dd/mm/yyyy` rồi gắn `+07:00`; không sửa thiết lập bảng.
- Agent giữ nguyên dữ liệu gốc. Trạng thái/nội dung AI nằm trong ứng dụng, chưa ghi ngược cột M/N/L hay KPI.
- Repo công khai đi kèm lịch giả định theo mốc 19/11/2026 để kiểm thử. Để demo với ngày hiện tại, có thể nhập CSV có giờ trong tương lai ở dashboard.

## Kết nối AI

Tại giao diện, nhập OpenAI API key rồi lưu. Chọn chế độ Thật để dùng Responses API và web search. Model có thể thay đổi theo quyền truy cập tài khoản; giá và hạn mức phụ thuộc tài khoản API. Các cuộc gọi tìm kiếm/viết bài của chương trình sử dụng tài khoản API đã cấu hình.

Để chạy bài đầu tiên, nhập khóa, chọn **Thật**, lưu thiết lập rồi bấm **Chạy agent ngay**. Agent lấy bài gần nhất đủ điều kiện. Các bản mẫu đang chờ duyệt cũng được soạn lại lần lượt và chuyển về chờ duyệt bản thật. Có thể soạn và đọc bản nháp khi chưa kết nối Facebook. Nếu lần đọc Sheets thất bại, agent tiếp tục soạn từ kế hoạch đã nạp và tạm dừng gửi lịch mới khi bật đồng bộ.

Mỗi bài gồm hai lần gọi: tìm và đọc nguồn; sau đó soạn caption và hướng dẫn sản xuất theo định dạng. Giữ ít nhất hai nguồn HTTPS thuộc các tên miền khác nhau. Nguồn được lưu cùng bài và gắn cuối caption. Bật giới hạn tên miền nếu chỉ muốn dùng danh sách nguồn đã chọn. Không lấy giá, tồn kho, phản hồi khách hay ưu đãi không có cơ sở để điền cho shop.

AI có thể hiểu sai hoặc bỏ sót nguồn. Việc đủ số lượng nguồn không chứng minh mọi nhận định đều đúng. Chế độ tự duyệt chỉ áp dụng khi AI không ghi vấn đề cần kiểm tra. Có thể giữ chế độ duyệt thủ công và sửa bản nháp.

## Kết nối Facebook

Cần Page Access Token của người có quyền tạo nội dung trên Page; các quyền thường cần cho luồng này là `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. Việc app có phải qua App Review hay có quyền nâng cao phụ thuộc cách sử dụng và cấu hình Meta của bạn.

1. Dùng [Meta for Developers](https://developers.facebook.com/) để tạo/cấu hình app phù hợp với Facebook Pages API.
2. Xin quyền cho chính tài khoản quản trị, lấy Page Access Token cho đúng Page. Không dùng mật khẩu Facebook hoặc cookie đăng nhập.
3. Nhập Page ID và token ngay trong giao diện trên máy, bấm Lưu rồi Kiểm tra Page.
4. Kiểm tra tên Page trả về. Kiểm tra Page xác minh quyền đọc/tên, chưa chứng minh quyền tạo bài cho đến khi lệnh gửi lịch thành công.
5. Sau khi xem bản nháp, bật gửi lịch đăng thật. Không cần gửi khóa/token qua chat.

Page token có thể hết hạn hoặc bị thu hồi. Thay token trong giao diện khi có lỗi xác thực. Agent sẽ giữ lỗi trong hàng đợi, không tự đăng bù.

## Đọc Google Sheets trực tiếp

Ứng dụng thử đọc CSV nếu quyền chia sẻ hiện tại cho phép truy cập không đăng nhập. Không tự đổi quyền chia sẻ. Quyền đọc bảng trong ChatGPT không tự chuyển thành quyền của chương trình Node trên máy.

Nếu bảng riêng tư hoặc CSV không đọc được:

1. Tạo dự án trên [Google Cloud Console](https://console.cloud.google.com/), bật Google Sheets API.
2. Tạo service account dành riêng cho ứng dụng và tải khóa JSON về máy.
3. Trong bảng kế hoạch, chia sẻ quyền **Người xem** với `client_email` trong file JSON. Không cần cấp quyền chỉnh sửa hay domain-wide delegation.
4. Chọn file JSON trong phần Kế hoạch Google Sheets của ứng dụng, bấm Lưu thiết lập.
5. Bấm Đọc bảng mới nhất; chỉ khi giao diện ghi **Google Sheets trực tiếp** mới là đã đồng bộ thực tế từ chương trình.

Mỗi 5 phút, agent đọc tối đa A1:S1000. Nếu không đọc được bảng, agent giữ nguyên dữ liệu và ngừng gửi lịch mới khi chế độ đồng bộ tự động đang bật. Nạp bản chụp không được coi là kết nối trực tiếp thành công. Bạn có thể chủ động tắt đồng bộ để vận hành trên bản kế hoạch đã nhập cục bộ.

## Ảnh, Carousel và Reel

- Bài viết: đăng caption, có thể kèm link nếu nhập qua CSV.
- Ảnh đơn: cần một URL HTTPS trực tiếp của ảnh được phép sử dụng.
- Carousel: nội dung nhiều ảnh thông thường trên Page, cần 2–10 URL ảnh theo thứ tự; không phải định dạng Carousel quảng cáo trả phí.
- Reel: agent soạn caption riêng và kịch bản 30–45 giây. Cần một URL video trực tiếp có thể được Meta tải xuống; không nhận link xem Google Drive hay URL video Facebook/CDN Meta. Video dọc 9:16 và đáp ứng tiêu chuẩn hiện hành của Meta.

Bấm Thêm ảnh/video ở bài tương ứng; xác nhận quyền sử dụng và đánh dấu nếu video được tạo/chỉnh sửa bằng AI. Việc thay tư liệu đưa bài về chờ duyệt để kiểm tra bản cuối. Chưa có ảnh/video đúng định dạng thì bài không được gửi, kể cả khi bật tự duyệt. Bản này chưa tự tạo, thiết kế hoặc dựng video/ảnh từ kịch bản và chưa thu thập ảnh thật của shop.

## Lịch đăng và xử lý lỗi

- Không nhập lại bài Đã đăng, không đăng lại những ngày quá hạn.
- ID theo tab và số dòng: đừng sắp xếp, chèn/xóa hoặc chuyển dòng đã gửi sang Meta; thay đổi ở bài đã xử lý sẽ cần đối chiếu. Thay đổi ở bài chưa gửi sẽ xóa bản nháp/tư liệu cũ để nghiên cứu lại.
- Nếu xóa dòng/chuyển thành Đã đăng trước khi gửi, lần đồng bộ kế tiếp hủy bài tương ứng trong hàng đợi. Bài đã gửi lên Meta cần xử lý trong Meta Business Suite.
- Bản này chuyển lịch bài thường trong cửa sổ 29 ngày và Reel trong 28 ngày. Lịch xa hơn nằm trong hàng đợi; cần máy chạy để chuyển lịch khi đến cửa sổ cho phép.
- Chuẩn bị trước ít nhất 15 phút, dừng gửi khi sát 12 phút; không cố đăng ngay khi đã lỡ lịch.
- Sau khi Facebook trả Post ID/xác nhận lịch, Facebook thực hiện lịch đã nhận; máy agent cần chạy để chuẩn bị/chuyển lịch mới và kiểm tra kết quả sau đăng.
- Dừng gửi lịch mới không hủy các lịch Facebook đã nhận.
- Nếu mất phản hồi trong lúc gửi hoặc chương trình bị gián đoạn, trạng thái là Cần đối chiếu, không tự thử lại. Dùng Meta Business Suite để tìm bài, rồi bấm Đối chiếu trong agent. Với bài chữ/ảnh cần Post ID dạng PageID_PostID; với Reel đã lưu Video ID thì agent tự đọc trạng thái.
- Nếu không tìm thấy bài trong tình huống không chắc chắn, không tự tạo bản trùng; kiểm tra Meta trước khi tạo lịch khác.

## Dữ liệu trên máy

`config.json` chứa khóa và cấu hình, chỉ backend đọc; các khóa không được trả về giao diện/API trạng thái. `data/agent.sqlite` là hàng đợi bền vững và lịch sử chuyển trạng thái. Hai mục này nằm ngoài file ZIP bàn giao và được loại khỏi Git. Không chia sẻ chúng khi nhờ hỗ trợ. Chương trình chỉ lắng nghe trên máy cục bộ.

Khi cần sao lưu đầy đủ, dừng agent rồi sao lưu thư mục riêng tư của bạn; giữ bí mật file cấu hình. Có thể sử dụng mã nguồn độc lập với phiên ChatGPT, miễn có Node và các tài khoản API cần thiết.

## Kiểm tra

Chạy `npm test` hoặc `node --test agent.test.mjs`.

Đã kiểm tra tự động các trạng thái hàng đợi, chuyển giờ, ánh xạ bảng, tránh gửi trùng, gửi lịch chữ/ảnh/Reel qua API giả lập, giữ lỗi không chắc chắn, bảo vệ Host/CSRF và che khóa. Đây không phải bằng chứng Facebook đã nhận lịch thực. Môi trường phát triển hạn chế socket/mạng nên chưa kiểm tra xuyên suốt bằng kết nối API thật.

## Tài liệu chính thức

- [OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search)
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Meta Page posts](https://developers.facebook.com/documentation/pages-api/posts)
- [Meta Page photos](https://developers.facebook.com/docs/graph-api/reference/page/photos/)
- [Meta Reels Publishing](https://developers.facebook.com/documentation/video-api/guides/reels-publishing)
- [Google service accounts](https://developers.google.com/identity/protocols/oauth2/service-account)
