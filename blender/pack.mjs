// Helper of chibi_rig.py: node pack.mjs <folder>
// Reads map.json and map.bin, puts points and triangles in an order that packs and draws well, and writes packed.bin:
// the length of a JSON text, that text, then the packed arrays it lists. src/lib/chibiModel.ts unpacks it.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

await MeshoptEncoder.ready;
const dir = process.argv[2];
const { rows, top } = JSON.parse(readFileSync(dir + '/map.json', 'utf8'));
const raw = new Uint8Array(readFileSync(dir + '/map.bin'));
const arrays = rows.map(({ at, count, size }) => raw.slice(at, at + count * size));

for (const { groups, ...level } of Object.values(top.levels)) {
  const own = Object.entries(level).filter(([name]) => name !== 'points').map(([, row]) => row);
  for (const { index, first, points } of groups) {
    const corners = new Uint32Array(arrays[index].buffer).map((corner) => corner - first);
    const [goes, used] = MeshoptEncoder.reorderMesh(corners, true, true);
    if (used !== points) throw new Error(`${points - used} points are in no triangle`);
    arrays[index] = new Uint8Array(corners.map((corner) => corner + first).buffer);
    for (const row of own) {
      const { size } = rows[row];
      const before = arrays[row].slice(first * size, (first + points) * size);
      for (let i = 0; i < points; i++) arrays[row].set(before.subarray(i * size, (i + 1) * size), (first + goes[i]) * size);
    }
  }
}

let at = 0;
const packed = rows.map(({ count, size, kind }, i) =>
  kind === 'triangles' ? MeshoptEncoder.encodeIndexBuffer(arrays[i], count, size) : MeshoptEncoder.encodeVertexBuffer(arrays[i], count, size));
const list = rows.map(({ count, size, kind }, i) => {
  const row = { at, length: packed[i].length, count, size, kind };
  at += packed[i].length;
  return row;
});
let text = JSON.stringify({ ...top, arrays: list });
text += ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4);
const head = Buffer.alloc(4);
head.writeUInt32LE(Buffer.byteLength(text));
writeFileSync(dir + '/packed.bin', Buffer.concat([head, Buffer.from(text), ...packed]));
