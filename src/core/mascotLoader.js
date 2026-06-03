import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const base = import.meta.env.BASE_URL;

export const MODEL_URL = `${base}models/Polished-man.glb`;
export const ENV_HDR_URL = `${base}env/studio_small_09_1k.hdr`;

export async function loadEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  try {
    const hdr = await new RGBELoader().loadAsync(ENV_HDR_URL);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const env = pmrem.fromEquirectangular(hdr).texture;
    scene.environment = env;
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

export function applyChromeMaterials(root, envMap) {
  root.traverse((child) => {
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
    child.material = physicalMats.length === 1 ? physicalMats[0] : physicalMats;
  });
}

export function normalizeMascot(mascot, targetSize = 2.2, yOffset = 0.15) {
  const box = new THREE.Box3().setFromObject(mascot);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const scale = targetSize / maxDim;

  mascot.scale.setScalar(scale);
  mascot.position.sub(center.multiplyScalar(scale));
  mascot.position.y += yOffset;

  return { scale, baseY: mascot.position.y, box };
}

export function loadMascot() {
  return new Promise((resolve, reject) => {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/gltf/`);

    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    loader.load(
      MODEL_URL,
      (gltf) => {
        dracoLoader.dispose();
        resolve(gltf);
      },
      undefined,
      (err) => {
        dracoLoader.dispose();
        reject(err);
      }
    );
  });
}

export function collectMeshes(root) {
  const meshes = [];
  root.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  return meshes;
}

/** Heuristic: tag meshes as body / left arm / right arm for procedural animation. */
export function findArmParts(mascot) {
  const meshes = collectMeshes(mascot);
  const left = [];
  const right = [];
  const body = [];
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();

  meshes.forEach((mesh) => {
    const name = (mesh.name || '').toLowerCase();
    tmpBox.setFromObject(mesh);
    tmpBox.getCenter(tmpCenter);
    mesh.userData.baseRotation = mesh.rotation.clone();

    if (/left|l_|_l|arm_l/.test(name) || tmpCenter.x < -0.12) {
      left.push(mesh);
    } else if (/right|r_|_r|arm_r/.test(name) || tmpCenter.x > 0.12) {
      right.push(mesh);
    } else if (/arm|hand|limb/.test(name)) {
      (tmpCenter.x >= 0 ? right : left).push(mesh);
    } else {
      body.push(mesh);
    }
  });

  if (!left.length && !right.length && meshes.length > 1) {
    const sorted = [...meshes].sort((a, b) => {
      tmpBox.setFromObject(a);
      const ax = tmpBox.getCenter(tmpCenter).x;
      tmpBox.setFromObject(b);
      const bx = tmpBox.getCenter(tmpCenter).x;
      return ax - bx;
    });
    const mid = Math.floor(sorted.length / 2);
    sorted.slice(0, mid).forEach((m) => left.push(m));
    sorted.slice(mid).forEach((m) => right.push(m));
  }

  return { left, right, body, all: meshes };
}
