import * as THREE from 'three';
import {
  loadMascot,
  loadEnvironment,
  applyChromeMaterials,
  normalizeMascot,
} from '../core/mascotLoader.js';

const GRAVITY = -18;
const FLOOR_Y = -0.85;
const DAMPING = 0.985;
const BOUNCE = 0.72;

class PhysicsSphere {
  constructor(mesh, radius, mass = 1) {
    this.mesh = mesh;
    this.radius = radius;
    this.mass = mass;
    this.position = mesh.position.clone();
    this.velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 2,
      Math.random() * 2,
      (Math.random() - 0.5) * 2
    );
    this.angularVelocity = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5
    ).multiplyScalar(2);
  }

  integrate(dt) {
    this.velocity.y += GRAVITY * dt;
    this.position.addScaledVector(this.velocity, dt);

    if (this.position.y - this.radius < FLOOR_Y) {
      this.position.y = FLOOR_Y + this.radius;
      this.velocity.y = Math.abs(this.velocity.y) * BOUNCE;
      this.velocity.x *= 0.92;
      this.velocity.z *= 0.92;
    }

    const wall = 2.8;
    ['x', 'z'].forEach((axis) => {
      if (this.position[axis] > wall) {
        this.position[axis] = wall;
        this.velocity[axis] *= -BOUNCE;
      } else if (this.position[axis] < -wall) {
        this.position[axis] = -wall;
        this.velocity[axis] *= -BOUNCE;
      }
    });

    this.velocity.multiplyScalar(DAMPING);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.x += this.angularVelocity.x * dt;
    this.mesh.rotation.y += this.angularVelocity.y * dt;
    this.mesh.rotation.z += this.angularVelocity.z * dt;
  }
}

