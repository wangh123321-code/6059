import { layerState, DEFAULT_PAPER_SIZE } from '../core/LayerState.js';
import { pathToSVG } from '../core/BezierPath.js';

class SVGExporter {
  constructor() {
    this.paperSize = { ...DEFAULT_PAPER_SIZE };
  }

  exportAllLayers() {
    const sorted = layerState.getSortedLayers();
    const files = [];

    for (const layer of sorted) {
      const svg = this._generateLayerSVG(layer);
      files.push({
        name: `${layer.name.replace(/[/\\?%*:|"<>]/g, '_')}.svg`,
        content: svg
      });
    }

    return files;
  }

  _generateLayerSVG(layer) {
    const w = this.paperSize.width;
    const h = this.paperSize.height;

    let pathsContent = '';

    pathsContent += `  <rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="#000" stroke-width="0.5" />\n`;

    for (const path of layer.paths) {
      if (!path.closed || path.points.length < 3) continue;
      const d = pathToSVG(path);
      if (d) {
        pathsContent += `  <path d="${d}" fill="none" stroke="#000" stroke-width="0.5" />\n`;
      }
    }

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <!-- ${layer.name} | z=${layer.zOffset} | thickness=${layer.thickness}mm | color=${layer.color} -->
${pathsContent}</svg>`;

    return svg;
  }

  downloadAll() {
    const files = this.exportAllLayers();
    for (const file of files) {
      this._downloadFile(file.name, file.content);
    }
  }

  downloadLayer(layerId) {
    const layer = layerState.layers.find(l => l.id === layerId);
    if (!layer) return;
    const svg = this._generateLayerSVG(layer);
    const name = layer.name.replace(/[/\\?%*:|"<>]/g, '_');
    this._downloadFile(`${name}.svg`, svg);
  }

  _downloadFile(filename, content) {
    const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

export const svgExporter = new SVGExporter();
export default SVGExporter;
