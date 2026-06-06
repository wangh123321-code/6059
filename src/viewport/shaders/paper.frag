precision highp float;

varying vec3 vWorldPosition;
varying vec3 vNormal;
varying vec2 vUv;
varying float vFaceType;

uniform vec3 paperColor;
uniform float paperThickness;
uniform sampler2D cutoutMap;
uniform float layerZ;
uniform float ledIntensity;
uniform vec3 ledColor;
uniform float ambientIntensity;
uniform int totalLayers;
uniform int layerIndex;
uniform float paperWidth;
uniform float paperHeight;

uniform sampler2D occlusionAtlas;
uniform int occlusionCount;
uniform float occlusionZ0;
uniform float occlusionZ1;
uniform float occlusionZ2;
uniform float occlusionZ3;
uniform float occlusionZ4;
uniform float occlusionZ5;
uniform float occlusionZ6;
uniform float occlusionZ7;
uniform float occlusionZ8;
uniform float occlusionZ9;
uniform float occlusionZ10;
uniform float occlusionZ11;
uniform float occlusionZ12;
uniform float occlusionZ13;
uniform float occlusionZ14;
uniform float occlusionZ15;
uniform float occlusionZ16;
uniform float occlusionZ17;
uniform float occlusionZ18;
uniform float occlusionZ19;
uniform float atlasCols;

float getOcclusionZ(int i) {
  if (i == 0) return occlusionZ0;
  if (i == 1) return occlusionZ1;
  if (i == 2) return occlusionZ2;
  if (i == 3) return occlusionZ3;
  if (i == 4) return occlusionZ4;
  if (i == 5) return occlusionZ5;
  if (i == 6) return occlusionZ6;
  if (i == 7) return occlusionZ7;
  if (i == 8) return occlusionZ8;
  if (i == 9) return occlusionZ9;
  if (i == 10) return occlusionZ10;
  if (i == 11) return occlusionZ11;
  if (i == 12) return occlusionZ12;
  if (i == 13) return occlusionZ13;
  if (i == 14) return occlusionZ14;
  if (i == 15) return occlusionZ15;
  if (i == 16) return occlusionZ16;
  if (i == 17) return occlusionZ17;
  if (i == 18) return occlusionZ18;
  if (i == 19) return occlusionZ19;
  return 0.0;
}

vec2 atlasUV(vec2 localUV, int layerIdx) {
  float col = mod(float(layerIdx), atlasCols);
  float row = floor(float(layerIdx) / atlasCols);
  float cellW = 1.0 / atlasCols;
  float cellH = 1.0 / ceil(float(occlusionCount) / atlasCols);
  return vec2(col * cellW + localUV.x * cellW, row * cellH + localUV.y * cellH);
}

float sampleAtlasPCF(vec2 uv, float radius) {
  float result = 0.0;
  float texelSize = 1.0 / 512.0;
  for (float x = -1.0; x <= 1.0; x += 1.0) {
    for (float y = -1.0; y <= 1.0; y += 1.0) {
      vec2 offset = vec2(x, y) * texelSize * radius;
      result += texture2D(occlusionAtlas, uv + offset).r;
    }
  }
  return result / 9.0;
}

float computeLightTransmission(vec2 uv) {
  float transmission = 1.0;
  int occIdx = 0;
  for (int i = 0; i < 20; i++) {
    if (i >= occlusionCount) break;
    float occZ = getOcclusionZ(i);
    if (occZ <= layerZ) continue;
    vec2 aUV = atlasUV(uv, i);
    float occlusion = sampleAtlasPCF(aUV, 2.0);
    float dist = abs(occZ - layerZ);
    float shadowSoftness = 1.0 + dist * 0.02;
    float shadow = (1.0 - occlusion) * (1.0 - 0.15 / shadowSoftness);
    transmission *= (1.0 - shadow * 0.85);
  }
  return clamp(transmission, 0.0, 1.0);
}

void main() {
  float cutout = texture2D(cutoutMap, vUv).r;
  vec3 color;

  if (vFaceType > 0.5) {
    float lightTransmission = computeLightTransmission(vUv);

    if (cutout < 0.5) {
      vec3 lightPass = ledColor * ledIntensity * lightTransmission;
      float edgeDist = abs(cutout - 0.5);
      float glow = exp(-edgeDist * 8.0) * 0.4 * ledIntensity;
      color = lightPass + ledColor * glow * lightTransmission;
      color += ambientIntensity * vec3(0.3, 0.28, 0.25) * 0.3;
    } else {
      color = paperColor * ambientIntensity;
      float bleed = max(0.0, 1.0 - paperThickness * 0.8) * 0.2;
      color += ledColor * bleed * lightTransmission * ledIntensity;
      float edgeGlow = 0.0;
      float texelSize = 1.0 / 512.0;
      for (float x = -2.0; x <= 2.0; x += 1.0) {
        for (float y = -2.0; y <= 2.0; y += 1.0) {
          vec2 offset = vec2(x, y) * texelSize;
          if (texture2D(cutoutMap, vUv + offset).r < 0.5) {
            edgeGlow += 1.0;
          }
        }
      }
      edgeGlow /= 25.0;
      color += ledColor * edgeGlow * 0.3 * lightTransmission * ledIntensity;
    }

    float paperTexture = 0.95 + 0.05 * fract(sin(dot(vUv * 1000.0, vec2(12.9898, 78.233))) * 43758.5453);
    color *= paperTexture;
  } else if (vFaceType < -0.5) {
    float lightTransmission = computeLightTransmission(vUv);
    color = paperColor * ambientIntensity * 0.5;
    color += ledColor * 0.4 * lightTransmission * ledIntensity;
  } else {
    color = paperColor * ambientIntensity * 0.7;
    float lightTransmission = computeLightTransmission(vUv);
    color += ledColor * 0.1 * lightTransmission * ledIntensity;
  }

  gl_FragColor = vec4(color, 1.0);
}
