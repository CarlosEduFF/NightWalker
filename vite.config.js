import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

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
      plugins: [embedGlb(), viteSingleFile()],
      build: { outDir: 'release', emptyOutDir: true, assetsInlineLimit: Number.MAX_SAFE_INTEGER, chunkSizeWarningLimit: 5000 },
    };
  }
  // `npm run dev` / `npm run build`: projeto normal (dist/ pode ir para itch.io, GitHub Pages, Netlify…)
  return {
    base: './',
    assetsInclude: ['**/*.glb'],
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: { input: { main: here('./index.html'), visualizador: here('./visualizador.html') } },
    },
  };
});
