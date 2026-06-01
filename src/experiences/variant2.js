import * as THREE from 'three';
import {
  loadMascot,
  loadEnvironment,
  applyChromeMaterials,
  normalizeMascot,
  findArmParts,
} from '../core/mascotLoader.js';

export class Variant2Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.cheerPhase = 0;

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initStage();
    this._bindEvents();

    this.ready = this._loadModel();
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
    this.scene.background = new THREE.Color(0x0a0812);
    this.scene.fog = new THREE.FogExp2(0x0a0812, 0.12);

    this.camera = new THREE.PerspectiveCamera(
      38,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0.6, 5.2);
  }

  _initLights() {
    const key = new THREE.DirectionalLight(0xfff5e8, 2.4);
    key.position.set(2, 6, 4);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xff9ee8, 1.6);
    rim.position.set(-3, 2, -2);
    this.scene.add(rim);

    const bounce = new THREE.PointLight(0x9ee8ff, 1.4, 12);
    bounce.position.set(0, -0.5, 2);
    this.scene.add(bounce);

    this.scene.add(new THREE.AmbientLight(0x302040, 0.45));
  }

  _initStage() {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4, 64),
      new THREE.MeshStandardMaterial({
        color: 0x14101c,
        metalness: 0.9,
        roughness: 0.25,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.05;
    this.scene.add(floor);

    const ringGeo = new THREE.TorusGeometry(2.2, 0.02, 8, 80);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc8b4ff,
      transparent: true,
      opacity: 0.35,
    });
    this.heroRing = new THREE.Mesh(ringGeo, ringMat);
    this.heroRing.rotation.x = Math.PI / 2;
    this.heroRing.position.y = -1.02;
    this.scene.add(this.heroRing);
  }

  async _loadModel() {
    const envMap = await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();

    this.mascot = gltf.scene;
    applyChromeMaterials(this.mascot, envMap);
    const { scale, baseY } = normalizeMascot(this.mascot, 2.4, 0);
    this.modelScale = scale;
    this.baseY = baseY;

    this.rig = findArmParts(this.mascot);
    this.scene.add(this.mascot);

    if (gltf.animations?.length) {
      this.mixer = new THREE.AnimationMixer(this.mascot);
      gltf.animations.forEach((clip, i) => {
        const action = this.mixer.clipAction(clip);
        action.play();
        action.weight = i === 0 ? 1 : 0.3;
      });
    }
  }

  _bindEvents() {
    this._onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  update() {
    const dt = this.clock.getDelta();
    const t = this.clock.elapsedTime;
    this.cheerPhase += dt;

    const bounce = Math.abs(Math.sin(t * 4.2));
    const hop = Math.pow(bounce, 0.65);
    const squash = 1 - hop * 0.08;
    const stretch = 1 + hop * 0.06;

    if (this.mascot) {
      const y = this.baseY + hop * 0.55 + Math.sin(t * 8) * 0.03;
      this.mascot.position.y = y;
      this.mascot.rotation.y = Math.sin(t * 0.6) * 0.15;
      this.mascot.rotation.z = Math.sin(t * 3.5) * 0.06 * hop;

      const s = this.modelScale;
      this.mascot.scale.set(s * (1 + (stretch - 1) * 0.5), s * squash, s * (1 + (stretch - 1) * 0.5));

      if (this.rig) {
        const wave = Math.sin(t * 6) * 0.55;
        const cheer = Math.sin(t * 3) * 0.25;

        this.rig.left.forEach((mesh, i) => {
          const base = mesh.userData.baseRotation;
          mesh.rotation.z = base.z + 0.35 + wave * 0.5 + cheer;
          mesh.rotation.x = base.x + Math.sin(t * 5 + i) * 0.35;
          mesh.rotation.y = base.y - 0.15;
        });

        this.rig.right.forEach((mesh, i) => {
          const base = mesh.userData.baseRotation;
          mesh.rotation.z = base.z - 0.35 - wave * 0.5 - cheer;
          mesh.rotation.x = base.x + Math.sin(t * 5 + i) * 0.35;
          mesh.rotation.y = base.y + 0.15;
        });

        this.rig.body.forEach((mesh) => {
          const base = mesh.userData.baseRotation;
          mesh.rotation.x = base.x + Math.sin(t * 4) * 0.04;
        });
      }
    }

    if (this.heroRing) {
      this.heroRing.rotation.z = t * 0.4;
      this.heroRing.material.opacity = 0.25 + hop * 0.35;
      this.heroRing.scale.setScalar(1 + hop * 0.08);
    }

    const camBob = hop * 0.12;
    this.camera.position.y = 0.6 + camBob;
    this.camera.position.x = Math.sin(t * 0.35) * 0.25;
    this.camera.lookAt(0, 0.1 + hop * 0.2, 0);

    if (this.mixer) this.mixer.update(dt);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer?.dispose();
  }
}
