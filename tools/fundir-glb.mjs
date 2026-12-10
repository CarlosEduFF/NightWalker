// Funde as malhas de um .glb (partes) num .glb base, como filhas de um nó existente (por nome).
// Uso: node tools/fundir-glb.mjs <base.glb> <partes.glb> <No> <saida.glb>
import fs from 'node:fs';

function lerGLB(buf) {
  let off = 12, json = null, bin = Buffer.alloc(0);
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), tipo = buf.readUInt32LE(off + 4), dados = buf.subarray(off + 8, off + 8 + len);
    if (tipo === 0x4e4f534a) json = JSON.parse(dados.toString('utf8')); else if (tipo === 0x004e4942) bin = Buffer.from(dados);
    off += 8 + len;
  }
  return { json, bin };
}
function escreverGLB({ json, bin }) {
  let j = Buffer.from(JSON.stringify(json), 'utf8'); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const c = (len, tipo) => { const x = Buffer.alloc(8); x.writeUInt32LE(len, 0); x.writeUInt32LE(tipo, 4); return x; };
  return Buffer.concat([h, c(j.length, 0x4e4f534a), j, c(b.length, 0x004e4942), b]);
}

export function fundir(basePath, partesPath, noPai, saidaPath) {
  const A = lerGLB(fs.readFileSync(basePath)), Bp = lerGLB(fs.readFileSync(partesPath));
  const a = A.json, b = Bp.json;
  const pad = (4 - (A.bin.length % 4)) % 4, binOff = A.bin.length + pad;
  A.bin = Buffer.concat([A.bin, Buffer.alloc(pad), Bp.bin]);
  a.buffers[0].byteLength = A.bin.length;
  const n = (k) => (a[k] || (a[k] = [])).length;
  const off = { bv: n('bufferViews'), acc: n('accessors'), img: n('images'), tex: n('textures'), samp: n('samplers'), mat: n('materials'), mesh: n('meshes') };
  for (const bv of b.bufferViews || []) a.bufferViews.push({ ...bv, buffer: 0, byteOffset: (bv.byteOffset || 0) + binOff });
  for (const ac of b.accessors || []) a.accessors.push({ ...ac, ...(ac.bufferView !== undefined ? { bufferView: ac.bufferView + off.bv } : {}) });
  for (const im of b.images || []) a.images.push({ ...im, bufferView: im.bufferView + off.bv });
  for (const sp of b.samplers || []) a.samplers.push({ ...sp });
  for (const t of b.textures || []) a.textures.push({ ...t, source: t.source + off.img, ...(t.sampler !== undefined ? { sampler: t.sampler + off.samp } : {}) });
  const fixTex = (o) => { for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === 'object') { if (/Texture$/.test(k) && typeof v.index === 'number') v.index += off.tex; else fixTex(v); } } };
  for (const m of b.materials || []) { const c = JSON.parse(JSON.stringify(m)); fixTex(c); a.materials.push(c); }
  for (const m of b.meshes || []) {
    const c = JSON.parse(JSON.stringify(m));
    for (const p of c.primitives) {
      for (const k of Object.keys(p.attributes)) p.attributes[k] += off.acc;
      if (p.indices !== undefined) p.indices += off.acc;
      if (p.material !== undefined) p.material += off.mat;
    }
    a.meshes.push(c);
  }
  const pai = a.nodes.findIndex((x) => x.name === noPai);
  if (pai < 0) throw new Error('nó não encontrado: ' + noPai);
  for (const nd of b.nodes) if (nd.mesh !== undefined) {
    const { children, ...resto } = nd; a.nodes.push({ ...resto, mesh: nd.mesh + off.mesh });
    (a.nodes[pai].children || (a.nodes[pai].children = [])).push(a.nodes.length - 1);
  }
  a.extensionsUsed = [...new Set([...(a.extensionsUsed || []), ...(b.extensionsUsed || [])])];
  fs.writeFileSync(saidaPath, escreverGLB(A));
}
if (process.argv[1].endsWith('fundir-glb.mjs')) fundir(...process.argv.slice(2));
