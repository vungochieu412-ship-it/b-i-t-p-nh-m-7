/**
 * Preda Kicks — Google Analytics 4 (GA4) Helper & SPA Hash Route Tracker
 *
 * Kiến trúc dự án: Static HTML + Vanilla ES Modules + Vercel Serverless API.
 * - Tự động đọc Measurement ID từ biến môi trường Vercel qua `/api/analytics-config`
 *   (hỗ trợ `NEXT_PUBLIC_GA_ID`, hoặc gán trực tiếp `window.NEXT_PUBLIC_GA_ID` khi test).
 * - Chỉ kích hoạt & tải `gtag.js` bất đồng bộ (`async`) khi Measurement ID hợp lệ (bắt đầu bằng `G-`,
 *   không phải chuỗi mẫu `G-XXXXXXXXXX`).
 * - Chống nạp trùng script & chống bắn trùng `page_view` (an toàn cả khi khởi tạo lại nhiều lần).
 * - Tự động lắng nghe thay đổi Hash / History route (`#home`, `#kicks`, `#kicks-hub`, `#quiz`, `#order`, `#community`).
 */

const GA4_ID_REGEX = /^G-[A-Z0-9]{6,}$/i;
const PLACEHOLDER_REGEX = /^G-X+$/i;
const CONFIG_ENDPOINT = '/api/analytics-config';
const MAX_PENDING_EVENTS = 50;

const VIEW_TITLE_MAP = {
    home: 'Trang Chủ',
    kicks: 'Kho Giày Bóng Rổ',
    'kicks-hub': 'Kho Giày Bóng Rổ',
    'latest-drops': 'Giày Mới Về',
    quiz: 'Tư Vấn Chọn Giày & Size',
    order: 'Đặt Cọc & Thanh Toán',
    community: 'Cộng Đồng Baller',
};

function getGlobalState() {
    if (typeof window === 'undefined') return null;
    if (!window.__PREDA_GA4_STATE__) {
        window.__PREDA_GA4_STATE__ = {
            initialized: false,
            initializing: false,
            ready: false,
            disabled: false,
            measurementId: '',
            scriptInjected: false,
            routeHooksBound: false,
            ctaDelegationBound: false,
            lastPagePath: '',
            lastPageTimestamp: 0,
            pendingQueue: [],
            chatbotOpenCount: 0,
        };
    }
    return window.__PREDA_GA4_STATE__;
}

/**
 * Kiểm tra GA4 Measurement ID hợp lệ (bắt đầu bằng `G-`, không phải placeholder `G-XXXXXXXXXX`).
 */
export function isValidGaId(id) {
    if (typeof id !== 'string') return false;
    const trimmed = id.trim();
    return GA4_ID_REGEX.test(trimmed) && !PLACEHOLDER_REGEX.test(trimmed);
}

function sanitizeParams(params = {}) {
    const clean = {};
    if (!params || typeof params !== 'object') return clean;
    for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null || value === '') continue;
        clean[key] = value;
    }
    return clean;
}

function parsePriceNumber(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
    const digits = String(val || '').replace(/[^0-9]/g, '');
    return digits ? parseInt(digits, 10) : 0;
}

function buildCurrentPagePath() {
    if (typeof window === 'undefined') return '/';
    const pathname = window.location.pathname || '/';
    const search = window.location.search || '';
    const hash = window.location.hash || '#home';
    return `${pathname}${search}${hash}`;
}

function buildPageTitleFromHash(hashStr) {
    const cleanHash = String(hashStr || '').replace(/^#/, '').toLowerCase() || 'home';
    const label = VIEW_TITLE_MAP[cleanHash];
    return label ? `Preda Kicks — ${label}` : document.title || 'Preda Kicks';
}

async function resolveMeasurementId() {
    if (typeof window === 'undefined') return '';

    // 1. Ưu tiên biến inline (nếu có gắn thủ công khi test local)
    const inlineId =
        window.NEXT_PUBLIC_GA_ID ||
        window.VITE_GA_ID ||
        window.GA_MEASUREMENT_ID ||
        document.querySelector('meta[name="ga-measurement-id"]')?.getAttribute('content') ||
        '';
    if (isValidGaId(inlineId)) {
        return inlineId.trim().toUpperCase();
    }

    // 2. Lấy runtime env từ Vercel Serverless (`/api/analytics-config`)
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const res = await fetch(CONFIG_ENDPOINT, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
            const data = await res.json();
            if (isValidGaId(data?.measurementId)) {
                return data.measurementId.trim().toUpperCase();
            }
        }
    } catch {
        // Khi mở file HTML tĩnh hoặc server nội bộ không có /api/analytics-config -> bỏ qua an toàn
    }

    return '';
}

