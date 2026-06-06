let _pathId = 1;

function createBezierPath(points = []) {
  return {
    id: _pathId++,
    closed: false,
    points: points,
    cutout: true
  };
}

function addPoint(path, x, y, cp1x = null, cp1y = null, cp2x = null, cp2y = null) {
  path.points.push({
    x, y,
    cp1x: cp1x !== null ? cp1x : x,
    cp1y: cp1y !== null ? cp1y : y,
    cp2x: cp2x !== null ? cp2x : x,
    cp2y: cp2y !== null ? cp2y : y
  });
  return path;
}

function closePath(path) {
  if (path.points.length < 3) return path;
  path.closed = true;
  return path;
}

function movePoint(path, pointIndex, x, y) {
  const pt = path.points[pointIndex];
  if (!pt) return path;
  const dx = x - pt.x;
  const dy = y - pt.y;
  pt.x = x;
  pt.y = y;
  pt.cp1x += dx;
  pt.cp1y += dy;
  pt.cp2x += dx;
  pt.cp2y += dy;
  return path;
}

function moveControlPoint(path, pointIndex, handle, x, y) {
  const pt = path.points[pointIndex];
  if (!pt) return path;
  if (handle === 'cp1') {
    pt.cp1x = x;
    pt.cp1y = y;
  } else if (handle === 'cp2') {
    pt.cp2x = x;
    pt.cp2y = y;
  }
  return path;
}

function pathToCanvasCommands(path) {
  if (path.points.length < 2) return [];
  const cmds = [];
  const p0 = path.points[0];
  cmds.push({ type: 'M', x: p0.x, y: p0.y });

  for (let i = 1; i < path.points.length; i++) {
    const prev = path.points[i - 1];
    const curr = path.points[i];
    cmds.push({
      type: 'C',
      cp1x: prev.cp2x, cp1y: prev.cp2y,
      cp2x: curr.cp1x, cp2y: curr.cp1y,
      x: curr.x, y: curr.y
    });
  }

  if (path.closed && path.points.length > 2) {
    const last = path.points[path.points.length - 1];
    const first = path.points[0];
    cmds.push({
      type: 'C',
      cp1x: last.cp2x, cp1y: last.cp2y,
      cp2x: first.cp1x, cp2y: first.cp1y,
      x: first.x, y: first.y
    });
    cmds.push({ type: 'Z' });
  }

  return cmds;
}

function pathToSVG(path) {
  const cmds = pathToCanvasCommands(path);
  let d = '';
  for (const cmd of cmds) {
    switch (cmd.type) {
      case 'M': d += `M ${cmd.x.toFixed(2)} ${cmd.y.toFixed(2)} `; break;
      case 'C': d += `C ${cmd.cp1x.toFixed(2)} ${cmd.cp1y.toFixed(2)} ${cmd.cp2x.toFixed(2)} ${cmd.cp2y.toFixed(2)} ${cmd.x.toFixed(2)} ${cmd.y.toFixed(2)} `; break;
      case 'Z': d += 'Z '; break;
    }
  }
  return d.trim();
}

function isPointNear(x1, y1, x2, y2, threshold = 8) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return (dx * dx + dy * dy) <= (threshold * threshold);
}

function findPointAt(path, x, y, threshold = 10) {
  for (let i = 0; i < path.points.length; i++) {
    const pt = path.points[i];
    if (isPointNear(pt.x, pt.y, x, y, threshold)) {
      return { type: 'anchor', pointIndex: i };
    }
    if (isPointNear(pt.cp1x, pt.cp1y, x, y, threshold)) {
      return { type: 'control', pointIndex: i, handle: 'cp1' };
    }
    if (isPointNear(pt.cp2x, pt.cp2y, x, y, threshold)) {
      return { type: 'control', pointIndex: i, handle: 'cp2' };
    }
  }
  return null;
}

export {
  createBezierPath,
  addPoint,
  closePath,
  movePoint,
  moveControlPoint,
  pathToCanvasCommands,
  pathToSVG,
  isPointNear,
  findPointAt
};
