import { globalBus } from '../core/EventBus.js';
import { layerState, DEFAULT_PAPER_SIZE, isGroup, isLayer } from '../core/LayerState.js';
import {
  createBezierPath,
  addPoint,
  closePath,
  movePoint,
  moveControlPoint,
  pathToCanvasCommands,
  isPointNear,
  findPointAt
} from '../core/BezierPath.js';

class BezierEditor {
  constructor(canvas2d, viewport3d) {
    this.canvas = canvas2d;
    this.ctx = canvas2d.getContext('2d');
    this.viewport = viewport3d;
    this.paperSize = { ...DEFAULT_PAPER_SIZE };

    this.currentTool = 'select';
    this.isDrawing = false;
    this.currentPath = null;
    this.dragTarget = null;
    this.hoverTarget = null;
    this.mousePos = { x: 0, y: 0 };

    this._bindEvents();
    this._render();
  }

  _getEditableActive() {
    const active = layerState.getActive();
    if (!active) return null;
    if (isLayer(active)) return active;
    if (isGroup(active)) {
      const flattened = layerState.getFlattenedLayers();
      const firstInGroup = flattened.find(l => {
        let parent = layerState._findParent(l.id);
        while (parent) {
          if (parent.id === active.id) return true;
          parent = layerState._findParent(parent.id);
        }
        return false;
      });
      return firstInGroup || null;
    }
    return null;
  }

