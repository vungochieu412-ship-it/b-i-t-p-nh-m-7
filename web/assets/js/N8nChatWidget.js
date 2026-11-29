/**
 * N8nChatWidget — Preda Kicks AI Basketball Assistant
 * Tích hợp @n8n/chat (mode: 'window') xuyên suốt toàn bộ website Preda Kicks.
 *
 * CÁCH CẤU HÌNH WEBHOOK URL TỪ NODE "CHAT TRIGGER" CỦA N8N:
 * - Cách 1 (Khuyên dùng trên Vercel): Thêm biến môi trường `NEXT_PUBLIC_N8N_CHAT_URL`
 *   trong Vercel Dashboard -> Settings -> Environment Variables (được đọc tự động qua `/api/chat-config`).
 * - Cách 2 (Dán trực tiếp trong code): Thay thế giá trị hằng số `FALLBACK_N8N_CHAT_URL` ngay dòng bên dưới.
 */

export const FALLBACK_N8N_CHAT_URL = 'DÁN_CHAT_WEBHOOK_URL_N8N_VÀO_ĐÂY';

const PLACEHOLDER_MARKER = 'DÁN_CHAT_WEBHOOK_URL_N8N_VÀO_ĐÂY';
const TARGET_SELECTOR = '#n8n-chat';
const DEMO_RESPONDER_URL = '/api/chat-demo';
const CDN_BUNDLE_URL = 'https://cdn.jsdelivr.net/npm/@n8n/chat@1.48.6/dist/chat.bundle.es.js';

function isConfiguredUrl(url) {
    return typeof url === 'string' && url.trim() !== '' && url.trim() !== PLACEHOLDER_MARKER;
}

/**
 * Lấy đường dẫn Webhook URL theo thứ tự ưu tiên:
 * 1. Biến môi trường runtime từ Vercel Serverless (`/api/chat-config`: NEXT_PUBLIC_N8N_CHAT_URL / VITE_N8N_CHAT_URL / N8N_CHAT_URL)
 * 2. Biến toàn cục trên window (nếu có gán thủ công `window.NEXT_PUBLIC_N8N_CHAT_URL`)
 * 3. Giá trị fallback `FALLBACK_N8N_CHAT_URL` ('DÁN_CHAT_WEBHOOK_URL_N8N_VÀO_ĐÂY')
 *    (Khi chưa dán URL n8n thật, tự động chuyển sang `/api/chat-demo` để test tư vấn ngay mà không báo lỗi 404)
 */
async function resolveWebhookUrl() {
    if (typeof window !== 'undefined') {
        const inlineEnvUrl =
            window.NEXT_PUBLIC_N8N_CHAT_URL ||
            window.VITE_N8N_CHAT_URL ||
            window.N8N_CHAT_URL;
        if (isConfiguredUrl(inlineEnvUrl)) {
            return inlineEnvUrl.trim();
        }
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2500);
        const res = await fetch('/api/chat-config', {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
            const data = await res.json();
            if (isConfiguredUrl(data?.webhookUrl)) {
                return data.webhookUrl.trim();
            }
        }
    } catch {
        // Khi mở tĩnh hoặc chạy preview server nội bộ không có /api/chat-config -> chuyển sang fallback
    }

    if (isConfiguredUrl(FALLBACK_N8N_CHAT_URL)) {
        return FALLBACK_N8N_CHAT_URL.trim();
    }

    console.info(
        '[Preda Kicks AI] Chưa cấu hình NEXT_PUBLIC_N8N_CHAT_URL — đang dùng bộ tư vấn dự phòng /api/chat-demo. Hãy thêm NEXT_PUBLIC_N8N_CHAT_URL trên Vercel hoặc dán Chat URL n8n vào assets/js/N8nChatWidget.js dòng 11.'
    );
    return DEMO_RESPONDER_URL;
}

/**
 * Nạp hàm `createChat` từ bản cài đặt `@n8n/chat` nội bộ (`assets/vendor/n8n-chat/`),
 * tự động fallback sang CDN chính thức nếu cần.
 */
async function loadCreateChat() {
    try {
        const localModuleUrl = new URL('../vendor/n8n-chat/chat.bundle.es.js', import.meta.url).href;
        const mod = await import(localModuleUrl);
        if (typeof mod?.createChat === 'function') {
            return mod.createChat;
        }
    } catch {
        // Fallback sang jsDelivr CDN
    }

    const cdnMod = await import(CDN_BUNDLE_URL);
    return cdnMod.createChat;
}

