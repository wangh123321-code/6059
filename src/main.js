import { layerState } from './core/LayerState.js';
import { globalBus } from './core/EventBus.js';
import Viewport3D from './viewport/Viewport3D.js';
import BezierEditor from './editor/BezierEditor.js';
import LayerPanel from './panels/LayerPanel.js';
import { svgExporter } from './export/SVGExporter.js';

class App {
  constructor() {
    layerState.init();

    const canvas3d = document.getElementById('canvas3d');
    const canvas2d = document.getElementById('canvas2d');

    this.viewport = new Viewport3D(canvas3d);
    this.bezierEditor = new BezierEditor(canvas2d, this.viewport);
    this.layerPanel = new LayerPanel();

    this._setupToolbar();
    this._setupLightingControls();
    this._setupExport();
    this._setupResize();
  }

  _setupToolbar() {
    const toolbar = document.getElementById('toolbar');
    const buttons = toolbar.querySelectorAll('.tool-btn');

    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tool = btn.dataset.tool;
        globalBus.emit('tool:change', tool);
        this.bezierEditor.setTool(tool);
      });
    });
  }

  _setupLightingControls() {
    const ledIntensity = document.getElementById('led-intensity');
    const ledColorTemp = document.getElementById('led-color-temp');
    const ambientIntensity = document.getElementById('ambient-intensity');

    ledIntensity.addEventListener('input', (e) => {
      globalBus.emit('lighting:ledIntensity', parseFloat(e.target.value));
    });

    ledColorTemp.addEventListener('input', (e) => {
      globalBus.emit('lighting:ledColorTemp', parseFloat(e.target.value));
    });

    ambientIntensity.addEventListener('input', (e) => {
      globalBus.emit('lighting:ambientIntensity', parseFloat(e.target.value));
    });
  }

  _setupExport() {
    globalBus.on('export:svg', () => {
      svgExporter.downloadAll();
    });
  }

  _setupResize() {
    window.addEventListener('resize', () => {
      this.bezierEditor.resize();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new App();
});
