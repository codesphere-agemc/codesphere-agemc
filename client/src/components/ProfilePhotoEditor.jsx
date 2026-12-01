import { useEffect, useRef, useState } from 'react';

const FILTERS = [
  { id: 'original', label: 'Original', css: '' },
  { id: 'studio', label: 'Studio', css: 'contrast(1.1) saturate(1.12) brightness(1.04)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.22) saturate(1.2) brightness(1.03)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(-12deg) saturate(0.95) contrast(1.06)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.38) contrast(1.12)' },
  { id: 'bw', label: 'B&W', css: 'grayscale(1) contrast(1.12)' },
];

const INITIAL_STATE = {
  zoom: 1,
  rotate90: 0,
  straighten: 0,
  flipX: false,
  flipY: false,
  panX: 0,
  panY: 0,
  filterId: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
};

function buildFilterString(state) {
  const preset = FILTERS.find((f) => f.id === state.filterId)?.css || '';
  const adjust = [
    state.brightness !== 100 ? `brightness(${state.brightness / 100})` : '',
    state.contrast !== 100 ? `contrast(${state.contrast / 100})` : '',
    state.saturation !== 100 ? `saturate(${state.saturation / 100})` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return [preset, adjust].filter(Boolean).join(' ') || 'none';
}

function drawEditedCanvas(canvas, img, state, size) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !img) return;

  canvas.width = size;
  canvas.height = size;
  ctx.clearRect(0, 0, size, size);

  const baseScale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
  const scale = baseScale * state.zoom;
  const totalRadians = ((state.rotate90 + state.straighten) * Math.PI) / 180;

  ctx.save();
  ctx.filter = buildFilterString(state);
  ctx.translate(size / 2 + state.panX * size, size / 2 + state.panY * size);
  ctx.rotate(totalRadians);
  ctx.scale(state.flipX ? -scale : scale, state.flipY ? -scale : scale);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
}

