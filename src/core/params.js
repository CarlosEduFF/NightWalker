// Parâmetros da URL (?low, ?demo e atalhos de teste).
export const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo');            // anda sozinho (usado para testes/screenshots)
export const LOW = params.has('low');              // qualidade reduzida
// modo dev (?dev ou Opções › Modo dev): tudo custa 0 almas e aparece o rastro até as lanternas, para testar
let devSalvo = false; try { devSalvo = localStorage.getItem('nightwalker-dev') === '1'; } catch { }
export const DEV = { on: params.has('dev') || devSalvo };
export function setDev(on) { DEV.on = on; try { localStorage.setItem('nightwalker-dev', on ? '1' : '0'); } catch { } }
export const preco = (n) => (DEV.on ? 0 : n);   // todo custo em almas passa por aqui
// versão alfa: número de commits do projeto (vite.config.js injeta na hora do dev/build)
export const VERSAO = import.meta.env.VITE_VERSAO || 'alpha';
