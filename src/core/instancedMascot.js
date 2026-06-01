import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { collectMeshes } from './mascotLoader.js';

export function extractMascotGeometry(root) {
  root.updateMatrixWorld(true);
  const meshes = collectMeshes(root);
  const parts = meshes.map((mesh) => {
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    return geo;
  });

  if (!parts.length) {
    return new THREE.BoxGeometry(0.2, 0.4, 0.2);
  }

  const merged = mergeGeometries(parts, false) ?? parts[0].clone();
  merged.computeBoundingBox();
  merged.center();
  merged.computeBoundingSphere();
  return merged;
}

export function instanceScaleForGeometry(geometry, targetSize = 0.14) {
  geometry.computeBoundingSphere();
  const r = geometry.boundingSphere?.radius || 1;
  return targetSize / r;
}

export function createInstancedMascot(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

const _dummy = new THREE.Object3D();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();

export function setInstanceMatrix(mesh, index, position, rotation, scale) {
  _dummy.position.copy(position);
  if (rotation) {
    _dummy.rotation.set(rotation.x ?? 0, rotation.y ?? 0, rotation.z ?? 0);
  } else {
    _dummy.rotation.set(0, 0, 0);
  }
  _dummy.scale.setScalar(scale);
  _dummy.updateMatrix();
  mesh.setMatrixAt(index, _dummy.matrix);
}

export function lerpInstanceMatrices(
  mesh,
  current,
  targets,
  scales,
  rotations,
  t,
  time,
  { wobble = 0.25, bob = 0.02 } = {}
) {
  for (let i = 0; i < current.length; i++) {
    _from.copy(current[i]);
    _to.copy(targets[i]);
    _from.lerp(_to, t);

    _from.y += Math.sin(time * 2.2 + i * 0.15) * bob;

    const rotY = (rotations[i]?.y ?? 0) + Math.sin(time + i * 0.2) * wobble;
    setInstanceMatrix(mesh, i, _from, { x: 0, y: rotY, z: 0 }, scales[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

export function scatterPositions(count, radius = 14) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(
      new THREE.Vector3(
        (Math.random() - 0.5) * radius * 2,
        (Math.random() - 0.5) * radius,
        (Math.random() - 0.5) * radius * 2
      )
    );
  }
  return out;
}