export default function ProfilePhotoEditor({
  imageUrl,
  onBack,
  onSave,
  busy = false,
}) {
  const [tab, setTab] = useState('crop');
  const [state, setState] = useState(INITIAL_STATE);
  const [loadedImg, setLoadedImg] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!imageUrl) return undefined;
    let active = true;
    let objectUrl = '';

    const load = async () => {
      setLoadError('');
      setLoadedImg(null);
      try {
        const res = await fetch(imageUrl);
        if (!res.ok) throw new Error('Could not load image');
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (active) setLoadedImg(img);
        };
        img.onerror = () => {
          if (active) setLoadError('Unable to load this image for editing.');
        };
        img.src = objectUrl;
      } catch {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (active) setLoadedImg(img);
        };
        img.onerror = () => {
          if (active) setLoadError('Unable to load this image for editing.');
        };
        img.src = imageUrl;
      }
    };

    load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageUrl]);

  useEffect(() => {
    if (!canvasRef.current || !loadedImg) return;
    drawEditedCanvas(canvasRef.current, loadedImg, state, 320);
  }, [loadedImg, state]);

  const handlePointerDown = (event) => {
    if (!loadedImg || busy || saving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originPanX: state.panX,
      originPanY: state.panY,
      width: event.currentTarget.clientWidth || 320,
    };
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.startX) / drag.width;
    const dy = (event.clientY - drag.startY) / drag.width;
    setState((prev) => ({
      ...prev,
      panX: Math.max(-0.75, Math.min(0.75, drag.originPanX + dx)),
      panY: Math.max(-0.75, Math.min(0.75, drag.originPanY + dy)),
    }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleSave = async () => {
    if (!loadedImg || busy || saving) return;
    setSaving(true);
    try {
      const exportCanvas = document.createElement('canvas');
      drawEditedCanvas(exportCanvas, loadedImg, state, 512);
      const blob = await new Promise((resolve, reject) => {
        exportCanvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('Could not export edited image.'))),
          'image/jpeg',
          0.92
        );
      });
      const file = new File([blob], 'profile-photo.jpg', { type: 'image/jpeg' });
      await onSave(file);
    } catch (err) {
      setLoadError(err.message || 'Unable to save edited image.');
    } finally {
      setSaving(false);
    }
  };

  const disabled = busy || saving || !loadedImg;

  return (
    <div className="photo-editor">
      <div className="photo-editor-body">
        <div
          className="photo-editor-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title={loadedImg ? 'Drag to reposition' : undefined}
        >
          {loadError ? (
            <p className="photo-editor-status">{loadError}</p>
          ) : !loadedImg ? (
            <p className="photo-editor-status">Loading image...</p>
          ) : (
            <div className="photo-editor-crop-frame">
              <canvas ref={canvasRef} className="photo-editor-canvas" />
              <div className="photo-editor-circle-guide" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="photo-editor-controls">
          <div className="photo-editor-tabs" role="tablist" aria-label="Image edit tools">
            {[
              { id: 'crop', label: 'Crop' },
              { id: 'filter', label: 'Filter' },
              { id: 'adjust', label: 'Adjust' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`photo-editor-tab${tab === item.id ? ' is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="photo-editor-panel">
            {tab === 'crop' && (
              <>
                <div className="photo-editor-quick-actions">
                  <button
                    type="button"
                    className="photo-editor-icon-btn"
                    onClick={() => setState((p) => ({ ...p, rotate90: (p.rotate90 - 90) % 360 }))}
                    title="Rotate left 90°"
                    aria-label="Rotate left 90 degrees"
                  >
                    <i className="bi bi-arrow-counterclockwise" />
                  </button>
                  <button
                    type="button"
                    className="photo-editor-icon-btn"
                    onClick={() => setState((p) => ({ ...p, rotate90: (p.rotate90 + 90) % 360 }))}
                    title="Rotate right 90°"
                    aria-label="Rotate right 90 degrees"
                  >
                    <i className="bi bi-arrow-clockwise" />
                  </button>
                  <button
                    type="button"
                    className={`photo-editor-icon-btn${state.flipX ? ' is-active' : ''}`}
                    onClick={() => setState((p) => ({ ...p, flipX: !p.flipX }))}
                    title="Flip horizontal"
                    aria-label="Flip horizontal"
                  >
                    <i className="bi bi-symmetry-vertical" />
                  </button>
                  <button
                    type="button"
                    className={`photo-editor-icon-btn${state.flipY ? ' is-active' : ''}`}
                    onClick={() => setState((p) => ({ ...p, flipY: !p.flipY }))}
                    title="Flip vertical"
                    aria-label="Flip vertical"
                  >
                    <i className="bi bi-symmetry-horizontal" />
                  </button>
                </div>

                <label className="photo-editor-slider-group">
                  <div className="photo-editor-slider-label">
                    <span>Zoom</span>
                    <span>{state.zoom.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="3"
                    step="0.05"
                    value={state.zoom}
                    onChange={(e) => setState((p) => ({ ...p, zoom: Number(e.target.value) }))}
                  />
                </label>

                <label className="photo-editor-slider-group">
                  <div className="photo-editor-slider-label">
                    <span>Rotate</span>
                    <span>{state.straighten}°</span>
                  </div>
                  <input
                    type="range"
                    min="-45"
                    max="45"
                    step="1"
                    value={state.straighten}
                    onChange={(e) => setState((p) => ({ ...p, straighten: Number(e.target.value) }))}
                  />
                </label>
              </>
            )}

            {tab === 'filter' && (
              <div className="photo-editor-filters">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`photo-editor-filter-btn${state.filterId === f.id ? ' is-active' : ''}`}
                    onClick={() => setState((p) => ({ ...p, filterId: f.id }))}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {tab === 'adjust' && (
              <>
                <label className="photo-editor-slider-group">
                  <div className="photo-editor-slider-label">
                    <span>Brightness</span>
                    <span>{state.brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="150"
                    step="1"
                    value={state.brightness}
                    onChange={(e) => setState((p) => ({ ...p, brightness: Number(e.target.value) }))}
                  />
                </label>

                <label className="photo-editor-slider-group">
                  <div className="photo-editor-slider-label">
                    <span>Contrast</span>
                    <span>{state.contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="150"
                    step="1"
                    value={state.contrast}
                    onChange={(e) => setState((p) => ({ ...p, contrast: Number(e.target.value) }))}
                  />
                </label>

                <label className="photo-editor-slider-group">
                  <div className="photo-editor-slider-label">
                    <span>Saturation</span>
                    <span>{state.saturation}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="200"
                    step="1"
                    value={state.saturation}
                    onChange={(e) => setState((p) => ({ ...p, saturation: Number(e.target.value) }))}
                  />
                </label>
              </>
            )}

            <button
              type="button"
              className="photo-editor-reset"
              onClick={() => setState(INITIAL_STATE)}
            >
              Reset all
            </button>
          </div>
        </div>
      </div>

      <div className="photo-editor-footer">
        <button
          type="button"
          className="photo-editor-back"
          onClick={onBack}
          disabled={busy || saving}
        >
          Back
        </button>

        <button
          type="button"
          className="photo-editor-save"
          onClick={handleSave}
          disabled={disabled}
        >
          {saving || busy ? 'Saving...' : 'Save changes'}
        </button>
      </div>
    </div>
  );
}
