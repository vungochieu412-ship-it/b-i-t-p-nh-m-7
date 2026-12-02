/**
 * N8nChatWidget — Preda Kicks AI Basketball Assistant
 * Tích hợp @n8n/chat (mode: 'window') xuyên suốt toàn bộ website Preda Kicks.
 *
 * CÁCH CẤU HÌNH WEBHOOK URL TỪ NODE "CHAT TRIGGER" CỦA N8N:
 * - Cách 1 (Khuyên dùng trên Vercel): Thêm biến môi trường `NEXT_PUBLIC_N8N_CHAT_URL`
 *   trong Vercel Dashboard -> Settings -> Environment Variables (được đọc tự động qua `/api/chat-config`).
 * - Cách 2 (Dán trực tiếp trong code): Thay thế giá trị hằng số `FALLBACK_N8N_CHAT_URL` ngay dòng bên dưới.
 */

import { trackOpenAiChatbot } from './analytics.js';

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

function markLenisPrevent(el) {
    if (!el) return;
    el.setAttribute('data-lenis-prevent', '');
    el.setAttribute('data-lenis-prevent-wheel', '');
    el.setAttribute('data-lenis-prevent-touch', '');
}

function closeChatWindow(mountEl) {
    const chatWin = mountEl.querySelector('.chat-window');
    const toggleBtn = mountEl.querySelector('.chat-window-toggle');
    if (!chatWin || !toggleBtn) return;
    const isVisible = window.getComputedStyle(chatWin).display !== 'none';
    if (isVisible) {
        toggleBtn.click();
    }
}

