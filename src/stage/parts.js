import * as THREE from 'three';

export function nextHidden(hidden, id) {
  return hidden.includes(id) ? hidden.filter(x => x !== id) : [...hidden, id];
}

// Rigid separation about each region's centre. Apply one common view scale
// so that the assembled brain and the expanded brain fit the same viewport.
export function positionPart(mesh, gap) {
  const expansion = gap / 55;
  const scale = 1 / (1 + expansion * 0.76);
  mesh.scale.setScalar(scale);
  mesh.position
    .copy(mesh.userData.center)
    .sub(ORIGIN)
    .multiplyScalar(scale * expansion)
    .addScaledVector(ORIGIN, 1 - scale);
  mesh.updateMatrixWorld(true);
}
const ORIGIN = new THREE.Vector3(0, -18, 8);

export class RegionParts {
  constructor(scene, invalidate, onStatus) {
    this.root = new THREE.Group();
    this.invalidate = invalidate;
    this.onStatus = onStatus;
    scene.add(this.root);
  }
  clear() {
    this.worker?.terminate();
    this.worker = null;
    this.atlas = null;
    for (const m of this.root.children) {
      m.geometry.disposeBoundsTree?.();
      m.geometry.dispose();
      m.material.dispose();
    }
    this.root.clear();
    this.root.visible = false;
  }
  display(atlas, settings, focus, hover) {
    if (atlas !== this.atlas) {
      this.clear();
      if (!atlas) return;
      this.atlas = atlas;
      this.onStatus('loading');
      const worker = (this.worker = new Worker(new URL('../engine/parts.worker.js', import.meta.url), {
        type: 'module',
      }));
      const fail = () => {
        if (this.worker !== worker) return;
        this.clear();
        this.onStatus('failed');
      };
      worker.onerror = fail;
      worker.onmessage = ({data}) => {
        if (this.worker !== worker) return;
        if (!data.length) {
          fail();
          return;
        }
        worker.terminate();
        this.worker = null;
        for (const {id, positions, indices} of data) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          g.setIndex(new THREE.BufferAttribute(indices, 1));
          g.computeVertexNormals();
          g.computeBoundingSphere();
          const rgb = atlas.byId.get(id).color;
          const color = new THREE.Color().setRGB(...rgb.map(n => n / 255), THREE.SRGBColorSpace);
          const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({color, side: THREE.DoubleSide}));
          mesh.userData = {center: g.boundingSphere.center.clone(), id};
          this.root.add(mesh);
        }
        this.refresh();
        this.onStatus('ready');
      };
      worker.postMessage({
        shape: atlas.shape,
        affine: atlas.affine,
        labels: atlas.data,
        ids: atlas.regions.filter(r => !r.surfaceOnly).map(r => r.id),
        maxId: atlas.maxId,
      });
    }
    this.settings = settings;
    this.focus = focus;
    this.hover = hover;
    if (atlas) this.refresh();
  }
  refresh() {
    const hidden = new Set(this.settings.hidden);
    this.root.visible = true;
    for (const m of this.root.children) {
      const id = m.userData.id;
      m.visible = !hidden.has(id);
      if (!m.visible) continue;
      positionPart(m, this.settings.gap);
      m.material.emissive.setHex(id === this.hover ? 0x514322 : id === this.focus ? 0x8a3017 : 0);
    }
    this.invalidate();
  }
  pick(raycaster) {
    const hit = raycaster.intersectObjects(
      this.root.children.filter(m => m.visible),
      false,
    )[0];
    if (!hit) return null;
    return {
      part: hit.object.userData.id,
      atlasId: this.atlas.id,
      surface: hit.object.worldToLocal(hit.point.clone()).toArray(),
      normal: hit.face.normal.toArray(),
      solid: true,
    };
  }
}
