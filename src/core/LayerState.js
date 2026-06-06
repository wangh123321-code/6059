import { globalBus } from './EventBus.js';

const MAX_LAYERS = 20;
const MAX_NEST_DEPTH = 5;
const DEFAULT_PAPER_SIZE = { width: 200, height: 200 };

let _nextId = 1;

function createLayer(overrides = {}) {
  return {
    type: 'layer',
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

function createGroup(overrides = {}) {
  return {
    type: 'group',
    id: _nextId++,
    name: overrides.name || `组 ${_nextId - 1}`,
    visible: true,
    locked: false,
    expanded: true,
    zOffset: 0,
    children: [],
    ...overrides
  };
}

function isGroup(node) {
  return node && node.type === 'group';
}

function isLayer(node) {
  return node && node.type === 'layer';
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

  _findNode(id, nodes = this.layers) {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (isGroup(node) && node.children.length > 0) {
        const found = this._findNode(id, node.children);
        if (found) return found;
      }
    }
    return null;
  }

  _findParent(id, nodes = this.layers, parent = null) {
    for (const node of nodes) {
      if (node.id === id) return parent;
      if (isGroup(node) && node.children.length > 0) {
        const found = this._findParent(id, node.children, node);
        if (found !== null) return found;
      }
    }
    return null;
  }

  _removeNode(id, nodes = this.layers) {
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].id === id) {
        return nodes.splice(i, 1)[0];
      }
      if (isGroup(nodes[i]) && nodes[i].children.length > 0) {
        const removed = this._removeNode(id, nodes[i].children);
        if (removed) return removed;
      }
    }
    return null;
  }

  _getNestDepth(node, currentDepth = 0) {
    if (!isGroup(node)) return currentDepth;
    if (!node.children || node.children.length === 0) return currentDepth + 1;
    let maxChildDepth = currentDepth + 1;
    for (const child of node.children) {
      const childDepth = this._getNestDepth(child, currentDepth + 1);
      maxChildDepth = Math.max(maxChildDepth, childDepth);
    }
    return maxChildDepth;
  }

  _canInsertIntoGroup(targetGroup, sourceNode) {
    if (!isGroup(targetGroup)) return false;
    if (targetGroup.id === sourceNode.id) return false;
    if (isGroup(sourceNode)) {
      const sourceDepth = this._getNestDepth(sourceNode, 0);
      const targetParentDepth = this._getNestDepth(targetGroup, 0);
      if (targetParentDepth + sourceDepth > MAX_NEST_DEPTH) {
        return false;
      }
    } else {
      const targetDepth = this._getNestDepth(targetGroup, 0);
      if (targetDepth >= MAX_NEST_DEPTH) return false;
    }
    let parent = this._findParent(targetGroup.id);
    while (parent) {
      if (parent.id === sourceNode.id) return false;
      parent = this._findParent(parent.id);
    }
    return true;
  }

  _traverseFlatten(nodes = this.layers, parentVisible = true, parentLocked = false, result = []) {
    for (const node of nodes) {
      const effectiveVisible = parentVisible && node.visible;
      const effectiveLocked = parentLocked || node.locked;
      if (isLayer(node)) {
        result.push({
          ...node,
          _effectiveVisible: effectiveVisible,
          _effectiveLocked: effectiveLocked
        });
      } else if (isGroup(node)) {
        this._traverseFlatten(node.children, effectiveVisible, effectiveLocked, result);
      }
    }
    return result;
  }

  _traverseTree(nodes = this.layers, depth = 0, parentVisible = true, parentLocked = false, result = []) {
    for (const node of nodes) {
      const effectiveVisible = parentVisible && node.visible;
      const effectiveLocked = parentLocked || node.locked;
      result.push({
        ...node,
        _depth: depth,
        _effectiveVisible: effectiveVisible,
        _effectiveLocked: effectiveLocked
      });
      if (isGroup(node) && node.expanded && node.children.length > 0) {
        this._traverseTree(node.children, depth + 1, effectiveVisible, effectiveLocked, result);
      }
    }
    return result;
  }

  _countAllLayers(nodes = this.layers) {
    let count = 0;
    for (const node of nodes) {
      if (isLayer(node)) count++;
      else if (isGroup(node)) count += this._countAllLayers(node.children);
    }
    return count;
  }

  _updateGroupZOffset(group) {
    if (!isGroup(group)) return;
    const layers = this._traverseFlatten(group.children);
    if (layers.length === 0) {
      group.zOffset = 0;
      return;
    }
    const sum = layers.reduce((acc, l) => acc + l.zOffset, 0);
    group.zOffset = sum / layers.length;
  }

  _updateAllGroupZOffsets(nodes = this.layers) {
    for (const node of nodes) {
      if (isGroup(node)) {
        this._updateAllGroupZOffsets(node.children);
        this._updateGroupZOffset(node);
      }
    }
  }

  addLayer() {
    const totalLayers = this._countAllLayers();
    if (totalLayers >= MAX_LAYERS) return null;
    const flattened = this.getFlattenedLayers();
    const maxZ = flattened.reduce((max, l) => Math.max(max, l.zOffset), 0);
    const layer = createLayer({
      zOffset: maxZ + 5,
      color: this._defaultColor(totalLayers)
    });
    this.layers.unshift(layer);
    this.activeLayerId = layer.id;
    this._emitChange();
    return layer;
  }

  addGroup(layerIds = []) {
    const group = createGroup();
    const addedLayers = [];

    for (const id of layerIds) {
      const node = this._removeNode(id);
      if (node) {
        group.children.push(node);
        addedLayers.push(node);
      }
    }

    this.layers.unshift(group);
    this._updateGroupZOffset(group);
    this.activeLayerId = group.id;
    this._emitChange();
    return group;
  }

  ungroup(groupId) {
    const group = this._findNode(groupId);
    if (!isGroup(group)) return null;

    const parent = this._findParent(groupId);
    const targetArray = parent ? parent.children : this.layers;
    const groupIdx = targetArray.findIndex(n => n.id === groupId);

    const children = [...group.children];
    targetArray.splice(groupIdx, 1, ...children);

    this._updateAllGroupZOffsets();
    if (this.activeLayerId === groupId && children.length > 0) {
      this.activeLayerId = children[0].id;
    }
    this._emitChange();
    return children;
  }

  removeLayer(id) {
    const node = this._findNode(id);
    if (!node) return;

    const totalLayers = this._countAllLayers();
    const nodeLayerCount = isGroup(node) ? this._countAllLayers([node]) : 1;

    if (totalLayers - nodeLayerCount < 1) return;

    const parent = this._findParent(id);
    const siblings = parent ? parent.children : this.layers;
    const idx = siblings.findIndex(n => n.id === id);

    siblings.splice(idx, 1);

    if (this.activeLayerId === id) {
      if (siblings.length > 0) {
        const newActive = siblings[Math.min(idx, siblings.length - 1)];
        if (isGroup(newActive) && newActive.children.length > 0) {
          this.activeLayerId = this._traverseFlatten([newActive])[0]?.id || newActive.id;
        } else {
          this.activeLayerId = newActive.id;
        }
      } else if (parent) {
        this.activeLayerId = parent.id;
      } else {
        const all = this.getFlattenedLayers();
        if (all.length > 0) this.activeLayerId = all[0].id;
      }
    }

    this._updateAllGroupZOffsets();
    this._emitChange();
  }

  setActive(id) {
    if (this.activeLayerId === id) return;
    const node = this._findNode(id);
    if (!node) return;
    this.activeLayerId = id;
    this._emitChange();
  }

  getActive() {
    return this._findNode(this.activeLayerId) || null;
  }

  findLayer(id) {
    return this._findNode(id);
  }

  updateLayer(id, props) {
    const node = this._findNode(id);
    if (!node) return;
    if (isGroup(node) && props.zOffset !== undefined) {
      delete props.zOffset;
    }
    Object.assign(node, props);
    if (isLayer(node) && props.zOffset !== undefined) {
      const parent = this._findParent(id);
      if (parent) this._updateGroupZOffset(parent);
    }
    this._emitChange();
  }

  moveLayer(id, direction) {
    const node = this._findNode(id);
    if (!node) return;

    const parent = this._findParent(id);
    const siblings = parent ? parent.children : this.layers;
    const idx = siblings.findIndex(n => n.id === id);
    const newIdx = idx + direction;

    if (newIdx < 0 || newIdx >= siblings.length) return;

    [siblings[idx], siblings[newIdx]] = [siblings[newIdx], siblings[idx]];
    this._updateAllGroupZOffsets();
    this._emitChange();
  }

  moveNodeToGroup(nodeId, targetGroupId, insertIndex = null) {
    const node = this._findNode(nodeId);
    const targetGroup = this._findNode(targetGroupId);

    if (!node || !targetGroup) return false;
    if (!this._canInsertIntoGroup(targetGroup, node)) return false;

    this._removeNode(nodeId);

    if (insertIndex === null || insertIndex >= targetGroup.children.length) {
      targetGroup.children.push(node);
    } else {
      targetGroup.children.splice(Math.max(0, insertIndex), 0, node);
    }

    this._updateGroupZOffset(targetGroup);
    const grandparent = this._findParent(targetGroupId);
    if (grandparent) this._updateGroupZOffset(grandparent);
    this._emitChange();
    return true;
  }

  moveNodeToSibling(nodeId, targetSiblingId, position = 'after') {
    const node = this._findNode(nodeId);
    const target = this._findNode(targetSiblingId);

    if (!node || !target) return false;
    if (node.id === target.id) return false;

    const targetParent = this._findParent(targetSiblingId);
    const targetSiblings = targetParent ? targetParent.children : this.layers;
    const targetIdx = targetSiblings.findIndex(n => n.id === targetSiblingId);

    if (isGroup(targetParent) && !this._canInsertIntoGroup(targetParent, node)) {
      return false;
    }

    this._removeNode(nodeId);

    const newTargetIdx = targetSiblings.findIndex(n => n.id === targetSiblingId);
    const insertIdx = position === 'before' ? newTargetIdx : newTargetIdx + 1;
    targetSiblings.splice(insertIdx, 0, node);

    this._updateAllGroupZOffsets();
    this._emitChange();
    return true;
  }

  toggleVisibility(id) {
    const node = this._findNode(id);
    if (!node) return;
    node.visible = !node.visible;
    this._emitChange();
  }

  toggleLock(id) {
    const node = this._findNode(id);
    if (!node) return;
    node.locked = !node.locked;
    this._emitChange();
  }

  toggleExpand(id) {
    const node = this._findNode(id);
    if (!isGroup(node)) return;
    node.expanded = !node.expanded;
    this._emitChange();
  }

  addPathToActive(path) {
    const active = this.getActive();
    if (!active || !isLayer(active)) return;
    active.paths.push(path);
    this._emitChange();
  }

  removePathFromLayer(layerId, pathId) {
    const layer = this._findNode(layerId);
    if (!layer || !isLayer(layer)) return;
    layer.paths = layer.paths.filter(p => p.id !== pathId);
    this._emitChange();
  }

  updatePathInLayer(layerId, pathId, updates) {
    const layer = this._findNode(layerId);
    if (!layer || !isLayer(layer)) return;
    const path = layer.paths.find(p => p.id === pathId);
    if (!path) return;
    Object.assign(path, updates);
    this._emitChange();
  }

  getFlattenedLayers() {
    return this._traverseFlatten();
  }

  getSortedLayers() {
    return [...this.getFlattenedLayers()].sort((a, b) => a.zOffset - b.zOffset);
  }

  getTreeLayers() {
    return this._traverseTree();
  }

  getMaxNestDepth() {
    return MAX_NEST_DEPTH;
  }

  _emitChange() {
    globalBus.emit('layer:change', this.getSnapshot());
  }

  _cloneNode(node) {
    if (isGroup(node)) {
      return {
        ...node,
        children: node.children.map(c => this._cloneNode(c)),
        paths: []
      };
    }
    return {
      ...node,
      paths: [...node.paths]
    };
  }

  getSnapshot() {
    return {
      layers: this.layers.map(l => this._cloneNode(l)),
      activeLayerId: this.activeLayerId
    };
  }

  loadData(data) {
    if (!data || !data.layers) return;

    this._nextId = 1;

    const migrateNode = (node) => {
      if (!node.type) {
        node.type = 'layer';
      }
      if (node.id >= this._nextId) {
        this._nextId = node.id + 1;
      }
      if (isGroup(node)) {
        if (!node.children) node.children = [];
        if (node.expanded === undefined) node.expanded = true;
        if (!node.zOffset) node.zOffset = 0;
        node.children = node.children.map(migrateNode);
      } else {
        if (!node.paths) node.paths = [];
      }
      return node;
    };

    this.layers = data.layers.map(migrateNode);
    this.activeLayerId = data.activeLayerId || this.layers[0]?.id || null;
    this._updateAllGroupZOffsets();
    this._emitChange();
  }
}

export const layerState = new LayerState();
export { createLayer, createGroup, isGroup, isLayer, MAX_LAYERS, MAX_NEST_DEPTH, DEFAULT_PAPER_SIZE };
export default LayerState;
