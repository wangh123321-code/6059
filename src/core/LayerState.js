import { globalBus } from './EventBus.js';

const MAX_LAYERS = 20;
const DEFAULT_PAPER_SIZE = { width: 200, height: 200 };

let _nextId = 1;

function createLayer(overrides = {}) {
  return {
    id: _nextId++,
    name: overrides.name || `纸层 ${_nextId - 1}`,
    visible: true,
    locked: false,
    color: overrides.color || '#f5f0e8',
    thickness: overrides.thickness || 0.8,
    zOffset: overrides.zOffset || 0,
    paths: [],
    ...overrides
  };
}

class LayerState {
  constructor() {
    this.layers = [];
    this.activeLayerId = null;
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    for (let i = 0; i < 5; i++) {
      const zOffset = i * 5;
      this.layers.push(createLayer({
        name: `纸层 ${i + 1}`,
        zOffset,
        color: this._defaultColor(i),
        paths: this._demoPaths(i)
      }));
    }
    this.activeLayerId = this.layers[0].id;
    this._emitChange();
  }

  _demoPaths(layerIndex) {
    const k = 0.5522847498;
    const pid = () => Date.now() + Math.random() * 10000;

    function circlePath(cx, cy, r) {
      return {
        id: pid(), closed: true, cutout: true,
        points: [
          { x: cx, y: cy - r, cp1x: cx + r * k, cp1y: cy - r, cp2x: cx - r * k, cp2y: cy - r },
          { x: cx + r, y: cy, cp1x: cx + r, cp1y: cy - r * k, cp2x: cx + r, cp2y: cy + r * k },
          { x: cx, y: cy + r, cp1x: cx - r * k, cp1y: cy + r, cp2x: cx + r * k, cp2y: cy + r },
          { x: cx - r, y: cy, cp1x: cx - r, cp1y: cy + r * k, cp2x: cx - r, cp2y: cy - r * k }
        ]
      };
    }

    function rectPath(x, y, w, h) {
      const hw = w / 2, hh = h / 2;
      return {
        id: pid(), closed: true, cutout: true,
        points: [
          { x: x - hw, y: y - hh, cp1x: x - hw, cp1y: y - hh, cp2x: x - hw, cp2y: y - hh },
          { x: x + hw, y: y - hh, cp1x: x + hw, cp1y: y - hh, cp2x: x + hw, cp2y: y - hh },
          { x: x + hw, y: y + hh, cp1x: x + hw, cp1y: y + hh, cp2x: x + hw, cp2y: y + hh },
          { x: x - hw, y: y + hh, cp1x: x - hw, cp1y: y + hh, cp2x: x - hw, cp2y: y + hh }
        ]
      };
    }

    function openWavePath(startX, startY, length, amp, freq) {
      const pts = [];
      const segments = 8;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const x = startX + t * length;
        const y = startY + Math.sin(t * freq * Math.PI * 2) * amp;
        pts.push({ x, y, cp1x: x, cp1y: y, cp2x: x, cp2y: y });
      }
      return {
        id: pid(), closed: false, cutout: true,
        points: pts
      };
    }

    function openCurvePath(x1, y1, x2, y2, x3, y3) {
      return {
        id: pid(), closed: false, cutout: true,
        points: [
          { x: x1, y: y1, cp1x: x1, cp1y: y1, cp2x: (x1 + x2) / 2, cp2y: (y1 + y2) / 2 - 20 },
          { x: x2, y: y2, cp1x: (x1 + x2) / 2, cp1y: (y1 + y2) / 2 + 20, cp2x: (x2 + x3) / 2, cp2y: (y2 + y3) / 2 - 20 },
          { x: x3, y: y3, cp1x: (x2 + x3) / 2, cp1y: (y2 + y3) / 2 + 20, cp2x: x3, cp2y: y3 }
        ]
      };
    }

