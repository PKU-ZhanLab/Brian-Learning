// The 3D brain, kept outside React: a three.js scene that the Brain3D component
// feeds with store state. MNI axes are used directly (x right, y anterior, z up).
import {firstShells} from '../data/firstView.js';
import {RegionParts} from './parts.js';
import {fetchTyped} from '../data/fetch.js';
import {shellPose} from './anatomy.js';
import {listenForCanvasTap} from './canvas-tap.js';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {acceleratedRaycast, computeBoundsTree, disposeBoundsTree} from 'three-mesh-bvh';
import {getLoadedAtlas, loadSurface, refLabels} from '../data/registry.js';
import {REF_GRID, REF_SIZE, refIndex, sampleLinear} from '../engine/grid.js';
import {vertexConvexity} from '../engine/curvature.js';
import {labelBounds, meshFromLabels, signedVolume} from '../engine/surfacenets.js';
import {DEFAULT_THEME, themeOf} from '../app/theme.js';
import {LUT_WIDTH, MAP_SLOTS, SLOTS, createBrainMaterial} from './brainMaterial.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const CENTRE = new THREE.Vector3(0, -18, 8);
const HOME = new THREE.Vector3(-0.82, 0.36, 0.38).normalize();
const DISTANCE = 470;
const DEPTHS = [1, 2.5, 4];
// Below this many surface vertices per 2 mm voxel a region counts as deep.
const SURFACE_SHARE = 0.25;
const VIEWS = {
  left: [-1, 0, 0],
  right: [1, 0, 0],
  front: [0, 1, 0],
  back: [0, -1, 0],
  top: [0, -0.002, 1],
  bottom: [0, 0.002, -1],
};

