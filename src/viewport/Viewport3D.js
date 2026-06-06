import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { generateCutoutTexture, generateOcclusionAtlas, createPaperLayerMesh, updateMeshFromLayer } from './PaperLayerMesh.js';
import { layerState, DEFAULT_PAPER_SIZE } from '../core/LayerState.js';
import { globalBus } from '../core/EventBus.js';

import paperVertexShader from './shaders/paper.vert?raw';
import paperFragmentShader from './shaders/paper.frag?raw';

class Viewport3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.paperSize = { ...DEFAULT_PAPER_SIZE };
    this.meshes = new Map();
    this.cutoutTextures = new Map();
    this.ledIntensity = 1.5;
    this.ambientIntensity = 0.15;
    this.ledColorTemp = 4500;
    this.ledColor = new THREE.Color('#fff5e0');

    this._init();
    this._setupLights();
    this._setupFrame();
    this._setupControls();
    this._bindEvents();
    this._syncLayers();
    this._animate();
  }

  _init() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = rect.width || 800;
    const h = rect.height || 600;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x0d0d1a);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0d0d1a, 0.002);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 1, 2000);
    this.camera.position.set(0, -50, 180);
    this.camera.lookAt(0, 0, 40);
  }

  _setupLights() {
    const ambient = new THREE.AmbientLight(0x333340, 0.3);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.4);
    dirLight.position.set(50, -30, 100);
    this.scene.add(dirLight);
  }

  _setupFrame() {
    const pw = this.paperSize.width;
    const ph = this.paperSize.height;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x2a1810,
      roughness: 0.8,
      metalness: 0.1
    });

    const frameDepth = 40;
    const frameThickness = 8;
    const maxZ = 100;

    const backGeom = new THREE.BoxGeometry(pw + frameThickness * 2, ph + frameThickness * 2, 2);
    const backMesh = new THREE.Mesh(backGeom, frameMat);
    backMesh.position.set(0, 0, -2);
    this.scene.add(backMesh);

    const ledGeom = new THREE.PlaneGeometry(pw, ph);
    const ledMat = new THREE.MeshBasicMaterial({
      color: 0xfff5e0,
      transparent: true,
      opacity: 0.6
    });
    this.ledPlane = new THREE.Mesh(ledGeom, ledMat);
    this.ledPlane.position.set(0, 0, 0.5);
    this.scene.add(this.ledPlane);

    const sideGeom = new THREE.BoxGeometry(frameThickness, ph + frameThickness * 2, maxZ + 4);
    const leftFrame = new THREE.Mesh(sideGeom, frameMat);
    leftFrame.position.set(-(pw / 2 + frameThickness / 2), 0, maxZ / 2);
    this.scene.add(leftFrame);

    const rightFrame = new THREE.Mesh(sideGeom, frameMat);
    rightFrame.position.set(pw / 2 + frameThickness / 2, 0, maxZ / 2);
    this.scene.add(rightFrame);

    const topBottomGeom = new THREE.BoxGeometry(pw, frameThickness, maxZ + 4);
    const topFrame = new THREE.Mesh(topBottomGeom, frameMat);
    topFrame.position.set(0, ph / 2 + frameThickness / 2, maxZ / 2);
    this.scene.add(topFrame);

    const bottomFrame = new THREE.Mesh(topBottomGeom, frameMat);
    bottomFrame.position.set(0, -(ph / 2 + frameThickness / 2), maxZ / 2);
    this.scene.add(bottomFrame);

    const gridHelper = new THREE.GridHelper(400, 20, 0x222244, 0x111133);
    gridHelper.rotation.x = Math.PI / 2;
    gridHelper.position.z = -5;
    this.scene.add(gridHelper);
  }

  _setupControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0, 40);
    this.controls.minDistance = 50;
    this.controls.maxDistance = 600;
    this.controls.update();
  }

  _bindEvents() {
    globalBus.on('layer:change', () => this._syncLayers());
    globalBus.on('viewport:resize', (w, h) => this._onResize(w, h));
    globalBus.on('lighting:ledIntensity', (v) => {
      this.ledIntensity = v;
      this._updateLightingUniforms();
    });
    globalBus.on('lighting:ambientIntensity', (v) => {
      this.ambientIntensity = v;
      this._updateLightingUniforms();
    });
    globalBus.on('lighting:ledColorTemp', (v) => {
      this.ledColorTemp = v;
      this.ledColor = this._tempToColor(v);
      this._updateLightingUniforms();
    });

    const resizeObserver = new ResizeObserver(() => {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this._onResize(rect.width, rect.height);
    });
    resizeObserver.observe(this.canvas.parentElement);
  }

  _tempToColor(kelvin) {
    const t = kelvin / 100;
    let r, g, b;
    if (t <= 66) {
      r = 255;
      g = Math.min(255, Math.max(0, 99.4708025861 * Math.log(t) - 161.1195681661));
      b = t <= 19 ? 0 : Math.min(255, Math.max(0, 138.5177312231 * Math.log(t - 10) - 305.0447927307));
    } else {
      r = Math.min(255, Math.max(0, 329.698727446 * Math.pow(t - 60, -0.1332047592)));
      g = Math.min(255, Math.max(0, 288.1221695283 * Math.pow(t - 60, -0.0755148492)));
      b = 255;
    }
    return new THREE.Color(r / 255, g / 255, b / 255);
  }

  _syncLayers() {
    const flattened = layerState.getFlattenedLayers();
    const activeIds = new Set(flattened.map(l => l.id));

    for (const [id, mesh] of this.meshes) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        this.meshes.delete(id);
      }
    }

    for (const [id, tex] of this.cutoutTextures) {
      if (!activeIds.has(id)) {
        tex.dispose();
        this.cutoutTextures.delete(id);
      }
    }

    const sorted = layerState.getSortedLayers();
    sorted.forEach((layer, index) => {
      const cutoutTex = generateCutoutTexture(layer, this.paperSize);

      if (this.cutoutTextures.has(layer.id)) {
        this.cutoutTextures.get(layer.id).dispose();
      }
      this.cutoutTextures.set(layer.id, cutoutTex);

      if (this.meshes.has(layer.id)) {
        const mesh = this.meshes.get(layer.id);
        updateMeshFromLayer(mesh, layer, this.paperSize, cutoutTex);
        mesh.visible = layer._effectiveVisible !== undefined ? layer._effectiveVisible : layer.visible;
      } else {
        const mesh = createPaperLayerMesh(layer, index, this.paperSize, cutoutTex, {
          vertexShader: paperVertexShader,
          fragmentShader: paperFragmentShader,
          ledIntensity: this.ledIntensity,
          ambientIntensity: this.ambientIntensity
        });
        mesh.visible = layer._effectiveVisible !== undefined ? layer._effectiveVisible : layer.visible;
        this.scene.add(mesh);
        this.meshes.set(layer.id, mesh);
      }
    });

    this._updateOcclusionUniforms(sorted);
  }

  _updateOcclusionUniforms(sortedLayers) {
    if (!sortedLayers) sortedLayers = layerState.getSortedLayers();

    const atlasCols = 5;

    for (const [id, mesh] of this.meshes) {
      const layer = sortedLayers.find(l => l.id === id);
      if (!layer) continue;

      const uniforms = mesh.material.uniforms;
      uniforms.totalLayers.value = sortedLayers.length;

      const layerIdx = sortedLayers.findIndex(l => l.id === id);
      uniforms.layerIndex.value = layerIdx;

      const occlusionLayers = [];
      for (let i = sortedLayers.length - 1; i >= 0; i--) {
        const otherLayer = sortedLayers[i];
        if (otherLayer.zOffset > layer.zOffset) {
          if (this.cutoutTextures.has(otherLayer.id)) {
            occlusionLayers.push({
              texture: this.cutoutTextures.get(otherLayer.id),
              z: otherLayer.zOffset
            });
          }
        }
      }

      const maxOcc = Math.min(occlusionLayers.length, 20);
      if (maxOcc > 0) {
        const atlas = generateOcclusionAtlas(
          occlusionLayers.slice(0, maxOcc).map(o => o.texture),
          atlasCols
        );
        if (uniforms.occlusionAtlas.value) {
          uniforms.occlusionAtlas.value.dispose();
        }
        uniforms.occlusionAtlas.value = atlas;

        for (let i = 0; i < 20; i++) {
          uniforms[`occlusionZ${i}`].value = i < maxOcc ? occlusionLayers[i].z : 0;
        }
      }
      uniforms.occlusionCount.value = maxOcc;
      uniforms.atlasCols.value = atlasCols;
    }
  }

  _updateLightingUniforms() {
    for (const [, mesh] of this.meshes) {
      const u = mesh.material.uniforms;
      u.ledIntensity.value = this.ledIntensity;
      u.ambientIntensity.value = this.ambientIntensity;
      u.ledColor.value.copy(this.ledColor);
    }

    if (this.ledPlane) {
      const c = this.ledColor.clone();
      this.ledPlane.material.color.copy(c);
      this.ledPlane.material.opacity = 0.3 + this.ledIntensity * 0.2;
    }
  }

  _onResize(w, h) {
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  worldToScreen(worldPos) {
    const v3 = worldPos instanceof THREE.Vector3
      ? worldPos.clone()
      : new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z);
    const v = v3.project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width,
      y: (-v.y * 0.5 + 0.5) * rect.height
    };
  }

  screenToWorld(screenX, screenY, targetZ = 0) {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = (screenX / rect.width) * 2 - 1;
    const ndcY = -(screenY / rect.height) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -targetZ);
    const intersection = new THREE.Vector3();
    raycaster.ray.intersectPlane(plane, intersection);
    return intersection;
  }

  getActiveLayerZ() {
    const active = layerState.getActive();
    return active ? active.zOffset : 0;
  }

  refreshLayer(layerId) {
    const layer = layerState.findLayer(layerId);
    if (!layer) return;
    const flattened = layerState.getFlattenedLayers();
    const layerWithEffective = flattened.find(l => l.id === layerId);
    const cutoutTex = generateCutoutTexture(layer, this.paperSize);
    if (this.cutoutTextures.has(layer.id)) {
      this.cutoutTextures.get(layer.id).dispose();
    }
    this.cutoutTextures.set(layer.id, cutoutTex);

    const mesh = this.meshes.get(layer.id);
    if (mesh) {
      updateMeshFromLayer(mesh, layer, this.paperSize, cutoutTex);
      if (layerWithEffective) {
        mesh.visible = layerWithEffective._effectiveVisible !== undefined
          ? layerWithEffective._effectiveVisible
          : layer.visible;
      }
      this._updateOcclusionUniforms();
    }
  }
}

export default Viewport3D;
