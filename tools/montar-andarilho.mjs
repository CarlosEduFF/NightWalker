// Gera o andarilho.glb: corpo com skinning pelo script em three.js + máscara/chifres modelados no Blender.
// Uso: node tools/montar-andarilho.mjs   (BLENDER=caminho/blender.exe se não estiver no local padrão)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fundir } from './fundir-glb.mjs';

const blender = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'andarilho-'));
const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit' }); if (r.status !== 0) { console.error('falhou:', cmd, args.join(' ')); process.exit(1); } };

const base = path.join(tmp, 'base.glb'), partes = path.join(tmp, 'partes.glb');
run('node', ['tools/gerar-andarilho.mjs', base, 'sem-mascara']);
run(blender, ['-b', '--python', 'tools/blender/cabeca.py', '--', tmp, '--no-render']);
run(blender, ['-b', '--python', 'tools/blender/montar.py', '--', path.join(tmp, 'cabeca.blend'), partes]);
fundir(base, partes, 'Head', 'assets/models/andarilho.glb');
fs.rmSync(tmp, { recursive: true, force: true });