  _bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
    this.canvas.addEventListener('mouseup', (e) => this._onMouseUp(e));
    this.canvas.addEventListener('dblclick', (e) => this._onDoubleClick(e));
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this._finishPath(false);
    });

    globalBus.on('tool:change', (tool) => {
      this.currentTool = tool;
      this.canvas.classList.toggle('editing', tool !== 'select');
      this._render();
    });

    globalBus.on('layer:change', () => {
      this._render();
    });
  }

  _screenToPaper(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;

    const active = this._getEditableActive();
    if (!active) return { x: 0, y: 0 };

    const z = active.zOffset;
    const worldPos = this.viewport.screenToWorld(screenX, screenY, z);

    const px = (worldPos.x + this.paperSize.width / 2);
    const py = -(worldPos.y - this.paperSize.height / 2);

    return { x: px, y: py };
  }

  _paperToScreen(px, py, z) {
    const worldX = px - this.paperSize.width / 2;
    const worldY = -(py - this.paperSize.height / 2);
    const worldPos = { x: worldX, y: worldY, z: z || 0 };
    return this.viewport.worldToScreen(worldPos);
  }

  _onMouseDown(e) {
    if (e.button !== 0) return;
    const pos = this._screenToPaper(e.clientX, e.clientY);

    if (this.currentTool === 'pen') {
      this._onPenDown(pos);
    } else if (this.currentTool === 'select') {
      this._onSelectDown(pos);
    } else if (this.currentTool === 'eraser') {
      this._onEraserDown(pos);
    } else if (this.currentTool === 'rect') {
      this._onRectDown(pos);
    } else if (this.currentTool === 'circle') {
      this._onCircleDown(pos);
    }
  }

  _onMouseMove(e) {
    const pos = this._screenToPaper(e.clientX, e.clientY);
    this.mousePos = pos;

    if (this.currentTool === 'pen' && this.isDrawing) {
      if (this.currentPath && this.currentPath.points.length > 0) {
        const lastPt = this.currentPath.points[this.currentPath.points.length - 1];
        const dx = pos.x - lastPt.x;
        const dy = pos.y - lastPt.y;
        lastPt.cp2x = lastPt.x + dx * 0.3;
        lastPt.cp2y = lastPt.y + dy * 0.3;
      }
      this._render();
    } else if (this.currentTool === 'select' && this.dragTarget) {
      this._onSelectDrag(pos);
    } else {
      this.hoverTarget = this._findHoverTarget(pos);
      this._render();
    }
  }

  _onMouseUp(e) {
    if (this.currentTool === 'select' && this.dragTarget) {
      this.dragTarget = null;
      this._commitActiveLayer();
    }
  }

  _onDoubleClick(e) {
    if (this.currentTool === 'pen' && this.isDrawing) {
      this._finishPath(true);
    }
  }

  _onPenDown(pos) {
    if (!this.isDrawing) {
      this.isDrawing = true;
      this.currentPath = createBezierPath();
      addPoint(this.currentPath, pos.x, pos.y, pos.x, pos.y, pos.x, pos.y);
    } else {
      addPoint(this.currentPath, pos.x, pos.y);
    }
    this._render();
  }

  _finishPath(shouldClose) {
    if (!this.currentPath || this.currentPath.points.length < 2) {
      this.isDrawing = false;
      this.currentPath = null;
      this._render();
      return;
    }
    if (shouldClose && this.currentPath.points.length >= 3) {
      closePath(this.currentPath);
    }
    layerState.addPathToActive(this.currentPath);
    this.isDrawing = false;
    this.currentPath = null;
    this._render();
  }

  _onSelectDown(pos) {
    const active = this._getEditableActive();
    if (!active) return;

    for (let i = active.paths.length - 1; i >= 0; i--) {
      const hit = findPointAt(active.paths[i], pos.x, pos.y, 12);
      if (hit) {
        this.dragTarget = { ...hit, pathIndex: i, path: active.paths[i] };
        return;
      }
    }
    this.dragTarget = null;
  }

  _onSelectDrag(pos) {
    if (!this.dragTarget) return;
    const { type, pointIndex, handle, path } = this.dragTarget;
    if (type === 'anchor') {
      movePoint(path, pointIndex, pos.x, pos.y);
    } else if (type === 'control') {
      moveControlPoint(path, pointIndex, handle, pos.x, pos.y);
    }
    this._render();
  }

  _onEraserDown(pos) {
    const active = this._getEditableActive();
    if (!active) return;
    for (let i = active.paths.length - 1; i >= 0; i--) {
      const path = active.paths[i];
      for (const pt of path.points) {
        if (isPointNear(pt.x, pt.y, pos.x, pos.y, 15)) {
          layerState.removePathFromLayer(active.id, path.id);
          this._render();
          return;
        }
      }
    }
  }

  _onRectDown(pos) {
    const startX = pos.x;
    const startY = pos.y;
    const w = 60;
    const h = 40;

    const path = createBezierPath();
    addPoint(path, startX - w / 2, startY - h / 2);
    addPoint(path, startX + w / 2, startY - h / 2);
    addPoint(path, startX + w / 2, startY + h / 2);
    addPoint(path, startX - w / 2, startY + h / 2);
    closePath(path);
    layerState.addPathToActive(path);
    this._render();
  }

  _onCircleDown(pos) {
    const cx = pos.x;
    const cy = pos.y;
    const r = 25;
    const k = 0.5522847498;

    const path = createBezierPath();
    addPoint(path, cx, cy - r, cx + r * k, cy - r, cx - r * k, cy - r);
    addPoint(path, cx + r, cy, cx + r, cy - r * k, cx + r, cy + r * k);
    addPoint(path, cx, cy + r, cx - r * k, cy + r, cx + r * k, cy + r);
    addPoint(path, cx - r, cy, cx - r, cy + r * k, cx - r, cy - r * k);
    closePath(path);
    layerState.addPathToActive(path);
    this._render();
  }

  _findHoverTarget(pos) {
    const active = this._getEditableActive();
    if (!active) return null;
    for (let i = active.paths.length - 1; i >= 0; i--) {
      const hit = findPointAt(active.paths[i], pos.x, pos.y, 12);
      if (hit) return { ...hit, pathIndex: i };
    }
    return null;
  }

  _commitActiveLayer() {
    const active = this._getEditableActive();
    if (active) {
      this.viewport.refreshLayer(active.id);
    }
  }

  _render() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    if (this.canvas.width !== rect.width * dpr || this.canvas.height !== rect.height * dpr) {
      this.canvas.width = rect.width * dpr;
      this.canvas.height = rect.height * dpr;
      this.canvas.style.width = rect.width + 'px';
      this.canvas.style.height = rect.height + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    this.ctx.clearRect(0, 0, rect.width, rect.height);

    if (this.currentTool === 'select') {
      this._renderSelection();
    }

    this._renderCurrentPath();
  }

  _renderSelection() {
    const active = this._getEditableActive();
    if (!active) return;
    const z = active.zOffset;

    for (const path of active.paths) {
      if (path.points.length < 2) continue;
      this._drawPathOnScreen(path, z);

      for (let i = 0; i < path.points.length; i++) {
        const pt = path.points[i];
        const anchorScreen = this._paperToScreen(pt.x, pt.y, z);
        this._drawControlLine(anchorScreen, this._paperToScreen(pt.cp1x, pt.cp1y, z));
        this._drawControlLine(anchorScreen, this._paperToScreen(pt.cp2x, pt.cp2y, z));
        this._drawControlHandle(this._paperToScreen(pt.cp1x, pt.cp1y, z), i, 'cp1');
        this._drawControlHandle(this._paperToScreen(pt.cp2x, pt.cp2y, z), i, 'cp2');
        this._drawAnchorPoint(anchorScreen, i);
      }
    }
  }

  _drawPathOnScreen(path, z) {
    const cmds = pathToCanvasCommands(path);
    if (cmds.length === 0) return;

    this.ctx.beginPath();
    for (const cmd of cmds) {
      switch (cmd.type) {
        case 'M': {
          const s = this._paperToScreen(cmd.x, cmd.y, z);
          this.ctx.moveTo(s.x, s.y);
          break;
        }
        case 'C': {
          const cp1 = this._paperToScreen(cmd.cp1x, cmd.cp1y, z);
          const cp2 = this._paperToScreen(cmd.cp2x, cmd.cp2y, z);
          const end = this._paperToScreen(cmd.x, cmd.y, z);
          this.ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, end.x, end.y);
          break;
        }
        case 'Z':
          this.ctx.closePath();
          break;
      }
    }

    if (path.closed) {
      this.ctx.strokeStyle = 'rgba(0, 200, 255, 0.8)';
      this.ctx.setLineDash([]);
      this.ctx.lineWidth = 1.5;
      this.ctx.stroke();
      this.ctx.fillStyle = 'rgba(0, 200, 255, 0.08)';
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = 'rgba(255, 80, 80, 0.9)';
      this.ctx.setLineDash([6, 4]);
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    }
  }

  _drawAnchorPoint(screenPos, index) {
    const isHovered = this.hoverTarget &&
      this.hoverTarget.type === 'anchor' &&
      this.hoverTarget.pointIndex === index;
    const isDragged = this.dragTarget &&
      this.dragTarget.type === 'anchor' &&
      this.dragTarget.pointIndex === index;

    const size = isDragged ? 6 : (isHovered ? 5 : 4);
    this.ctx.fillStyle = isDragged ? '#ff4466' : (isHovered ? '#66ccff' : '#ffffff');
    this.ctx.strokeStyle = '#000000';
    this.ctx.lineWidth = 1;

    this.ctx.beginPath();
    this.ctx.rect(screenPos.x - size / 2, screenPos.y - size / 2, size, size);
    this.ctx.fill();
    this.ctx.stroke();
  }

  _drawControlHandle(screenPos, pointIndex, handle) {
    const isHovered = this.hoverTarget &&
      this.hoverTarget.type === 'control' &&
      this.hoverTarget.pointIndex === pointIndex &&
      this.hoverTarget.handle === handle;
    const isDragged = this.dragTarget &&
      this.dragTarget.type === 'control' &&
      this.dragTarget.pointIndex === pointIndex &&
      this.dragTarget.handle === handle;

    const size = isDragged ? 5 : (isHovered ? 4.5 : 3.5);
    this.ctx.fillStyle = isDragged ? '#ff4466' : (isHovered ? '#66ccff' : '#ffaa00');
    this.ctx.strokeStyle = '#000000';
    this.ctx.lineWidth = 0.8;

    this.ctx.beginPath();
    this.ctx.arc(screenPos.x, screenPos.y, size / 2, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
  }

  _drawControlLine(from, to) {
    this.ctx.beginPath();
    this.ctx.moveTo(from.x, from.y);
    this.ctx.lineTo(to.x, to.y);
    this.ctx.strokeStyle = 'rgba(255, 170, 0, 0.4)';
    this.ctx.lineWidth = 0.8;
    this.ctx.stroke();
  }

  _renderCurrentPath() {
    if (!this.currentPath || this.currentPath.points.length < 1) return;
    const active = this._getEditableActive();
    if (!active) return;
    const z = active.zOffset;

    this._drawPathOnScreen(this.currentPath, z);

    for (let i = 0; i < this.currentPath.points.length; i++) {
      const pt = this.currentPath.points[i];
      const anchorScreen = this._paperToScreen(pt.x, pt.y, z);
      this._drawControlLine(anchorScreen, this._paperToScreen(pt.cp1x, pt.cp1y, z));
      this._drawControlLine(anchorScreen, this._paperToScreen(pt.cp2x, pt.cp2y, z));
      this._drawControlHandle(this._paperToScreen(pt.cp1x, pt.cp1y, z), i, 'cp1');
      this._drawControlHandle(this._paperToScreen(pt.cp2x, pt.cp2y, z), i, 'cp2');
      this._drawAnchorPoint(anchorScreen, i);
    }

    if (this.isDrawing) {
      const lastPt = this.currentPath.points[this.currentPath.points.length - 1];
      const lastScreen = this._paperToScreen(lastPt.x, lastPt.y, z);
      const mouseScreen = this._paperToScreen(this.mousePos.x, this.mousePos.y, z);

      this.ctx.beginPath();
      this.ctx.moveTo(lastScreen.x, lastScreen.y);
      this.ctx.lineTo(mouseScreen.x, mouseScreen.y);
      this.ctx.strokeStyle = 'rgba(0, 200, 255, 0.4)';
      this.ctx.lineWidth = 1;
      this.ctx.setLineDash([4, 4]);
      this.ctx.stroke();
      this.ctx.setLineDash([]);
    }
  }

  setTool(tool) {
    if (this.isDrawing && tool !== 'pen') {
      this._finishPath(false);
    }
    this.currentTool = tool;
    this.canvas.classList.toggle('editing', tool !== 'select');
    this._render();
  }

  resize() {
    this._render();
  }
}

export default BezierEditor;
