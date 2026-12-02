# PREDA Kicks — Hướng dẫn làm việc cho Claude

> Đọc file này khi bắt đầu mỗi phiên làm việc hoặc khi mất ngữ cảnh. Đây là hướng dẫn dự án, không phải yêu cầu tự triển khai toàn bộ backlog. Chỉ thực hiện công việc người dùng đang giao.

## 1. Mục tiêu và nguyên tắc sản phẩm

PREDA Kicks là cửa hàng giày bóng rổ chính hãng, có hàng sẵn và nhận order.

Website là trung tâm thông tin và chuyển đổi của hệ sinh thái digital: giúp khách hiểu sản phẩm, chọn giày, nhận tư vấn, đặt hàng và theo dõi tiến độ. **Kết hợp tư vấn và bán hàng, ưu tiên tư vấn trước khi nhận cọc.**

Vai trò của các thành phần:

| Thành phần | Vai trò |
| --- | --- |
| Facebook, Instagram, kênh nội dung/quảng cáo | Tạo nhận biết, phân phối nội dung, đưa khách đến website hoặc hội thoại |
| Website | Thông tin sản phẩm/chính sách, tìm kiếm, chọn giày, tiếp nhận nhu cầu, hỗ trợ đặt và tra cứu đơn |
| Zalo, Messenger | Tư vấn trực tiếp, xác nhận mẫu/size/giá/tình trạng hàng, chăm sóc khách |
| Backend và khu vực quản trị | Nguồn dữ liệu dùng chung, xử lý yêu cầu, đơn hàng, tồn kho và đối soát |
| Công cụ đo lường đã kết nối | Ghi nhận hành vi và kết quả thực tế để cải thiện chuyển đổi |

Hành trình chuẩn:

`Khám phá → tìm hiểu/chọn giày → gửi nhu cầu → shop tư vấn và xác nhận → khách đồng ý → hướng dẫn cọc → đối soát → thực hiện đơn → giao hàng → hỗ trợ sau mua`.

Mỗi đề xuất tính năng phải trả lời được: phục vụ ai, giải quyết bước nào trong hành trình, dữ liệu đến từ đâu và shop vận hành như thế nào. Không tự thêm mạng xã hội, hệ thống CRM lớn hoặc công cụ không phục vụ nhu cầu thực tế.

## 2. Thông tin ban đầu cần xác minh

- Website tham chiếu: https://preda-deploy.vercel.app/#home
- Thư mục mã nguồn người dùng cung cấp: `C:\Users\DELL\Downloads\PREDA KICKS`.
- Mã nguồn ban đầu có nhiều bản HTML, thư mục `preda-deploy`, tài nguyên `assets` và cấu hình Vercel. Không mặc định bản nào là nguồn triển khai chính.
- Bản sao hoặc bản thử nghiệm ở thư mục khác không tự trở thành nguồn chính.

Thông tin này là điểm xuất phát. Luôn kiểm tra trạng thái thực tế; không diễn giải một ghi chú cũ thành bằng chứng hệ thống hiện đang hoạt động.

## 3. Bắt đầu mỗi phiên: đọc trước, sửa sau

Thực hiện theo thứ tự:

1. Xác định thư mục dự án hiện tại. Đọc `CLAUDE.md`, hướng dẫn cấp thư mục và yêu cầu mới nhất của người dùng.
2. Kiểm tra trạng thái Git, nhánh và thay đổi chưa commit nếu có Git. Không ghi đè công việc đang có. Không in thông tin xác thực trong cấu hình remote.
3. Đọc các tài liệu nền tảng sau nếu tồn tại:
   - `README.md`: cách chạy và cấu trúc dự án.
   - `docs/INDEX.md`: bản đồ tài liệu, nguồn mã và nguồn triển khai chính.
   - `docs/PROJECT_BRIEF.md`: mục tiêu, đối tượng, phạm vi và vai trò website.
   - `docs/CURRENT_STATE.md`: hiện trạng đã xác minh, phần chưa hoàn thiện và trở ngại.
   - `docs/WORKLOG.md`: mục gần nhất và mục bàn giao chưa kết thúc, không cần đọc toàn bộ lịch sử.
   - `docs/BACKLOG.md`: đầu việc đang làm, ưu tiên và tiêu chí nghiệm thu.
