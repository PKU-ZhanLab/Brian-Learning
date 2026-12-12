// Exact representation of the shipped pial meshes. Coordinates in the
// source are in thousandths of a millimetre. Vertex and triangle order
// must survive unchanged for the surface annotations and inflated view.
export const shellNames = ['left', 'right', 'cerebellum', 'brainstem'];

export function decodeShells(bytes, sources) {
  let at = 0;
  function delta() {
    let u = 0;
    for (let shift = 0; shift <= 21; shift += 7) {
      if (at >= bytes.length) throw Error('Incomplete mesh');
      const v = bytes[at++];
      u |= (v & 127) << shift;
      if (v < 128) return (u >>> 1) ^ -(u & 1);
    }
    throw Error('Invalid mesh delta');
  }
  const shells = shellNames.map((name, n) => {
    const {vertices, triangles} = sources[name];
    const positions = new Float32Array(vertices * 3);
    const indices = new Uint16Array(triangles * 3);
    for (let axis = 0; axis < 3; axis++) {
      let prev = 0;
      for (let i = axis; i < positions.length; i += 3) positions[i] = (prev += delta()) / 1000;
    }
    let first = 0;
    for (let i = 0; i < indices.length; i += 3) {
      first += delta();
      indices[i] = first;
      indices[i + 1] = first + delta();
      indices[i + 2] = first + delta();
    }
    const cortex = n < 2 ? new Uint8Array(bytes.subarray(at, at + vertices)) : null;
    if (cortex) at += vertices;
    return {positions, indices, cortex, vertices, triangles};
  });
  if (at !== bytes.length) throw Error('Unexpected mesh size');
  return shells;
}