const whenIdle = callback =>
  window.requestIdleCallback ? window.requestIdleCallback(callback, {timeout: 1200}) : setTimeout(callback, 60);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class BrainScene {
  constructor(host, callbacks) {
    this.host = host;
    this.callbacks = callbacks;
    // Transparent, so the painted ground of the stage shows round the brain.
    this.renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
    if (!this.renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is required');
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.canvas = this.renderer.domElement;
    host.append(this.canvas);

    this.scene = new THREE.Scene();
    this.parts = new RegionParts(this.scene, () => this.invalidate(), callbacks.onParts);
    this.camera = new THREE.PerspectiveCamera(26, 1, 20, 2400);
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(CENTRE).addScaledVector(HOME, DISTANCE);
    this.scene.add(this.camera);
    this.hemisphere = new THREE.HemisphereLight(0xffffff, 0x56627a, 1.5);
    this.scene.add(this.hemisphere);
    const headlight = new THREE.DirectionalLight(0xffffff, 1.6);
    headlight.position.set(0.25, 0.5, 1);
    this.camera.add(headlight);
    this.headlight = headlight;

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(CENTRE);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.14;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 0.9;
    this.controls.minDistance = 110;
    this.controls.maxDistance = 1100;
    this.controls.addEventListener('change', () => this.invalidate());
    this.controls.addEventListener('start', () => {
      this.flight = null;
    });
    this.controls.addEventListener('end', () => {
      this.reportCamera();
      this.reportWhenSettled = true;
      this.invalidate();
    });
    this.controls.update();

    this.material = null;
    this.shells = new THREE.Group();
    this.deep = new THREE.Group();
    this.scene.add(this.shells, this.deep);

    this.marker = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 20, 14),
      new THREE.MeshBasicMaterial({color: 0xf5b942, depthTest: false, transparent: true, opacity: 0.95}),
    );
    this.marker.renderOrder = 20;
    this.scene.add(this.marker);

    this.focusMaterial = new THREE.MeshLambertMaterial({color: 0xff5fa2, emissive: 0x4a1028});
    this.pointMaterial = new THREE.MeshLambertMaterial({color: 0xff5fa2, emissive: 0x3a0c22});
    this.multipleMaterial = new THREE.MeshLambertMaterial({color: 0xffffff, emissive: 0x171717});
    this.pointGeometry = new THREE.IcosahedronGeometry(1.9, 1);
    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true;
    this.slotAtlases = [];
    this.slotKeys = [];
    this.mapKeys = [];
    this.vertexLabels = new Map();
    this.deepMeshes = new Map();
    this.deepStates = new Map();
    this.deepShare = new Map();
    this.activeAtlasId = null;
    this.userGlass = null;
    this.focusDeep = false;
    this.pointCount = 0;
    this.glass = false;
    this.spread = false;
    this.showCerebellum = true;
    this.themeName = DEFAULT_THEME;
    this.needsRender = true;
    this.disposed = false;

    this.bindPointer();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    // OrbitControls emits change on input. Continue only for damping or a
    // camera flight; an idle tab should have no animation loop.
    this.draw = () => {
      this.frame = 0;
      if (this.disposed) return;
      this.stepFlight();
      const moved = this.controls.update();
      if (moved || this.needsRender) {
        this.needsRender = false;
        this.renderer.render(this.scene, this.camera);
        this.callbacks.onCamera?.(this.camera);
      }
      if (this.flight || moved) this.invalidate();
      else if (this.reportWhenSettled) {
        this.reportWhenSettled = false;
        this.reportCamera();
      }
    };
    this.resize();
  }

  invalidate() {
    this.needsRender = true;
    if (this.draw && !this.disposed && !this.frame) this.frame = requestAnimationFrame(this.draw);
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Keep the brain the same apparent size when the stage is narrow.
    this.camera.fov = this.spread
      ? THREE.MathUtils.radToDeg(2 * Math.atan(0.235 / Math.min(1.85, this.camera.aspect)))
      : width / height < 1
        ? 26 / Math.max(0.55, width / height)
        : 26;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  async load(registry) {
    const entries = ['left', 'right', 'cerebellum', 'brainstem'];
    const surfaces = await firstShells(registry.surfaces).catch(() =>
      Promise.all(entries.map(name => loadSurface(registry.surfaces[name].file))),
    );
    if (this.disposed) return;
    this.inflationSource = registry.inflated;
    this.cortexVertices = surfaces[0].vertices + surfaces[1].vertices;
    const vertexTotal = surfaces.reduce((sum, surface) => sum + surface.vertices, 0);
    const triangleTotal = surfaces.reduce((sum, surface) => sum + surface.triangles, 0);

    // All shells share the label textures. Each triangle indexes its original three corners.
    const position = new Float32Array(triangleTotal * 9);
    const normal = new Float32Array(triangleTotal * 9);
    const curvature = new Float32Array(triangleTotal * 3);
    const corners = new Float32Array(triangleTotal * 9);
    this.vertexPositions = new Float32Array(vertexTotal * 3);
    this.vertexNormals = new Float32Array(vertexTotal * 3);
    this.shellSamples = new Int32Array(vertexTotal * DEPTHS.length);
    const isCortex = new Uint8Array(vertexTotal).fill(1);
    let vertexBase = 0,
      cornerAt = 0;
    surfaces.forEach((surface, n) => {
      const {positions, indices} = surface;
      if (signedVolume(positions, indices) < 0) {
        for (let t = 0; t < indices.length; t += 3) {
          const swap = indices[t + 1];
          indices[t + 1] = indices[t + 2];
          indices[t + 2] = swap;
        }
      }
      const shell = new THREE.BufferGeometry();
      shell.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      shell.setIndex(new THREE.BufferAttribute(indices, 1));
      shell.computeVertexNormals();
      const normals = shell.attributes.normal.array;
      const convexity = vertexConvexity(positions, indices, normals);
      // The cerebellum and brainstem meshes are smooth; give them an even, lighter tone.
      if (n >= 2) for (let v = 0; v < convexity.length; v++) convexity[v] = 0.25 + convexity[v] * 0.5;
      shell.dispose();
      if (surface.cortex) isCortex.set(surface.cortex, vertexBase);
      this.vertexPositions.set(positions, vertexBase * 3);
      this.vertexNormals.set(normals, vertexBase * 3);
      for (let v = 0; v < positions.length / 3; v++) {
        const o = v * 3;
        DEPTHS.forEach((depth, d) => {
          this.shellSamples[(vertexBase + v) * DEPTHS.length + d] = refIndex(
            positions[o] - normals[o] * depth,
            positions[o + 1] - normals[o + 1] * depth,
            positions[o + 2] - normals[o + 2] * depth,
          );
        });
      }
      for (let t = 0; t < indices.length; t += 3) {
        for (let c = 0; c < 3; c++, cornerAt++) {
          const v = indices[t + c];
          for (let axis = 0; axis < 3; axis++) {
            position[cornerAt * 3 + axis] = positions[v * 3 + axis];
            normal[cornerAt * 3 + axis] = normals[v * 3 + axis];
          }
          curvature[cornerAt] = convexity[v];
          corners[cornerAt * 3] = vertexBase + indices[t];
          corners[cornerAt * 3 + 1] = vertexBase + indices[t + 1];
          corners[cornerAt * 3 + 2] = vertexBase + indices[t + 2];
        }
      }
      vertexBase += positions.length / 3;
    });
    this.vertexTotal = vertexTotal;
    this.triangleCorners = corners;
    // Vertices that are real surface. The medial wall only closes each hemisphere;
    // it cuts through deep structures without being their surface.
    this.isCortex = isCortex;
    this.material = createBrainMaterial(vertexTotal);
    let offset = 0;
    for (const [index, surface] of surfaces.entries()) {
      const end = offset + surface.indices.length;
      const geometry = new THREE.BufferGeometry();
      for (const [key, buffer, stride] of [
        ['position', position, 3],
        ['normal', normal, 3],
        ['aCurv', curvature, 1],
        ['aCorners', corners, 3],
      ]) {
        geometry.setAttribute(key, new THREE.BufferAttribute(buffer.subarray(offset * stride, end * stride), stride));
      }
      // Three's raycaster can pick without the tree. Build it after the first frame.
      requestAnimationFrame(() =>
        whenIdle(() => {
          if (!this.disposed) geometry.computeBoundsTree({indirect: true});
        }),
      );
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.name = entries[index];
      if (index < 2) mesh.userData.cortex = {indices: surface.indices, base: index ? surfaces[0].vertices : 0};
      this.shells.add(mesh);
      offset = end;
    }
    this.setTheme(this.themeName);
    this.invalidate();
  }

  /** Dense label id under every shell vertex: the first label met stepping inwards. */
  labelsUnderSurface(atlas) {
    if (this.vertexLabels.has(atlas.id)) return this.vertexLabels.get(atlas.id);
    if (!atlas.dense) {
      atlas.dense = new Uint16Array(atlas.maxId + 1);
      atlas.regions.forEach((region, n) => {
        atlas.dense[region.id] = n + 1;
      });
    }
    if (atlas.vertexLabels) {
      const out = new Uint16Array(this.vertexTotal);
      for (let i = 0; i < atlas.vertexLabels.length; i++) out[i] = atlas.dense[atlas.vertexLabels[i]];
      this.vertexLabels.set(atlas.id, out);
      return out;
    }
    const labels = refLabels(atlas);
    const depths = DEPTHS.length;
    const out = new Uint16Array(this.vertexTotal);
    for (let v = 0; v < this.vertexTotal; v++) {
      for (let d = 0; d < depths; d++) {
        const index = this.shellSamples[v * depths + d];
        const id = index >= 0 ? labels[index] : 0;
        if (id) {
          out[v] = atlas.dense[id];
          break;
        }
      }
    }
    this.fillHoles(out);
    this.vertexLabels.set(atlas.id, out);
    return out;
  }

  /**
   * Label single unlabelled vertices that sit inside a region. A 2 mm label
   * volume leaves pinholes where the surface dips between voxels; region edges
   * (vertices with unlabelled neighbours all around) are left alone.
   */
  fillHoles(labels) {
    const corners = this.triangleCorners;
    const total = new Uint8Array(labels.length);
    const labelled = new Uint8Array(labels.length);
    const candidate = new labels.constructor(labels.length);
    for (let t = 0; t < corners.length; t += 9) {
      for (let c = 0; c < 3; c++) {
        const v = corners[t + c];
        if (labels[v]) continue;
        for (let k = 1; k < 3; k++) {
          const neighbour = labels[corners[t + ((c + k) % 3)]];
          if (total[v] < 255) total[v]++;
          if (neighbour) {
            labelled[v]++;
            candidate[v] = neighbour;
          }
        }
      }
    }
    for (let v = 0; v < labels.length; v++) {
      if (!labels[v] && total[v] && labelled[v] >= 0.8 * total[v]) labels[v] = candidate[v];
    }
  }

  // ---- State from the store ------------------------------------------------

  setTheme(name) {
    this.themeName = name;
    const theme = themeOf(name);
    this.renderer.setClearColor(0x000000, 0);
    this.marker.material.color.setRGB(theme.sun[0] / 255, theme.sun[1] / 255, theme.sun[2] / 255, THREE.SRGBColorSpace);
    // Deep structures are lit like the cortex: warm key light, violet from below.
    this.hemisphere.color.setHex(theme.sky);
    this.hemisphere.groundColor.setHex(theme.earth);
    this.headlight.color.setHex(theme.key);
    const rose = new THREE.Color().setRGB(
      theme.rose[0] / 255,
      theme.rose[1] / 255,
      theme.rose[2] / 255,
      THREE.SRGBColorSpace,
    );
    this.focusMaterial.color.copy(rose);
    this.focusMaterial.emissive.copy(rose).multiplyScalar(0.22);
    this.pointMaterial.color.copy(rose);
    this.pointMaterial.emissive.copy(rose).multiplyScalar(0.18);
    this.invalidate();
    if (!this.material) return;
    const uniforms = this.material.uniforms;
    uniforms.uBrush.value = theme.ground ? 1 : 0;
    uniforms.uBase.value.set(...theme.cortex);
    uniforms.uSulcus.value.set(...theme.sulcus);
    uniforms.uRose.value.set(theme.rose[0] / 255, theme.rose[1] / 255, theme.rose[2] / 255);
    uniforms.uHover.value.set(theme.hover[0] / 255, theme.hover[1] / 255, theme.hover[2] / 255);
    uniforms.uLight.value.set(...theme.light);
    uniforms.uShadow.value.set(...theme.shadow);
    uniforms.uBounce.value.set(...theme.bounce);
    this.invalidate();
  }

  setLayers(layers) {
    if (!this.material) return;
    const uniforms = this.material.uniforms;
    const {labels: labelTexture, maps: mapTexture, lut, size} = this.material.userData;
    const hasMap = layers.some(layer => layer.kind === 'map' && layer.visible && layer.opacity > 0);
    const shown = layers
      .filter(layer => layer.kind === 'atlas' && layer.visible && layer.opacity > 0 && getLoadedAtlas(layer.atlasId))
      .slice(-SLOTS);
    this.shownLayers = shown;
    const lutData = lut.image.data;
    const labelData = labelTexture.image.data;
    let labelsChanged = false;
    this.slotAtlases = [];
    for (let slot = 0; slot < SLOTS; slot++) {
      const layer = shown[slot];
      if (!layer) {
        uniforms.uMode.value[slot] = 0;
        uniforms.uOpacity.value[slot] = 0;
        continue;
      }
      const atlas = getLoadedAtlas(layer.atlasId);
      uniforms.uMode.value[slot] = layer.mode === 'outline' ? 2 : 1;
      uniforms.uOpacity.value[slot] = layer.opacity * (hasMap ? 0.2 : 1);
      this.slotAtlases[slot] = atlas;
      if (this.slotKeys[slot] !== atlas.id) {
        this.slotKeys[slot] = atlas.id;
        labelData.set(this.labelsUnderSurface(atlas), slot * size);
        labelsChanged = true;
        const row = slot * LUT_WIDTH * 4;
        lutData.fill(0, row, row + LUT_WIDTH * 4);
        atlas.regions.forEach((region, n) => {
          if (n + 1 >= LUT_WIDTH) return;
          const o = row + (n + 1) * 4;
          lutData[o] = region.color[0];
          lutData[o + 1] = region.color[1];
          lutData[o + 2] = region.color[2];
          lutData[o + 3] = 255;
        });
        lut.needsUpdate = true;
      }
      this.ensureDeep(atlas);
    }
    if (labelsChanged) labelTexture.needsUpdate = true;

    const maps = layers.filter(layer => layer.kind === 'map' && layer.visible && layer.opacity > 0).slice(-MAP_SLOTS);
    const mapData = mapTexture.image.data;
    let mapsChanged = false;
    for (let slot = 0; slot < MAP_SLOTS; slot++) {
      const layer = maps[slot];
      const params = uniforms[slot === 0 ? 'uMapA' : 'uMapB'].value;
      if (!layer) {
        params.set(0, 1, 0, 0);
        continue;
      }
      const key = `${layer.id}:${layer.version || 0}`;
      if (this.mapKeys[slot] !== key) {
        this.mapKeys[slot] = key;
        const positions = this.vertexPositions,
          normals = this.vertexNormals;
        for (let v = 0; v < this.vertexTotal; v++) {
          const o = v * 3;
          // The strongest of two depths, so a map just under the grey matter still shows.
          const near = sampleLinear(
            layer.grid || REF_GRID,
            layer.data,
            positions[o] - normals[o] * 1.5,
            positions[o + 1] - normals[o + 1] * 1.5,
            positions[o + 2] - normals[o + 2] * 1.5,
          );
          const far = sampleLinear(
            layer.grid || REF_GRID,
            layer.data,
            positions[o] - normals[o] * 3,
            positions[o + 1] - normals[o + 1] * 3,
            positions[o + 2] - normals[o + 2] * 3,
          );
          const value = layer.signed ? (Math.abs(near) >= Math.abs(far) ? near : far) : Math.max(near, far, 0);
          mapData[slot * size + v] = value;
        }
        mapsChanged = true;
      }
      params.set(layer.threshold, layer.max, layer.opacity, 1);
    }
    if (mapsChanged) mapTexture.needsUpdate = true;

    const pointLayers = layers.filter(layer => layer.kind === 'points' && layer.visible);
    const pointKey = pointLayers.map(layer => `${layer.id}:${layer.version || 0}`).join('|');
    if (pointKey !== this.pointKey) {
      this.pointKey = pointKey;
      if (this.points) {
        this.scene.remove(this.points);
        this.points.dispose();
        this.points = null;
      }
      const total = pointLayers.reduce((sum, layer) => sum + layer.points.length / 3, 0);
      this.pointCount = total;
      if (total) {
        const multiple = pointLayers.some(l => l.colors);
        this.points = new THREE.InstancedMesh(
          this.pointGeometry,
          multiple ? this.multipleMaterial : this.pointMaterial,
          total,
        );
        const matrix = new THREE.Matrix4();
        let n = 0;
        for (const layer of pointLayers) {
          for (let p = 0; p < layer.points.length; p += 3) {
            matrix.makeTranslation(layer.points[p], layer.points[p + 1], layer.points[p + 2]);
            if (multiple) this.points.setColorAt(n, new THREE.Color(layer.colors?.[p / 3] || this.pointMaterial.color));
            this.points.setMatrixAt(n++, matrix);
          }
        }
        this.scene.add(this.points);
      }
    }

    for (const [id, mesh] of this.deepMeshes) {
      const layer = shown.find(item => item.atlasId === id);
      if (layer) {
        mesh.material.opacity = layer.mode === 'outline' ? Math.min(layer.opacity, 0.55) : layer.opacity;
        mesh.material.transparent = mesh.material.opacity < 0.999;
      }
    }
    this.updateGlass();
    this.invalidate();
  }

  /** Regions the cortical shells barely touch get their own solid meshes. */
  ensureDeep(atlas) {
    if (atlas.vertexLabels || this.deepStates.has(atlas.id) || !this.shellSamples) return;
    this.deepStates.set(atlas.id, 'pending');
    whenIdle(() => {
      if (this.disposed) return;
      const labels = refLabels(atlas);
      const sizes = new Uint32Array(atlas.maxId + 1);
      for (let i = 0; i < REF_SIZE; i++) sizes[labels[i]]++;
      // Surface vertices that show each region (by dense id).
      const under = this.labelsUnderSurface(atlas);
      const shown = new Uint32Array(atlas.regions.length + 1);
      for (let v = 0; v < this.vertexTotal; v++) if (this.isCortex[v]) shown[under[v]]++;
      const bounds = labelBounds(labels, atlas.maxId);
      const parts = [];
      let vertexTotal = 0,
        indexTotal = 0;
      for (const region of atlas.regions) {
        const size = sizes[region.id];
        // A surface region meets roughly 0.4 to 1.2 vertices per 2 mm voxel; one that
        // the surface barely shows gets a solid of its own.
        if (!size || shown[atlas.dense[region.id]] >= SURFACE_SHARE * size) continue;
        const mesh = meshFromLabels(labels, region.id, Array.from(bounds.subarray(region.id * 6, region.id * 6 + 6)));
        if (!mesh) continue;
        parts.push({mesh, region});
        vertexTotal += mesh.positions.length / 3;
        indexTotal += mesh.indices.length;
      }
      this.deepStates.set(atlas.id, 'ready');
      this.deepShare.set(atlas.id, parts.length / Math.max(1, atlas.regions.length));
      if (!parts.length) return;
      const positions = new Float32Array(vertexTotal * 3);
      const colors = new Float32Array(vertexTotal * 3);
      const indices = new Uint32Array(indexTotal);
      const tint = new THREE.Color();
      let vertexAt = 0,
        indexAt = 0;
      for (const {mesh, region} of parts) {
        positions.set(mesh.positions, vertexAt * 3);
        tint.setRGB(region.color[0] / 255, region.color[1] / 255, region.color[2] / 255, THREE.SRGBColorSpace);
        for (let v = 0; v < mesh.positions.length / 3; v++) {
          colors[(vertexAt + v) * 3] = tint.r;
          colors[(vertexAt + v) * 3 + 1] = tint.g;
          colors[(vertexAt + v) * 3 + 2] = tint.b;
        }
        for (let i = 0; i < mesh.indices.length; i++) indices[indexAt + i] = mesh.indices[i] + vertexAt;
        vertexAt += mesh.positions.length / 3;
        indexAt += mesh.indices.length;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      geometry.computeVertexNormals();
      geometry.computeBoundsTree();
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({vertexColors: true}));
      const layer = this.shownLayers.find(l => l.atlasId === atlas.id);
      if (layer) {
        mesh.material.opacity = layer.mode === 'outline' ? Math.min(layer.opacity, 0.55) : layer.opacity;
        mesh.material.transparent = mesh.material.opacity < 0.999;
      }
      this.deepMeshes.set(atlas.id, mesh);
      this.deep.add(mesh);
      this.updateGlass();
    });
  }

  setHover(hover) {
    if (!this.material) return;
    const uniforms = this.material.uniforms;
    const slot = hover ? this.slotAtlases.findIndex(atlas => atlas?.id === hover.atlasId) : -1;
    const id = slot >= 0 ? this.slotAtlases[slot].dense[hover.regionId] || 0 : 0;
    if (uniforms.uHoverSlot.value === slot && uniforms.uHoverId.value === id) return;
    uniforms.uHoverSlot.value = slot;
    uniforms.uHoverId.value = id;
    this.invalidate();
  }

  setFocus(roi) {
    if (!this.material) return;
    const uniforms = this.material.uniforms;
    const texture = this.material.userData.focus;
    if (this.focusMesh) {
      this.scene.remove(this.focusMesh);
      this.focusMesh.geometry.disposeBoundsTree();
      this.focusMesh.geometry.dispose();
      this.focusMesh = null;
    }
    this.focusKey = roi?.key || '';
    if (!roi) {
      uniforms.uFocusOn.value = 0;
      this.focusDeep = false;
      this.updateGlass();
      this.invalidate();
      return;
    }
    const mask = roi.mask;
    const depths = DEPTHS.length;
    const data = texture.image.data;
    let touched = 0;
    if (roi.type === 'region') {
      // Same footprint as the painted atlas region, pinholes already closed.
      const labels = this.labelsUnderSurface(roi.atlas);
      const id = roi.atlas.dense[roi.region.id];
      for (let v = 0; v < this.vertexTotal; v++) {
        data[v] = labels[v] === id ? 1 : 0;
        touched += data[v] & this.isCortex[v];
      }
    } else {
      for (let v = 0; v < this.vertexTotal; v++) {
        let inside = 0;
        for (let d = 0; d < depths; d++) {
          const index = this.shellSamples[v * depths + d];
          if (index >= 0 && mask[index]) {
            inside = 1;
            break;
          }
        }
        data[v] = inside;
      }
      this.fillHoles(data.subarray(0, this.vertexTotal));
      for (let v = 0; v < this.vertexTotal; v++) touched += data[v] & this.isCortex[v];
    }
    texture.needsUpdate = true;
    uniforms.uFocusOn.value = 1;
    // Deep when the surface shows little of it for its size.
    let voxels = 0;
    for (let i = 0; i < mask.length; i++) voxels += mask[i];
    this.focusDeep = !roi.atlas?.vertexLabels && touched < Math.max(12, SURFACE_SHARE * voxels);
    const key = roi.key;
    whenIdle(() => {
      if (this.disposed || this.focusKey !== key) return;
      const mesh = meshFromLabels(mask, 1);
      if (!mesh) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      geometry.computeVertexNormals();
      // Swell by a fraction of a millimetre so it sits just outside the atlas solid of the same region.
      const normals = geometry.attributes.normal.array;
      for (let v = 0; v < mesh.positions.length; v++) mesh.positions[v] += normals[v] * 0.35;
      geometry.attributes.position.needsUpdate = true;
      geometry.computeBoundsTree();
      this.focusMesh = new THREE.Mesh(geometry, this.focusMaterial);
      this.focusMesh.visible = this.glass;
      this.scene.add(this.focusMesh);
      this.invalidate();
    });
    this.updateGlass();
    this.invalidate();
  }

  async setInflation(enabled) {
    this.wantInflation = enabled;
    if (!!this.inflated === enabled) return;
    if (enabled && !this.inflation) {
      const source = this.inflationSource;
      const raw = await fetchTyped(source.file, 'int16', {sha256: source.sha256});
      if (this.disposed || !this.wantInflation || this.inflated) return;
      if (raw.length !== this.cortexVertices * 3) throw Error('Mismatched inflated surface');
      const points = Float32Array.from(raw, x => x / 100);
      const normals = new Float32Array(points.length);
      for (const {
        userData: {cortex},
      } of this.shells.children.slice(0, 2)) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(points.subarray(cortex.base * 3), 3));
        g.setIndex(new THREE.BufferAttribute(cortex.indices, 1));
        g.computeVertexNormals();
        normals.set(g.attributes.normal.array, cortex.base * 3);
        g.dispose();
      }
      this.inflation = {points, normals};
    }
    if (this.disposed || this.wantInflation !== enabled) return;
    const {points, normals} = enabled ? this.inflation : {points: this.vertexPositions, normals: this.vertexNormals};
    for (const mesh of this.shells.children.slice(0, 2)) {
      const {base, indices} = mesh.userData.cortex;
      const geo = mesh.geometry,
        {position, normal} = geo.attributes;
      for (let i = 0; i < indices.length; i++) {
        const j = (indices[i] + base) * 3;
        position.setXYZ(i, points[j], points[j + 1], points[j + 2]);
        normal.setXYZ(i, normals[j], normals[j + 1], normals[j + 2]);
      }
      position.needsUpdate = normal.needsUpdate = true;
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      geo.boundsTree?.refit();
    }
    this.inflated = enabled;
    this.setAnatomy(this.spread, this.showCerebellum);
  }

  displayParts(atlas, settings, focus, hover) {
    this.partMode = !!atlas;
    this.shells.visible = !atlas;
    this.parts.display(atlas, settings, focus, hover);
    this.setAnatomy(this.spread, this.showCerebellum);
  }

  arrangeShells(spread, cerebellum) {
    for (const mesh of this.shells.children) {
      const pose = shellPose(mesh.name, spread, cerebellum);
      mesh.visible = pose.visible && (!this.inflated || !!mesh.userData.cortex);
      mesh.position.x = pose.x;
      mesh.rotation.z = pose.rotation;
      mesh.updateMatrixWorld(true);
    }
    const anatomical = !spread && !this.inflated && !this.partMode;
    this.marker.visible = anatomical && this.showMarker;
    if (this.points) this.points.visible = anatomical;
    this.deep.visible = anatomical;
    if (this.focusMesh) this.focusMesh.visible = anatomical && this.glass;
  }

  setAnatomy(spread, cerebellum) {
    const changed = this.spread !== spread;
    this.spread = spread;
    this.showCerebellum = cerebellum;
    this.arrangeShells(spread, cerebellum);
    if (changed) this.resize();
    this.updateGlass();
    this.invalidate();
  }

  setCursor(point, visible = true) {
    this.showMarker = visible;
    this.marker.visible = !this.spread && !this.inflated && !this.partMode && visible;
    this.marker.position.set(point[0], point[1], point[2]);
    this.invalidate();
  }

  setUserGlass(value) {
    this.userGlass = value;
    this.updateGlass();
  }

  setActiveAtlas(id) {
    this.activeAtlasId = id;
    this.updateGlass();
  }

  /**
   * The cortex turns to glass when what matters is underneath it: a deep
   * selection, plotted coordinates, or an active atlas made mostly of deep
   * regions. Solids are shown only then, so they never poke through the surface.
   */
  updateGlass() {
    if (!this.material) return;
    const onShow = new Set(this.slotAtlases.filter(Boolean).map(atlas => atlas.id));
    const deepAtlas = onShow.has(this.activeAtlasId) && (this.deepShare.get(this.activeAtlasId) || 0) > 0.6;
    if (this.points) this.points.visible = !this.spread && !this.inflated && !this.partMode;
    const glass =
      !this.spread &&
      !this.inflated &&
      !this.partMode &&
      (this.userGlass ?? (this.focusDeep || this.pointCount > 0 || deepAtlas));
    if (glass !== this.glass) {
      this.glass = glass;
      this.material.uniforms.uGlass.value = glass ? 1 : 0;
      this.material.transparent = glass;
      this.material.depthWrite = !glass;
      this.material.needsUpdate = true;
      this.callbacks.onGlass?.(glass);
    }
    if (this.focusMesh) this.focusMesh.visible = glass;
    for (const [id, mesh] of this.deepMeshes) mesh.visible = glass && onShow.has(id);
    this.invalidate();
  }

  // ---- Camera --------------------------------------------------------------

  flyDirection(direction) {
    const distance = this.camera.position.distanceTo(this.controls.target);
    const from = this.camera.position.clone().sub(this.controls.target).normalize();
    const to = direction.clone().normalize();
    if (reducedMotion() || from.angleTo(to) < 0.02) {
      this.camera.position.copy(this.controls.target).addScaledVector(to, distance);
      this.controls.update();
      this.invalidate();
      this.reportCamera();
      return;
    }
    this.flight = {from, to, distance, start: performance.now(), duration: 520};
    this.invalidate();
  }

  stepFlight() {
    if (!this.flight) return;
    const {from, to, distance, start, duration} = this.flight;
    const t = Math.min(1, (performance.now() - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    const angle = from.angleTo(to);
    const direction = new THREE.Vector3();
    if (angle > 3.1) {
      // Opposite views: swing around the vertical axis rather than through the pole.
      direction.copy(from).applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * eased);
    } else {
      const sin = Math.sin(angle) || 1;
      direction
        .copy(from)
        .multiplyScalar(Math.sin((1 - eased) * angle) / sin)
        .addScaledVector(to, Math.sin(eased * angle) / sin);
    }
    this.camera.position.copy(this.controls.target).addScaledVector(direction.normalize(), distance);
    this.invalidate();
    if (t >= 1) {
      this.flight = null;
      this.reportCamera();
    }
  }

  /** Direction from the target to the eye (x100) and the distance, for the shareable URL. */
  getCamera() {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length();
    offset.normalize();
    const result = [offset.x * 100, offset.y * 100, offset.z * 100, distance];
    if (!this.controls.target.equals(CENTRE)) result.push(...this.controls.target.toArray());
    return result.map(n => Number(n.toFixed(3)));
  }

  applyCamera(view) {
    if (this.spread && !view) view = [0, -100, 0, 960, 0, 15, 8];
    this.flight = null;
    this.reportWhenSettled = false;
    this.controls.enableDamping = false;
    this.controls.update(); // flush residual damping before applying a saved pose
    this.controls.enableDamping = true;
    if (view?.length === 7) this.controls.target.fromArray(view, 4);
    else this.controls.target.copy(CENTRE);
    const direction = view ? new THREE.Vector3(view[0], view[1], view[2]) : HOME.clone();
    if (!direction.lengthSq()) return;
    direction.normalize();
    const distance = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, view?.[3] || DISTANCE));
    this.camera.position.copy(this.controls.target).addScaledVector(direction, distance);
    this.controls.update();
    this.invalidate();
  }

  reportCamera() {
    this.callbacks.onCameraEnd?.(this.getCamera());
  }

  setView(name) {
    if (this.spread || name === 'home') {
      // Use the canonical pose. Mutating camera.position before computing
      // its direction used to collapse the radius to zero on reset.
      this.applyCamera(null);
      this.reportCamera();
      return;
    }
    this.flyDirection(new THREE.Vector3(...VIEWS[name]));
  }

  /** Turn the brain so a point faces the viewer, keeping the camera a little above the horizon. */
  faceTowards(point) {
    if (this.spread || this.inflated || this.partMode) return;
    const outward = new THREE.Vector3(point[0], point[1], point[2]).sub(CENTRE);
    if (outward.length() < 22) return;
    outward.normalize();
    outward.z = Math.max(-0.35, Math.min(0.75, outward.z + 0.18));
    if (Math.hypot(outward.x, outward.y) < 0.3) outward.y -= 0.3;
    const current = this.camera.position.clone().sub(this.controls.target).normalize();
    if (current.angleTo(outward.clone().normalize()) < 0.7) return;
    this.flyDirection(outward);
  }

  // ---- Picking -------------------------------------------------------------

  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.partMode) return this.parts.pick(this.raycaster);
    let hit = null;
    let solid = false;
    if (this.glass) {
      const solids = this.deep.children.filter(mesh => mesh.visible);
      if (this.focusMesh?.visible) solids.push(this.focusMesh);
      hit = this.raycaster.intersectObjects(solids, false)[0] || null;
      solid = Boolean(hit);
    }
    hit ||=
      this.raycaster.intersectObjects(
        this.shells.children.filter(mesh => mesh.visible),
        false,
      )[0] || null;
    if (!hit) return null;
    const normal = hit.face.normal;
    // The ray intersection is in world space, while the face normal is local.
    // Undo the display pose before the inward label lookup.
    const local = hit.object.worldToLocal(hit.point.clone());
    const cortex = hit.object.userData.cortex;
    if (cortex) {
      const weights = hit.barycoord.toArray();
      const ids = [hit.face.a, hit.face.b, hit.face.c].map(i => cortex.indices[i] + cortex.base);
      const vertex = ids[weights.indexOf(Math.max(...weights))];
      if (this.inflated) {
        // Interpolate in the original triangle, never in display coordinates.
        const p = ids.map(id => new THREE.Vector3().fromArray(this.vertexPositions, 3 * id));
        const n = THREE.Triangle.getNormal(...p, new THREE.Vector3());
        const surface = p.reduce((v, x, i) => v.addScaledVector(x, weights[i]), new THREE.Vector3());
        return {vertex, surface: surface.toArray(), normal: n.toArray(), solid};
      }
      return {vertex, surface: local.toArray(), normal: normal.toArray(), solid};
    }
    return {surface: local.toArray(), normal: [normal.x, normal.y, normal.z], solid};
  }

  bindPointer() {
    const canvas = this.canvas;
    let pressedAt = 0;
    let hoverQueued = false;
    let last = null;
    this.onPointerDown = event => {
      pressedAt = performance.now();
      this.callbacks.onHover?.(null);
    };
    this.stopTap = listenForCanvasTap(canvas, event => {
      if (performance.now() - pressedAt >= 600) return;
      const point = this.pick(event.clientX, event.clientY);
      if (point) this.callbacks.onPick?.(point);
    });
    this.onPointerMove = event => {
      if (event.buttons || event.pointerType === 'touch') return;
      last = event;
      if (hoverQueued) return;
      hoverQueued = true;
      requestAnimationFrame(() => {
        hoverQueued = false;
        if (this.disposed || !last) return;
        const point = this.pick(last.clientX, last.clientY);
        this.callbacks.onHover?.(point, last.clientX, last.clientY);
      });
    };
    this.onPointerLeave = () => {
      last = null;
      this.callbacks.onHover?.(null);
    };
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
  }

  // Render genuine camera views into the existing framebuffer, then restore
  // the live camera, controls, pixel ratio and dimensions in the same task.
  renderViews(width, views) {
    const r = this.renderer,
      cam = this.camera;
    const size = r.getSize(new THREE.Vector2()),
      ratio = r.getPixelRatio();
    const saved = cam.clone(false);
    const height = Math.round(width * 0.82);
    try {
      if (this.disposed || r.getContext().isContextLost()) throw Error('missing-context');
      r.setPixelRatio(1);
      r.setSize(width, height, false);
      return views.map(view => {
        if (this.spread) this.arrangeShells(view === 'current', this.showCerebellum);
        cam.copy(saved, false);
        cam.aspect = width / height;
        if (view !== 'current') {
          cam.position.copy(CENTRE).addScaledVector(new THREE.Vector3(...VIEWS[view]).normalize(), DISTANCE);
          cam.lookAt(CENTRE);
          cam.fov = 26;
        } else {
          const k = Math.min(1, cam.aspect / saved.aspect);
          cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(saved.fov / 2)) / k));
        }
        cam.updateProjectionMatrix();
        r.render(this.scene, cam);
        const uri = this.canvas.toDataURL('image/png');
        if (uri.length < 64) throw Error('empty');
        return {src: uri, width, height, view};
      });
    } finally {
      if (this.spread) this.arrangeShells(true, this.showCerebellum);
      cam.copy(saved, false);
      cam.updateProjectionMatrix();
      r.setPixelRatio(ratio);
      r.setSize(size.x, size.y, false);
      r.render(this.scene, cam);
    }
  }

  capture() {
    this.renderer.render(this.scene, this.camera);
    return new Promise(resolve => this.canvas.toBlob(resolve, 'image/png'));
  }

  dispose() {
    this.disposed = true;
    this.parts.clear();
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.stopTap?.();
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls.dispose();
    if (this.material) {
      for (const key of ['labels', 'focus', 'maps', 'lut']) this.material.userData[key].dispose();
      this.material.dispose();
    }
    this.scene.traverse(object => {
      if (object.geometry) {
        object.geometry.disposeBoundsTree?.();
        object.geometry.dispose();
      }
      if (object.material && object.material !== this.material) object.material.dispose();
    });
    this.pointGeometry.dispose();
    this.pointMaterial.dispose();
    this.multipleMaterial.dispose();
    this.focusMaterial.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