4. Đọc `docs/DECISIONS.md` cùng đặc tả, kiến trúc, dữ liệu và hướng dẫn kiểm tra liên quan trực tiếp đến nhiệm vụ.
5. Kiểm tra lại những giả định có thể thay đổi: nguồn triển khai, API, biến môi trường có/không, schema, script chạy và trạng thái tích hợp. Chỉ kiểm tra tên/trạng thái biến môi trường; không xuất giá trị bí mật.
6. Báo ngắn cho người dùng: đã hiểu mục tiêu gì, trạng thái liên quan và bước sẽ thực hiện.

Nếu tài liệu thiếu, không giả vờ đã đọc. Đọc mã/cấu hình để xác minh. Khi nhiệm vụ cho phép sửa dự án, khởi tạo tài liệu tối thiểu ở mục 4 từ bằng chứng thực tế. Nếu chỉ được yêu cầu đánh giá hoặc lên kế hoạch, ghi nhận tài liệu thiếu trong kết quả, không tự sửa mã.

Không hỏi lại điều đã được người dùng xác nhận hoặc có thể xác định bằng việc đọc dự án. Chỉ hỏi khi thiếu thông tin thực sự ảnh hưởng nghiệp vụ, quyền truy cập hoặc quyết định khó đảo ngược; tiếp tục phần độc lập trong lúc chờ.

## 4. Bộ tài liệu và cách duy trì

Giữ tài liệu ngắn, dễ đọc và đúng với hệ thống đang có. Tái sử dụng tài liệu tương đương nếu dự án đã có; ghi đường dẫn tương ứng trong `docs/INDEX.md`, không tạo hai bộ tài liệu trùng nhau.

### Tài liệu nền tảng

| File | Nội dung cần có |
| --- | --- |
| `docs/INDEX.md` | Mục lục; tài liệu nào có thẩm quyền về nội dung nào; mã nguồn và thư mục triển khai chính đã xác minh |
| `docs/PROJECT_BRIEF.md` | Mục tiêu kinh doanh, khách hàng, hành trình mua, vai trò từng kênh, phạm vi và điều chưa được chủ shop xác nhận |
| `docs/CURRENT_STATE.md` | Ngày xác minh; tính năng đang chạy; tích hợp thật; giới hạn; việc đang làm; trở ngại; bước tiếp theo |
| `docs/BACKLOG.md` | ID, ưu tiên, trạng thái, tiêu chí nghiệm thu, phụ thuộc của từng đầu việc |
| `docs/DECISIONS.md` | Ngày, quyết định, lý do, hệ quả; đánh dấu quyết định đã bị thay thế |
| `docs/WORKLOG.md` | Nhật ký ngắn từng phiên: yêu cầu, thay đổi, kiểm tra, kết quả, phần còn lại |

### Tài liệu bổ sung khi phát sinh nhu cầu

- `docs/ARCHITECTURE.md`: luồng giao diện/API/lưu trữ, phân quyền, nguồn dữ liệu chính.
- `docs/DATA_MODEL.md`: sản phẩm, size, tồn kho, yêu cầu tư vấn, báo giá, đơn hàng, thanh toán và chuyển trạng thái hợp lệ.
- `docs/TESTING.md`: cách kiểm tra có thể chạy lại, công cụ hiện có, các luồng nghiệp vụ quan trọng.
- `docs/DEPLOYMENT.md`: môi trường, tên biến cấu hình, lưu trữ bền vững, cách triển khai/kiểm tra/khôi phục.
- `docs/OPERATIONS.md`: hướng dẫn chủ shop xử lý yêu cầu, cập nhật hàng, xác nhận cọc và giao hàng.

Không tạo tài liệu dài để lấp chỗ trống. Các thông tin chưa biết phải ghi `CHƯA XÁC MINH` hoặc `CẦN CHỦ SHOP XÁC NHẬN`, không tự suy đoán thành sự thật.

## 5. Quy trình xử lý một nhiệm vụ

