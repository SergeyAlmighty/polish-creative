import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from 'three-mesh-bvh';
import { loadEnvironment, loadMascot } from '../core/mascotLoader.js';
import { extractMascotGeometry } from '../core/instancedMascot.js';

THREE.Mesh.prototype.raycast = acceleratedRaycast;
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;

export class Variant10Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.isSculpting = false;
    this.isReady = false;
    this.brushRadius = 0.053;
    this.brushStrength = 0.016;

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
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07070d);
    this.camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0.3, 5.8);
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.7,
      0.45,
      0.45
    );
    this.composer.addPass(this.bloomPass);
  }

  async _build() {
    const env = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();
    const geometry = extractMascotGeometry(gltf.scene).toNonIndexed();
    geometry.computeVertexNormals();
    geometry.computeBoundsTree();
    this.basePositions = geometry.attributes.position.array.slice();

    const material = new THREE.MeshPhysicalMaterial({
      color: 0xd0dcff,
      metalness: 0.85,
      roughness: 0.2,
      envMap: env,
      envMapIntensity: env ? 1.8 : 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    const box = new THREE.Box3().setFromObject(this.mesh);
    const size = box.getSize(new THREE.Vector3());
    const scale = 2.8 / Math.max(size.x, size.y, size.z);
    this.mesh.scale.setScalar(scale);
    this.mesh.updateMatrixWorld(true);
    this.scene.add(this.mesh);

    this.brush = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffb6e8,
        wireframe: true,
        transparent: true,
        opacity: 0.32,
      })
    );
    this.brush.visible = false;
    this.scene.add(this.brush);

    this.scene.add(new THREE.AmbientLight(0x2a2940, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(3, 6, 4);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x91b3ff, 1.2, 16);
    rim.position.set(-2, 1, 2);
    this.scene.add(rim);
  }

  _setPointer(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    this.mouse.targetX = this.pointer.x;
    this.mouse.targetY = this.pointer.y;
  }

  _sculptAt(point, normal, invert = false) {
    if (!this.mesh) return;
    const posAttr = this.mesh.geometry.attributes.position;
    const arr = posAttr.array;
    const localPoint = this.mesh.worldToLocal(point.clone());
    const localNormal = normal.clone().transformDirection(
      new THREE.Matrix4().extractRotation(this.mesh.matrixWorld).invert()
    );
    const dir = invert ? -1 : 1;

    for (let i = 0; i < arr.length; i += 3) {
      const v = new THREE.Vector3(arr[i], arr[i + 1], arr[i + 2]);
      const d = v.distanceTo(localPoint);
      if (d > this.brushRadius) continue;
      const falloff = 1 - d / this.brushRadius;
      const power = falloff * falloff * this.brushStrength * dir;
      v.addScaledVector(localNormal, power);
      arr[i] = v.x;
      arr[i + 1] = v.y;
      arr[i + 2] = v.z;
    }

    posAttr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.attributes.normal.needsUpdate = true;
    this.mesh.geometry.computeBoundsTree();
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

    this._onPointerDown = (e) => {
      if (!this.isReady) return;
      this.isSculpting = true;
      this._setPointer(e);
      this._handleSculpt(e.shiftKey);
    };
    this._onPointerMove = (e) => {
      this._setPointer(e);
      if (this.isSculpting) this._handleSculpt(e.shiftKey);
    };
    this._onPointerUp = () => {
      this.isSculpting = false;
    };
    this._onKeyDown = (e) => {
      if (e.code === 'KeyR' && this.mesh && this.basePositions) {
        const arr = this.mesh.geometry.attributes.position.array;
        arr.set(this.basePositions);
        this.mesh.geometry.attributes.position.needsUpdate = true;
        this.mesh.geometry.computeVertexNormals();
        this.mesh.geometry.attributes.normal.needsUpdate = true;
        this.mesh.geometry.computeBoundsTree();
      }
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  _handleSculpt(invert = false) {
    if (!this.mesh) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObject(this.mesh, false)[0];
    if (!hit) {
      this.brush.visible = false;
      return;
    }

    this.brush.visible = true;
    this.brush.position.copy(hit.point);
    this.brush.scale.setScalar(this.brushRadius);

    if (this.isSculpting) {
      this._sculptAt(hit.point, hit.face.normal, invert);
    }
  }

  update() {
    if (!this.isReady || !this.mesh) return;
    const t = this.clock.getElapsedTime();
    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.06;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.06;

    this.mesh.rotation.y = t * 0.18 + this.mouse.x * 0.5;
    this.mesh.rotation.x = this.mouse.y * 0.2;

    this.camera.position.x = this.mouse.x * 0.6;
    this.camera.position.y = 0.25 + this.mouse.y * 0.45;
    this.camera.lookAt(0, 0, 0);
    this.bloomPass.strength = 0.62 + Math.sin(t * 1.1) * 0.1;

    this.composer.render();
  }

  dispose() {
    this.isReady = false;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    if (this.mesh) {
      this.mesh.geometry.disposeBoundsTree?.();
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    }
    this.brush?.geometry?.dispose();
    this.brush?.material?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
