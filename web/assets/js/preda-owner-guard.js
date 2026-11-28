/**
 * PREDA KICKS — OWNER PRIVACY GUARD
 * Ẩn hoàn toàn nút Thống Kê Web (GA4), Heatmap và Quản Trị Kho khỏi khách hàng.
 * Chỉ Chủ Shop mới có thể mở khóa bằng tổ hợp phím Ctrl + Shift + A (hoặc ?admin=1)
 * và nhập mã PIN được xác thực phía máy chủ (/api/admin-auth).
 */
(() => {
    'use strict';

    const SESSION_KEY = 'preda_owner_auth_v1';

    function isUnlocked() {
        try {
            return sessionStorage.getItem(SESSION_KEY) === '1';
        } catch {
            return false;
        }
    }

    function applyVisibility() {
        const unlocked = isUnlocked();
        document.body.classList.toggle('preda-owner-unlocked', unlocked);
        const dock = document.querySelector('.floating-analytics-dock');
        if (dock) {
            if (unlocked) {
                dock.removeAttribute('hidden');
                dock.style.display = 'flex';
                if (!dock.querySelector('.btn-floating-owner-lock')) {
                    const lockBtn = document.createElement('button');
                    lockBtn.type = 'button';
                    lockBtn.className = 'btn-floating-web-stats btn-floating-owner-lock';
                    lockBtn.title = 'Khóa & ẩn bảng công cụ Chủ Shop';
                    lockBtn.innerHTML = '<i class="fas fa-lock"></i><span>Ẩn</span>';
                    lockBtn.addEventListener('click', lockOwnerMode);
                    dock.appendChild(lockBtn);
                }
            } else {
                dock.setAttribute('hidden', '');
                dock.style.display = 'none';
            }
        }
    }

    function lockOwnerMode() {
        try {
            sessionStorage.removeItem(SESSION_KEY);
        } catch {}
        if (window.PredaAnalytics?.isHeatmapActive?.() && typeof originalToggleHeatmap === 'function') {
            originalToggleHeatmap();
        }
        if (typeof window.closeWebStatsModal === 'function') {
            window.closeWebStatsModal();
        }
        applyVisibility();
        if (typeof window.showToast === 'function') {
            window.showToast('🔒 Đã khóa chế độ Chủ Shop — khách hàng không thể thấy nút Thống Kê.');
        }
    }

    async function promptOwnerUnlock() {
        if (isUnlocked()) {
            applyVisibility();
            if (typeof originalOpenWebStats === 'function') {
                originalOpenWebStats();
            }
            return true;
        }

        const pin = window.prompt('🔐 Khu vực riêng của Chủ Shop Preda Kicks.\nVui lòng nhập mã PIN quản trị:');
        if (!pin) return false;

        try {
            const res = await fetch('/api/admin-auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pin: pin.trim() }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.ok) {
                try {
                    sessionStorage.setItem(SESSION_KEY, '1');
                } catch {}
                applyVisibility();
                if (typeof window.showToast === 'function') {
                    window.showToast('🔓 Đã mở khóa chế độ Chủ Shop (GA4 & Heatmap). Tự khóa khi đóng tab.');
                }
                return true;
            }
        } catch {
            // Lỗi mạng
        }

        if (typeof window.showToast === 'function') {
            window.showToast('❌ Mã PIN Chủ Shop không chính xác.');
        } else {
            window.alert('❌ Mã PIN Chủ Shop không chính xác.');
        }
        return false;
    }

    // Bọc bảo vệ các hàm mở thống kê / heatmap / kho để khách không thể gọi trái phép
    const originalOpenWebStats = window.openWebStatsModal;
    const originalToggleHeatmap = window.toggleClickHeatmap;
    const originalOpenInventory = window.openInventoryAdminModal;

    if (typeof originalOpenWebStats === 'function') {
        window.openWebStatsModal = function guardedOpenWebStats(...args) {
            if (!isUnlocked()) return;
            return originalOpenWebStats.apply(this, args);
        };
    }

    if (typeof originalToggleHeatmap === 'function') {
        window.toggleClickHeatmap = function guardedToggleHeatmap(...args) {
            if (!isUnlocked()) return;
            return originalToggleHeatmap.apply(this, args);
        };
    }

    if (typeof originalOpenInventory === 'function') {
        window.openInventoryAdminModal = function guardedOpenInventory(...args) {
            if (!isUnlocked()) {
                promptOwnerUnlock().then(ok => {
                    if (ok) originalOpenInventory.apply(this, args);
                });
                return;
            }
            return originalOpenInventory.apply(this, args);
        };
    }

    // Phím tắt bí mật cho Chủ Shop: Ctrl + Shift + A
    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
            e.preventDefault();
            promptOwnerUnlock();
        }
    });

    // Hỗ trợ mở khóa qua URL bí mật ?admin=1 (vẫn yêu cầu nhập mã PIN)
    function init() {
        applyVisibility();
        const params = new URLSearchParams(window.location.search);
        if (params.get('admin') === '1' && !isUnlocked()) {
            setTimeout(() => {
                promptOwnerUnlock();
            }, 400);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
