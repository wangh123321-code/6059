import * as THREE from 'three';

export function generateCutoutTexture(layer, paperSize) {
  const canvas = document.createElement('canvas');
  const resolution = 512;
  canvas.width = resolution;
  canvas.height = resolution;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, resolution, resolution);

  if (layer.paths && layer.paths.length > 0) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const closedPaths = layer.paths.filter(p => p.cutout !== false && p.closed && p.points.length >= 3);
    const openPaths = layer.paths.filter(p => p.cutout !== false && !p.closed && p.points.length >= 2);

    if (openPaths.length > 0) {
      for (const path of openPaths) {
        ctx.beginPath();
        const p0 = path.points[0];
        const sx = (p0.x / paperSize.width) * resolution;
        const sy = (p0.y / paperSize.height) * resolution;
        ctx.moveTo(sx, sy);
        for (let i = 1; i < path.points.length; i++) {
          const prev = path.points[i - 1];
          const curr = path.points[i];
          const cp1x = (prev.cp2x / paperSize.width) * resolution;
          const cp1y = (prev.cp2y / paperSize.height) * resolution;
          const cp2x = (curr.cp1x / paperSize.width) * resolution;
          const cp2y = (curr.cp1y / paperSize.height) * resolution;
          const ex = (curr.x / paperSize.width) * resolution;
          const ey = (curr.y / paperSize.height) * resolution;
          ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, ex, ey);
        }
        ctx.stroke();
      }
    }

    if (closedPaths.length > 0) {
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.rect(0, 0, resolution, resolution);
      for (const path of closedPaths) {
        const p0 = path.points[0];
        const sx = (p0.x / paperSize.width) * resolution;
        const sy = (p0.y / paperSize.height) * resolution;
        ctx.moveTo(sx, sy);
        for (let i = 1; i < path.points.length; i++) {
          const prev = path.points[i - 1];
          const curr = path.points[i];
          const cp1x = (prev.cp2x / paperSize.width) * resolution;
          const cp1y = (prev.cp2y / paperSize.height) * resolution;
          const cp2x = (curr.cp1x / paperSize.width) * resolution;
          const cp2y = (curr.cp1y / paperSize.height) * resolution;
          const ex = (curr.x / paperSize.width) * resolution;
          const ey = (curr.y / paperSize.height) * resolution;
          ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, ex, ey);
        }
        const last = path.points[path.points.length - 1];
        const first = path.points[0];
        const cp1x = (last.cp2x / paperSize.width) * resolution;
        const cp1y = (last.cp2y / paperSize.height) * resolution;
        const cp2x = (first.cp1x / paperSize.width) * resolution;
        const cp2y = (first.cp1y / paperSize.height) * resolution;
        const ex = (first.x / paperSize.width) * resolution;
        const ey = (first.y / paperSize.height) * resolution;
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, ex, ey);
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
  }

  const imageData = ctx.getImageData(0, 0, resolution, resolution);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
    data[i] = data[i + 1] = data[i + 2] = brightness > 128 ? 255 : 0;
  }
  ctx.putImageData(imageData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function generateOcclusionAtlas(cutoutTextures, cols) {
  const count = cutoutTextures.length;
  const rows = Math.ceil(count / cols);
  const cellSize = 512;
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = cellSize * cols;
  atlasCanvas.height = cellSize * rows;
  const ctx = atlasCanvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tex = cutoutTextures[i];
    if (tex && tex.image) {
      ctx.drawImage(tex.image, col * cellSize, row * cellSize, cellSize, cellSize);
    }
  }

  const texture = new THREE.CanvasTexture(atlasCanvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function createPaperLayerMesh(layer, layerIndex, paperSize, cutoutTexture, shaderUniforms) {
  const width = paperSize.width;
  const height = paperSize.height;
  const thickness = layer.thickness * 0.5;

  const geometry = new THREE.BoxGeometry(width, height, Math.max(0.1, thickness));

  const paperColor = new THREE.Color(layer.color);
  const ledColor = new THREE.Color('#fff5e0');

  const occlusionZUniforms = {};
  for (let i = 0; i < 20; i++) {
    occlusionZUniforms[`occlusionZ${i}`] = { value: 0.0 };
  }

  const uniforms = {
    paperColor: { value: paperColor },
    paperThickness: { value: layer.thickness },
    cutoutMap: { value: cutoutTexture },
    layerZ: { value: layer.zOffset },
    ledIntensity: { value: shaderUniforms.ledIntensity || 1.5 },
    ledColor: { value: ledColor },
    ambientIntensity: { value: shaderUniforms.ambientIntensity || 0.15 },
    totalLayers: { value: 5 },
    layerIndex: { value: layerIndex },
    paperWidth: { value: width },
    paperHeight: { value: height },
    occlusionAtlas: { value: null },
    occlusionCount: { value: 0 },
    ...occlusionZUniforms,
    atlasCols: { value: 5.0 }
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: shaderUniforms.vertexShader,
    fragmentShader: shaderUniforms.fragmentShader,
    uniforms,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0, layer.zOffset);
  mesh.userData = { layerId: layer.id, layerIndex };

  return mesh;
}

export function updateMeshFromLayer(mesh, layer, paperSize, cutoutTexture) {
  if (!mesh) return;
  mesh.position.z = layer.zOffset;

  const thickness = layer.thickness * 0.5;
  mesh.geometry.dispose();
  mesh.geometry = new THREE.BoxGeometry(paperSize.width, paperSize.height, Math.max(0.1, thickness));

  mesh.material.uniforms.paperColor.value.set(layer.color);
  mesh.material.uniforms.paperThickness.value = layer.thickness;
  mesh.material.uniforms.layerZ.value = layer.zOffset;

  if (cutoutTexture) {
    if (mesh.material.uniforms.cutoutMap.value) {
      mesh.material.uniforms.cutoutMap.value.dispose();
    }
    mesh.material.uniforms.cutoutMap.value = cutoutTexture;
  }
}
