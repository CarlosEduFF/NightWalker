// Parâmetros da URL (?low, ?demo e atalhos de teste).
export const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo');            // anda sozinho (usado para testes/screenshots)
export const LOW = params.has('low');              // qualidade reduzida
