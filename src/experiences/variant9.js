import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from 'three-mesh-bvh';
import { loadEnvironment, loadMascot, applyChromeMaterials, normalizeMascot } from '../core/mascotLoader.js';

THREE.Mesh.prototype.raycast = acceleratedRaycast;
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;

export class Variant9Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.raycaster = new THREE.Raycaster();
    this.lasers = [];
    this.targets = [];
    this.tmpDir = new THREE.Vector3();
    this.spin = {
      active: false,
      angle: 0,
      speed: 0,
      targetSpeed: 0,
    };
    this.lookTarget = new THREE.Vector3(0, 0.05, 0);
    this.viewAxis = new THREE.Vector3(0, 0, -1);
    this.viewRight = new THREE.Vector3(1, 0, 0);
    this.viewUp = new THREE.Vector3(0, 1, 0);
    this.emitterCenter = new THREE.Vector3();
    this.aimPoint = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._toCam = new THREE.Vector3();
    this._yAxis = new THREE.Vector3(0, 1, 0);
    this._beamStart = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._beamVec = new THREE.Vector3();
    this._beamMid = new THREE.Vector3();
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
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04050a);
    this.scene.fog = new THREE.FogExp2(0x04050a, 0.02);

    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    this.camera.position.set(0, 0.15, 6.3);
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.95,
      0.4,
      0.35
    );
    this.composer.addPass(this.bloomPass);
  }

  async _build() {
    const env = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();
    this.mascot = gltf.scene;
    applyChromeMaterials(this.mascot, env);
    normalizeMascot(this.mascot, 3.1, 0);
    this.scene.add(this.mascot);

    this.raycastMeshes = [];
    this.mascot.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.computeBoundsTree();
      this.raycastMeshes.push(child);
    });

    this._createLasers();

    this.scene.add(new THREE.AmbientLight(0x24283b, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(4, 5, 4);
    this.scene.add(key);
    const fill = new THREE.PointLight(0x8bc6ff, 1.8, 20);
    fill.position.set(-2, 1.5, 3);
    this.scene.add(fill);
  }

  _createLasers() {
    const count = 96;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random());
      const normU = Math.cos(angle) * radius;
      const normV = Math.sin(angle) * radius;

      const beamGeo = new THREE.CylinderGeometry(0.01, 0.028, 1, 8, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL(0.48 + Math.random() * 0.22, 0.88, 0.62 + Math.random() * 0.12),
        transparent: true,
        opacity: 0.82 + Math.random() * 0.12,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      this.scene.add(beam);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 12, 12),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.9,
        })
      );
      this.scene.add(hit);

      this.lasers.push({
        normU,
        normV,
        forwardBias: Math.random(),
        aimBiasU: (Math.random() - 0.5) * 1.4,
        aimBiasV: (Math.random() - 0.5) * 1.4,
        origin: new THREE.Vector3(),
        phase: Math.random() * Math.PI * 2,
        beam,
        hit,
      });
    }
  }

  _updateCameraBasis() {
    this.viewAxis.copy(this.lookTarget).sub(this.camera.position).normalize();
    this.viewRight.crossVectors(this.viewAxis, this._worldUp);
    if (this.viewRight.lengthSq() < 1e-6) {
      this.viewRight.set(1, 0, 0);
    } else {
      this.viewRight.normalize();
    }
    this.viewUp.crossVectors(this.viewRight, this.viewAxis).normalize();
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
      this.spin.active = !this.spin.active;
      this.spin.targetSpeed = this.spin.active ? 1.8 : 0;
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('click', this._onClick);
  }

  _updateLasers(t) {
    const cursorTiltX = this.mouse.x * 0.65;
    const cursorTiltY = this.mouse.y * 0.45;
    this.spin.speed += (this.spin.targetSpeed - this.spin.speed) * 0.06;
    this.spin.angle += this.spin.speed * 0.016;

    this._updateCameraBasis();

    const camDist = this.camera.position.distanceTo(this.lookTarget);
    const emitForward = THREE.MathUtils.clamp(camDist * 0.74, 3.8, camDist - 1.0);
    const minForward = Math.max(this.camera.near * 10, camDist * 0.45);

    const vFov = (this.camera.fov * Math.PI) / 180;
    const frustumH = Math.tan(vFov * 0.5) * emitForward;
    const frustumW = frustumH * this.camera.aspect;
    const spreadX = frustumW * 1.2;
    const spreadY = frustumH * 1.25;

    const cos = Math.cos(this.spin.angle);
    const sin = Math.sin(this.spin.angle);

    for (const laser of this.lasers) {
      const wobbleU = Math.sin(t * 0.9 + laser.phase) * 0.05;
      const wobbleV = Math.cos(t * 1.1 + laser.phase * 1.3) * 0.045;
      let u = laser.normU + wobbleU;
      let v = laser.normV + wobbleV;

      if (this.spin.active || Math.abs(this.spin.speed) > 0.001) {
        const ru = u * cos - v * sin;
        const rv = u * sin + v * cos;
        u = ru;
        v = rv;
      }

      const forward =
        emitForward + (laser.forwardBias - 0.5) * emitForward * 0.08;

      const origin = laser.origin
        .copy(this.camera.position)
        .addScaledVector(this.viewAxis, forward)
        .addScaledVector(this.viewRight, u * spreadX)
        .addScaledVector(this.viewUp, v * spreadY);

      this._toCam.copy(origin).sub(this.camera.position);
      if (this._toCam.dot(this.viewAxis) < minForward) {
        origin
          .copy(this.camera.position)
          .addScaledVector(this.viewAxis, minForward)
          .addScaledVector(this.viewRight, u * spreadX)
          .addScaledVector(this.viewUp, v * spreadY);
      }

      const aim = this.aimPoint
        .copy(this.lookTarget)
        .addScaledVector(this.viewRight, cursorTiltX + laser.aimBiasU * 0.35)
        .addScaledVector(this.viewUp, cursorTiltY + laser.aimBiasV * 0.35);

      const dir = this.tmpDir.copy(aim).sub(origin).normalize();

      this.raycaster.set(origin, dir);
      this.raycaster.far = 18;
      const hit = this.raycaster.intersectObjects(this.raycastMeshes, false)[0];

      const target = hit
        ? this._target.copy(hit.point)
        : this._target.copy(origin).addScaledVector(dir, 7.5);

      const tailExtend = 3.2 + laser.forwardBias * 2.2;
      this._beamStart.copy(origin).addScaledVector(dir, -tailExtend);

      const len = this._beamStart.distanceTo(target);
      if (len < 0.05) continue;

      this._beamVec.subVectors(target, this._beamStart);
      this._beamMid.copy(this._beamStart).addScaledVector(this._beamVec, 0.5);

      laser.beam.position.copy(this._beamMid);
      laser.beam.scale.set(1, len, 1);
      laser.beam.quaternion.setFromUnitVectors(
        this._yAxis,
        this._beamVec.normalize()
      );

      laser.hit.position.copy(target);
      const pulse = 0.86 + Math.sin(t * 10 + laser.phase * 4) * 0.24;
      laser.hit.scale.setScalar(pulse);
      laser.hit.material.opacity = hit ? 0.95 : 0.35;

      if (hit?.object?.material) {
        const mat = hit.object.material;
        if (Array.isArray(mat)) {
          mat[0].emissive?.setHex(0x204887);
        } else {
          mat.emissive?.setHex(0x204887);
          mat.emissiveIntensity = 0.75;
        }
      }
    }
  }

  update() {
    if (!this.isReady || !this.mascot) return;
    const t = this.clock.getElapsedTime();

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.07;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.07;

    this._updateLasers(t);

    this.mascot.rotation.y = Math.sin(t * 0.22) * 0.28 + this.mouse.x * 0.2;
    this.mascot.rotation.x = this.mouse.y * 0.08;

    this.camera.position.x = Math.sin(t * 0.18) * 0.5 + this.mouse.x * 0.75;
    this.camera.position.y = 0.1 + this.mouse.y * 0.55;
    this.camera.lookAt(this.lookTarget);
    this.bloomPass.strength = 0.82 + Math.sin(t * 1.4) * 0.16;

    this.composer.render();
  }

  dispose() {
    this.isReady = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('click', this._onClick);
    if (this.mascot) {
      this.mascot.traverse((child) => {
        if (!child.isMesh) return;
        child.geometry?.disposeBoundsTree?.();
      });
    }
    this.lasers.forEach((l) => {
      l.beam.geometry.dispose();
      l.beam.material.dispose();
      l.hit.geometry.dispose();
      l.hit.material.dispose();
    });
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
