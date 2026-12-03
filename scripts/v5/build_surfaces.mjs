// Pack the cortical and deep-structure meshes into compact binaries for the 3D view.
//
//   node scripts/v5/build_surfaces.mjs
//
// Each file is gzip( uint32 headerBytes | header JSON | float32 positions | uint16|uint32 indices | uint8 cortex mask? ).
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const data = join(root, 'public', 'data');
const legacy = join(root, 'data-sources', 'legacy-v4', 'public-data');
const out = join(data, 'v5', 'surface');
mkdirSync(out, {recursive: true});

function pack(name, mesh, extra = {}) {
  const positions = Float32Array.from(mesh.positions);
  const vertexCount = positions.length / 3;
  const Index = vertexCount > 65535 ? Uint32Array : Uint16Array;
  const indices = Index.from(mesh.indices);
  // For the hemispheres: 1 where the vertex is cortex, 0 on the medial wall that only closes the surface.
  const cortex = mesh.vertexLabels ? Uint8Array.from(mesh.vertexLabels, label => (label > 0 ? 1 : 0)) : null;
  const header = Buffer.from(JSON.stringify({
    vertices: vertexCount,
    triangles: indices.length / 3,
    indexType: Index === Uint16Array ? 'uint16' : 'uint32',
    cortexMask: Boolean(cortex),
    ...extra,
  }));
  const pad = (4 - (header.length % 4)) % 4;
  const head = Buffer.concat([header, Buffer.alloc(pad, 0x20)]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const raw = Buffer.concat([size, head, Buffer.from(positions.buffer), Buffer.from(indices.buffer), ...(cortex ? [Buffer.from(cortex.buffer)] : [])]);
  const packed = gzipSync(raw, {level: 9});
  writeFileSync(join(out, `${name}.bin.gz`), packed);
  console.log(`${name.padEnd(14)} ${String(vertexCount).padStart(6)} vertices  ${(packed.length / 1024).toFixed(0).padStart(5)} KB`);
  return {file: `v5/surface/${name}.bin.gz`, vertices: vertexCount, triangles: indices.length / 3, bytes: packed.length};
}

const read = file => JSON.parse(readFileSync(join(legacy, file), 'utf8'));
const surfaces = {
  left: pack('pial-left', read('dk-v2/cortex-left.json'), {hemisphere: 'L', surface: 'pial'}),
  right: pack('pial-right', read('dk-v2/cortex-right.json'), {hemisphere: 'R', surface: 'pial'}),
  cerebellum: pack('cerebellum', read('cerebellum.json'), {structure: 'cerebellum'}),
  brainstem: pack('brainstem', read('ho-8.json'), {structure: 'brainstem'}),
};

const registryPath = join(data, 'v5', 'registry.json');
const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
registry.surfaces = {
  space: 'MNI152NLin6Asym',
  source: 'FreeSurfer reconstruction of the FSL MNI152 template (CBIG); cerebellum and brainstem from FSL atlases',
  ...surfaces,
};
writeFileSync(registryPath, JSON.stringify(registry, null, 1));

// Keep the bundled label tables in step with the per-atlas files.
const bundle = Object.fromEntries(registry.atlases.map(atlas => [atlas.id, JSON.parse(readFileSync(join(data, atlas.labels), 'utf8'))]));
const packedLabels = gzipSync(Buffer.from(JSON.stringify(bundle)), {level: 9});
writeFileSync(join(data, 'v5', 'labels.json.gz'), packedLabels);
console.log(`labels.json.gz  ${(packedLabels.length / 1024).toFixed(0)} KB for ${registry.atlases.length} atlases`);