function injectGtagScript(measurementId) {
    const state = getGlobalState();
    if (!state || state.scriptInjected) return;

    const existingScript = document.querySelector(
        `script[src^="https://www.googletagmanager.com/gtag/js"]`
    );

    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
        window.gtag = function gtag() {
            window.dataLayer.push(arguments);
        };
    }

    if (!existingScript) {
        const script = document.createElement('script');
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
        script.dataset.predaGa4 = measurementId;
        document.head.appendChild(script);
    }

    state.scriptInjected = true;
    window.gtag('js', new Date());
    // Tắt auto page_view mặc định để chủ động ghi nhận chính xác cả hash route (#home, #kicks...) không trùng lặp
    window.gtag('config', measurementId, {
        send_page_view: false,
        anonymize_ip: true,
    });
}

function flushPendingEvents() {
    const state = getGlobalState();
    if (!state || !state.ready || typeof window.gtag !== 'function') return;
    while (state.pendingQueue.length > 0) {
        const item = state.pendingQueue.shift();
        if (!item) continue;
        try {
            window.gtag('event', item.eventName, item.params);
        } catch {
            // Bỏ qua lỗi mạng/adblock
        }
    }
}

/**
 * Hàm tiện ích trung tâm: Gửi Custom Event lên GA4 an toàn.
 * - Kiểm tra `typeof window !== 'undefined' && typeof window.gtag === 'function'`.
 * - Nếu GA4 đang trong quá trình khởi tạo (<200ms đầu), xếp vào hàng đợi tạm và gửi ngay khi sẵn sàng.
 * - Nếu chưa cấu hình Measurement ID hợp lệ, không phát sinh lỗi.
 */
export function trackEvent(eventName, params = {}) {
    if (typeof window === 'undefined' || !eventName || typeof eventName !== 'string') {
        return false;
    }

    const state = getGlobalState();
    const cleanParams = sanitizeParams(params);

    if (state?.disabled) {
        return false;
    }

    if (typeof window.gtag === 'function' && state?.ready) {
        try {
            window.gtag('event', eventName, cleanParams);
            return true;
        } catch {
            return false;
        }
    }

    // Nếu GA4 chưa khởi tạo xong thì đưa vào hàng đợi tạm
    if (state && !state.disabled && state.pendingQueue.length < MAX_PENDING_EVENTS) {
        state.pendingQueue.push({ eventName, params: cleanParams });
    }
    return false;
}

/**
 * Ghi nhận `page_view` cho SPA & Hash route (có chống trùng lặp khi sự kiện bắn đúp).
 */
export function trackPageView(customPath, customTitle) {
    if (typeof window === 'undefined') return false;
    const state = getGlobalState();
    if (!state || state.disabled) return false;

    const pagePath = customPath || buildCurrentPagePath();
    const now = Date.now();

    // Chống gửi đúp cùng 1 route trong thời gian ngắn (hashchange + pushState + popstate)
    if (state.lastPagePath === pagePath && now - state.lastPageTimestamp < 500) {
        return false;
    }

    state.lastPagePath = pagePath;
    state.lastPageTimestamp = now;

    const hashPart = pagePath.includes('#') ? pagePath.slice(pagePath.indexOf('#')) : window.location.hash;
    const pageTitle = customTitle || buildPageTitleFromHash(hashPart);

    return trackEvent('page_view', {
        page_path: pagePath,
        page_location: window.location.href,
        page_title: pageTitle,
    });
}

function bindRouteTrackingHooks() {
    const state = getGlobalState();
    if (!state || state.routeHooksBound || typeof window === 'undefined') return;
    state.routeHooksBound = true;

    const onRouteChange = () => {
        // Đợi microtask để location.hash & document.title cập nhật đầy đủ
        setTimeout(() => trackPageView(), 0);
    };

    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);

    // Lắng nghe cả `history.pushState` (vì navigateToView đổi hash bằng history.pushState)
    if (typeof window.history !== 'undefined') {
        const originalPushState = window.history.pushState;
        if (typeof originalPushState === 'function' && !originalPushState.__predaGa4Wrapped) {
            const wrappedPush = function (...args) {
                const res = originalPushState.apply(this, args);
                onRouteChange();
                return res;
            };
            wrappedPush.__predaGa4Wrapped = true;
            window.history.pushState = wrappedPush;
        }
    }
}

