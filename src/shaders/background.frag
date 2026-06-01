uniform float uTime;
uniform vec2 uMouse;
uniform float uScroll;
uniform vec2 uResolution;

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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
  vec2 centered = (uv - 0.5) * aspect;

  float t = uTime * 0.15;
  vec2 flow = vec2(
    fbm(centered * 2.0 + t),
    fbm(centered * 2.0 - t + 4.0)
  );

  vec2 distorted = centered + flow * 0.12;
  float n = fbm(distorted * 3.5 + uScroll * 0.5);

  vec3 deep = vec3(0.02, 0.02, 0.05);
  vec3 violet = vec3(0.12, 0.06, 0.22);
  vec3 cyan = vec3(0.05, 0.18, 0.28);

  vec3 col = mix(deep, violet, smoothstep(0.2, 0.7, n));
  col = mix(col, cyan, smoothstep(0.55, 0.95, n) * 0.6);

  float vignette = 1.0 - dot(centered * 0.85, centered * 0.85);
  col *= 0.35 + 0.65 * vignette;

  vec2 mouse = uMouse * 0.5 + 0.5;
  float spotlight = 1.0 - smoothstep(0.0, 0.55, distance(uv, mouse));
  col += vec3(0.15, 0.2, 0.35) * spotlight * 0.35;

  float scan = sin((uv.y + uScroll * 0.3) * 120.0 + uTime * 2.0) * 0.015;
  col += scan;

  gl_FragColor = vec4(col, 1.0);
}
