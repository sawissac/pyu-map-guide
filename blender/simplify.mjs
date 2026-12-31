// Helper of chibi_rig.py: node simplify.mjs <folder>
// Reads parts.json and parts.bin, writes the kept triangles of every part to kept.json and kept.bin.
// Points are only ever dropped, never moved, so normals and paint stay exactly as modelled.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

await MeshoptSimplifier.ready;
const dir = process.argv[2];
const raw = readFileSync(dir + '/parts.bin');
const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
const counts = [], kept = [];
for (const p of JSON.parse(readFileSync(dir + '/parts.json', 'utf8'))) {
  const pos = new Float32Array(data, p.pos, p.verts * 3);
  const extra = new Float32Array(data, p.extra, p.verts * p.weights.length);
  const tri = new Uint32Array(data, p.tri, p.tris * 3);
  const lock = p.lock < 0 ? null : new Uint8Array(data, p.lock, p.verts);
  const [index] = p.most
    ? MeshoptSimplifier.simplifySloppy(tri, pos, 3, null, p.most * 3, 1)
    : MeshoptSimplifier.simplifyWithAttributes(tri, pos, 3, extra, p.weights.length, p.weights, lock, 0, p.error, ['ErrorAbsolute', 'Prune']);
  counts.push(index.length / 3);
  kept.push(Buffer.from(index.buffer, index.byteOffset, index.byteLength));
}
writeFileSync(dir + '/kept.json', JSON.stringify(counts));
writeFileSync(dir + '/kept.bin', Buffer.concat(kept));
