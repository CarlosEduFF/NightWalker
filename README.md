# NightWalker 夜歩き

Um andarilho, uma lâmina, a noite. Jogo 3D em preto e branco (com acentos vermelhos) que roda no navegador, feito com [three.js](https://threejs.org).

Floresta na névoa, sombras de olhos vermelhos, um templo com pergaminhos, uma lápide que guarda uma senha e Ikari, o gorila da cólera.

## Começar

```bash
npm install
npm run dev
```

Abre em `http://localhost:5173`. O navegador recarrega sozinho a cada alteração no código.

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento. O visualizador do personagem fica em `/visualizador.html`. |
| `npm run build:arquivo` | Gera **`release/NightWalker.html`**: um arquivo único, com tudo embutido, para mandar aos amigos (duplo clique, funciona offline). |
| `npm run build` | Gera `dist/` para hospedar (itch.io, GitHub Pages, Netlify). |
| `npm run lint` | Acusa nomes usados sem import, imports quebrados e variáveis sem uso. |
| `npm run modelo` | Regera o personagem (`assets/models/andarilho.glb`) a partir de `tools/gerar-andarilho.mjs`. |

## Controles

`W A S D` andar · `Shift` correr · `Espaço` pular · arrastar o mouse gira a câmera · `scroll` zoom
`F` sacar/guardar a katana · clique golpeia · `E` interagir · `V` Altar das Almas · `R` vermelho/P&B · `Esc` pausa
Botão direito (ou `Q`): segunda mão — toque usa o item (terço: escudo); segure para rezar e recarregar

## Estrutura

```
index.html              página do jogo (HUD, menu, pergaminho, lápide, altar)
visualizador.html       página para inspecionar o personagem
assets/models/          andarilho.glb (gerado por tools/gerar-andarilho.mjs)
docs/referencias/       imagens de referência e os modelos originais
docs/capturas/          prévias do personagem
tools/                  scripts de Node (gerar o personagem, pós-build)
src/
  main.js               ponto de entrada: carrega os módulos e roda o loop do jogo
  config.js             posições do mundo (templo, lápide)
  styles.css            estilos da interface
  core/                 base: parâmetros da URL, matemática/ruído, texturas, geometria, renderer
  world/                terreno, céu e luzes, floresta, grama, flores, partículas de luz, colisores
  render/               pós-processamento (P&B, bloom, grão) e estado da câmera
  game/                 estado compartilhado, vida/dano, almas e progresso salvo, recomeçar
  player/               personagem (.glb), ciclo de marcha, IK dos braços, saque e golpes, cachecol, terço (escudo)
  fx/                   partículas compartilhadas (fumaça, faíscas)
  enemies/              sombras de olhos vermelhos e o chefe Ikari
  places/               templo 詩庫 (torii, tōrō), lápide, textos dos pergaminhos
  systems/              interação (E) com objetos próximos
  ui/                   menu, Altar das Almas (abas Atributos e Itens), interfaces sobrepostas, leitor de pergaminho
  input/                teclado, mouse e redimensionamento
```

### Regras para o projeto crescer bem

- **As dependências vão sempre "para baixo"**, na ordem de `src/main.js`: `core` → `world` → `render` → `game`/`player` → `enemies`/`places` → `ui`/`input` → `main`. Um módulo não importa de outro carregado depois dele. Se precisar, passe o valor por parâmetro ou coloque o estado em `game/state.js`.
- **Estado compartilhado** (andarilho, vida, efeitos, teclas) mora em `game/state.js`, em objetos (`player`, `GAME`, `FX`…). Outros módulos alteram os campos, nunca reatribuem a variável importada.
- **Coisa nova no mundo** (um lugar, um inimigo): um arquivo novo na pasta certa, com uma função `updateX(dt, t)` chamada no loop de `main.js`.
- **Textos e números de ajuste** (pergaminhos, dano, velocidades) ficam no topo de cada módulo ou em `config.js`.
- Rode `npm run lint` antes de mandar uma versão nova.

## Atalhos de teste (na URL)

`?low` qualidade baixa · `?jogar` pula o menu · `?ir=templo|salao|estante|lapide` leva o andarilho até lá ·
`?terco` começa com o terço · `?terco=chao` o terço cai ao lado ·
`?chefe` invoca o Ikari (`?chefe=luta` já fora do chão) · `?perto` sombras nascem perto · `?demo` anda sozinho ·
`?T=0.5` congela o saque · `?A=0.12&k=1` congela um golpe · `?cam=yaw,pitch,dist` posiciona a câmera

## Progresso salvo

Almas, total de sombras mortas (`kills`: as flores avermelham até 60), nível de vida, itens da bolsa (`items`) e melhorias do terço (`terco.rec`, `terco.res`) ficam no `localStorage`
do navegador (chave `nightwalker`). Para zerar, apague os dados do site.

No console do navegador, `window.__nw` expõe `player`, `GAME`, `SHIELD`, `INTERACT` e `keys` para depuração.
