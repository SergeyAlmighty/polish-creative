import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { loadMascot, loadEnvironment } from '../core/mascotLoader.js';
import mascotVert from '../shaders/mascotChrome.vert?raw';
import mascotFrag from '../shaders/mascotChrome.frag?raw';

export class Variant4Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initPost();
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
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020204);

    this.camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 0.4, 4.8);

    this.shaderUniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uColorA: { value: new THREE.Color(0x1a1030) },
      uColorB: { value: new THREE.Color(0x9ee8ff) },
      uColorC: { value: new THREE.Color(0xff6ec8) },
    };
  }

  _initLights() {
    this.scene.add(new THREE.AmbientLight(0x111122, 0.2));
  }

  _initPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.1,
      0.6,
      0.35
    );
    this.composer.addPass(this.bloomPass);
  }

  _applyShaderMaterial(root) {
    root.traverse((child) => {
      if (!child.isMesh) return;
      child.material = new THREE.ShaderMaterial({
        vertexShader: mascotVert,
        fragmentShader: mascotFrag,
        uniforms: THREE.UniformsUtils.clone(this.shaderUniforms),
      });
      child.material.uniforms = this.shaderUniforms;
    });
  }

  async _loadModel() {
    await loadEnvironment(this.renderer, this.scene);
    const gltf = await loadMascot();

    this.mascot = gltf.scene;
    this._applyShaderMaterial(this.mascot);

    const box = new THREE.Box3().setFromObject(this.mascot);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = 2.3 / maxDim;

    this.mascot.scale.setScalar(scale);
    this.mascot.position.sub(center.multiplyScalar(scale));

    this.scene.add(this.mascot);

    const halo = new THREE.Mesh(
      new THREE.TorusKnotGeometry(1.6, 0.03, 120, 16),
      new THREE.MeshBasicMaterial({
        color: 0xc8b4ff,
        transparent: true,
        opacity: 0.25,
        wireframe: true,
      })
    );
    halo.name = 'halo';
    this.scene.add(halo);
    this.halo = halo;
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

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
  }

  update() {
    const t = this.clock.elapsedTime;

    this.mouse.x += (this.mouse.targetX - this.mouse.x) * 0.08;
    this.mouse.y += (this.mouse.targetY - this.mouse.y) * 0.08;

    this.shaderUniforms.uTime.value = t;
    this.shaderUniforms.uMouse.value.set(this.mouse.x, this.mouse.y);

    const palette = 0.5 + 0.5 * Math.sin(t * 0.3);
    this.shaderUniforms.uColorB.value.setHSL(0.55 + this.mouse.x * 0.08, 0.9, 0.55 + palette * 0.15);
    this.shaderUniforms.uColorC.value.setHSL(0.85 + this.mouse.y * 0.06, 0.85, 0.6);

    if (this.mascot) {
      this.mascot.rotation.y = t * 0.35 + this.mouse.x * 0.5;
      this.mascot.rotation.x = Math.sin(t * 0.7) * 0.12 + this.mouse.y * 0.2;
      this.mascot.position.y = Math.sin(t * 1.1) * 0.12;
    }

    if (this.halo) {
      this.halo.rotation.x = t * 0.25;
      this.halo.rotation.y = t * 0.4;
      this.halo.material.opacity = 0.15 + Math.sin(t * 2) * 0.1;
    }

    this.bloomPass.strength = 0.9 + Math.sin(t * 1.5) * 0.25;
    this.camera.position.x = this.mouse.x * 0.4;
    this.camera.position.y = 0.4 + this.mouse.y * 0.25;
    this.camera.lookAt(0, 0, 0);

    this.composer.render();
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
