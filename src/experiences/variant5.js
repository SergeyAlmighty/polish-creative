import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  loadMascot,
  loadEnvironment,
} from '../core/mascotLoader.js';
import { sampleTextPoints, fallbackTextPoints } from '../core/textSampler.js';
import {
  extractMascotGeometry,
  createInstancedMascot,
  lerpInstanceMatrices,
  scatterPositions,
  instanceScaleForGeometry,
} from '../core/instancedMascot.js';

export class Variant5Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.assemble = 0.15;
    this.isReady = false;

    this._initRenderer();
    this._initScene();
    this._initPost();
    this._bindEvents();

    this.ready = this._build().then(() => {
      this.isReady = true;
    });
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.35;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040408);
    this.scene.fog = new THREE.FogExp2(0x040408, 0.018);

    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 0, 10);
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.55,
      0.35,
      0.4
    );
    this.composer.addPass(this.bloomPass);
  }

  async _build() {
    const envMap = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();

    const geometry = extractMascotGeometry(gltf.scene);
    const unitScale = instanceScaleForGeometry(geometry, 0.055);

    const material = new THREE.MeshPhysicalMaterial({
      color: 0xe8e8f8,
      metalness: 0.9,
      roughness: 0.15,
      envMap,
      envMapIntensity: envMap ? 1.8 : 0.5,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    });

    let sampled = await sampleTextPoints(['we are', 'polished'], {
      font: '800 84px Syne, system-ui, sans-serif',
      step: 2,
      width: 1100,
      height: 380,
      worldWidth: 12,
      worldHeight: 4.2,
      lineHeight: 1.15,
    });

    if (sampled.length < 200) {
      sampled = await sampleTextPoints(['we are', 'polished'], {
        font: 'bold 64px Arial, sans-serif',
        step: 2,
        width: 1050,
        height: 360,
        worldWidth: 12,
        worldHeight: 4.2,
      });
    }

    if (sampled.length < 50) {
      sampled = fallbackTextPoints(600);
    }

    const count = sampled.length;
    this.targets = sampled.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    this.current = this.targets.map((t) => t.clone());
    this.scales = sampled.map(() => unitScale * (0.92 + Math.random() * 0.12));
    this.rotations = sampled.map(() => ({ x: 0, y: 0, z: 0 }));
    this.instanceOpts = { wobble: 0.04, bob: 0.008 };

    this.instanced = createInstancedMascot(geometry, material, count);
    this.scene.add(this.instanced);

    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(4, 6, 8);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xc8b4ff, 1.5);
    rim.position.set(-5, 2, -4);
    this.scene.add(rim);

    const fill = new THREE.PointLight(0x9ee8ff, 1.2, 30);
    fill.position.set(0, 0, 6);
    this.scene.add(fill);

    this.scene.add(new THREE.AmbientLight(0x505070, 0.65));

    lerpInstanceMatrices(
      this.instanced,
      this.current,
      this.targets,
      this.scales,
      this.rotations,
      1,
      0,
      this.instanceOpts
    );
  }

  _bindEvents() {
    this._onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };
    this._onPointerMove = (e) => {
      this.mouse.targetX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.targetY = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    this._onClick = () => {
      if (!this.isReady || !this.targets?.length) return;
      this.assemble = 0;
      this.current = scatterPositions(this.targets.length, 8);
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('click', this._onClick);
  }

  update() {
    if (!this.isReady || !this.instanced) return;

    const t = this.clock.elapsedTime;
    this.assemble = Math.min(1, this.assemble + this.clock.getDelta() * 0.4);

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.06;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.06;

    const ease = 1 - Math.pow(1 - this.assemble, 3);

    const ripple = this.mouse.x * 0.35;
    const adjustedTargets = this.targets.map((v, i) => {
      const off = Math.sin(t * 1.5 + v.x * 0.8 + i * 0.05) * 0.04;
      return new THREE.Vector3(
        v.x + ripple * 0.15,
        v.y + off + this.mouse.y * 0.2,
        v.z + Math.cos(t + i * 0.1) * 0.05
      );
    });

    lerpInstanceMatrices(
      this.instanced,
      this.current,
      adjustedTargets,
      this.scales,
      this.rotations,
      ease,
      t,
      this.instanceOpts
    );

    for (let i = 0; i < this.current.length; i++) {
      this.current[i].lerp(adjustedTargets[i], ease * 0.12 + 0.04);
    }

    this.camera.position.x = Math.sin(t * 0.15) * 0.4 + this.mouse.x * 0.5;
    this.camera.position.y = this.mouse.y * 0.3;
    this.camera.position.z = 10 - ease * 1;
    this.camera.lookAt(this.mouse.x * 0.25, this.mouse.y * 0.15, 0);

    this.bloomPass.strength = 0.45 + ease * 0.3;
    this.instanced.rotation.y = Math.sin(t * 0.12) * 0.06;

    this.composer.render();
  }

  dispose() {
    this.isReady = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('click', this._onClick);
    this.instanced?.geometry?.dispose();
    this.instanced?.material?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
