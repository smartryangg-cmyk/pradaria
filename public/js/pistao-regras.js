// Repetidor e pistão (como no clássico). Regras puras: o jogo (energia.js, mundo.js) e a sala (servidor) usam as mesmas.
// Não importe nada daqui que dependa do navegador.
//
// Os dois blocos têm um "jeito" guardado junto com o bloco (o meta, 0..15): para onde estão virados e,
// no repetidor, o atraso. O meta vai nas edições ([x, y, z, b, meta]) e nas mensagens de bloco ({ ..., d: meta }).
//  * Repetidor (252): deixa o sinal passar só para a frente, renova o sinal e espera de 1 a 4 tiques (0,1 s cada)
//    antes de ligar ou desligar o que está na frente. Tocar nele troca o atraso. meta = dir (0..3) + (atraso - 1) * 4.
//  * Pistão (253): com energia empurra até 12 blocos na frente; sem energia recolhe a cabeça (254) e não puxa nada.
//    meta = dir (0..5). A cabeça não tem meta: ela é do pistão que está atrás dela, virado para ela.

export const REPETIDOR = 252, PISTAO = 253, CABECA = 254;
export const MAX_EMPURRA = 12;
export const ALTURA_MAX = 95; // igual ao ALT - 1 de mundo.js
// direções: 0..3 deitadas (iguais às da esteira: +x, +z, -x, -z), 4 para cima, 5 para baixo
export const DIRS6 = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
export const TEM_META = (b) => b === REPETIDOR || b === PISTAO;

// meta válido para o bloco (o que vem da rede ou do arquivo é conferido aqui)
export function metaOk(b, d) {
  if (!Number.isInteger(d)) return false;
  if (b === REPETIDOR) return d >= 0 && d <= 15;
  if (b === PISTAO) return d >= 0 && d <= 5;
  return false;
}
export const dirRep = (meta) => (meta | 0) & 3;
export const atrasoRep = (meta) => (((meta | 0) >> 2) & 3) + 1;
export const metaRep = (dir, atraso) => (dir & 3) | ((Math.max(1, Math.min(4, atraso)) - 1) << 2);
// tocar no repetidor: 1 -> 2 -> 3 -> 4 -> 1 (a direção fica)
export const proximoAtraso = (meta) => metaRep(dirRep(meta), (atrasoRep(meta) % 4) + 1);
// toque válido: só o atraso muda (a sala aceita sem a mão do jogador)
export const soAtrasoMudou = (antes, depois) => metaOk(REPETIDOR, antes) && metaOk(REPETIDOR, depois) && dirRep(antes) === dirRep(depois);

// virado para onde o jogador olha (yaw do jogo: frente = (-sin, -cos)); pitch: olhando para baixo é negativo
export function dirDeOlhar(yaw, pitch = 0, comAltura = false) {
  if (comAltura && pitch < -0.8) return 5;
  if (comAltura && pitch > 0.8) return 4;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  return Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 0 : 2) : (fz > 0 ? 1 : 3);
}
export const oposta = (d) => (d < 4 ? (d + 2) & 3 : d === 4 ? 5 : 4);
// o repetidor manda o sinal para onde o jogador olhava; o pistão empurra na direção de quem colocou (a cara virada para ele)
export const metaAoColocar = (b, yaw, pitch) => (b === REPETIDOR ? metaRep(dirDeOlhar(yaw), 1) : oposta(dirDeOlhar(yaw, pitch, true)));