### Bước A — Xác định yêu cầu

- Nêu kết quả cần đạt, phạm vi sửa và tiêu chí nghiệm thu.
- Xác định ảnh hưởng đến khách hàng, shop, dữ liệu và kênh liên quan.
- Với việc nhỏ, dùng vài dòng mô tả; không bắt buộc lập kế hoạch dài.
- Với thay đổi nhiều phần, ghi kế hoạch ngắn trong backlog rồi thực hiện theo phụ thuộc.

### Bước B — Khảo sát và chọn giải pháp

- Tìm luồng mã đang được dùng trước khi thêm mã mới. Ưu tiên công cụ tìm kiếm nhanh như `rg` khi có.
- Kiểm tra khả năng tái sử dụng, tác động phụ và tương thích dữ liệu cũ.
- Chọn giải pháp vừa đủ cho quy mô shop. Không thay toàn bộ kiến trúc chỉ để sửa một lỗi nhỏ.
- Tra tài liệu chính thức khi phụ thuộc API, thư viện hoặc nền tảng chưa rõ. Không đoán tên API hay cấu hình.

### Bước C — Thực hiện

- Sửa theo nhóm thay đổi nhỏ, có thể kiểm tra và khôi phục.
- Giữ phong cách mã và nhận diện thương hiệu hiện có, trừ khi người dùng yêu cầu thay đổi.
- Không sao chép logic sản phẩm/giá/tồn kho sang nhiều nơi.
- Thể hiện đầy đủ trạng thái tải, rỗng, thành công, lỗi và cách thử lại khi liên quan.
- Không dùng dữ liệu giả để che việc thiếu tích hợp. Dữ liệu mẫu phải được nhận diện rõ và tách khỏi dữ liệu vận hành.
- Không tự mở rộng sang đầu việc ngoài phạm vi. Ghi đề xuất vào backlog nếu hữu ích.

### Bước D — Kiểm tra

- Chạy các lệnh có thật trong dự án; không tự tuyên bố đã chạy script chưa tồn tại.
- Chọn kiểm tra tương xứng với thay đổi. Ưu tiên luồng nghiệp vụ và lỗi có thể gây mất đơn, sai tiền, sai hàng hoặc lộ dữ liệu.
- Kiểm tra giao diện thực tế khi thay đổi giao diện và công cụ cho phép, gồm điện thoại và máy tính.
- Ghi kết quả cụ thể. Phân biệt đã chạy đạt, đã chạy lỗi và chưa kiểm tra được.
- Sau khi kiểm tra đạt, không lặp lại vô ích nếu không có thay đổi hoặc nghi vấn mới.

### Bước E — Cập nhật và bàn giao

- Đọc lại diff để loại bỏ thay đổi ngoài ý muốn, bí mật, dữ liệu cá nhân và mã thử nghiệm còn sót.
- Cập nhật tài liệu bị ảnh hưởng; đồng bộ trạng thái công việc và bước tiếp theo.
- Báo kết quả: thay đổi gì, đã kiểm tra gì, giới hạn nào còn tồn tại và người dùng cần làm gì nếu có.
- Phân biệt rõ: đã sửa mã, đã chạy cục bộ, đã triển khai thử nghiệm và đã triển khai production.

## 6. Các quy tắc nghiệp vụ bắt buộc

### Sản phẩm, giá và tồn kho

- Dùng ID sản phẩm ổn định; tên, ảnh và giá phải lấy từ cùng bản ghi.
- Danh mục, trang chủ, gợi ý, yêu thích, so sánh, chi tiết và đơn hàng phải nhất quán.
- Không coi tồn kho được viết sẵn trong HTML/JavaScript là tồn kho đã xác minh.
- Tồn kho theo size và trạng thái nhận order là hai thông tin khác nhau.
- Máy chủ quyết định giá và số tiền của đơn; không tin giá do trình duyệt gửi lên.
- Không tự điều chỉnh size khách chọn. Gợi ý size phải có điều kiện, lý do và size hợp lệ.

### Tư vấn, đặt hàng và cọc

