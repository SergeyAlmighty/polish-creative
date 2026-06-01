import * as THREE from 'three';
import {
  loadMascot,
  loadEnvironment,
  applyChromeMaterials,
  normalizeMascot,
} from '../core/mascotLoader.js';

export class Variant7Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.ripples = [];
    this.isReady = false;

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initFloor();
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
    this.scene.background = new THREE.Color(0x08060c);

    this.camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 2.5, 6);

    this.kaleidoGroup = new THREE.Group();
    this.scene.add(this.kaleidoGroup);
  }

  _initLights() {
    this.scene.add(new THREE.AmbientLight(0x302040, 0.5));
    const key = new THREE.SpotLight(0xffffff, 3, 25, 0.5, 0.5);
    key.position.set(0, 8, 4);
    this.scene.add(key);
    this.key = key;
  }

  _initFloor() {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(5, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0e0c14,
        metalness: 0.9,
        roughness: 0.15,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.1;
    this.scene.add(floor);

    this.rippleMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.25, 48),
      new THREE.MeshBasicMaterial({
        color: 0x9ee8ff,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
      })
    );
    this.rippleMesh.rotation.x = -Math.PI / 2;
    this.rippleMesh.visible = false;
    this.scene.add(this.rippleMesh);
    this.ripplePool = [];
  }

  async _load() {
    const envMap = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();

    const template = gltf.scene;
    applyChromeMaterials(template, envMap);
    normalizeMascot(template, 1.6, 0);

    const slices = 6;
    for (let i = 0; i < slices; i++) {
      const clone = template.clone();
      const angle = (i / slices) * Math.PI * 2;
      clone.position.x = Math.cos(angle) * 1.35;
      clone.position.z = Math.sin(angle) * 1.35;
      clone.rotation.y = -angle + Math.PI / 2;
      this.kaleidoGroup.add(clone);
    }

    this.centerMascot = template.clone();
    this.centerMascot.scale.multiplyScalar(0.72);
    this.kaleidoGroup.add(this.centerMascot);
  }

  _spawnRipple(x, z) {
    const ring = this.rippleMesh.clone();
    ring.position.set(x, -1.08, z);
    ring.userData.life = 0;
    ring.userData.maxLife = 1.2;
    this.scene.add(ring);
    this.ripplePool.push(ring);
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
    this._onClick = (e) => {
      this._setPointer(e);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.1);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(this.pointer, this.camera);
      const hit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(plane, hit)) {
        this._spawnRipple(hit.x, hit.z);
      }
    };

    this.pointer = new THREE.Vector2();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('click', this._onClick);
  }

  _setPointer(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  update() {
    if (!this.isReady || !this.centerMascot) return;

    const t = this.clock.elapsedTime;
    const dt = this.clock.getDelta();

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.06;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.06;

    this.kaleidoGroup.rotation.y = t * 0.25 + this.mouse.x * 0.6;
    const breathe = 1 + Math.sin(t * 2) * 0.04;
    this.kaleidoGroup.scale.setScalar(breathe);

    this.centerMascot.rotation.y = t * 0.5;
    this.centerMascot.position.y = Math.sin(t * 1.5) * 0.1;

    this.camera.position.x = Math.sin(t * 0.2) * 0.8 + this.mouse.x * 1.2;
    this.camera.position.y = 2.2 + this.mouse.y * 0.4;
    this.camera.lookAt(0, 0, 0);

    this.key.position.x = this.mouse.x * 3;

    for (let i = this.ripplePool.length - 1; i >= 0; i--) {
      const ring = this.ripplePool[i];
      ring.userData.life += dt;
      const u = ring.userData.life / ring.userData.maxLife;
      const scale = 1 + u * 8;
      ring.scale.set(scale, scale, 1);
      ring.material.opacity = 0.5 * (1 - u);
      if (u >= 1) {
        this.scene.remove(ring);
        ring.geometry.dispose();
        ring.material.dispose();
        this.ripplePool.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.isReady = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('click', this._onClick);
    this.renderer?.dispose();
  }
}
