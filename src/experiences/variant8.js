import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from 'three-mesh-bvh';
import { loadMascot, normalizeMascot, collectMeshes } from '../core/mascotLoader.js';

THREE.Mesh.prototype.raycast = acceleratedRaycast;
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;

const MAX_SPHERES = 14000;
const GRID_STEP = 0.11;

function smooth01(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export class Variant8Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.isReady = false;
    this.burst = { active: false, startTime: 0, duration: 1.25 };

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
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05060c);
    this.scene.fog = new THREE.FogExp2(0x05060c, 0.055);

    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 0.2, 7.2);
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.85,
      0.5,
      0.4
    );
    this.composer.addPass(this.bloomPass);
  }

  _collectVolumeMeshes(root) {
    root.updateMatrixWorld(true);
    const meshes = collectMeshes(root);
    const out = [];

    for (const mesh of meshes) {
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      geo.computeBoundsTree();

      const helper = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      );
      helper.visible = false;
      out.push(helper);
    }
    return out;
  }

  _isInside(point, meshes, raycaster) {
    // Odd-even rule: ray from point; odd intersections => inside.
    raycaster.set(point, new THREE.Vector3(1, 0, 0));
    let hits = 0;
    for (const mesh of meshes) {
      const intersections = raycaster.intersectObject(mesh, false);
      hits += intersections.length;
    }
    return hits % 2 === 1;
  }

  _sampleInteriorPoints(meshes) {
    const box = new THREE.Box3();
    for (const m of meshes) box.expandByObject(m);

    const min = box.min.clone();
    const max = box.max.clone();
    const raycaster = new THREE.Raycaster();
    raycaster.firstHitOnly = false;
    raycaster.far = max.x - min.x + 2;

    const points = [];
    for (let y = min.y; y <= max.y; y += GRID_STEP) {
      for (let z = min.z; z <= max.z; z += GRID_STEP) {
        for (let x = min.x; x <= max.x; x += GRID_STEP) {
          const p = new THREE.Vector3(x + 1e-4, y, z);
          if (this._isInside(p, meshes, raycaster)) {
            points.push(p.clone());
            if (points.length >= MAX_SPHERES) return points;
          }
        }
      }
    }
    return points;
  }

  async _build() {
    const gltf = await loadMascot();
    this.mascot = gltf.scene;
    normalizeMascot(this.mascot, 3.2, 0);
    this.scene.add(this.mascot);

    // Subtle shell so interior particles are visible.
    this.mascot.traverse((child) => {
      if (!child.isMesh) return;
      child.material = new THREE.MeshPhysicalMaterial({
        color: 0x8492b2,
        metalness: 0.55,
        roughness: 0.45,
        transparent: true,
        opacity: 0.1,
        transmission: 0.5,
      });
    });

    const volumeMeshes = this._collectVolumeMeshes(this.mascot);
    const interior = this._sampleInteriorPoints(volumeMeshes);
    this.targets = interior;

    const sphereGeo = new THREE.SphereGeometry(0.028, 8, 8);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xaed9ff,
      emissive: 0x4e8ad6,
      emissiveIntensity: 1.2,
      metalness: 0.2,
      roughness: 0.2,
      transparent: true,
      opacity: 0.95,
    });

    this.soulMesh = new THREE.InstancedMesh(sphereGeo, sphereMat, interior.length);
    this.soulMesh.frustumCulled = false;
    this.scene.add(this.soulMesh);

    this.flowSeeds = interior.map(() => Math.random());
    this.phaseSeeds = interior.map(() => Math.random() * Math.PI * 2);
    this.fillDuration = 6.5;
    this.startTime = 0;
    this.sources = interior.map((target, i) => {
      const a = this.phaseSeeds[i];
      const lift = (Math.random() - 0.5) * 2.8;
      const radius = 5.2 + Math.random() * 1.4;
      return new THREE.Vector3(
        Math.cos(a) * radius,
        lift,
        Math.sin(a) * radius
      );
    });
    this.tmpObject = new THREE.Object3D();

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 6, 4);
    this.scene.add(key);

    const fill = new THREE.PointLight(0x6fa8ff, 2, 16);
    fill.position.set(-2, 1, 2);
    this.scene.add(fill);
    this.fillLight = fill;

    this.scene.add(new THREE.AmbientLight(0x22253a, 0.75));
    this._updateInstances(0);
  }

  _updateInstances(time) {
    if (!this.soulMesh) return;

    const fillProgress = smooth01((time - this.startTime) / this.fillDuration);
    for (let i = 0; i < this.targets.length; i++) {
      const target = this.targets[i];
      const seed = this.flowSeeds[i];
      const phase = this.phaseSeeds[i];
      const source = this.sources[i];

      const streamDelay = seed * 0.78;
      const stream = smooth01((fillProgress - streamDelay) / (1 - streamDelay));
      const localFlow = THREE.MathUtils.clamp(stream, 0, 1);

      const angle = time * 2.0 + phase + i * 0.004;
      const zig = Math.sin(time * 7.5 + i * 0.24) * 0.42;

      const entry = new THREE.Vector3(
        source.x + Math.cos(angle) * (1 - localFlow) * 1.15,
        source.y + zig * (1 - localFlow),
        source.z + Math.sin(angle * 0.9) * (1 - localFlow) * 1.15
      );

      const pos = entry.lerp(target, localFlow);

      if (localFlow >= 0.999) {
        // Once inside, keep each particle anchored to its own target.
        pos.copy(target);
        pos.x += Math.sin(time * 2.6 + phase) * 0.01;
        pos.y += Math.cos(time * 2.1 + phase) * 0.01;
        pos.z += Math.sin(time * 2.4 + phase) * 0.01;
      }

      if (this.burst.active) {
        const burstT = THREE.MathUtils.clamp(
          (time - this.burst.startTime) / this.burst.duration,
          0,
          1
        );
        const burstEase = 1 - Math.pow(1 - burstT, 3);
        const dir = target.clone().normalize();
        const spread = 3.6 + Math.sin(i * 0.13 + phase) * 0.45;
        const burstPos = target.clone().addScaledVector(dir, spread);
        burstPos.y += Math.sin(i * 0.2 + time * 4.2) * 0.35;
        burstPos.x += Math.cos(i * 0.15 + time * 3.7) * 0.25;
        burstPos.z += Math.sin(i * 0.11 + time * 3.9) * 0.25;
        pos.lerp(burstPos, burstEase);
      }

      this.tmpObject.position.copy(pos);
      this.tmpObject.scale.setScalar(0.45 + localFlow * 0.9);
      this.tmpObject.rotation.set(0, angle, 0);
      this.tmpObject.updateMatrix();
      this.soulMesh.setMatrixAt(i, this.tmpObject.matrix);
    }
    this.soulMesh.instanceMatrix.needsUpdate = true;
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
      const now = this.clock.getElapsedTime();
      this.burst.active = true;
      this.burst.startTime = now;

      // Start a new fill cycle right after burst is complete.
      this.startTime = now + this.burst.duration * 0.9;
    };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('click', this._onClick);
  }

  update() {
    if (!this.isReady || !this.soulMesh) return;
    const t = this.clock.getElapsedTime();

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.06;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.06;

    this._updateInstances(t);
    if (this.burst.active && t - this.burst.startTime > this.burst.duration) {
      this.burst.active = false;
    }
    this.soulMesh.rotation.y = Math.sin(t * 0.15) * 0.12;
    this.mascot.rotation.y = Math.sin(t * 0.25) * 0.2;

    this.camera.position.x = Math.sin(t * 0.2) * 0.8 + this.mouse.x * 1.2;
    this.camera.position.y = this.mouse.y * 0.7;
    this.camera.lookAt(0, 0.15, 0);

    this.fillLight.position.x = -2 + this.mouse.x * 2;
    this.fillLight.position.y = 1 + this.mouse.y;
    this.bloomPass.strength = 0.75 + Math.sin(t * 1.1) * 0.2;

    this.composer.render();
  }

  dispose() {
    this.isReady = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('click', this._onClick);
    if (this.soulMesh) {
      this.soulMesh.geometry.dispose();
      this.soulMesh.material.dispose();
    }
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