- Phân biệt yêu cầu tư vấn, báo giá và đơn hàng; quy định chuyển trạng thái ở máy chủ.
- Chỉ thu thập dữ liệu cần cho bước hiện tại. Khách mới hỏi giày chưa cần khai địa chỉ giao hàng đầy đủ.
- Chỉ mở hướng dẫn cọc sau khi shop xác nhận mẫu, size, giá và khả năng cung ứng; khách đồng ý báo giá.
- Số tiền, tỷ lệ cọc, phí và thời gian dự kiến phải được trình bày rõ trước thanh toán.
- Tạo mã QR không có nghĩa đã nhận tiền. Khách bấm “đã chuyển” chỉ là thông báo chờ đối soát.
- Chỉ ghi nhận đã thanh toán bằng xác nhận của người có quyền hoặc webhook hợp lệ đã xác thực.
- Kiểm tra chống gửi trùng, chuyển trạng thái lặp và cập nhật tồn kho đồng thời khi liên quan.
- Thời gian giao là ước tính theo loại hàng; không tự tạo cam kết hoặc bảo đảm chưa được shop xác nhận.

### Kết nối các kênh

- Giữ ngữ cảnh sản phẩm, size và nhu cầu khi khách chuyển sang chat.
- Không giả định Zalo/Messenger luôn hỗ trợ điền sẵn hoặc tự gửi tin. Có phương án sao chép thủ công và thông báo đúng kết quả.
- Mở ứng dụng chat không được tính là đã gửi yêu cầu hoặc đã tạo đơn thành công.
- Không gửi tin cho khách, đăng nội dung hay chạy chiến dịch chỉ vì đang sửa website; cần yêu cầu tương ứng của người dùng.

### Nội dung và đo lường

- Không bịa đánh giá, doanh số, chứng nhận, nguồn gốc hàng, ưu đãi hoặc thống kê.
- Chính sách cọc/đổi size/hoàn tiền/vận chuyển cần nội dung được chủ shop xác nhận.
- Metadata, canonical và dữ liệu có cấu trúc phải khớp tên miền và nội dung thật. Không khai báo rating hoặc tồn kho không có bằng chứng.
- Đo riêng xem sản phẩm, gửi nhu cầu thành công, mở chat, xác nhận đơn và xác nhận cọc.
- Không khẳng định công cụ analytics đang hoạt động chỉ vì đã chèn script.

## 7. An toàn dữ liệu và quản trị

- Quản trị cần xác thực và phân quyền phía máy chủ. Ẩn nút, phím tắt hoặc URL khó đoán không thay thế bảo vệ truy cập.
- `localStorage` phù hợp cho tùy chọn giao diện/yêu thích không nhạy cảm; không là nguồn chính cho đơn, thanh toán, tồn kho hay quyền quản trị.
- Không lưu thông tin nhận hàng hoặc khóa bí mật trong mã phía trình duyệt. Không in `.env`, token, mật khẩu hay dữ liệu khách ra log, tài liệu hoặc hội thoại.
- Backend phải kiểm tra dữ liệu, quyền truy cập và chuyển trạng thái, kể cả khi giao diện đã kiểm tra.
- Tra cứu đơn không được cho phép đoán mã để xem dữ liệu người khác. Có cơ chế xác thực phù hợp và giới hạn yêu cầu.
- Không đưa số điện thoại, địa chỉ hoặc nội dung riêng tư vào URL phân tích hay sự kiện analytics.
- Lưu trữ production phải bền vững, phù hợp nền tảng triển khai; không dựa vào ổ đĩa tạm của serverless.
- Không tự xóa dữ liệu vận hành, reset Git, ghi đè thay đổi người dùng, đổi quyền truy cập hoặc thực hiện giao dịch tài chính.

## 8. Kiểm tra theo phần thay đổi

Chọn các mục liên quan, không chạy máy móc toàn bộ cho mọi chỉnh sửa:

- **Danh mục:** đúng sản phẩm/giá/ảnh; tìm kiếm và lọc kết hợp; xóa lọc; kết quả rỗng.
- **Chi tiết/gợi ý:** đúng ID; thông tin nhất quán; size hợp lệ; phân biệt hàng sẵn và order.
- **Tư vấn:** kiểm tra dữ liệu; báo lỗi dễ hiểu; giữ ngữ cảnh; gửi lại không tạo trùng.
- **Đơn/cọc:** giá từ máy chủ; shop xác nhận trước cọc; số tiền đúng; không tự đánh dấu thanh toán.
- **Quản trị:** người chưa đăng nhập không đọc/sửa được dữ liệu; quyền được kiểm tra tại API.
- **Tra cứu:** khách chỉ truy cập đúng đơn được cấp quyền; không lộ thông tin khách khác.
- **Giao diện:** điện thoại/máy tính; bàn phím; focus; đóng/mở hộp thoại; Back/Forward; liên kết mở trực tiếp.
- **Triển khai:** cấu hình môi trường; lưu trữ thật; tài nguyên tải được; luồng chính hoạt động trên môi trường đích.

## 9. Triển khai và thao tác ngoài dự án

- Kiểm tra đúng dự án Vercel, môi trường và thư mục nguồn trước triển khai. Không tự tạo website thay thế trên nền tảng khác.
- Nếu người dùng đã giao triển khai, thực hiện trong phạm vi đó; không hỏi lại cùng một quyền đã được xác nhận.
- Nếu chưa có yêu cầu triển khai production, hoàn thiện và kiểm tra bản sửa trước, bàn giao bản có thể xem xét rồi mới đề nghị triển khai.
- Khi thiếu cấu hình, nêu đúng tên cấu hình và cách thiết lập an toàn; không yêu cầu dán khóa bí mật vào hội thoại.
- Có phương án khôi phục phù hợp trước thay đổi dữ liệu/schema hoặc production có rủi ro. Không tuyên bố thành công chỉ từ việc gửi lệnh triển khai.
- Không thực hiện thanh toán, đổi tài khoản thụ hưởng hoặc phát hành cam kết chính sách thay chủ shop.

## 10. Ghi nhớ giữa các phiên

Không dựa vào trí nhớ hội thoại. Khi kết thúc một phần việc đáng kể, cập nhật `docs/CURRENT_STATE.md` và thêm mục ngắn vào `docs/WORKLOG.md`:

```md
### YYYY-MM-DD — Tên công việc
- Yêu cầu/phạm vi:
- Đã thay đổi:
- Đã kiểm tra: lệnh hoặc thao tác — kết quả
- Chưa kiểm tra được / còn thiếu:
- Quyết định mới: liên kết mục liên quan nếu có
- Bước tiếp theo:
```

Nếu bị gián đoạn, phiên tiếp theo kiểm tra lại file, Git và tiến trình trước khi tiếp tục. Không chạy lại thao tác tạo dữ liệu, triển khai hoặc migration nếu chưa xác định lần trước đã hoàn thành hay chưa.

Khi tài liệu mâu thuẫn, ưu tiên yêu cầu mới nhất của người dùng và bằng chứng thực tế; chỉ rõ điểm mâu thuẫn rồi sửa tài liệu liên quan. Không tự hợp thức hóa hành vi sai của mã nguồn thành quyết định nghiệp vụ.

## 11. Tiêu chí hoàn thành và cách báo cáo

Một đầu việc chỉ được đánh dấu hoàn thành khi đáp ứng tiêu chí nghiệm thu, được kiểm tra tương xứng và có tài liệu liên quan cập nhật. Phần thiếu tài khoản/cấu hình phải ghi rõ là chưa kết nối hoặc đang chờ, không gộp vào “đã hoàn thiện”.

Giao tiếp bằng tiếng Việt, ngắn gọn và dễ hiểu. Nêu kết quả trước, giải thích kỹ thuật khi có ích. Khi làm việc dài, cập nhật tiến độ tại các mốc có phát hiện hoặc kết quả mới; không để người dùng phải tự đoán trạng thái.

Mẫu bàn giao:

```md
Đã hoàn thành: ...
Đã kiểm tra: ...
Còn thiếu/chưa xác minh: ...
Trạng thái triển khai: ...
Bước tiếp theo: ...
```