function bindGlobalOrderCtaDelegation() {
    const state = getGlobalState();
    if (!state || state.ctaDelegationBound || typeof document === 'undefined') return;
    state.ctaDelegationBound = true;

    document.addEventListener(
        'click',
        (event) => {
            const target = event.target?.closest?.('a, button');
            if (!target) return;

            // Bỏ qua các nút trong bảng thống kê nội bộ của chủ shop
            if (target.closest('#webStatsModal, .floating-analytics-dock, .heatmap-hud-ribbon')) return;

            const href = (target.getAttribute('href') || '').trim();
            const text = (target.innerText || target.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
            const id = target.id || '';

            // 1. Click link Messenger / Fanpage
            if (/facebook\.com\/messages|m\.me\//i.test(href)) {
                trackClickOrderCta({
                    cta_channel: 'messenger',
                    cta_location: id || target.closest('section, header, footer, .modal-overlay')?.id || 'page',
                    cta_text: text || 'Nhắn shop Messenger',
                    destination_url: href,
                });
                return;
            }

            // 2. Click link Zalo
            if (/zalo\.me\//i.test(href)) {
                trackClickOrderCta({
                    cta_channel: 'zalo',
                    cta_location: id || target.closest('section, header, footer, .modal-overlay')?.id || 'page',
                    cta_text: text || 'Nhắn Zalo shop',
                    destination_url: href,
                });
                return;
            }

            // 3. Click Hotline điện thoại
            if (/^tel:/i.test(href)) {
                trackClickOrderCta({
                    cta_channel: 'phone',
                    cta_location: id || target.closest('section, header, footer')?.id || 'page',
                    cta_text: text || href,
                    destination_url: href,
                });
                return;
            }

            // 4. Click điều hướng trực tiếp sang trang Đặt hàng / Form cọc (#order)
            if (href === '#order' && !target.closest('.nav-pill-capsule, .mobile-nav-list')) {
                trackClickOrderCta({
                    cta_channel: 'order_form',
                    cta_location: id || target.closest('section, header, footer')?.id || 'cta_banner',
                    cta_text: text || 'Đặt cọc ngay',
                });
            }
        },
        true
    );
}

// ============================================================================
// CÁC HÀM ĐO LƯỜNG HÀNH VI MUA GIÀY BÓNG RỔ (PREDA KICKS ECOMMERCE EVENTS)
// ============================================================================

/**
 * 1. `view_item`: Khách bấm xem chi tiết 1 đôi giày
 */
export function trackViewItem(shoe = {}) {
    const price = parsePriceNumber(shoe.priceVal ?? shoe.priceDisplay ?? shoe.price);
    const brand = String(shoe.brandDisplay || shoe.brand || 'PREDA KICKS').toUpperCase();
    const category = shoe.surface === 'outdoor'
        ? 'Outdoor Basketball Shoes'
        : shoe.surface === 'indoor'
            ? 'Indoor Basketball Shoes'
            : (shoe.courtTag || 'Basketball Shoes');

    return trackEvent('view_item', {
        currency: 'VND',
        value: price,
        item_id: String(shoe.id || ''),
        item_name: shoe.name || 'Giày bóng rổ Preda Kicks',
        item_brand: brand,
        item_category: category,
        items: [
            {
                item_id: String(shoe.id || ''),
                item_name: shoe.name || 'Giày bóng rổ Preda Kicks',
                item_brand: brand,
                item_category: category,
                price,
                quantity: 1,
            },
        ],
    });
}

/**
 * 2. `add_to_cart`: Khách thêm đôi giày vào danh sách chọn / giỏ yêu thích để mua
 */
export function trackAddToCart(shoe = {}, extra = {}) {
    const price = parsePriceNumber(shoe.priceVal ?? shoe.priceDisplay ?? shoe.price);
    const brand = String(shoe.brandDisplay || shoe.brand || 'PREDA KICKS').toUpperCase();
    const category = shoe.surface === 'outdoor' ? 'Outdoor Basketball Shoes' : 'Indoor Basketball Shoes';

    return trackEvent('add_to_cart', {
        currency: 'VND',
        value: price,
        item_id: String(shoe.id || ''),
        item_name: shoe.name || 'Giày bóng rổ Preda Kicks',
        item_brand: brand,
        item_category: category,
        source: extra.source || 'wishlist_cart',
        size: extra.size || undefined,
        items: [
            {
                item_id: String(shoe.id || ''),
                item_name: shoe.name || 'Giày bóng rổ Preda Kicks',
                item_brand: brand,
                item_category: category,
                item_variant: extra.size ? `EU ${extra.size}` : undefined,
                price,
                quantity: 1,
            },
        ],
    });
}

/**
 * 3. `begin_checkout`: Khách chuyển sang bước tạo đơn / quét mã VietQR thanh toán cọc
 */
export function trackBeginCheckout(payload = {}) {
    const price = parsePriceNumber(payload.value ?? payload.priceVal ?? payload.priceDisplay ?? payload.price);
    const depositVal = parsePriceNumber(payload.deposit_value ?? payload.depositVal ?? payload.depositDisplay);
    const itemName = payload.item_name || payload.shoeName || payload.name || 'Giày bóng rổ Preda Kicks';
    const itemBrand = String(payload.item_brand || payload.brand || 'PREDA KICKS').toUpperCase();

    return trackEvent('begin_checkout', {
        currency: 'VND',
        value: price,
        deposit_value: depositVal || undefined,
        deposit_percent: payload.deposit_percent || undefined,
        checkout_source: payload.checkout_source || 'quick_order_modal',
        items: [
            {
                item_id: String(payload.item_id || payload.id || ''),
                item_name: itemName,
                item_brand: itemBrand,
                item_variant: payload.size ? `EU ${payload.size}` : undefined,
                price,
                quantity: payload.quantity || 1,
            },
        ],
    });
}

/**
 * 4. `click_order_cta`: Khách bấm nút Đặt mua / Liên hệ Messenger / Zalo / Hotline / Form đặt hàng
 */
export function trackClickOrderCta(payload = {}) {
    const value = parsePriceNumber(payload.value ?? payload.priceDisplay);
    return trackEvent('click_order_cta', {
        cta_channel: payload.cta_channel || 'unknown',
        cta_location: payload.cta_location || 'page',
        cta_text: payload.cta_text || undefined,
        item_name: payload.item_name || undefined,
        size: payload.size || undefined,
        deposit_percent: payload.deposit_percent || undefined,
        value: value || undefined,
        currency: value ? 'VND' : undefined,
        destination_url: payload.destination_url || undefined,
    });
}

/**
 * 5. `select_shoe_filter`: Khách lọc giày theo hãng, cầu thủ, mặt sân Indoor/Outdoor, giá, phân loại, tìm kiếm
 */
export function trackSelectShoeFilter(payload = {}) {
    return trackEvent('select_shoe_filter', {
        filter_type: payload.filter_type || 'combined',
        filter_value: payload.filter_value || 'all',
        active_brand: payload.active_brand || 'all',
        active_player: payload.active_player || 'all',
        active_court: payload.active_court || 'all',
        active_price: payload.active_price || 'all',
        active_drop_type: payload.active_drop_type || 'all',
        search_query: payload.search_query || undefined,
        result_count: typeof payload.result_count === 'number' ? payload.result_count : undefined,
    });
}

/**
 * 6. `open_ai_chatbot`: Khách bấm mở khung chat AI n8n (`N8nChatWidget`)
 */
export function trackOpenAiChatbot(payload = {}) {
    const state = getGlobalState();
    if (state) state.chatbotOpenCount += 1;

    return trackEvent('open_ai_chatbot', {
        trigger_source: payload.trigger_source || 'chat_toggle_button',
        page_hash: typeof window !== 'undefined' ? (window.location.hash || '#home') : '#home',
        open_count: state ? state.chatbotOpenCount : 1,
    });
}

/**
 * Khởi tạo GA4 an toàn (idempotent — chạy đúng 1 lần duy nhất).
 */
export async function initGA4() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return { enabled: false, measurementId: '' };
    }

    const state = getGlobalState();
    if (state.initialized || state.initializing) {
        return { enabled: state.ready, measurementId: state.measurementId };
    }
    state.initializing = true;

    try {
        bindRouteTrackingHooks();
        bindGlobalOrderCtaDelegation();

        const measurementId = await resolveMeasurementId();
        if (!isValidGaId(measurementId)) {
            state.disabled = true;
            state.ready = false;
            state.pendingQueue = [];
            return { enabled: false, measurementId: '' };
        }

        state.measurementId = measurementId;
        injectGtagScript(measurementId);
        state.ready = true;
        state.initialized = true;

        // Gửi page_view ban đầu & xả hàng đợi các event sớm
        trackPageView();
        flushPendingEvents();

        return { enabled: true, measurementId };
    } finally {
        state.initializing = false;
    }
}

// Expose toàn cục cho inline script trong PREDA-KICKS-GUI-BAN-BE_3.html
if (typeof window !== 'undefined') {
    window.trackEvent = trackEvent;
    window.PredaGA4 = {
        initGA4,
        isValidGaId,
        trackEvent,
        trackPageView,
        trackViewItem,
        trackAddToCart,
        trackBeginCheckout,
        trackClickOrderCta,
        trackSelectShoeFilter,
        trackOpenAiChatbot,
        getStatus: () => {
            const s = getGlobalState();
            return s ? { enabled: s.ready, measurementId: s.measurementId, disabled: s.disabled } : { enabled: false };
        },
    };

    // Tự động khởi tạo sớm mà không chặn luồng render chính
    initGA4();
}
