// Check the generated binary STL in its final millimetre precision. Each oriented
// triangle contributes one edge to the ring of neighbours around each vertex.
export function closedSurface(stl: DataView, volumeMM3?: number) {
  if (stl.byteLength < 84) return false;
  const count = stl.getUint32(80, true);
  if (!count || 84 + 50 * count !== stl.byteLength) return false;
  const ids = new Map<string, number>();
  const rings: Map<number, number>[] = [];
  function point(offset: number) {
    const x = stl.getFloat32(offset, true),
      y = stl.getFloat32(offset + 4, true),
      z = stl.getFloat32(offset + 8, true);
    const key = [x, y, z].join();
    let id = ids.get(key);
    if (id === undefined) {
      id = rings.length;
      ids.set(key, id);
      rings.push(new Map());
    }
    return { id, x, y, z };
  }
  function connect(vertex: number, from: number, to: number) {
    const ring = rings[vertex];
    if (ring.has(from)) return false;
    ring.set(from, to);
    return true;
  }
  // Translate the origin close to the shell before summing signed tetrahedra.
  let sixVolume = 0;
  const ox = stl.getFloat32(96, true),
    oy = stl.getFloat32(100, true),
    oz = stl.getFloat32(104, true);
  for (let i = 0; i < count; i++) {
    const start = 96 + 50 * i;
    const a = point(start),
      b = point(start + 12),
      c = point(start + 24);
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    const ex = c.x - a.x,
      ey = c.y - a.y,
      ez = c.z - a.z;
    if (volumeMM3 !== undefined)
      sixVolume +=
        (a.x - ox) * (dy * ez - dz * ey) +
        (a.y - oy) * (dz * ex - dx * ez) +
        (a.z - oz) * (dx * ey - dy * ex);
    const area2 = Math.hypot(
      dy * ez - dz * ey,
      dz * ex - dx * ez,
      dx * ey - dy * ex,
    );
    if (!Number.isFinite(area2) || area2 === 0) return false;
    if (
      !connect(a.id, b.id, c.id) ||
      !connect(b.id, c.id, a.id) ||
      !connect(c.id, a.id, b.id)
    )
      return false;
  }
  if (
    volumeMM3 !== undefined &&
    Math.abs(sixVolume / 6 - volumeMM3) > volumeMM3 * 1e-5
  )
    return false;
  // Every vertex must have one complete ring. Two separate rings would mean
  // that pieces touch only at a point, even when every edge is paired.
  for (const ring of rings) {
    const first = ring.keys().next().value;
    if (first === undefined || ring.size < 3) return false;
    let current = first;
    do {
      const next = ring.get(current);
      if (next === undefined) return false;
      ring.delete(current);
      current = next;
    } while (current !== first);
    if (ring.size) return false;
  }
  return true;
}
