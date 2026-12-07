import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// Versão alfa: cada commit é uma versão (alpha 0.N, N = número de commits). Aparece em Opções no menu.
let commits = '0';
try { commits = execSync('git rev-list --count HEAD', { cwd: here('.') }).toString().trim(); } catch { /* sem git: fica 0 */ }
const define = { 'import.meta.env.VITE_VERSAO': JSON.stringify(`alpha 0.${commits}`) };

// No arquivo único, o modelo .glb entra no HTML como data URL (base64).
const embedGlb = () => ({
  name: 'embutir-glb',
  enforce: 'pre',
  async load(id) {
    if (!/\.glb\?url$/.test(id)) return null;
    const b64 = (await readFile(id.replace(/\?url$/, ''))).toString('base64');
    return `export default "data:model/gltf-binary;base64,${b64}";`;
  },
});

export default defineConfig(({ mode }) => {
  // `npm run build:arquivo`: um único HTML com tudo embutido (jogo, three.js e o modelo),
  // para mandar aos amigos e abrir com duplo clique.
  if (mode === 'arquivo') {
    return {
      base: './',
      assetsInclude: ['**/*.glb'],
      define,
      plugins: [embedGlb(), viteSingleFile()],
      build: { outDir: 'release', emptyOutDir: true, assetsInlineLimit: Number.MAX_SAFE_INTEGER, chunkSizeWarningLimit: 5000 },
    };
  }
  // `npm run dev` / `npm run build`: projeto normal (dist/ pode ir para itch.io, GitHub Pages, Netlify…)
  return {
    base: './',
    define,
    assetsInclude: ['**/*.glb'],
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: { input: { main: here('./index.html'), visualizador: here('./visualizador.html') } },
    },
  };
});
