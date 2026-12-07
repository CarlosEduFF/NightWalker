# NightWalker 夜歩き

Um andarilho, uma lâmina, a noite. Jogo 3D em preto e branco (com acentos vermelhos) que roda no navegador, feito com [three.js](https://threejs.org).

Floresta na névoa, sombras de olhos vermelhos, um templo com pergaminhos, uma lápide que guarda uma senha e Ikari, o gorila da cólera.

### Fase 1 · A floresta da cólera

A escada branca desce do céu quando a floresta fica em paz: **as quatro lanternas acesas**, **Ikari silenciado** e **o campo todo vermelho** (60 sombras). No topo, sobre as nuvens, um portão de dois andares com faces de oni leva ao Capítulo II.

- **O verso rasgado**: o começo está na estante do templo, o meio na caverna sob o poço velho (além do rio), o fim com uma sombra ladra que foge.
- **Lanternas**: reze diante delas e ofereça 60 almas por lanterna; a oração chama uma onda de sombras (cemitério, ponte, bambuzal-labirinto, colina).
- **Shiro, o monge fantasma**, no salão do templo, explica a fase e diz o que falta. **Santuários (祠)**: descansar, salvar, usar o altar e renascer.
- **Inimigos**: sombras, rastejantes (só o corte diagonal ou pular em cima), arqueiras (rebata a flecha), a sombra-espelho (repete seus golpes com atraso) e a ladra.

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
`F` sacar/guardar a katana · clique: ataque rápido · `R` ataque pesado · `E` interagir · `Enter` bolsa · `J` diário · `Esc` pausa
`C` (segurar) rezar: ajoelha, cura e acende lanternas · `V` Altar das Almas (só num santuário)
Botão direito (ou `Q`): Escudo de Bênção do terço (recarrega sozinho)
Técnicas do altar: aparar (golpear no instante do ataque) · `X` avanço · segurar o clique com a katana guardada: saque carregado
Controle (DualShock 4): `✕` pular (com o analógico para o lado: rolar, e a rolagem interrompe a oração) · `□` ataque rápido · `△` ataque pesado · `○` interagir · `L1` escudo · `R1` sacar · `L2` rezar · `R2` correr · `L3` trote (liga/desliga) · `←` avanço · `L3`+`R3` juntos Domínio Perfeito · `R3` solta a kitsune (`K` no teclado) · combos de `□`/`△` seguidos abrem com o nível (`□□△`, `□□□`, `□△□`, `□□□△`) · `Options` (Start) diário · `→` bolsa · `Share` pausa · na bolsa e no altar `L1`/`R1` trocam de aba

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
  game/                 estado compartilhado, vida/dano, almas e progresso salvo, objetivos da fase, recomeçar
  player/               personagem (.glb), marcha, IK, saque e golpes, cachecol, terço (escudo), oração, técnicas
  fx/                   partículas compartilhadas (fumaça, faíscas)
  enemies/              sombras, rastejantes, arqueiras, sombra-espelho, sombra ladra e o chefe Ikari
  places/               templo 詩庫, lápide e cemitério, rio e ponte, bambuzal, poço e caverna, santuários, lanternas, monge, escada e portão
  systems/              interação (E) com objetos próximos
  ui/                   menu, Altar das Almas (Atributos, Técnicas, Itens), diário, falas, leitor de pergaminho
  input/                teclado, mouse e redimensionamento
```

### Regras para o projeto crescer bem

- **As dependências vão sempre "para baixo"**, na ordem de `src/main.js`: `core` → `world` → `render` → `game`/`player` → `enemies`/`places` → `ui`/`input` → `main`. Um módulo não importa de outro carregado depois dele. Se precisar, passe o valor por parâmetro ou coloque o estado em `game/state.js`.
- **Estado compartilhado** (andarilho, vida, efeitos, teclas) mora em `game/state.js`, em objetos (`player`, `GAME`, `FX`…). Outros módulos alteram os campos, nunca reatribuem a variável importada.
- **Coisa nova no mundo** (um lugar, um inimigo): um arquivo novo na pasta certa, com uma função `updateX(dt, t)` chamada no loop de `main.js`.
- **Textos e números de ajuste** (pergaminhos, dano, velocidades) ficam no topo de cada módulo ou em `config.js`.
- Rode `npm run lint` antes de mandar uma versão nova.

## Atalhos de teste (na URL)

`?low` qualidade baixa · `?jogar` pula o menu · `?ir=templo|salao|estante|lapide|ponte|bambu|poco|caverna|lanterna|escada|portao` leva o andarilho até lá ·
`?tudo` cumpre todos os objetivos (para ver o fim) · `?rezar` reza sozinho ·
`?terco` começa com o terço · `?terco=chao` o terço cai ao lado ·
`?chefe` invoca o Ikari (`?chefe=luta` já fora do chão) · `?perto` sombras nascem perto · `?demo` anda sozinho · `?intro` mostra a abertura (o andarilho acorda) · `?ir=oceano` Capítulo II (protótipo do mar invertido) ·
`?dev` mostra o rastro até cada lanterna (vermelho: apagada · branco: acesa) ·
`?T=0.5` congela o saque · `?A=0.12&k=1` congela um golpe · `?cam=yaw,pitch,dist` posiciona a câmera

## Progresso salvo

Almas, total de sombras mortas (`kills`: as flores avermelham até 60), nível de vida, itens da bolsa (`items`), estatísticas (`stats`: força, resistência, domínio), melhorias do terço (`terco.rec`, `terco.res`) e da oração (`reza`), abertura vista (`intro`), técnicas (`skills`), fragmentos do verso (`frag`), lanternas acesas (`lanterns`), `ikari`, último santuário (`shrine`), conversas com o monge (`monge`), `escada` e `fim` ficam no `localStorage`
do navegador (chave `nightwalker`). Para zerar, apague os dados do site.

No console do navegador, `window.__nw` expõe `player`, `GAME`, `SHIELD`, `INTERACT`, `keys`, `PRAYER`, `WORLD`, `SKILL`, `prog`, `STAIRS` e `MIRROR` para depuração.
