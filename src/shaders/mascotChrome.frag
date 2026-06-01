uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec3 n = normalize(vWorldNormal);

  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8);
  float ripple = noise(vUv * 12.0 + uTime * 0.35 + uMouse * 0.5);
  float scan = sin(vUv.y * 40.0 - uTime * 2.5 + uMouse.x * 3.0) * 0.5 + 0.5;

  float hueShift = dot(n, vec3(0.3, 0.6, 0.9)) * 0.5 + 0.5;
  hueShift += ripple * 0.35 + fresnel * 0.4;

  vec3 col = mix(uColorA, uColorB, hueShift);
  col = mix(col, uColorC, fresnel);
  col += scan * 0.08 * uColorC;
  col += ripple * 0.12;

  float metal = 0.85 + fresnel * 0.25;
  gl_FragColor = vec4(col * metal, 1.0);
}