function enhanceChatUX(mountEl) {
    markLenisPrevent(mountEl);

    const bindAll = () => {
        // 1. Bảo vệ vùng cuộn dọc đoạn chat khỏi Lenis Smooth Scroll
        const chatWin = mountEl.querySelector('.chat-window');
        const chatBody = mountEl.querySelector('.chat-body');
        markLenisPrevent(chatWin);
        markLenisPrevent(chatBody);

        if (chatBody && !chatBody.dataset.predaScrollBound) {
            chatBody.dataset.predaScrollBound = '1';
            chatBody.addEventListener('wheel', (e) => {
                e.stopPropagation();
            }, { passive: true });
            chatBody.addEventListener('touchmove', (e) => {
                e.stopPropagation();
            }, { passive: true });
        }

        // 2. Sửa nút X (.chat-close-button) — trong @n8n/chat@1.48.6 ChatWindow chưa đăng ký event 'close'
        const closeBtn = mountEl.querySelector('.chat-close-button');
        if (closeBtn && !closeBtn.dataset.predaCloseBound) {
            closeBtn.dataset.predaCloseBound = '1';
            closeBtn.setAttribute('type', 'button');
            closeBtn.setAttribute('aria-label', 'Đóng khung chat');
            closeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                closeChatWindow(mountEl);
            });
        }

        // 2.5. Theo dõi sự kiện mở khung chat AI n8n cho GA4 (`open_ai_chatbot`)
        // Dùng capture phase trên mountEl để đọc trạng thái đóng/mở TRƯỚC khi Vue handler của @n8n/chat toggle DOM
        if (!mountEl.dataset.predaGaOpenBound) {
            mountEl.dataset.predaGaOpenBound = '1';
            mountEl.addEventListener('click', (e) => {
                if (!e.target?.closest?.('.chat-window-toggle')) return;
                const winBefore = mountEl.querySelector('.chat-window');
                const wasClosed = !winBefore || window.getComputedStyle(winBefore).display === 'none';
                setTimeout(() => {
                    const winAfter = mountEl.querySelector('.chat-window');
                    const isNowOpen = Boolean(winAfter && window.getComputedStyle(winAfter).display !== 'none');
                    if (wasClosed && isNowOpen) {
                        trackOpenAiChatbot({ trigger_source: 'n8n_chat_toggle' });
                    }
                }, 80);
            }, { capture: true });
        }

        // 3. Dải gợi ý tin nhắn kéo ngang mượt (nút < >, kéo chuột, lăn chuột ngang, vuốt tay & thanh trượt)
        const footer = mountEl.querySelector('.chat-footer');
        if (footer && !footer.querySelector('.preda-chat-quick-wrap')) {
            const wrap = document.createElement('div');
            wrap.className = 'preda-chat-quick-wrap';
            markLenisPrevent(wrap);

            const prevBtn = document.createElement('button');
            prevBtn.type = 'button';
            prevBtn.className = 'preda-chat-chips-nav preda-chat-chips-nav--prev';
            prevBtn.setAttribute('aria-label', 'Xem gợi ý phía trước');
            prevBtn.innerHTML = '&#8249;';

            const nextBtn = document.createElement('button');
            nextBtn.type = 'button';
            nextBtn.className = 'preda-chat-chips-nav preda-chat-chips-nav--next';
            nextBtn.setAttribute('aria-label', 'Xem thêm gợi ý phía sau');
            nextBtn.innerHTML = '&#8250;';

            const bar = document.createElement('div');
            bar.className = 'preda-chat-quick-chips';
            bar.setAttribute('role', 'group');
            bar.setAttribute('aria-label', 'Gợi ý câu hỏi nhanh');
            markLenisPrevent(bar);

            let isPointerDown = false;
            let dragged = false;
            let startX = 0;
            let startScrollLeft = 0;

            for (const item of QUICK_SUGGESTIONS) {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'preda-chat-chip';
                chip.textContent = item.label;
                chip.addEventListener('click', (e) => {
                    if (dragged) {
                        e.preventDefault();
                        e.stopPropagation();
                        return;
                    }
                    sendQuickPrompt(mountEl, item.prompt);
                });
                bar.appendChild(chip);
            }

            const updateNavButtons = () => {
                const maxScroll = Math.max(0, bar.scrollWidth - bar.clientWidth);
                prevBtn.disabled = bar.scrollLeft <= 2;
                nextBtn.disabled = maxScroll <= 2 || bar.scrollLeft >= maxScroll - 2;
            };

            prevBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                bar.scrollBy({ left: -180, behavior: 'smooth' });
            });
            nextBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                bar.scrollBy({ left: 180, behavior: 'smooth' });
            });

            // Lăn chuột trên dải gợi ý -> trượt ngang mượt sang trái/phải
            bar.addEventListener('wheel', (e) => {
                const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                if (delta !== 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    bar.scrollLeft += delta;
                    updateNavButtons();
                }
            }, { passive: false });

            // Giữ chuột trái kéo ngang mượt trên máy tính (Click & Drag-to-Scroll)
            bar.addEventListener('mousedown', (e) => {
                if (e.button !== 0) return;
                isPointerDown = true;
                dragged = false;
                startX = e.clientX;
                startScrollLeft = bar.scrollLeft;
                bar.classList.add('is-dragging');
            });

            const onMouseMove = (e) => {
                if (!isPointerDown) return;
                const dx = e.clientX - startX;
                if (Math.abs(dx) > 5) {
                    dragged = true;
                }
                if (dragged) {
                    e.preventDefault();
                    bar.scrollLeft = startScrollLeft - dx;
                    updateNavButtons();
                }
            };

            const onMouseUp = () => {
                if (!isPointerDown) return;
                isPointerDown = false;
                bar.classList.remove('is-dragging');
                setTimeout(() => { dragged = false; }, 60);
            };

            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);

            bar.addEventListener('scroll', updateNavButtons, { passive: true });
            bar.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });

            wrap.appendChild(prevBtn);
            wrap.appendChild(bar);
            wrap.appendChild(nextBtn);
            footer.prepend(wrap);

            requestAnimationFrame(updateNavButtons);
            setTimeout(updateNavButtons, 250);
            window.addEventListener('resize', updateNavButtons, { passive: true });
            if (typeof ResizeObserver !== 'undefined') {
                const ro = new ResizeObserver(() => updateNavButtons());
                ro.observe(bar);
            }
            const toggleBtn = mountEl.querySelector('.chat-window-toggle');
            if (toggleBtn && !toggleBtn.dataset.predaChipsSync) {
                toggleBtn.dataset.predaChipsSync = '1';
                toggleBtn.addEventListener('click', () => {
                    setTimeout(updateNavButtons, 60);
                    setTimeout(updateNavButtons, 260);
                });
            }
        }
    };

    // Cho phép nhấn phím ESC để đóng khung chat khi đang thao tác trong chat
    if (!mountEl.dataset.predaEscBound) {
        mountEl.dataset.predaEscBound = '1';
        mountEl.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                closeChatWindow(mountEl);
            }
        });
    }

    bindAll();
    const observer = new MutationObserver(() => bindAll());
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
                    subtitle: 'Tư vấn giày bóng rổ & hỏi đáp AI 24/7',
                    footer: '',
                    getStarted: 'Bắt đầu trò chuyện',
                    inputPlaceholder: 'Hỏi về mẫu giày, size hoặc bất kỳ câu hỏi nào...',
                    closeButtonTooltip: 'Đóng khung chat',
                },
            },
        });

        window.__PREDA_N8N_CHAT_INSTANCE__ = instance;
        enhanceChatUX(mountEl);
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