const QUICK_SUGGESTIONS = [
    { label: '🧱 Giày cày sân bê tông', prompt: 'Tư vấn giày đánh sân bê tông outdoor bền tầm 2.5tr' },
    { label: '📏 Tư vấn size chân bè', prompt: 'Chân dài 26.5cm bè ngang thì mang size mấy?' },
    { label: '⚡ Giày hậu vệ PG/SG', prompt: 'Gợi ý top giày hậu vệ PG/SG bứt tốc đảo hướng' },
    { label: '💳 Cọc & đổi size 7 ngày', prompt: 'Quy trình đặt cọc, thanh toán 100% và đổi size thế nào?' },
];

function sendQuickPrompt(mountEl, promptText) {
    const textarea = mountEl.querySelector('.chat-inputs textarea, textarea');
    if (!textarea) return;

    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
    if (nativeSetter) {
        nativeSetter.call(textarea, promptText);
    } else {
        textarea.value = promptText;
    }
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();

    setTimeout(() => {
        const sendBtn = mountEl.querySelector('.chat-input-send-button, .chat-inputs button[type="submit"], .chat-inputs button:last-of-type');
        if (sendBtn && !sendBtn.disabled) {
            sendBtn.click();
        } else {
            textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        }
    }, 45);
}

function mountQuickSuggestionChips(mountEl) {
    const injectIfReady = () => {
        const footer = mountEl.querySelector('.chat-footer');
        if (!footer || footer.querySelector('.preda-chat-quick-chips')) return;

        const bar = document.createElement('div');
        bar.className = 'preda-chat-quick-chips';
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', 'Gợi ý câu hỏi nhanh');

        for (const item of QUICK_SUGGESTIONS) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'preda-chat-chip';
            chip.textContent = item.label;
            chip.addEventListener('click', () => sendQuickPrompt(mountEl, item.prompt));
            bar.appendChild(chip);
        }

        footer.prepend(bar);
    };

    injectIfReady();
    const observer = new MutationObserver(() => injectIfReady());
    observer.observe(mountEl, { childList: true, subtree: true });
}

/**
 * Khởi tạo N8nChatWidget an toàn phía client (chống khởi tạo trùng lặp 2 khung chat).
 */
export async function initN8nChatWidget() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return null;
    }

    // Singleton guard: đảm bảo không bao giờ render trùng lặp 2 khung chat
    if (window.__PREDA_N8N_CHAT_INSTANCE__ || window.__PREDA_N8N_CHAT_MOUNTING__) {
        return window.__PREDA_N8N_CHAT_INSTANCE__ || null;
    }
    window.__PREDA_N8N_CHAT_MOUNTING__ = true;

    try {
        let mountEl = document.querySelector(TARGET_SELECTOR);
        if (!mountEl) {
            mountEl = document.createElement('div');
            mountEl.id = 'n8n-chat';
            document.body.appendChild(mountEl);
        } else if (mountEl.childElementCount > 0) {
            window.__PREDA_N8N_CHAT_MOUNTING__ = false;
            return window.__PREDA_N8N_CHAT_INSTANCE__ || null;
        }

        const [createChat, webhookUrl] = await Promise.all([
            loadCreateChat(),
            resolveWebhookUrl(),
        ]);

        const instance = createChat({
            webhookUrl,
            target: TARGET_SELECTOR,
            mode: 'window',
            showWelcomeScreen: false,
            showWindowCloseButton: true,
            loadPreviousSession: true,
            chatInputKey: 'chatInput',
            chatSessionKey: 'sessionId',
            defaultLanguage: 'en',
            initialMessages: [
                'Chào bạn đến với Preda Kicks! 👟',
                'Bạn đang tìm giày đánh sân Indoor hay Outdoor? Nhắn cho mình vị trí thi đấu và form chân để mình tư vấn nhé!',
            ],
            i18n: {
                en: {
                    title: 'Preda Kicks AI 🏀',
                    subtitle: 'Tư vấn chọn giày, size & vị trí thi đấu 24/7',
                    footer: '',
                    getStarted: 'Bắt đầu trò chuyện',
                    inputPlaceholder: 'Nhập câu hỏi về mẫu giày, size...',
                    closeButtonTooltip: 'Đóng khung chat',
                },
            },
        });

        window.__PREDA_N8N_CHAT_INSTANCE__ = instance;
        mountQuickSuggestionChips(mountEl);
        return instance;
    } catch (error) {
        console.error('[Preda Kicks AI] Không thể khởi tạo khung chat n8n:', error);
        return null;
    } finally {
        window.__PREDA_N8N_CHAT_MOUNTING__ = false;
    }
}

// Tự động mount khi trang tải xong phía trình duyệt
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initN8nChatWidget();
        }, { once: true });
    } else {
        initN8nChatWidget();
    }
}
