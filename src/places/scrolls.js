// ---------------------------------------------------------------- os seis pergaminhos de cordão vermelho
// Um deles guarda o começo do verso da lápide (rasgado em três); outro diz onde a lápide está.
export const SCROLLS = [
  { num: '第一巻', title: 'Chuva sobre o torii', lines: [
    'A chuva lava o portão negro',
    'mas não lava o que eu carrego.', '',
    'Passo por baixo dele todas as noites',
    'e nenhuma vez ele me perguntou o nome.'] },
  { num: '第二巻', title: 'O andarilho', lines: [
    'Não tenho casa, tenho estrada.',
    'Não tenho rosto, tenho um chapéu.', '',
    'Quem me vê pensa que eu caminho —',
    'eu só fujo devagar.'] },
  { num: '第三巻', title: 'Higanbana', lines: [
    'Dizem que as flores vermelhas',
    'nascem onde alguém se despediu.', '',
    'A leste da clareira onde tudo começou',
    'o campo inteiro sangra,',
    'e no meio dele uma pedra',
    'espera ouvir palavras.'] },
  { num: '第四巻', title: 'O último verso', lines: [
    'Escrevi isto antes que a lâmina caísse,',
    'para que a pedra soubesse quem eu fui:', '',
    '«A cólera…»', '',
    '(o resto do papel foi rasgado em três.',
    'Um pedaço desceu ao poço velho, além do rio;',
    'outro foi levado por uma sombra que foge.)', '',
    'Quem disser o verso inteiro diante da pedra',
    'acordará o que restou de mim.'] },
  { num: '第五巻', title: 'Sombras', lines: [
    'Elas não têm rosto, só fome.',
    'Esticam os braços como quem pede perdão',
    'e apertam como quem cobra.', '',
    'Corte sem ódio:',
    'o ódio é o que as alimenta.'] },
  { num: '第六巻', title: 'Lanterna', lines: [
    'Uma lanterna basta para um templo inteiro',
    'se ninguém tiver pressa de ver tudo.', '',
    'Fique. A noite é longa',
    'e os pergaminhos não terminam.'] },
  // outros pergaminhos de cordão vermelho na estante (para a busca não ser óbvia)
  { num: '第七巻', title: 'Inventário', lines: [
    'Arroz: três sacos.',
    'Óleo de lamparina: pouco.',
    'Pergaminhos novos: nenhum desde o inverno.'] },
  { num: '第八巻', title: 'Sem título', lines: [
    '(o papel está em branco,',
    'exceto por uma mancha de chá)'] },
  { num: '第九巻', title: 'Aos monges', lines: [
    'Não deixem a porta aberta depois do anoitecer.', '',
    'As sombras não entram,',
    'mas gostam de olhar.'] },
  { num: '第十巻', title: 'Sino', lines: [
    'O sino tocou sozinho três vezes.',
    'Ninguém subiu a escada.',
    'Ninguém desceu.'] },
  { num: '第十一巻', title: 'Receita', lines: [
    'Folhas de chá, água quente, paciência.',
    'Mais paciência.',
    'Ainda mais.'] },
  { num: '第十二巻', title: 'Fragmento', lines: [
    '…e quando a fumaça bater no peito como um tambor,',
    'não fuja:',
    'corte entre um golpe e outro,',
    'e guarde o que ela deixar cair.'] },
];
export const VERSE_SCROLL = 3;   // o 第四巻 guarda o primeiro pedaço do verso

// os outros dois pedaços do verso rasgado
export const FRAGMENT_SCROLLS = [
  SCROLLS[VERSE_SCROLL],
  { num: '断片 二', title: 'Fragmento do poço', lines: [
    '(um pedaço úmido de papel, com a mesma letra)', '',
    '«…me dominou…»', '',
    'A água guardou o que o fogo não quis.'] },
  { num: '断片 三', title: 'Fragmento da sombra', lines: [
    '(amassado, ainda quente como uma mão)', '',
    '«…até o fim....»', '',
    'Agora o verso está inteiro.',
    'Diga-o à pedra a leste.'] },
];

// inscrições das lápides menores do cemitério (algumas falam de chefes que ainda dormem)
export const EPITAPHS = [
  { num: '嫉', title: 'A Inveja', lines: ['Aqui dorme a Inveja.', '', 'Nunca dormiu de verdade:', 'só fecha os olhos quando alguém a olha.'] },
  { num: '驕', title: 'O Orgulho', lines: ['O Orgulho foi enterrado de pé,', 'para não se curvar nem morto.', '', 'A pedra dele é a única que não racha.'] },
  { num: '無名', title: 'Sem nome', lines: ['Alguém deixou flores brancas aqui.', '', 'Elas ainda não ficaram vermelhas.'] },
  { num: '母', title: 'Para minha mãe', lines: ['Que acendia as lanternas', 'antes de todos acordarem.', '', 'Reze diante delas, como ela rezava,', 'e a noite recua um passo.'] },
  { num: '道', title: 'O caminho', lines: ['Quem sobe a escada branca não volta o mesmo.', '', 'Quem não sobe', 'não volta.'] },
];