export class Variant3Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.bodies = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.drag = { active: false, body: null, plane: new THREE.Plane(), offset: new THREE.Vector3() };
    this.mascotBody = null;

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initBounds();
    this._bindEvents();

    this.ready = this._loadScene();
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
    this.scene.background = new THREE.Color(0x060608);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 1.5, 6);
    this.camera.lookAt(0, 0, 0);
  }

  _initLights() {
    this.scene.add(new THREE.AmbientLight(0x404060, 0.5));
    const dir = new THREE.DirectionalLight(0xffffff, 2);
    dir.position.set(4, 8, 5);
    this.scene.add(dir);
    const accent = new THREE.PointLight(0xc8b4ff, 1.2, 15);
    accent.position.set(-2, 2, 3);
    this.scene.add(accent);
  }

  _initBounds() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshStandardMaterial({
        color: 0x12121a,
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    this.scene.add(floor);

    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x9ee8ff,
      transparent: true,
      opacity: 0.2,
    });
    const edges = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-2.8, FLOOR_Y + 0.01, -2.8),
      new THREE.Vector3(2.8, FLOOR_Y + 0.01, -2.8),
      new THREE.Vector3(2.8, FLOOR_Y + 0.01, 2.8),
      new THREE.Vector3(-2.8, FLOOR_Y + 0.01, 2.8),
      new THREE.Vector3(-2.8, FLOOR_Y + 0.01, -2.8),
    ]);
    this.scene.add(new THREE.Line(edges, edgeMat));
  }

  _spawnOrbs(envMap) {
    const colors = [0x9ee8ff, 0xc8b4ff, 0xffb4e8, 0xe8ffb4];
    for (let i = 0; i < 12; i++) {
      const r = 0.12 + Math.random() * 0.1;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: colors[i % colors.length],
          metalness: 0.9,
          roughness: 0.15,
          envMap,
          envMapIntensity: 1.2,
          clearcoat: 1,
        })
      );
      mesh.position.set(
        (Math.random() - 0.5) * 3,
        1 + Math.random() * 2.5,
        (Math.random() - 0.5) * 3
      );
      this.scene.add(mesh);
      this.bodies.push(new PhysicsSphere(mesh, r, 0.5 + Math.random()));
    }
  }

  async _loadScene() {
    const envMap = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();

    this.mascot = gltf.scene;
    applyChromeMaterials(this.mascot, envMap);
    const { baseY } = normalizeMascot(this.mascot, 1.8, 0);
    this.mascotBaseY = baseY;
    this.scene.add(this.mascot);

    const box = new THREE.Box3().setFromObject(this.mascot);
    const size = box.getSize(new THREE.Vector3());
    const mascotRadius = Math.max(size.x, size.y, size.z) * 0.35;

    this.mascotBody = new PhysicsSphere(this.mascot, mascotRadius, 3);
    this.mascotBody.position.set(0, 1.2, 0);
    this.mascotBody.velocity.set(0, 0, 0);
    this.bodies.push(this.mascotBody);

    this._spawnOrbs(envMap);
  }

  _bindEvents() {
    this._onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    this._onPointerDown = (e) => {
      this.drag.body = null;
      this._setPointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      for (const body of this.bodies) {
        const hits = this.raycaster.intersectObject(body.mesh, true);
        if (hits.length) {
          this.drag.body = body;
          break;
        }
      }

      if (!this.drag.body) return;

      this.drag.active = true;
      this.drag.plane.setFromNormalAndCoplanarPoint(
        this.camera.getWorldDirection(new THREE.Vector3()).negate(),
        this.drag.body.position
      );
      const pt = new THREE.Vector3();
      this.raycaster.ray.intersectPlane(this.drag.plane, pt);
      this.drag.offset.copy(this.drag.body.position).sub(pt);
      this.drag.body.velocity.set(0, 0, 0);
      this.canvas.setPointerCapture?.(e.pointerId);
    };

    this._onPointerMove = (e) => {
      this._setPointer(e);
      if (!this.drag.active || !this.drag.body) return;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const pt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.drag.plane, pt)) {
        this.drag.body.position.copy(pt.add(this.drag.offset));
        this.drag.body.position.y = Math.max(
          this.drag.body.position.y,
          FLOOR_Y + this.drag.body.radius
        );
        this.drag.body.mesh.position.copy(this.drag.body.position);
      }
    };

    this._onPointerUp = (e) => {
      if (!this.drag.active || !this.drag.body) {
        this.drag.active = false;
        return;
      }

      this._setPointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const dir = this.raycaster.ray.direction.clone().multiplyScalar(8);
      this.drag.body.velocity.copy(dir);
      this.drag.body.angularVelocity.set(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6
      );

      this.drag.active = false;
      this.drag.body = null;
    };

    window.addEventListener('resize', this._onResize);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  _setPointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _resolveCollisions() {
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) {
        const a = this.bodies[i];
        const b = this.bodies[j];
        const delta = new THREE.Vector3().subVectors(b.position, a.position);
        const dist = delta.length();
        const minDist = a.radius + b.radius;

        if (dist >= minDist || dist < 0.0001) continue;

        const n = delta.normalize();
        const overlap = minDist - dist;
        const totalMass = a.mass + b.mass;
        a.position.addScaledVector(n, (-overlap * b.mass) / totalMass);
        b.position.addScaledVector(n, (overlap * a.mass) / totalMass);

        const relVel = new THREE.Vector3().subVectors(b.velocity, a.velocity);
        const sepVel = relVel.dot(n);
        if (sepVel > 0) continue;

        const impulse = (-(1 + BOUNCE) * sepVel) / (1 / a.mass + 1 / b.mass);
        const impulseVec = n.multiplyScalar(impulse);
        a.velocity.addScaledVector(impulseVec, -1 / a.mass);
        b.velocity.addScaledVector(impulseVec, 1 / b.mass);

        a.mesh.position.copy(a.position);
        b.mesh.position.copy(b.position);
      }
    }
  }

  update() {
    const dt = Math.min(this.clock.getDelta(), 0.033);

    if (!this.drag.active) {
      for (const body of this.bodies) {
        body.integrate(dt);
      }
      this._resolveCollisions();
    }

    const t = this.clock.elapsedTime;
    this.camera.position.x = Math.sin(t * 0.2) * 0.5;
    this.camera.lookAt(0, 0.3, 0);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.renderer?.dispose();
  }
}
