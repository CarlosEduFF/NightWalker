// Depois de `vite build --mode arquivo`: release/index.html → release/NightWalker.html
import { renameSync, existsSync } from 'node:fs';

if (existsSync('release/index.html')) renameSync('release/index.html', 'release/NightWalker.html');
console.log('pronto: release/NightWalker.html (abra com duplo clique)');
