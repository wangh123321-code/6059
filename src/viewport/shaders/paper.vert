varying vec3 vWorldPosition;
varying vec3 vNormal;
varying vec2 vUv;
varying float vFaceType;

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  vFaceType = normal.z > 0.5 ? 1.0 : (normal.z < -0.5 ? -1.0 : 0.0);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
