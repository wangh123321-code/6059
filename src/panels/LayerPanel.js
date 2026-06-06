import { layerState, MAX_LAYERS } from '../core/LayerState.js';
import { globalBus } from '../core/EventBus.js';

class LayerPanel {
  constructor() {
    this.listEl = document.getElementById('layer-list');
    this.propsEl = document.getElementById('layer-props');
    this.addBtn = document.getElementById('btn-add-layer');
    this.exportBtn = document.getElementById('btn-export-svg');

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
  }

  _render() {
    this._renderLayerList();
    this._renderProps();
  }

  _renderLayerList() {
    const snapshot = layerState.getSnapshot();
    const sorted = [...snapshot.layers].sort((a, b) => b.zOffset - a.zOffset);

    this.listEl.innerHTML = '';
    for (const layer of sorted) {
      const item = document.createElement('div');
      item.className = 'layer-item' + (layer.id === snapshot.activeLayerId ? ' active' : '');
      item.dataset.layerId = layer.id;

      const swatch = document.createElement('div');
      swatch.className = 'layer-color-swatch';
      swatch.style.backgroundColor = layer.color;

      const name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layer.name;

      const visBtn = document.createElement('button');
      visBtn.className = 'layer-visibility' + (layer.visible ? '' : ' hidden');
      visBtn.innerHTML = layer.visible ? '👁' : '—';
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        layerState.toggleVisibility(layer.id);
      });

      item.appendChild(swatch);
      item.appendChild(name);
      item.appendChild(visBtn);

      item.addEventListener('click', () => {
        layerState.setActive(layer.id);
      });

      item.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this._showContextMenu(e, layer.id);
      });

      this.listEl.appendChild(item);
    }
  }

  _showContextMenu(e, layerId) {
    const existing = document.querySelector('.context-menu');
    if (existing) existing.remove();

    const menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.style.cssText = `
      position: fixed; left: ${e.clientX}px; top: ${e.clientY}px;
      background: #1a1a2e; border: 1px solid #2a2a4a; border-radius: 6px;
      padding: 4px 0; z-index: 1000; min-width: 140px;
    `;

    const items = [
      { label: '上移一层', action: () => layerState.moveLayer(layerId, -1) },
      { label: '下移一层', action: () => layerState.moveLayer(layerId, 1) },
      { label: '复制图层', action: () => this._duplicateLayer(layerId) },
      { label: '删除图层', action: () => layerState.removeLayer(layerId) }
    ];

    for (const item of items) {
      const btn = document.createElement('div');
      btn.textContent = item.label;
      btn.style.cssText = `
        padding: 6px 14px; font-size: 13px; cursor: pointer;
        color: ${item.label === '删除图层' ? '#e94560' : '#eaeaea'};
      `;
      btn.addEventListener('mouseenter', () => btn.style.background = '#2a2a4a');
      btn.addEventListener('mouseleave', () => btn.style.background = 'transparent');
      btn.addEventListener('click', () => {
        item.action();
        menu.remove();
      });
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

  _duplicateLayer(layerId) {
    const src = layerState.layers.find(l => l.id === layerId);
    if (!src || layerState.layers.length >= MAX_LAYERS) return;
    const newLayer = layerState.addLayer();
    if (!newLayer) return;
    layerState.updateLayer(newLayer.id, {
      name: src.name + ' 副本',
      color: src.color,
      thickness: src.thickness,
      paths: src.paths.map(p => JSON.parse(JSON.stringify(p)))
    });
  }

  _renderProps() {
    const active = layerState.getActive();
    if (!active) {
      this.propsEl.innerHTML = '<p style="color:#666;font-size:12px;padding:8px;">未选中纸层</p>';
      return;
    }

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
