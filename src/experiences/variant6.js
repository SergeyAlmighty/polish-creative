import * as THREE from 'three';
import {
  loadMascot,
  loadEnvironment,
  applyChromeMaterials,
  normalizeMascot,
} from '../core/mascotLoader.js';

export class Variant6Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.scroll = { progress: 0 };
    this.isReady = false;
    this.ghosts = [];

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initRings();
    this._bindEvents();

    this.ready = this._load().then(() => {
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
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050510);
    this.scene.fog = new THREE.Fog(0x050510, 8, 22);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 1.5, 7);

    this.orbitPivot = new THREE.Group();
    this.scene.add(this.orbitPivot);

    this.ghostGroup = new THREE.Group();
    this.scene.add(this.ghostGroup);
  }

  _initLights() {
    this.scene.add(new THREE.AmbientLight(0x404060, 0.45));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(5, 8, 6);
    this.scene.add(key);
    const accent = new THREE.PointLight(0x9ee8ff, 1.5, 20);
    accent.position.set(-3, 2, 4);
    this.scene.add(accent);
    this.accent = accent;
  }

  _initRings() {
    this.rings = [];
    const colors = [0xc8b4ff, 0x9ee8ff, 0xffb4e8];

    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.8 + i * 0.55, 0.015, 8, 100),
        new THREE.MeshBasicMaterial({
          color: colors[i],
          transparent: true,
          opacity: 0.35 - i * 0.08,
        })
      );
      ring.rotation.x = Math.PI / 2 + i * 0.2;
      this.orbitPivot.add(ring);
      this.rings.push(ring);
    }
  }

  async _load() {
    const envMap = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();

    this.mascot = gltf.scene;
    applyChromeMaterials(this.mascot, envMap);
    normalizeMascot(this.mascot, 2, 0);
    this.orbitPivot.add(this.mascot);

    this.ghosts = [];
    for (let i = 0; i < 5; i++) {
      const ghost = this.mascot.clone();
      ghost.traverse((c) => {
        if (c.isMesh) {
          c.material = c.material.clone();
          c.material.transparent = true;
          c.material.opacity = 0.12 - i * 0.02;
          c.material.depthWrite = false;
        }
      });
      this.ghostGroup.add(ghost);
      this.ghosts.push(ghost);
    }
  }

  setScrollProgress(value) {
    this.scroll.progress = value;
  }

  _bindEvents() {
    this._onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    this._onPointerMove = (e) => {
      this.mouse.targetX = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.targetY = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    this._onWheel = (e) => {
      this.scroll.progress = THREE.MathUtils.clamp(
        this.scroll.progress + e.deltaY * 0.0008,
        0,
        1
      );
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('wheel', this._onWheel, { passive: true });
  }

  update() {
    if (!this.isReady || !this.ghosts?.length) return;

    const t = this.clock.elapsedTime;
    const p = this.scroll.progress;

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.05;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.05;

    const orbitAngle = t * 0.45 + p * Math.PI * 2;
    const orbitRadius = 0.6 + p * 0.8;
    this.orbitPivot.position.x = Math.cos(orbitAngle) * orbitRadius;
    this.orbitPivot.position.z = Math.sin(orbitAngle) * orbitRadius;
    this.orbitPivot.position.y = Math.sin(t * 1.2) * 0.25 + p * 0.5;
    this.orbitPivot.rotation.y = orbitAngle + Math.PI / 2;

    this.rings.forEach((ring, i) => {
      ring.rotation.z = t * (0.3 + i * 0.15);
      ring.rotation.x = Math.PI / 2 + Math.sin(t + i) * 0.3;
    });

    this.ghosts.forEach((ghost, i) => {
      const lag = (i + 1) * 0.35;
      const a = orbitAngle - lag * 0.4;
      ghost.position.set(
        Math.cos(a) * orbitRadius * (1 - i * 0.05),
        this.orbitPivot.position.y - i * 0.08,
        Math.sin(a) * orbitRadius * (1 - i * 0.05)
      );
      ghost.rotation.y = a + Math.PI / 2;
      ghost.scale.setScalar(1 - i * 0.04);
    });

    const camAngle = t * 0.2 + p * Math.PI;
    const camR = 6.5 - p * 1.5;
    this.camera.position.x = Math.sin(camAngle) * camR + this.mouse.x;
    this.camera.position.z = Math.cos(camAngle) * camR;
    this.camera.position.y = 1.2 + this.mouse.y * 0.5 + Math.sin(t * 0.5) * 0.2;
    this.camera.lookAt(this.orbitPivot.position);

    this.accent.position.x = this.mouse.x * 4;
    this.accent.position.y = 2 + this.mouse.y * 2;

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.isReady = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('wheel', this._onWheel);
    this.renderer?.dispose();
  }
}
