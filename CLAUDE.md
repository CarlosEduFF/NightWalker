# NightWalker

Jogo 3D em preto e branco (acentos vermelhos) no navegador. JavaScript puro (ES modules), three.js 0.170, Vite. Código, comentários e textos do jogo em português.

## Economia de contexto

- Use o mapa abaixo para ir direto ao arquivo. Busque com Grep antes de ler; em arquivo grande, leia só o trecho.
- Não leia `node_modules/`, `dist/`, `release/`, `package-lock.json` nem imagens e `.glb` de `docs/` e `assets/`.
- `tools/gerar-andarilho.mjs` (~800 linhas) só importa para mudar o modelo do personagem.
- Leia o `README.md` apenas para história da fase, controles completos ou formato do progresso salvo.
- Não use subagentes e não abra o navegador nem tire screenshots sem eu pedir: eu testo o jogo e descrevo o resultado.
- Respostas curtas: o que mudou, em qual arquivo e como testar.

## Comandos

- `npm run lint`: rode depois de mudar código em `src/`.
- `npm run dev`: servidor em `localhost:5173`.
- `npm run build:arquivo`: gera `release/NightWalker.html` (só quando eu pedir).
- `npm run modelo`: regera `assets/models/andarilho.glb`.

## Onde mexer (`src/`)

| Assunto | Arquivos |
|---|---|
| Loop do jogo, movimento, câmera, bússola | `main.js` |
| Posições do mundo | `config.js` |
| Estado compartilhado (`player`, `GAME`, `FX`, `keys`, `SHIELD`, velocidades) | `game/state.js` |
| Vida, dano, aparar, morte | `game/health.js` |
| Almas, nível, progresso (`prog`, `saveProg`) | `game/souls.js` |
| Slots de save, recomeçar, objetivos da fase | `game/saves.js`, `game/flow.js`, `game/phase.js` |
| Saque, golpes, empunhadura | `player/combat.js` |
| Qual golpe sai de cada entrada | `player/moves.js` |
| Técnicas (dados `TECNICAS`/`RAMOS`, compra, avanço, golpes em área) | `player/skills.js` |
| Domínio Perfeito (barra, essência, gestos de corte, HUD some) | `player/dominio.js` |
| Marcha e pose, IK | `player/animation.js`, `player/ik.js` |
| Terço/escudo, oração, cachecol | `player/rosary.js`, `player/prayer.js`, `player/scarf.js` |
| Sombras e funções comuns de inimigos (nascimento, ondas, recompensa) | `enemies/shadows.js` |
| Outros inimigos | `enemies/crawlers.js`, `archers.js`, `mirror.js`, `thief.js`, `boss.js` (Ikari) |
| Kitsune (raposa aliada, anel de carga no HUD) | `enemies/kitsune.js` |
| Combos (`COMBOS`, liberados pelo nível) | `player/combat.js` (dados), `player/moves.js` (sequência) |
| Templo, chão em camadas (`groundAt`) | `places/temple.js` |
| Demais lugares | `places/` (`bamboo`, `cave-shape` (rocha e formato da caverna), `dev-trail` (rastro do `?dev`), `graveyard`, `lanterns`, `monk`, `river`, `scrolls`, `shrines`, `sky-stair`, `tomb`, `well`) |
| Terreno, céu, floresta, grama, flores, colisores | `world/` |
| Teclado e mouse / controle | `input/controls.js`, `input/gamepad.js` |
| Altar e bolsa, ícones, menu, diário, falas, pergaminho, avisos | `ui/` |
| Abertura (acordar, primeira sombra) | `ui/intro.js` |
| Capítulo II: mar invertido (protótipo; ideias em `docs/fase2.md`) | `places/ocean.js` |
| Interação com `E` | `systems/interaction.js` |
| Partículas, som | `fx/` |
| Pós-processamento, câmera | `render/` |
| HUD e telas (HTML) / estilos | `index.html` / `styles.css` |

## Regras de arquitetura

- Dependências vão "para baixo", na ordem dos imports de `main.js`: `core` → `world` → `render` → `game`/`player` → `enemies`/`places` → `ui`/`input`. Se precisar do contrário, passe por parâmetro ou coloque o estado em `game/state.js`.
- Estado compartilhado fica em objetos: altere os campos, nunca reatribua a variável importada.
- Inimigo ou lugar novo: arquivo próprio com `updateX(dt, t)` chamada no loop de `main.js`.
- Textos e números de ajuste ficam no topo do módulo ou em `config.js`.
- O controle gera as mesmas ações do teclado: ação nova precisa funcionar nos dois.
- Mudou controle ou mecânica descrita no `README.md`? Atualize o trecho.

## Teste rápido (URL)

`?jogar` pula o menu · `?low` qualidade baixa · `?ir=templo|salao|estante|lapide|ponte|bambu|poco|caverna|lanterna|escada|portao` · `?tudo` cumpre os objetivos · `?dev` rastro até as lanternas · `?terco` · `?chefe` / `?chefe=luta` · `?perto` · `?demo` · `?intro` · `?ir=oceano`

No console, `window.__nw` expõe o estado para depuração. Ao me entregar uma mudança, indique o atalho que leva até ela.
