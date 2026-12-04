// Monstros da noite (jogo clássico), regras puras: quando e onde nascem, quantos e o que deixam.
// Só no jogo clássico (sobrevivência fora do Pacífico). Nascem no escuro: de noite na superfície ou em
// qualquer hora dentro das cavernas, longe de luz (tocha, lampião, fogo) e longe do jogador. O barrento
// queima no sol da manhã; a aranha fica quieta de dia. A luz espanta: perto de tocha não nasce nenhum.
export const MONSTROS = ['barrento', 'aranha'];
export const ehMonstro = (esp) => MONSTROS.includes(esp) || ehMonstroBrasa(esp);
export const MAX_MONSTROS = 6;          // ao mesmo tempo perto do jogador
export const LONGE_MIN = 16, LONGE_MAX = 32; // nascem a esta distância do jogador (nunca na cara)
export const SEM_LUZ = 7;               // raio sem luz em volta de onde nasce
export const NOITE = -0.1;              // sol abaixo disto: noite (monstros na superfície)
export const FUNDO = 6;                 // abaixo do chão: escuro de caverna

// sol: seno da hora (1 meio-dia, -1 meia-noite); y: onde nasceria; chao: altura do chão ali
export const escuroPara = (sol, y, chao) => sol < NOITE || y < chao - FUNDO;
// a aranha só caça no escuro (de dia só se apanhar)
export const aranhaBrava = (sol, y, chao) => escuroPara(sol, y, chao);
// sorteio da espécie (r de 0 a 1)
export const qualMonstro = (r) => (r < 0.6 ? 'barrento' : 'aranha');
// o que cada um deixa (economia.js CAI_BICHO usa esta lista)
export const CAI_MONSTRO = {
  barrento: [[1112, 1]], aranha: [[1111, 2]], // carne estragada; fio de teia
  fagulhao: [[1145, 1]], cascudo: [[1112, 1]], // Brasa: vara de brasa; carne estragada (e às vezes cristal: CAI_ACASO)
};

// ---------------------------------------------------------------- monstros do Mundo de Brasa
// Lá embaixo não tem dia nem noite: os monstros de lá nascem em qualquer hora, só na faixa da Brasa
// (brasa-regras.js), e somem quando o jogador vai para longe, como os da noite. Bichos e monstros nossos:
// - fagulhão: bola de cinza com rachaduras de fogo e duas asas de fuligem; voa devagar nos salões e joga
//   bolas de fogo de longe. De vez em quando desce perto para queimar: aí dá para bater com a espada.
//   Deixa a vara de brasa.
// - cascudo: bicho baixo de casco de pedra, lento e duro de derrubar; anda em bando pela areia-cinza e bate
//   de perto. Deixa carne estragada e às vezes um cristal de brasa.
export const MONSTROS_BRASA = ['fagulhao', 'cascudo'];
export const ehMonstroBrasa = (esp) => MONSTROS_BRASA.includes(esp);
export const MAX_BRASA = 5;             // ao mesmo tempo perto do jogador (tablet fraco)
export const MAX_FAGULHAO = 2;          // dos que voam, no máximo 2
export const BANDO_CASCUDO = [2, 3];    // quantos cascudos nascem juntos
export const ITEM_VARA = 1145;          // vara de brasa (cai do fagulhão; para uso futuro)
// sorteio da espécie (r de 0 a 1)
export const qualMonstroBrasa = (r) => (r < 0.4 ? 'fagulhao' : 'cascudo');
// o fagulhão: de quanto em quanto tempo joga a bola, de que distância e o quanto ela anda
export const TIRO_ESPERA = 3;           // s entre uma bola e outra
export const TIRO_LONGE = 24;           // só atira no jogador até esta distância
export const BOLA_VEL = 8;              // blocos/s
export const BOLA_VIDA = 5;             // s até apagar sozinha
export const TIROS_ANTES_DE_DESCER = 2; // depois de 2 bolas ele desce perto (dá para bater)
// onde nasce cada um (bloco(x,y,z) -> id). AREIA_CINZA e o mar de lava iguais aos de brasa-regras.js (o teste confere)
const AREIA_CINZA = 199, NIVEL_LAVA = 22;
// cascudo: chão de areia-cinza com 2 de ar em cima, perto da altura y. Devolve o y dos pés ou null.
export function lugarCascudo(bloco, x, y, z) {
  for (let yy = Math.floor(y) + 8; yy >= Math.floor(y) - 8; yy--) {
    if (yy <= NIVEL_LAVA) break;
    if (bloco(x, yy - 1, z) === AREIA_CINZA && bloco(x, yy, z) === 0 && bloco(x, yy + 1, z) === 0) return yy;
  }
  return null;
}
// fagulhão: um vão de ar de 3x3x3 (salão aberto), acima do mar de lava. Devolve true se cabe.
export function lugarFagulhao(bloco, x, y, z) {
  if (y <= NIVEL_LAVA + 3) return false;
  for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (bloco(x + dx, y + dy, z + dz) !== 0) return false;
  return true;
}
// às vezes (chance de 0 a 1) o monstro deixa mais alguma coisa (economia.js sorteia na hora que ele cai)
export const CAI_ACASO = { cascudo: [[1132, 1, 0.3]] }; // cristal de brasa
