import { layerState, MAX_LAYERS, isGroup, isLayer } from '../core/LayerState.js';
import { globalBus } from '../core/EventBus.js';

class LayerPanel {
  constructor() {
    this.listEl = document.getElementById('layer-list');
    this.propsEl = document.getElementById('layer-props');
    this.addBtn = document.getElementById('btn-add-layer');
    this.exportBtn = document.getElementById('btn-export-svg');
    this.addGroupBtn = null;

    this._dragState = {
      draggingId: null,
      dragOverId: null,
      dragPosition: null
    };

    this._bindEvents();
    this._render();
  }

  _bindEvents() {
    this.addBtn.addEventListener('click', () => {
      layerState.addLayer();
    });

    this.exportBtn.addEventListener('click', () => {
      globalBus.emit('export:svg');
    });

    globalBus.on('layer:change', () => this._render());

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.context-menu')) {
        const existing = document.querySelector('.context-menu');
        if (existing) existing.remove();
      }
      if (!e.target.closest('.confirm-dialog')) {
        const existing = document.querySelector('.confirm-dialog');
        if (existing) existing.remove();
      }
    });
  }

  _render() {
    this._renderLayerList();
    this._renderProps();
  }

  _renderLayerList() {
    const snapshot = layerState.getSnapshot();
    const treeNodes = layerState.getTreeLayers();

    if (!this.addGroupBtn) {
      this.addGroupBtn = document.createElement('button');
      this.addGroupBtn.id = 'btn-add-group';
      this.addGroupBtn.textContent = '📁';
      this.addGroupBtn.title = '新建组';
      this.addGroupBtn.style.cssText = `
        background: transparent;
        border: 1px solid #3a3a5a;
        color: #eaeaea;
        width: 28px;
        height: 28px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
        margin-left: 4px;
      `;
      this.addGroupBtn.addEventListener('mouseenter', () => {
        this.addGroupBtn.style.background = '#2a2a4a';
      });
      this.addGroupBtn.addEventListener('mouseleave', () => {
        this.addGroupBtn.style.background = 'transparent';
      });
      this.addGroupBtn.addEventListener('click', () => {
        this._createGroupFromActive();
      });
      const header = document.getElementById('layer-panel').querySelector('.panel-header');
      if (header && !header.querySelector('#btn-add-group')) {
        header.appendChild(this.addGroupBtn);
      }
    }

    this.listEl.innerHTML = '';

    treeNodes.forEach((node) => {
      const item = this._createTreeNode(node, snapshot.activeLayerId);
      this.listEl.appendChild(item);
    });
  }

  _createTreeNode(node, activeId) {
    const item = document.createElement('div');
    item.className = 'tree-node' +
      (node.id === activeId ? ' active' : '') +
      (isGroup(node) ? ' is-group' : ' is-layer') +
      (node._effectiveLocked ? ' locked' : '') +
      (!node._effectiveVisible ? ' hidden-layer' : '');
    item.dataset.nodeId = node.id;
    item.dataset.nodeType = node.type;
    item.draggable = true;

    const indent = node._depth * 20;
    item.style.paddingLeft = indent + 'px';

    const expandBtn = document.createElement('div');
    expandBtn.className = 'expand-btn';
    if (isGroup(node)) {
      expandBtn.textContent = node.expanded ? '▼' : '▶';
      expandBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        layerState.toggleExpand(node.id);
      });
    } else {
      expandBtn.textContent = '•';
      expandBtn.style.opacity = '0.3';
    }

    const typeIcon = document.createElement('div');
    typeIcon.className = 'type-icon';
    typeIcon.textContent = isGroup(node) ? '📁' : '📄';

    const swatch = document.createElement('div');
    swatch.className = 'layer-color-swatch';
    if (isGroup(node)) {
      swatch.style.background = 'linear-gradient(135deg, #a0a0c0 0%, #8080a0 100%)';
    } else {
      swatch.style.backgroundColor = node.color;
    }

    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = node.name;

    const lockBtn = document.createElement('button');
    lockBtn.className = 'layer-lock' + (node.locked ? ' locked' : '');
    lockBtn.innerHTML = node.locked ? '🔒' : '🔓';
    lockBtn.title = node.locked ? '解锁' : '锁定';
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      layerState.toggleLock(node.id);
    });

    const visBtn = document.createElement('button');
    visBtn.className = 'layer-visibility' + (node.visible ? '' : ' hidden');
    visBtn.innerHTML = node.visible ? '👁' : '—';
    visBtn.title = node.visible ? '隐藏' : '显示';
    visBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      layerState.toggleVisibility(node.id);
    });

    const controls = document.createElement('div');
    controls.className = 'node-controls';
    controls.appendChild(lockBtn);
    controls.appendChild(visBtn);

    item.appendChild(expandBtn);
    item.appendChild(typeIcon);
    item.appendChild(swatch);
    item.appendChild(name);
    item.appendChild(controls);

    item.addEventListener('click', (e) => {
      if (!e.target.closest('button') && !e.target.closest('.expand-btn')) {
        layerState.setActive(node.id);
      }
    });

    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._showContextMenu(e, node.id);
    });

    item.addEventListener('dragstart', (e) => {
      this._dragState.draggingId = node.id;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', node.id.toString());
    });

    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      this._clearDragIndicators();
      this._dragState.draggingId = null;
      this._dragState.dragOverId = null;
      this._dragState.dragPosition = null;
    });

    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!this._dragState.draggingId || this._dragState.draggingId === node.id) return;

      const rect = item.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const height = rect.height;

      let position;
      if (y < height * 0.25) {
        position = 'before';
      } else if (y > height * 0.75) {
        position = 'after';
      } else {
        position = isGroup(node) ? 'inside' : 'after';
      }

      if (position !== this._dragState.dragPosition ||
          node.id !== this._dragState.dragOverId) {
        this._clearDragIndicators();
        this._dragState.dragOverId = node.id;
        this._dragState.dragPosition = position;
        this._showDragIndicator(item, position);
      }

      e.dataTransfer.dropEffect = 'move';
    });

    item.addEventListener('dragleave', () => {
      if (this._dragState.dragOverId === node.id) {
        this._clearDragIndicators();
        this._dragState.dragOverId = null;
        this._dragState.dragPosition = null;
      }
    });

    item.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const sourceId = this._dragState.draggingId;
      const targetId = node.id;
      const position = this._dragState.dragPosition;

      if (sourceId && sourceId !== targetId) {
        this._handleDrop(sourceId, targetId, position);
      }

      this._clearDragIndicators();
      this._dragState.draggingId = null;
      this._dragState.dragOverId = null;
      this._dragState.dragPosition = null;
    });

    return item;
  }

  _showDragIndicator(item, position) {
    item.classList.add('drag-over');
    if (position === 'before') {
      item.classList.add('drag-before');
    } else if (position === 'after') {
      item.classList.add('drag-after');
    } else if (position === 'inside') {
      item.classList.add('drag-inside');
    }
  }

  _clearDragIndicators() {
    const items = this.listEl.querySelectorAll('.tree-node');
    items.forEach(item => {
      item.classList.remove('drag-over', 'drag-before', 'drag-after', 'drag-inside');
    });
  }

  _handleDrop(sourceId, targetId, position) {
    let success = false;
    if (position === 'inside') {
      success = layerState.moveNodeToGroup(sourceId, targetId);
    } else {
      success = layerState.moveNodeToSibling(sourceId, targetId, position);
    }

    if (!success) {
      this._showToast('无法移动：可能超过最大嵌套深度或形成循环引用');
    }
  }

  _showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast-message';
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: #e94560;
      color: white;
      padding: 10px 20px;
      border-radius: 6px;
      font-size: 13px;
      z-index: 10000;
      animation: fadeIn 0.2s ease;
    `;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'fadeOut 0.2s ease';
      setTimeout(() => toast.remove(), 200);
    }, 2000);
  }

  _createGroupFromActive() {
    const active = layerState.getActive();
    if (!active) {
      layerState.addGroup([]);
      return;
    }

    if (isGroup(active)) {
      layerState.addGroup([]);
    } else {
      layerState.addGroup([active.id]);
    }
  }

  _showContextMenu(e, nodeId) {
    const existing = document.querySelector('.context-menu');
    if (existing) existing.remove();

    const node = layerState.findLayer(nodeId);
    if (!node) return;

    const menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.style.cssText = `
      position: fixed; left: ${e.clientX}px; top: ${e.clientY}px;
      background: #1a1a2e; border: 1px solid #2a2a4a; border-radius: 6px;
      padding: 4px 0; z-index: 1000; min-width: 160px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    `;

    const items = [];

    if (isGroup(node)) {
      items.push(
        { label: '添加子图层', action: () => this._addLayerToGroup(nodeId), disabled: false },
        { label: '添加子组', action: () => this._addSubgroup(nodeId), disabled: false },
        { label: '解组', action: () => layerState.ungroup(nodeId), disabled: false },
        { divider: true }
      );
    }

    if (!isGroup(node)) {
      items.push(
        { label: '从组中移出', action: () => this._moveOutFromGroup(nodeId), disabled: !layerState._findParent(nodeId) }
      );
    }

    items.push(
      { label: '上移一层', action: () => layerState.moveLayer(nodeId, -1), disabled: false },
      { label: '下移一层', action: () => layerState.moveLayer(nodeId, 1), disabled: false },
      { label: '重命名', action: () => this._startRename(nodeId), disabled: false },
      { divider: true }
    );

    if (!isGroup(node)) {
      items.push(
        { label: '复制图层', action: () => this._duplicateLayer(nodeId), disabled: false }
      );
    }

    const deleteLabel = isGroup(node) ? '删除组' : '删除图层';
    items.push(
      { label: deleteLabel, action: () => this._confirmDelete(nodeId), danger: true, disabled: false }
    );

    for (const item of items) {
      if (item.divider) {
        const divider = document.createElement('div');
        divider.style.cssText = 'height: 1px; background: #2a2a4a; margin: 4px 0;';
        menu.appendChild(divider);
        continue;
      }

      const btn = document.createElement('div');
      btn.textContent = item.label;
      btn.style.cssText = `
        padding: 6px 14px; font-size: 13px; cursor: pointer;
        color: ${item.danger ? '#e94560' : '#eaeaea'};
        ${item.disabled ? 'opacity: 0.4; cursor: not-allowed;' : ''}
      `;
      if (!item.disabled) {
        btn.addEventListener('mouseenter', () => btn.style.background = '#2a2a4a');
        btn.addEventListener('mouseleave', () => btn.style.background = 'transparent');
        btn.addEventListener('click', () => {
          item.action();
          menu.remove();
        });
      }
      menu.appendChild(btn);
    }

    document.body.appendChild(menu);

    const close = (e2) => {
      if (!menu.contains(e2.target)) {
        menu.remove();
        document.removeEventListener('click', close);
      }
    };
    setTimeout(() => document.addEventListener('click', close), 10);
  }

  _addLayerToGroup(groupId) {
    const totalLayers = layerState._countAllLayers();
    if (totalLayers >= MAX_LAYERS) {
      this._showToast('已达到最大图层数量');
      return;
    }

    const newLayer = layerState.addLayer();
    if (newLayer) {
      layerState.moveNodeToGroup(newLayer.id, groupId);
    }
  }

  _addSubgroup(groupId) {
    const group = layerState.findLayer(groupId);
    if (!isGroup(group)) return;

    const newGroup = layerState.addGroup([]);
    if (newGroup) {
      layerState.moveNodeToGroup(newGroup.id, groupId);
    }
  }

  _moveOutFromGroup(nodeId) {
    const node = layerState.findLayer(nodeId);
    const parent = layerState._findParent(nodeId);
    if (!parent) return;

    const grandparent = layerState._findParent(parent.id);
    const targetArray = grandparent ? grandparent.children : layerState.layers;

    layerState._removeNode(nodeId);
    const parentIdx = targetArray.findIndex(n => n.id === parent.id);
    targetArray.splice(parentIdx + 1, 0, node);

    layerState._updateAllGroupZOffsets();
    layerState._emitChange();
  }

  _startRename(nodeId) {
    const node = layerState.findLayer(nodeId);
    if (!node) return;

    const newName = prompt('请输入新名称：', node.name);
    if (newName && newName.trim()) {
      layerState.updateLayer(nodeId, { name: newName.trim() });
    }
  }

  _confirmDelete(nodeId) {
    const node = layerState.findLayer(nodeId);
    if (!node) return;

    let message, confirmText;
    if (isGroup(node)) {
      const childCount = layerState._countAllLayers([node]);
      message = `确定要删除组"${node.name}"吗？\n这将同时删除组内的 ${childCount} 个图层，此操作不可撤销。`;
      confirmText = '删除组';
    } else {
      message = `确定要删除图层"${node.name}"吗？此操作不可撤销。`;
      confirmText = '删除';
    }

    this._showConfirmDialog(message, confirmText, () => {
      layerState.removeLayer(nodeId);
    });
  }

  _showConfirmDialog(message, confirmText, onConfirm) {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-dialog';
    overlay.style.cssText = `
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.6);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2000;
    `;

    const dialog = document.createElement('div');
    dialog.style.cssText = `
      background: #1a1a2e;
      border: 1px solid #3a3a5a;
      border-radius: 8px;
      padding: 24px;
      min-width: 320px;
      max-width: 400px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.5);
    `;

    const text = document.createElement('div');
    text.style.cssText = 'color: #eaeaea; font-size: 14px; line-height: 1.6; margin-bottom: 20px; white-space: pre-wrap;';
    text.textContent = message;

    const buttons = document.createElement('div');
    buttons.style.cssText = 'display: flex; gap: 12px; justify-content: flex-end;';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = '取消';
    cancelBtn.style.cssText = `
      padding: 8px 16px;
      background: transparent;
      border: 1px solid #3a3a5a;
      color: #eaeaea;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    `;
    cancelBtn.addEventListener('mouseenter', () => cancelBtn.style.background = '#2a2a4a');
    cancelBtn.addEventListener('mouseleave', () => cancelBtn.style.background = 'transparent');
    cancelBtn.addEventListener('click', () => overlay.remove());

    const confirmBtn = document.createElement('button');
    confirmBtn.textContent = confirmText;
    confirmBtn.style.cssText = `
      padding: 8px 16px;
      background: #e94560;
      border: none;
      color: white;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    `;
    confirmBtn.addEventListener('mouseenter', () => confirmBtn.style.background = '#d63850');
    confirmBtn.addEventListener('mouseleave', () => confirmBtn.style.background = '#e94560');
    confirmBtn.addEventListener('click', () => {
      overlay.remove();
      onConfirm();
    });

    buttons.appendChild(cancelBtn);
    buttons.appendChild(confirmBtn);
    dialog.appendChild(text);
    dialog.appendChild(buttons);
    overlay.appendChild(dialog);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    document.body.appendChild(overlay);
    setTimeout(() => confirmBtn.focus(), 100);
  }

  _duplicateLayer(layerId) {
    const src = layerState.findLayer(layerId);
    if (!src || isGroup(src)) return;

    const totalLayers = layerState._countAllLayers();
    if (totalLayers >= MAX_LAYERS) {
      this._showToast('已达到最大图层数量');
      return;
    }

    const newLayer = layerState.addLayer();
    if (!newLayer) return;

    const parent = layerState._findParent(layerId);

    layerState.updateLayer(newLayer.id, {
      name: src.name + ' 副本',
      color: src.color,
      thickness: src.thickness,
      zOffset: src.zOffset + 1,
      paths: src.paths.map(p => JSON.parse(JSON.stringify(p)))
    });

    if (parent) {
      layerState.moveNodeToGroup(newLayer.id, parent.id);
    }
  }

  _renderProps() {
    const active = layerState.getActive();
    if (!active) {
      this.propsEl.innerHTML = '<p style="color:#666;font-size:12px;padding:8px;">未选中纸层</p>';
      return;
    }

    if (isGroup(active)) {
      this._renderGroupProps(active);
    } else {
      this._renderLayerProps(active);
    }
  }

  _renderGroupProps(group) {
    const childLayers = layerState._traverseFlatten(group.children);
    const avgZ = childLayers.length > 0
      ? childLayers.reduce((acc, l) => acc + l.zOffset, 0) / childLayers.length
      : 0;

    this.propsEl.innerHTML = `
      <div class="prop-group">
        <div class="prop-label">组名称</div>
        <input type="text" id="prop-name" value="${group.name}" style="
          width:100%;padding:4px 8px;border:1px solid #3a3a5a;border-radius:4px;
          background:#16213e;color:#eaeaea;font-size:12px;
        " />
      </div>
      <div class="prop-group">
        <div class="prop-label">包含图层 <span>${childLayers.length}</span></div>
        <div style="color:#888;font-size:11px;margin-top:4px;">
          组内图层可通过拖动排序，影响同深度遮挡关系
        </div>
      </div>
      <div class="prop-group">
        <div class="prop-label">平均深度 <span>${avgZ.toFixed(1)}</span></div>
        <div style="color:#888;font-size:11px;margin-top:4px;">
          组深度值由组内图层深度平均值自动计算
        </div>
      </div>
      <div class="prop-group" style="margin-top:12px;">
        <button id="btn-ungroup" style="
          width:100%;padding:8px;background:transparent;border:1px solid #3a3a5a;
          color:#eaeaea;border-radius:4px;cursor:pointer;font-size:12px;
        ">解组</button>
      </div>
    `;

    const nameInput = document.getElementById('prop-name');
    nameInput.addEventListener('change', (e) => {
      layerState.updateLayer(group.id, { name: e.target.value });
    });

    const ungroupBtn = document.getElementById('btn-ungroup');
    ungroupBtn.addEventListener('click', () => {
      layerState.ungroup(group.id);
    });
    ungroupBtn.addEventListener('mouseenter', () => ungroupBtn.style.background = '#2a2a4a');
    ungroupBtn.addEventListener('mouseleave', () => ungroupBtn.style.background = 'transparent');
  }

  _renderLayerProps(active) {
    this.propsEl.innerHTML = `
      <div class="prop-group">
        <div class="prop-label">纸张颜色</div>
        <input type="color" id="prop-color" value="${active.color}" />
      </div>
      <div class="prop-group">
        <div class="prop-label">Z轴位置 <span>${active.zOffset.toFixed(1)}</span></div>
        <input type="range" id="prop-zoffset" min="0" max="100" step="0.5" value="${active.zOffset}" />
      </div>
      <div class="prop-group">
        <div class="prop-label">纸张厚度 <span>${active.thickness.toFixed(1)}</span></div>
        <input type="range" id="prop-thickness" min="0.2" max="3" step="0.1" value="${active.thickness}" />
      </div>
      <div class="prop-group">
        <div class="prop-label">名称</div>
        <input type="text" id="prop-name" value="${active.name}" style="
          width:100%;padding:4px 8px;border:1px solid #3a3a5a;border-radius:4px;
          background:#16213e;color:#eaeaea;font-size:12px;
        " />
      </div>
      <div class="prop-group" style="margin-top:8px;">
        <div class="prop-label">镂空路径数 <span>${active.paths.length}</span></div>
      </div>
    `;

    const colorInput = document.getElementById('prop-color');
    const zoffsetInput = document.getElementById('prop-zoffset');
    const thicknessInput = document.getElementById('prop-thickness');
    const nameInput = document.getElementById('prop-name');

    colorInput.addEventListener('input', (e) => {
      layerState.updateLayer(active.id, { color: e.target.value });
    });

    zoffsetInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      layerState.updateLayer(active.id, { zOffset: val });
      const label = zoffsetInput.previousElementSibling;
      if (label) label.querySelector('span').textContent = val.toFixed(1);
    });

    thicknessInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      layerState.updateLayer(active.id, { thickness: val });
      const label = thicknessInput.previousElementSibling;
      if (label) label.querySelector('span').textContent = val.toFixed(1);
    });

    nameInput.addEventListener('change', (e) => {
      layerState.updateLayer(active.id, { name: e.target.value });
    });
  }
}

export default LayerPanel;