    const cx = 100, cy = 100;
    switch (layerIndex) {
      case 0:
        return [
          circlePath(cx, cy, 35),
          circlePath(cx - 50, cy - 40, 12),
          circlePath(cx + 55, cy + 30, 10),
          openWavePath(40, 20, 120, 5, 2),
          openWavePath(40, 180, 120, 5, 2)
        ];
      case 1:
        return [
          circlePath(cx, cy, 28),
          circlePath(cx - 40, cy + 45, 15),
          circlePath(cx + 45, cy - 35, 18),
          openCurvePath(30, 60, 100, 30, 170, 60),
          openCurvePath(30, 140, 100, 170, 170, 140)
        ];
      case 2:
        return [
          circlePath(cx, cy, 22),
          rectPath(cx - 50, cy, 30, 40),
          circlePath(cx + 50, cy + 40, 14),
          openWavePath(60, 10, 80, 8, 1.5),
          openWavePath(60, 190, 80, 8, 1.5)
        ];
      case 3:
        return [
          circlePath(cx, cy, 18),
          circlePath(cx + 35, cy - 40, 20),
          rectPath(cx - 40, cy + 30, 25, 35),
          openCurvePath(20, 100, 100, 80, 180, 100),
          openWavePath(10, 30, 50, 3, 3)
        ];
      case 4:
        return [
          circlePath(cx, cy, 50),
          openWavePath(20, 20, 160, 6, 3),
          openWavePath(20, 180, 160, 6, 3)
        ];
      default: return [];
    }
  }

  _defaultColor(index) {
    const colors = ['#f5f0e8', '#fff8e7', '#ffe8d6', '#f0e6d3', '#e8ddd0',
                    '#f5efe6', '#fff0e0', '#ffe0c8', '#ebe5da', '#ddd5c8'];
    return colors[index % colors.length];
  }

  addLayer() {
    if (this.layers.length >= MAX_LAYERS) return null;
    const maxZ = this.layers.reduce((max, l) => Math.max(max, l.zOffset), 0);
    const layer = createLayer({
      zOffset: maxZ + 5,
      color: this._defaultColor(this.layers.length)
    });
    this.layers.push(layer);
    this.activeLayerId = layer.id;
    this._emitChange();
    return layer;
  }

  removeLayer(id) {
    if (this.layers.length <= 1) return;
    const idx = this.layers.findIndex(l => l.id === id);
    if (idx < 0) return;
    this.layers.splice(idx, 1);
    if (this.activeLayerId === id) {
      this.activeLayerId = this.layers[Math.min(idx, this.layers.length - 1)].id;
    }
    this._emitChange();
  }

  setActive(id) {
    if (this.activeLayerId === id) return;
    this.activeLayerId = id;
    this._emitChange();
  }

  getActive() {
    return this.layers.find(l => l.id === this.activeLayerId) || null;
  }

  updateLayer(id, props) {
    const layer = this.layers.find(l => l.id === id);
    if (!layer) return;
    Object.assign(layer, props);
    this._emitChange();
  }

  moveLayer(id, direction) {
    const idx = this.layers.findIndex(l => l.id === id);
    if (idx < 0) return;
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= this.layers.length) return;
    [this.layers[idx], this.layers[newIdx]] = [this.layers[newIdx], this.layers[idx]];
    this._emitChange();
  }

  toggleVisibility(id) {
    const layer = this.layers.find(l => l.id === id);
    if (!layer) return;
    layer.visible = !layer.visible;
    this._emitChange();
  }

  addPathToActive(path) {
    const layer = this.getActive();
    if (!layer) return;
    layer.paths.push(path);
    this._emitChange();
  }

  removePathFromLayer(layerId, pathId) {
    const layer = this.layers.find(l => l.id === layerId);
    if (!layer) return;
    layer.paths = layer.paths.filter(p => p.id !== pathId);
    this._emitChange();
  }

  updatePathInLayer(layerId, pathId, updates) {
    const layer = this.layers.find(l => l.id === layerId);
    if (!layer) return;
    const path = layer.paths.find(p => p.id === pathId);
    if (!path) return;
    Object.assign(path, updates);
    this._emitChange();
  }

  getSortedLayers() {
    return [...this.layers].sort((a, b) => a.zOffset - b.zOffset);
  }

  _emitChange() {
    globalBus.emit('layer:change', this.getSnapshot());
  }

  getSnapshot() {
    return {
      layers: this.layers.map(l => ({ ...l, paths: [...l.paths] })),
      activeLayerId: this.activeLayerId
    };
  }
}

export const layerState = new LayerState();
export { createLayer, MAX_LAYERS, DEFAULT_PAPER_SIZE };
export default LayerState;
