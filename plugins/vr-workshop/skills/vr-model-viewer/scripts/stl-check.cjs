#!/usr/bin/env node
// Looks at one print file (STL) before it goes into the VR Portal 3D viewer, and says what kind it is.
//   node stl-check.cjs <file.stl> [--to-binary out.stl]
// Prints: binary or text STL, triangles, the overall measures, how many separate pieces it holds, and a verdict on
// size for a phone (each eye draws every triangle). --to-binary writes a text (ASCII) STL as binary, which the
// repo's split tool needs. Standard Node only; reads and writes only the files named.
const fs = require('fs');
const [src] = process.argv.slice(2), oi = process.argv.indexOf('--to-binary'), out = oi > 0 ? process.argv[oi + 1] : null;
if (!src) { console.error('usage: node stl-check.cjs <file.stl> [--to-binary out.stl]'); process.exit(1); }
const b = fs.readFileSync(src);
let tris = [], kind;
if (b.length >= 84 && 84 + b.readUInt32LE(80) * 50 === b.length) {
  kind = 'binary'; const n = b.readUInt32LE(80);
  for (let t = 0; t < n; t++) { const v = []; for (let k = 0; k < 9; k++) v.push(b.readFloatLE(84 + t * 50 + 12 + k * 4)); tris.push(v); }
} else {
  const s = b.toString('utf8'); if (!/^\s*solid/.test(s) || !/vertex/.test(s)) { console.error('Not an STL file this tool can read.'); process.exit(1); }
  kind = 'text'; const nums = [...s.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  for (let i = 0; i + 2 < nums.length; i += 3) tris.push([...nums[i], ...nums[i + 1], ...nums[i + 2]]);
}
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
tris.forEach((v) => v.forEach((x, k) => { lo[k % 3] = Math.min(lo[k % 3], x); hi[k % 3] = Math.max(hi[k % 3], x); }));
// pieces: triangles joined by shared corners
const ids = new Map(), par = [], find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
const vid = (x, y, z) => { const key = Math.round(x * 100) + ',' + Math.round(y * 100) + ',' + Math.round(z * 100); let v = ids.get(key); if (v === undefined) { v = par.length; ids.set(key, v); par.push(v); } return v; };
tris.forEach((v) => { const a = vid(v[0], v[1], v[2]), c = vid(v[3], v[4], v[5]), d = vid(v[6], v[7], v[8]); par[find(c)] = find(a); par[find(d)] = find(a); });
const pieces = new Set(); tris.forEach((v) => pieces.add(find(vid(v[0], v[1], v[2]))));
const size = hi.map((h, i) => Math.round((h - lo[i]) * 10) / 10), biggest = Math.max(...size);
const unitGuess = biggest < 2 ? 'm (or very small)' : biggest < 40 ? 'cm or in (check)' : 'mm';
const bytes = 84 + tris.length * 50, verdict = tris.length <= 20000 ? 'good for a phone (edges drawn too)' : tris.length <= 150000 ? 'fine, but edges are not drawn over 20 000' : 'heavy for a phone: simplify it in a slicer or CAD tool first';
console.log(JSON.stringify({ file: src, kind, triangles: tris.length, size_xyz: size, unit_guess: unitGuess, pieces: pieces.size, binary_bytes: bytes, over_15MB: bytes > 15e6, verdict }, null, 1));
if (out) {
  const o = Buffer.alloc(84 + tris.length * 50); o.write('converted by stl-check', 0); o.writeUInt32LE(tris.length, 80);
  tris.forEach((v, t) => v.forEach((x, k) => o.writeFloatLE(x, 84 + t * 50 + 12 + k * 4)));
  fs.writeFileSync(out, o); console.log('binary STL written to ' + out);
}
