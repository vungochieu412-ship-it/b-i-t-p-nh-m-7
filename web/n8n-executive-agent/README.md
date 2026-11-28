# Executive AI Assistant (EAIA) Agent trên n8n

> Hướng dẫn triển khai hoàn chỉnh AI Agent Trợ lý Điều hành Cấp cao (**Executive AI Assistant**) trực tiếp vào nền tảng tự động hóa quy trình **[n8n](https://n8n.io/)**.

---

## 🌟 1. Tổng quan kiến trúc Workflow trên n8n

Kho mã nguồn gốc `executive-ai-assistant` của LangChain sử dụng LangGraph (Python) với cơ chế phân luồng phức tạp. Trong n8n, toàn bộ luồng đó được chuyển đổi trực quan thành một **Visual AI Agent Workflow** mạnh mẽ, tự động hóa 100% từ lúc nhận email đến khi gửi thư trả lời:

```
[ Gmail Trigger / Webhook ]
            │
            ▼
[ Chuẩn hóa Email & Nhúng Rules config.yaml ]
            │
            ▼
[ AI Triage & Reasoning Engine ] ──► (Phân tích lý do theo luật)
            │
            ▼
  ┌─────────┴────────┬────────────────┬─────────────────┐
  ▼                  ▼                ▼                 ▼
[ NO: Bỏ qua/Spam ] [ NOTIFY: Báo cáo ] [ QUESTION: Hỏi ] [ EMAIL: Cần trả lời ]
                            │                  │                 │
                            ▼                  ▼                 ▼
                    (Slack/Telegram)   (Form hỏi sếp)    [ Meeting Assistant ]
                                                                 │
                                                                 ▼
                                                        [ AI Draft Agent ]
                                                                 │
                                                                 ▼
                                                        [ AI Tone Rewriter ]
                                                                 │
                                                                 ▼
                                                        [ Human-in-the-Loop ]
                                                                 │
                                                                 ▼ (Phê duyệt)
                                                        [ Gmail Send & Calendar ]
```

---

## 🚀 2. Khởi chạy n8n nhanh nhất

### Cách 1: Chạy trực tiếp bằng 1-Click (Không cần cài Docker)
Bạn chỉ cần nhấp đúp vào file:
👉 [`start-n8n.bat`](file:///d:/PREDA%20KICKS/n8n-executive-agent/start-n8n.bat)

Lệnh sẽ dùng `npx n8n` để khởi động n8n tại địa chỉ: **`http://localhost:5678`**

### Cách 2: Chạy bằng Terminal
```bash
cd "d:\PREDA KICKS\n8n-executive-agent"
npx n8n
```

### Cách 3: Chạy qua Docker Compose (Nếu có Docker Desktop)
```bash
docker compose up -d
```

---

## 📥 3. Cách Import Workflow vào n8n

1. Mở trình duyệt tại **`http://localhost:5678`** (Đăng ký tài khoản nội bộ nếu là lần đầu chạy n8n).
2. Tại giao diện chính của n8n, nhấp vào menu dấu **3 chấm `...`** ở góc trên cùng bên phải.
3. Chọn **Import from File...**
4. Trỏ tới file JSON đã tạo sẵn:
   👉 [`d:\PREDA KICKS\n8n-executive-agent\executive-ai-assistant.n8n.json`](file:///d:/PREDA%20KICKS/n8n-executive-agent/executive-ai-assistant.n8n.json)
5. Toàn bộ sơ đồ Agent 12 Node sẽ xuất hiện trực quan trên màn hình Canvas của bạn!

---

## 🧪 4. Thử nghiệm Workflow (Zero Setup Test)

File workflow đã được nạp sẵn dữ liệu ghim mẫu (**pinData**) mô phỏng email mời kết nối của đối tác Sequoia Capital:

1. Bấm vào nút **"Test workflow"** (hoặc mở Node `EAIA AI Triage & Reasoner` và bấm **"Test step"**).
2. Bạn sẽ thấy luồng xử lý:
   - **Triage Reasoner**: Nhận diện đây là email giới thiệu founder từ VC quỹ lớn ➔ Phân loại `email`.
   - **Meeting Assistant**: Kiểm tra yêu cầu thời gian.
   - **AI Draft Agent**: Soạn bản nháp phản hồi cơ bản.
   - **AI Tone Rewriter**: Viết lại theo đúng phong cách CEO Harrison Chase (thân mật, gãy gọn, bỏ các câu chào rườm rà).
   - **Human-in-the-Loop**: Tạm dừng quy trình và tạo URL phê duyệt dành cho lãnh đạo!

---

## 🔑 5. Kết nối dịch vụ thực tế trong n8n

Khi bạn muốn đưa vào vận hành thực tế:
- **Gmail Trigger**: Thêm Credential `Gmail OAuth2` để tự động đọc hộp thư đến mỗi khi có email mới.
- **Gmail Send**: Gửi email thực sự từ hòm thư của bạn sau khi nhấn Approve.
- **Google Calendar**: Tự động tạo sự kiện lịch khi đối tác chốt giờ họp.
- **Telegram / Slack Node**: Nhận thông báo duyệt thư ngay trên điện thoại di động của lãnh đạo.

