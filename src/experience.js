import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

import bgVertex from './shaders/background.vert?raw';
import bgFragment from './shaders/background.frag?raw';

const MODEL_URL = './models/Polished-man.glb';

const chromaticShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.002 },
    uAngle: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    uniform float uAngle;
    varying vec2 vUv;

    void main() {
      vec2 offset = vec2(cos(uAngle), sin(uAngle)) * uAmount;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      gl_FragColor = vec4(r, g, b, 1.0);
    }
  `,
};

export class Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();

    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.scroll = { progress: 0, velocity: 0, lastY: 0 };
    this.burst = { active: false, time: 0 };

    this._initRenderer();
    this._initScene();
    this._initBackground();
    this._initLights();
    this._initFloor();
    this._initParticles();
    this._initPost();
    this._bindEvents();

    this.ready = this._loadModel();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 1.2, 4.5);
  }

  _initBackground() {
    this.bgUniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    };

    const bgMat = new THREE.ShaderMaterial({
      vertexShader: bgVertex,
      fragmentShader: bgFragment,
      uniforms: this.bgUniforms,
      depthWrite: false,
      depthTest: false,
    });

    const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    bgMesh.frustumCulled = false;
    const bgScene = new THREE.Scene();
    const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    bgScene.add(bgMesh);
    this.bgScene = bgScene;
    this.bgCam = bgCam;
  }

  _initLights() {
    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.keyLight.position.set(3, 5, 4);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9ee8ff, 1.8);
    this.rimLight.position.set(-4, 2, -3);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.PointLight(0xc8b4ff, 1.2, 20);
    this.fillLight.position.set(0, 1, 2);
    this.scene.add(this.fillLight);

    this.ambient = new THREE.AmbientLight(0x404060, 0.35);
    this.scene.add(this.ambient);
  }

  _initFloor() {
    const geo = new THREE.CircleGeometry(3.5, 64);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x111118,
      metalness: 1,
      roughness: 0.08,
      envMapIntensity: 1.5,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    });
    this.floor = new THREE.Mesh(geo, mat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -0.85;
    this.scene.add(this.floor);
  }

  _initParticles() {
    const count = 800;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = 0.5 + Math.random() * 2.5;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.3) * 3;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
      speeds[i] = 0.2 + Math.random() * 0.8;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    const mat = new THREE.PointsMaterial({
      color: 0x9ee8ff,
      size: 0.025,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.particles = new THREE.Points(geo, mat);
    this.particleBase = positions.slice();
    this.scene.add(this.particles);
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.55,
      0.4,
      0.85
    );
    this.composer.addPass(this.bloomPass);

    this.chromaticPass = new ShaderPass(chromaticShader);
    this.composer.addPass(this.chromaticPass);
  }

  async _loadModel() {
    const envMap = await this._loadEnvironment();

    return new Promise((resolve, reject) => {
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/gltf/`);

      const loader = new GLTFLoader();
      loader.setDRACOLoader(dracoLoader);

      loader.load(
        MODEL_URL,
        (gltf) => {
          this.mascot = gltf.scene;
          this.mascot.traverse((child) => {
            if (!child.isMesh) return;
            child.castShadow = true;
            child.receiveShadow = true;

            const mats = Array.isArray(child.material) ? child.material : [child.material];
            const physicalMats = mats.map((m) => {
              return new THREE.MeshPhysicalMaterial({
                color: m.color?.clone() ?? new THREE.Color(0xcccccc),
                map: m.map,
                normalMap: m.normalMap,
                metalness: 0.95,
                roughness: 0.12,
                envMap,
                envMapIntensity: 1.8,
                clearcoat: 1,
                clearcoatRoughness: 0.03,
                reflectivity: 1,
              });
            });
            child.material =
              physicalMats.length === 1 ? physicalMats[0] : physicalMats;
          });

          const box = new THREE.Box3().setFromObject(this.mascot);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const scale = 2.2 / maxDim;

          this.modelScale = scale;
          this.mascot.scale.setScalar(scale);
          this.mascot.position.sub(center.multiplyScalar(scale));
          this.mascot.position.y += 0.15;

          this.baseY = this.mascot.position.y;
          this.scene.add(this.mascot);

          if (gltf.animations?.length) {
            this.mixer = new THREE.AnimationMixer(this.mascot);
            const action = this.mixer.clipAction(gltf.animations[0]);
            action.play();
          }

          if (envMap) {
            this.floor.material.envMap = envMap;
            this.floor.material.needsUpdate = true;
          }

          dracoLoader.dispose();
          resolve();
        },
        undefined,
        (err) => {
          dracoLoader.dispose();
          reject(err);
        }
      );
    });
  }

  async _loadEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    try {
      const hdr = await new RGBELoader().loadAsync(
        'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr'
      );
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const env = pmrem.fromEquirectangular(hdr).texture;
      this.scene.environment = env;
      hdr.dispose();
      pmrem.dispose();
      return env;
    } catch {
      const cube = new THREE.CubeTextureLoader().load([
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ]);
      const env = pmrem.fromCubemap(cube).texture;
      pmrem.dispose();
      return env;
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('click', () => this._onClick());
  }

  setScrollProgress(value) {
    this.scroll.velocity = value - this.scroll.progress;
    this.scroll.progress = value;
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bgUniforms.uResolution.value.set(w, h);
  }

  _onPointerMove(e) {
    this.mouse.targetX = (e.clientX / window.innerWidth) * 2 - 1;
    this.mouse.targetY = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  _onClick() {
    this.burst.active = true;
    this.burst.time = 0;
    if (this.particles.material) {
      this.particles.material.opacity = 1;
      this.particles.material.size = 0.04;
    }
  }

  triggerBurst() {
    this._onClick();
  }

  update() {
    const dt = this.clock.getDelta();
    const elapsed = this.clock.elapsedTime;

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.06;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.06;

    const p = this.scroll.progress;

    this.bgUniforms.uTime.value = elapsed;
    this.bgUniforms.uMouse.value.set(this.mouse.x, this.mouse.y);
    this.bgUniforms.uScroll.value = p;

    const camY = 1.2 + p * 0.8;
    const camZ = 4.5 - p * 1.8;
    const camX = Math.sin(p * Math.PI) * 0.6;
    this.camera.position.x += (camX + this.mouse.x * 0.35 - this.camera.position.x) * 0.04;
    this.camera.position.y += (camY + this.mouse.y * 0.15 - this.camera.position.y) * 0.04;
    this.camera.position.z += (camZ - this.camera.position.z) * 0.04;
    this.camera.lookAt(0, 0.2 + p * 0.3, 0);

    this.keyLight.position.x = 3 + this.mouse.x * 4;
    this.keyLight.position.y = 5 + this.mouse.y * 2;
    this.fillLight.position.x = this.mouse.x * 2;
    this.fillLight.position.y = 1.5 + this.mouse.y;

    const chroma = 0.001 + Math.abs(this.scroll.velocity) * 0.0004 + p * 0.004;
    this.chromaticPass.uniforms.uAmount.value = chroma;
    this.chromaticPass.uniforms.uAngle.value = elapsed * 0.2 + this.mouse.x;

    this.bloomPass.strength = 0.45 + p * 0.35 + (this.burst.active ? 0.4 : 0);

    if (this.mascot) {
      const rise = THREE.MathUtils.smoothstep(p, 0, 0.35);
      const sink = THREE.MathUtils.smoothstep(p, 0.75, 1);
      const y = this.baseY - 2.5 * (1 - rise) + sink * 0.5;
      this.mascot.position.y += (y - this.mascot.position.y) * 0.08;

      const spin = p * Math.PI * 1.2;
      const idle = Math.sin(elapsed * 0.8) * 0.04;
      const targetRotY = spin + this.mouse.x * 0.4;
      this.mascot.rotation.y += (targetRotY - this.mascot.rotation.y) * 0.05;
      this.mascot.rotation.z = idle + this.mouse.y * 0.05;
      this.mascot.rotation.x = Math.sin(elapsed * 0.5) * 0.02 - p * 0.15;

      if (this.modelScale) {
        const breathe = 1 + Math.sin(elapsed * 1.2) * 0.015;
        this.mascot.scale.setScalar(this.modelScale * breathe);
      }
    }

    if (this.burst.active) {
      this.burst.time += dt;
      if (this.burst.time > 1.2) {
        this.burst.active = false;
        this.particles.material.opacity = 0.55;
        this.particles.material.size = 0.025;
      }
    }

    this._updateParticles(elapsed, dt);

    if (this.mixer) this.mixer.update(dt);

    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.bgScene, this.bgCam);
    this.renderer.autoClear = true;
    this.composer.render();
  }

  _updateParticles(elapsed, dt) {
    const pos = this.particles.geometry.attributes.position.array;
    const base = this.particleBase;
    const burst = this.burst.active ? 2.5 : 1;

    for (let i = 0; i < pos.length / 3; i++) {
      const i3 = i * 3;
      const speed = this.particles.geometry.attributes.aSpeed.array[i];
      const angle = elapsed * speed + i;
      pos[i3] = base[i3] + Math.cos(angle) * 0.02 * burst;
      pos[i3 + 1] =
        base[i3 + 1] +
        Math.sin(elapsed * speed * 2 + i) * 0.15 * burst +
        (this.burst.active ? dt * 2 : 0);
      pos[i3 + 2] = base[i3 + 2] + Math.sin(angle) * 0.02 * burst;
    }
    this.particles.geometry.attributes.position.needsUpdate = true;
    this.particles.rotation.y = elapsed * 0.05;
  }

}
