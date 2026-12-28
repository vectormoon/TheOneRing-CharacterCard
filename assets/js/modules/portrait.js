(function() {
    const app = window.TorCharacterApp = window.TorCharacterApp || {};

    function openPortraitCropModal(dataUrl) {
        app.elements.portraitCropImage.src = dataUrl;
        app.elements.portraitCropModal.classList.remove('hidden');
    }

    function getPortraitFrameSize() {
        const rect = app.elements.portraitCropFrame.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
    }

    function clampPortraitOffsets() {
        const frame = getPortraitFrameSize();
        const imgWidth = app.elements.portraitCropImage.naturalWidth * app.state.portraitCropState.scale;
        const imgHeight = app.elements.portraitCropImage.naturalHeight * app.state.portraitCropState.scale;
        const minX = frame.width - imgWidth;
        const minY = frame.height - imgHeight;
        app.state.portraitCropState.offsetX = Math.min(0, Math.max(minX, app.state.portraitCropState.offsetX));
        app.state.portraitCropState.offsetY = Math.min(0, Math.max(minY, app.state.portraitCropState.offsetY));
    }

    function applyPortraitTransform() {
        const { offsetX, offsetY, scale } = app.state.portraitCropState;
        app.elements.portraitCropImage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    }

    function updatePortraitPlaceholder() {
        const portraitBox = document.querySelector('.portrait-box');
        const preview = app.elements && app.elements.portraitPreview;
        const defaultPortraitSrc = preview ? preview.dataset.defaultSrc : '';
        const currentSrc = preview ? preview.src : '';
        const hasPortrait = Boolean(currentSrc) && currentSrc !== defaultPortraitSrc;
        if (portraitBox) portraitBox.classList.toggle('has-portrait', hasPortrait);
    }

    function initializePortraitCrop() {
        const frame = getPortraitFrameSize();
        const naturalWidth = app.elements.portraitCropImage.naturalWidth;
        const naturalHeight = app.elements.portraitCropImage.naturalHeight;
        if (!frame.width || !frame.height || !naturalWidth || !naturalHeight) return;

        const scaleX = frame.width / naturalWidth;
        const scaleY = frame.height / naturalHeight;
        const minScale = Math.max(scaleX, scaleY);
        const maxScale = minScale * 3;
        const step = Math.max((maxScale - minScale) / 200, 0.0001);

        app.state.portraitCropState.minScale = minScale;
        app.state.portraitCropState.scale = minScale;
        app.state.portraitCropState.offsetX = (frame.width - naturalWidth * minScale) / 2;
        app.state.portraitCropState.offsetY = (frame.height - naturalHeight * minScale) / 2;

        app.elements.portraitZoomInput.min = String(minScale);
        app.elements.portraitZoomInput.max = String(maxScale);
        app.elements.portraitZoomInput.step = String(step);
        app.elements.portraitZoomInput.value = String(minScale);
        applyPortraitTransform();
    }

    function closePortraitCropModal() {
        app.state.portraitCropState.dragging = false;
        app.elements.portraitCropModal.classList.add('hidden');
        app.elements.portraitCropImage.removeAttribute('src');
        app.elements.portraitUploadInput.value = '';
    }

    function confirmPortraitCrop() {
        const frame = getPortraitFrameSize();
        const sourceX = Math.max(0, -app.state.portraitCropState.offsetX / app.state.portraitCropState.scale);
        const sourceY = Math.max(0, -app.state.portraitCropState.offsetY / app.state.portraitCropState.scale);
        const sourceW = frame.width / app.state.portraitCropState.scale;
        const sourceH = frame.height / app.state.portraitCropState.scale;
        const outputSize = 300;
        const canvas = document.createElement('canvas');
        canvas.width = outputSize;
        canvas.height = outputSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(
            app.elements.portraitCropImage,
            sourceX,
            sourceY,
            sourceW,
            sourceH,
            0,
            0,
            outputSize,
            outputSize
        );
        app.elements.portraitPreview.src = canvas.toDataURL('image/png');
        if (app.storage && app.storage.saveToLocalStorage) {
            app.storage.saveToLocalStorage();
        }
        closePortraitCropModal();
    }

    function init() {
        const {
            portraitCropFrame,
            portraitCropImage,
            portraitZoomInput,
            portraitCropConfirm,
            portraitCropCancel,
            portraitCropModal,
            portraitUploadInput
        } = app.elements;

        portraitUploadInput.addEventListener('change', function(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = e => openPortraitCropModal(e.target.result);
            reader.readAsDataURL(file);
        });

        portraitCropImage.addEventListener('load', initializePortraitCrop);
        portraitZoomInput.addEventListener('input', () => {
            const parsed = parseFloat(portraitZoomInput.value);
            const minScale = app.state.portraitCropState.minScale;
            app.state.portraitCropState.scale = Number.isNaN(parsed) ? minScale : Math.max(minScale, parsed);
            clampPortraitOffsets();
            applyPortraitTransform();
        });

        const activePointers = new Map();
        let pinchStartDist = 0;
        let pinchStartScale = 1;
        let pinchStartOffsetX = 0;
        let pinchStartOffsetY = 0;
        let pinchMidX = 0;
        let pinchMidY = 0;

        function getPinchGeometry() {
            const pts = Array.from(activePointers.values());
            if (pts.length < 2) return null;
            const dx = pts[1].x - pts[0].x;
            const dy = pts[1].y - pts[0].y;
            const rect = portraitCropFrame.getBoundingClientRect();
            return {
                dist: Math.hypot(dx, dy),
                midX: (pts[0].x + pts[1].x) / 2 - rect.left,
                midY: (pts[0].y + pts[1].y) / 2 - rect.top
            };
        }

        portraitCropFrame.addEventListener('pointerdown', (e) => {
            if (!portraitCropImage.src) return;
            activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            portraitCropFrame.setPointerCapture(e.pointerId);

            if (activePointers.size === 1) {
                app.state.portraitCropState.dragging = true;
                app.state.portraitCropState.dragStartX = e.clientX;
                app.state.portraitCropState.dragStartY = e.clientY;
                app.state.portraitCropState.startOffsetX = app.state.portraitCropState.offsetX;
                app.state.portraitCropState.startOffsetY = app.state.portraitCropState.offsetY;
            } else if (activePointers.size === 2) {
                app.state.portraitCropState.dragging = false;
                const geom = getPinchGeometry();
                if (geom && geom.dist > 0) {
                    pinchStartDist = geom.dist;
                    pinchStartScale = app.state.portraitCropState.scale;
                    pinchStartOffsetX = app.state.portraitCropState.offsetX;
                    pinchStartOffsetY = app.state.portraitCropState.offsetY;
                    pinchMidX = geom.midX;
                    pinchMidY = geom.midY;
                }
            }
        });

        portraitCropFrame.addEventListener('pointermove', (e) => {
            if (!activePointers.has(e.pointerId)) return;
            activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

            if (activePointers.size >= 2 && pinchStartDist > 0) {
                const geom = getPinchGeometry();
                if (!geom || geom.dist <= 0) return;
                const minScale = app.state.portraitCropState.minScale;
                const maxScale = minScale * 3;
                const nextScale = Math.min(maxScale, Math.max(minScale, pinchStartScale * (geom.dist / pinchStartDist)));
                const ratio = nextScale / pinchStartScale;
                app.state.portraitCropState.scale = nextScale;
                app.state.portraitCropState.offsetX = geom.midX - (pinchMidX - pinchStartOffsetX) * ratio;
                app.state.portraitCropState.offsetY = geom.midY - (pinchMidY - pinchStartOffsetY) * ratio;
                clampPortraitOffsets();
                portraitZoomInput.value = String(nextScale);
                applyPortraitTransform();
                return;
            }

            if (!app.state.portraitCropState.dragging) return;
            const deltaX = e.clientX - app.state.portraitCropState.dragStartX;
            const deltaY = e.clientY - app.state.portraitCropState.dragStartY;
            app.state.portraitCropState.offsetX = app.state.portraitCropState.startOffsetX + deltaX;
            app.state.portraitCropState.offsetY = app.state.portraitCropState.startOffsetY + deltaY;
            clampPortraitOffsets();
            applyPortraitTransform();
        });

        function releasePointer(e) {
            activePointers.delete(e.pointerId);
            if (portraitCropFrame.hasPointerCapture(e.pointerId)) {
                portraitCropFrame.releasePointerCapture(e.pointerId);
            }
            if (activePointers.size < 2) {
                pinchStartDist = 0;
            }
            if (activePointers.size === 1) {
                const remaining = Array.from(activePointers.values())[0];
                app.state.portraitCropState.dragging = true;
                app.state.portraitCropState.dragStartX = remaining.x;
                app.state.portraitCropState.dragStartY = remaining.y;
                app.state.portraitCropState.startOffsetX = app.state.portraitCropState.offsetX;
                app.state.portraitCropState.startOffsetY = app.state.portraitCropState.offsetY;
            } else {
                app.state.portraitCropState.dragging = false;
            }
        }

        portraitCropFrame.addEventListener('pointerup', releasePointer);
        portraitCropFrame.addEventListener('pointercancel', releasePointer);

        portraitCropConfirm.addEventListener('click', confirmPortraitCrop);
        portraitCropCancel.addEventListener('click', closePortraitCropModal);
        portraitCropModal.addEventListener('click', (e) => {
            if (e.target === portraitCropModal) closePortraitCropModal();
        });
    }

    app.portrait = {
        updatePortraitPlaceholder,
        openPortraitCropModal,
        initializePortraitCrop,
        closePortraitCropModal,
        confirmPortraitCrop,
        init
    };
})();
