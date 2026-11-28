(() => {
    'use strict';

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const previewEnabled = new URLSearchParams(location.search).get('preview3d') === '1';
    const byId = id => document.getElementById(id);
    const state = { shoe: null, mode: '3d', loaded: false, auto: false, epoch: 0, viewer: null, url: null, abort: null, timer: null, angles: { x: 0, y: 0, z: 0 }, generated: false, toe: 1 };
    const GENERATED_NOTE = 'MÔ HÌNH 3D DỰNG TỪ ẢNH SẢN PHẨM • Một số mặt là mô phỏng';
    // Nhãn theo đúng số ảnh thật đã dùng (catalog-3d.js: photoViews / simulatedFaces).
    function generatedNote(asset) {
        const photos = asset?.photoViews?.length || 0;
        if (!photos) return GENERATED_NOTE;
        if (photos === 1) return 'MÔ HÌNH 3D TỪ 1 ẢNH SẢN PHẨM (MẶT NGOÀI) • Các mặt khác là mô phỏng';
        const simulated = asset.simulatedFaces || [];
        const tail = simulated.length ? simulated.join(', ').replace(/^./, c => c.toUpperCase()) + ' là mô phỏng' : 'Đủ 5 mặt chính';
        return `MÔ HÌNH 3D TỪ ${photos} ẢNH SẢN PHẨM • ${tail}`;
    }
    const PREVIEW_NOTE = 'BẢN XEM THỬ • Chưa đối chiếu với mẫu giày đang chọn';
    // Mặt ngoài của giày luôn hướng +Z; toe = +1 nếu mũi giày hướng +X, -1 nếu hướng -X.
    const homeOrbit = () => `${state.toe * 30}deg 75deg 105%`;
    // Xoay tự do dừng ở ngang mặt sàn: nhìn từ dưới sàn lên thì mặt đế trông như một "mảng" phẳng loang ra và mất bóng đổ.
    // Chỉ nút "Mặt đế" mới cho camera xuống dưới. Bán kính tối thiểu 'auto' (model-viewer tính theo kích thước từng mẫu):
    // trước đây '35%' của giá trị đó (~0,13 m) nhỏ hơn bán kính khối giày (~0,18 m) nên camera chui được vào trong giày.
    const MIN_ORBIT = '-Infinity 0deg auto';
    const MAX_ORBIT = 'Infinity 90deg 250%';
    const MAX_ORBIT_SOLE = 'Infinity 180deg 250%';
    // tone-mapping 'neutral' (Khronos PBR Neutral, dành cho ảnh sản phẩm): ACES mặc định làm nhạt màu tươi,
    // ví dụ Ja 1 'Zombie' xanh chuối thành xanh bạc hà (ΔE 23 so với ảnh gốc, 'neutral' còn 3,7).
    let runtimePromise;
    let bound = false;

    function track(action, details = {}) {
        window.PredaAnalytics?.track('interact_3d_stage', { action, shoe_id: state.shoe?.id, shoe_name: state.shoe?.name, ...details });
    }

    function updateRotation() {
        const running = state.auto && state.loaded && state.mode === '3d' && !document.hidden;
        state.viewer?.toggleAttribute('auto-rotate', running);
        const button = byId('btnAutoRotate3D');
        if (button) {
            button.textContent = state.auto ? 'Dừng tự xoay' : 'Tự xoay 360°';
            button.setAttribute('aria-pressed', String(state.auto));
            button.classList.toggle('active', state.auto);
        }
    }

    function setStatus(kind, title, message) {
        byId('modal3DStageWrapper').dataset.modelState = kind;
        byId('preda3DStatusTitle').textContent = title;
        byId('preda3DStatusText').textContent = message;
        byId('preda3DEmpty').hidden = kind === 'ready';
        byId('preda3DModelHost').hidden = kind !== 'ready';
        byId('preda3DProgress').hidden = kind !== 'loading';
        const badge = byId('preda3DPreviewBadge');
        badge.hidden = kind !== 'ready' || !(state.preview || state.generated);
        badge.textContent = state.preview ? PREVIEW_NOTE : generatedNote(state.asset);
        badge.dataset.kind = state.preview ? 'preview' : 'generated';
        byId('modal3DStage').setAttribute('aria-busy', String(kind === 'loading'));
        document.querySelectorAll('[data-model-control]').forEach(control => { control.disabled = !state.loaded; });
        updateRotation();
    }

    function clearModel() {
        state.epoch += 1;
        state.abort?.abort();
        state.abort = null;
        clearTimeout(state.timer);
        state.viewer?.removeAttribute('auto-rotate');
        state.viewer?.removeAttribute('src');
        state.viewer?.remove();
        state.viewer = null;
        state.loaded = false;
        state.auto = false;
        if (state.url) URL.revokeObjectURL(state.url);
        state.url = null;
    }

    function ensureRuntime() {
        if (customElements.get('model-viewer')) return Promise.resolve();
        if (runtimePromise) return runtimePromise;
        runtimePromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.type = 'module';
            script.src = location.protocol === 'file:'
                ? 'https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js'
                : 'assets/vendor/model-viewer-3.5.0.min.js';
            const timeout = setTimeout(() => fail(), 20000);
            function fail() {
                clearTimeout(timeout);
                script.remove();
                runtimePromise = null;
                reject(new Error('Không tải được bộ xem 3D. Kiểm tra kết nối rồi thử lại.'));
            }
            script.onerror = fail;
            customElements.whenDefined('model-viewer').then(() => {
                clearTimeout(timeout);
                // Mặc định model-viewer hạ độ phân giải render tới 50% khi khung hình chậm -> texture bị mờ.
                customElements.get('model-viewer').minimumRenderScale = 1;
                resolve();
            });
            document.head.append(script);
        });
        return runtimePromise;
    }

    function inspectGLB(buffer) {
        const data = new DataView(buffer);
        if (buffer.byteLength < 20 || data.getUint32(0, true) !== 0x46546c67 || data.getUint32(4, true) !== 2 || data.getUint32(8, true) !== buffer.byteLength) {
            throw new Error('File không phải GLB 2.0 hợp lệ.');
        }
        const jsonLength = data.getUint32(12, true);
        if (data.getUint32(16, true) !== 0x4e4f534a || jsonLength > buffer.byteLength - 20) throw new Error('GLB thiếu phần mô tả hình học.');
        const model = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)).trim());
        if (model.asset?.version !== '2.0') throw new Error('Cần mô hình glTF phiên bản 2.0.');
        const primitives = (model.meshes || []).flatMap(mesh => mesh.primitives || []);
        const positions = primitives.map(part => model.accessors?.[part.attributes?.POSITION]).filter(Boolean);
        const vertices = positions.reduce((sum, accessor) => sum + accessor.count, 0);
        const hasVolume = positions.some(accessor => accessor.min?.length === 3 && accessor.max?.length === 3 && accessor.max.every((value, axis) => Number.isFinite(value) && value - accessor.min[axis] > 0.00001));
        if (/PredaKicks 3D Shoe Extruder/i.test(model.asset?.generator || '') || vertices < 100 || !hasVolume || !model.materials?.length) {
            throw new Error('File này chỉ có hình học đơn giản hoặc mặt phẳng; chưa phải mô hình giày có khối và vật liệu.');
        }
        const dependencies = [...(model.buffers || []), ...(model.images || [])];
        if (dependencies.some(entry => entry.uri && !entry.uri.startsWith('data:'))) throw new Error('Hãy xuất GLB với toàn bộ texture và buffer nhúng trong file.');
        return { vertices, meshes: model.meshes.length, materials: model.materials.length };
    }

    function applyAngles() {
        for (const axis of ['x', 'y', 'z']) {
            byId('preda3DAxis' + axis.toUpperCase()).value = state.angles[axis];
            byId('preda3DValue' + axis.toUpperCase()).textContent = state.angles[axis] + '°';
        }
        if (state.viewer) state.viewer.orientation = `${state.angles.z}deg ${state.angles.x}deg ${state.angles.y}deg`;
    }

    // Xoay vật thể làm đổi hộp bao: căn lại khung hình rồi mới đặt camera, để giày không lệch/cắt mép.
    function refit(then) {
        const framing = state.viewer?.updateFraming?.();
        const epoch = state.epoch;
        Promise.resolve(framing).then(() => { if (epoch === state.epoch && state.loaded) then?.(); });
    }

    function pause() { state.auto = false; updateRotation(); }

    function resetCamera(orbit = homeOrbit(), belowFloor = false) {
        if (!state.loaded) return;
        pause();
        state.viewer.maxCameraOrbit = belowFloor ? MAX_ORBIT_SOLE : MAX_ORBIT;
        const rotated = Object.values(state.angles).some(Boolean);
        state.angles = { x: 0, y: 0, z: 0 };
        applyAngles();
        state.viewer.resetTurntableRotation();
        document.querySelectorAll('.btn-angle-3d').forEach(button => button.classList.remove('active'));
        const aim = () => {
            state.viewer.cameraOrbit = orbit;
            state.viewer.cameraTarget = 'auto auto auto';
            state.viewer.fieldOfView = '30deg';
            if (reducedMotion.matches) state.viewer.jumpCameraToGoal();
        };
        if (rotated) refit(aim); else aim();
    }

    function setCameraAngle(part) {
        if (!state.loaded) return;
        const toe = state.toe * 90;
        const presets = { cushion: `${toe * 0.75}deg 70deg 100%`, heel: `${-toe * 1.25}deg 72deg 105%`, fit: `${-toe * 1.25}deg 72deg 105%`, traction: `${state.toe * 20}deg 180deg 110%`, top: `${state.toe * 10}deg 0deg 110%` };
        resetCamera(presets[part] || homeOrbit(), part === 'traction');
        const labels = { cushion: 'MŨI & ĐỆM', heel: 'GÓT & FORM', fit: 'GÓT & FORM', traction: 'MẶT ĐẾ', top: 'MẶT TRÊN' };
        byId('hudBadge').textContent = labels[part] || 'GÓC NHÌN';
        byId('hudText').textContent = state.preview ? 'GLB trên máy — chưa xác nhận mẫu giày.' : state.shoe?.[part === 'heel' ? 'fit' : part] || state.shoe?.name || '';
        const selected = { cushion: 'btnAngleCushion', heel: 'btnAngleHeel', fit: 'btnAngleHeel', traction: 'btnAngleTraction', top: 'btnAngleTop' }[part];
        if (selected) byId(selected)?.classList.add('active');
        track('hotspot_focus', { part });
    }

    function failLoad(epoch, error) {
        if (epoch !== state.epoch) return;
        clearModel();
        setStatus('error', 'Chưa mở được mô hình 3D', error.message || 'Mô hình không tải được. Bạn vẫn có thể xem ảnh sản phẩm.');
    }

    // no-cache: luôn hỏi lại máy chủ (ETag) nên mô hình mới được dùng ngay, nhưng file không đổi thì không tải lại vài MB.
    // Mạng chập chờn làm rơi tải file vài MB ("Failed to fetch"): thử lại một lần rồi mới báo lỗi. Trả null nếu máy chủ báo lỗi.
    async function fetchModel(source, signal) {
        for (let attempt = 0; ; attempt++) {
            try {
                const response = await fetch(source, { signal, cache: 'no-cache' });
                return response.ok ? await response.blob() : null;
            } catch (error) {
                if (error.name === 'AbortError' || attempt) throw error;
                await new Promise(resolve => setTimeout(resolve, 800));
            }
        }
    }

    async function loadModel(source, preview = false, missingMessage = 'Không tìm thấy file mô hình của sản phẩm.', generated = false) {
        clearModel();
        const epoch = state.epoch;
        state.preview = preview;
        state.generated = generated && !preview;
        if (preview) state.toe = 1;
        const controller = new AbortController();
        state.abort = controller;
        setStatus('loading', 'Đang tải mô hình 3D…', 'Bạn có thể chuyển sang ảnh sản phẩm trong lúc chờ.');
        byId('preda3DProgress').value = 0;
        state.timer = setTimeout(() => failLoad(epoch, new Error('Mô hình tải quá lâu. Hãy thử lại hoặc xem ảnh sản phẩm.')), 30000);
        try {
            let buffer;
            if (source instanceof Blob) {
                if (source.size > 25 * 1024 * 1024) throw new Error('Mô hình vượt 25 MB. Hãy tối ưu GLB trước khi xem trên web.');
                buffer = await source.arrayBuffer();
            } else {
                const blob = await fetchModel(source, controller.signal);
                if (!blob) throw new Error(missingMessage);
                if (blob.size > 25 * 1024 * 1024) throw new Error('Mô hình vượt 25 MB. Hãy tối ưu GLB trước khi xem trên web.');
                buffer = await blob.arrayBuffer();
            }
            if (epoch !== state.epoch) return;
            const geometry = inspectGLB(buffer);
            await ensureRuntime();
            if (epoch !== state.epoch) return;
            const viewer = document.createElement('model-viewer');
            state.viewer = viewer;
            viewer.id = 'modal3DViewer';
            const attributes = { 'camera-controls': '', 'disable-pan': '', 'touch-action': 'none', 'camera-orbit': homeOrbit(), 'min-camera-orbit': MIN_ORBIT, 'max-camera-orbit': MAX_ORBIT, 'min-field-of-view': '15deg', 'max-field-of-view': '60deg', 'shadow-intensity': '0.6', 'shadow-softness': '1', exposure: '1', 'environment-image': 'neutral', 'tone-mapping': 'neutral', 'interaction-prompt': 'none', 'rotation-per-second': '22deg', 'auto-rotate-delay': '1000', loading: 'eager', reveal: 'auto', tabindex: '0', 'aria-describedby': 'preda3DHelp', alt: preview ? 'Mô hình xem thử, chưa đối chiếu với sản phẩm' : 'Mô hình 3D ' + state.shoe.name + (state.generated ? ' dựng từ ảnh sản phẩm' : '') };
            Object.entries(attributes).forEach(([key, value]) => viewer.setAttribute(key, value));
            viewer.addEventListener('progress', event => { if (epoch === state.epoch) byId('preda3DProgress').value = event.detail.totalProgress; });
            viewer.addEventListener('error', () => failLoad(epoch, new Error('Không đọc được hình học hoặc texture của mô hình.')), { once: true });
            viewer.addEventListener('load', () => {
                if (epoch !== state.epoch) return;
                clearTimeout(state.timer);
                state.loaded = true;
                state.angles = { x: 0, y: 0, z: 0 };
                applyAngles();
                setStatus('ready', 'Đã tải mô hình 3D', '');
                if (preview) {
                    byId('hudBadge').textContent = 'XEM THỬ';
                    byId('hudText').textContent = 'GLB trên máy — chưa xác nhận mẫu giày.';
                }
                if (!preview) track('model_loaded', { mode: state.generated ? 'photo_generated_glb' : 'verified_glb', ...geometry });
            }, { once: true });
            viewer.addEventListener('pointerdown', pause);
            viewer.addEventListener('focusin', pause);
            viewer.addEventListener('wheel', pause, { passive: true });
            viewer.addEventListener('keydown', pause);
            state.url = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
            viewer.src = state.url;
            byId('preda3DModelHost').replaceChildren(viewer);
        } catch (error) {
            if (error.name !== 'AbortError') failLoad(epoch, error);
        }
    }

    function initShoe(shoe) {
        setupInteractions();
        clearModel();
        state.shoe = shoe;
        state.preview = false;
        state.generated = false;
        state.angles = { x: 0, y: 0, z: 0 };
        applyAngles();
        byId('preda3DPoster').src = shoe.imgCut || shoe.img;
        byId('preda3DPoster').alt = 'Ảnh sản phẩm ' + shoe.name;
        byId('hudBadge').textContent = 'SẢN PHẨM';
        byId('hudText').textContent = shoe.name;
        const asset = window.PREDA_3D_ASSETS?.[String(shoe.id)];
        state.asset = asset;
        const matches = asset?.catalogName === shoe.name && Boolean(asset.src);
        const verified = matches && asset.status === 'verified' && asset.sourceUrl && asset.license && asset.commercialUseApproved === true;
        const generated = matches && asset.status === 'generated';
        state.toe = asset?.toeAxis === -1 ? -1 : 1;
        byId('preda3DRetry').hidden = !(verified || generated);
        if ((verified || generated) && location.protocol !== 'file:') loadModel(asset.src, false, undefined, generated);
        else if (verified || generated) setStatus('unavailable', 'Mở trang qua máy chủ để xem 3D', 'File mô hình cần được tải qua HTTP. Ảnh sản phẩm vẫn xem được tại đây.');
        else setStatus('unavailable', 'Chưa có mô hình 3D cho mẫu này', 'Đây là ảnh của đúng mẫu giày. Mô hình 360° của mẫu này đang chờ ảnh chụp ngang để dựng.');
    }

    function setupInteractions() {
        if (bound) return;
        bound = true;
        byId('preda3DPreviewTools').hidden = !previewEnabled;
        byId('preda3DImport').addEventListener('change', event => {
            const file = event.target.files[0];
            event.target.value = '';
            if (file && state.shoe) loadModel(file, true);
        });
        byId('preda3DBlender').addEventListener('click', () => {
            if (!previewEnabled || !state.shoe) return;
            if (location.protocol === 'file:') {
                clearModel();
                setStatus('error', 'Cần mở web qua máy chủ', 'Mở http://127.0.0.1:8094/?preview3d=1 hoặc chọn GLB trực tiếp bằng ô bên dưới.');
                return;
            }
            loadModel('assets/models/drafts/blender-preview.glb', true, 'Chưa có bản xuất Blender. Hãy xuất glTF 2.0 dạng GLB vào assets/models/drafts/blender-preview.glb, rồi bấm tải lại.');
        });
        byId('preda3DRetry').addEventListener('click', () => initShoe(state.shoe));
        for (const axis of ['x', 'y', 'z']) {
            byId('preda3DAxis' + axis.toUpperCase()).addEventListener('input', event => {
                pause();
                state.viewer?.resetTurntableRotation();
                state.angles[axis] = Number(event.target.value);
                applyAngles();
                refit();
            });
        }
        byId('preda3DZoomIn').addEventListener('click', () => zoom(0.8));
        byId('preda3DZoomOut').addEventListener('click', () => zoom(1.25));
        document.addEventListener('visibilitychange', updateRotation);
        reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) pause(); });
    }

    function zoom(factor) {
        if (!state.loaded) return;
        pause();
        const orbit = state.viewer.getCameraOrbit();
        const field = Math.max(15, Math.min(60, state.viewer.getFieldOfView() * factor));
        state.viewer.fieldOfView = field + 'deg';
        state.viewer.cameraOrbit = `${orbit.theta}rad ${orbit.phi}rad ${orbit.radius}m`;
        if (reducedMotion.matches) state.viewer.jumpCameraToGoal();
    }

    window.PredaTrue3DShowroom = {
        initShoe, setupInteractions, resetCamera, setCameraAngle, inspectGLB,
        getCurrentMode: () => state.mode,
        getState: () => ({ shoeId: state.shoe?.id, mode: state.mode, loaded: state.loaded, preview: state.preview, generated: state.generated, toe: state.toe, src: state.viewer ? true : false, autoRotate: state.auto, angles: { ...state.angles } }),
        setMode(mode) { state.mode = mode; updateRotation(); },
        stopRenderLoop() { clearModel(); },
        toggleAutoRotate() { if (state.loaded) { state.auto = !state.auto; updateRotation(); } },
        loadLocalModel(file) { if (previewEnabled && state.shoe) return loadModel(file, true); }
    };
})();