// ---------- o que o pistão faz com cada bloco ----------
// vazio: o empurrão para aqui e o que está aqui some (ar, água, lava, fogo, capim)
// trava: o pistão não consegue empurrar (rocha-mãe, obsidiana, portal, baú, fornalhas, mesa de encantar, portas,
//        camas, outros pistões e repetidores, e tudo que não é sólido ou precisa de chão: plantas, fios, tochas...)
// o resto anda um bloco para a frente
export const VAZIO = 0, MOVE = 1, TRAVA = 2;
// não sólidos de blocos.js (teste-pistao.mjs confere com SOLIDO)
const NAO_SOLIDO = [0, 5, 11, 12, 13, 22, 23, 24, 25, 26, 27, 28, 29, 30, 32, 48, 59, 75, 76, 77, 78, 79, 100, 101, 102, 103, 104, 105, 106, 107, 111,
  129, 130, 135, 195, 211, 212, 213, 214, 215, 216, 217, 218, 219, 201, 208, 221, 222, 224, 243, 244, 245, REPETIDOR];
// precisam de chão (blocos.js PRECISA_CHAO; teste-pistao.mjs confere)
const PRECISA_CHAO = [11, 12, 13, 22, 32, 75, 76, 77, 78, 79, 100, 101, 102, 103, 104, 105, 106, 107, 129, 130, 135, 201, 221, 222, 224, 225, 226, 227, 228, 229, 230, 231, 243, 244, REPETIDOR];
// 200 suporte de poções (guarda o que tem dentro, como fornalha e baú); 206..208 moldura e portal do Céu Partido (não quebram)
export const IMOVEL = new Set([70, 220, 195, 223, 188, 189, 194, 47, 48, 176, 177, 178, 179, 200, 206, 207, 208, REPETIDOR, PISTAO, CABECA]);
const SOME = new Set([0, 5, 23, 24, 25, 26, 27, 28, 29, 30, 215, 216, 217, 218, 219, 222, 13, 75]);
const CLASSE = new Uint8Array(256).fill(MOVE);
for (const b of NAO_SOLIDO) CLASSE[b] = TRAVA;
for (const b of PRECISA_CHAO) CLASSE[b] = TRAVA;
for (const b of IMOVEL) CLASSE[b] = TRAVA;
for (const b of SOME) CLASSE[b] = VAZIO;
// estados ligados das máquinas não são salvos: o que anda é a peça base (o portão aberto anda fechado)
export const classe = (b) => (Number.isInteger(b) && b >= 0 && b <= 255 ? CLASSE[b] : TRAVA);
export const LISTAS = { NAO_SOLIDO, PRECISA_CHAO };

// Planeja o empurrão do pistão em (x, y, z) virado para d. get(x, y, z) = o bloco (já na peça base).
// Devolve null (não dá: travou, passou de 12 ou saiu do mundo) ou
//   { n, linha: [[x, y, z, b], ...] (da cabeça até o lugar vazio, como estão), mudancas: [[x, y, z, b], ...] }
// mudancas vem da ponta para o pistão (nunca fica um buraco no meio: o que está em cima não cai).
export function planejarEmpurrao(get, x, y, z, d) {
  const v = DIRS6[d];
  if (!v) return null;
  const linha = [];
  for (let i = 1; i <= MAX_EMPURRA + 1; i++) {
    const px = x + v[0] * i, py = y + v[1] * i, pz = z + v[2] * i;
    if (py < 1 || py > ALTURA_MAX) return null;
    const b = get(px, py, pz);
    const c = classe(b);
    linha.push([px, py, pz, b]);
    if (c === TRAVA) return null;
    if (c === VAZIO) {
      const n = i - 1, mudancas = [];
      for (let j = n; j >= 1; j--) mudancas.push([linha[j][0], linha[j][1], linha[j][2], linha[j - 1][3]]);
      mudancas.push([linha[0][0], linha[0][1], linha[0][2], CABECA]);
      return { n, linha, mudancas };
    }
  }
  return null;
}
// o pistão desta cabeça (o vizinho virado para ela) ou null. metaEm(x, y, z) = o meta guardado
export function pistaoDaCabeca(get, metaEm, x, y, z) {
  for (let d = 0; d < 6; d++) {
    const v = DIRS6[d], px = x - v[0], py = y - v[1], pz = z - v[2];
    if (get(px, py, pz) === PISTAO && metaEm(px, py, pz) === d) return [px, py, pz, d];
  }
  return null;
}
