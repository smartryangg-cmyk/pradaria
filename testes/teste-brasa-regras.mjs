// Mundo de Brasa, regras puras (portal, coordenadas, terreno, quebra, queda, luz, sala).
// node testes/teste-brasa-regras.mjs
import * as R from '../public/js/brasa-regras.js';
import { BLOCOS, PORTAL_BRASA, PEDRA_BRASA, LUZITA, MINERIO_BRASA, AREIA_CINZA, ITEM, INVENTARIO } from '../public/js/blocos.js';
import { oQueCai, IDS as I } from '../public/js/receitas.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { EMITE } from '../public/js/luz-blocos.js';
import { mudancaSemMao } from '../public/js/blocos-rede.js';
import { criarGerador, BIOMA } from '../public/js/gerador.js';
import { TILES_PINTADOS } from '../public/js/texturas.js';
import { ITENS } from '../public/js/blocos.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };
const OBS = 220, FOGO = 222, ALT = 96;

// ---------- ids iguais nos dois arquivos ----------
ok(R.PORTAL === PORTAL_BRASA && R.PEDRA_BRASA === PEDRA_BRASA && R.LUZITA === LUZITA && R.MINERIO_BRASA === MINERIO_BRASA && R.AREIA_CINZA === AREIA_CINZA, 'ids dos blocos iguais em blocos.js e brasa-regras.js');
ok(R.ITEM_CRISTAL === ITEM.CRISTAL_BRASA && R.ITEM_PO_LUZ === ITEM.PO_LUZITA, 'ids dos itens iguais');
ok(BLOCOS[PORTAL_BRASA] && !BLOCOS[PORTAL_BRASA].solido, 'portal não é sólido (dá para entrar)');
ok(!INVENTARIO.includes(PORTAL_BRASA) && INVENTARIO.includes(PEDRA_BRASA), 'criativo: pedra-de-brasa na lista, portal não (só nasce aceso)');

// ---------- desenhos: cada item no seu quadradinho do atlas ----------
{
  // o desenho de um bloco (ou de texturas.js) só pode ser o de um item com o mesmo nome (o bolo item é o bolo bloco)
  const deBloco = new Map(TILES_PINTADOS.map((t) => [t, null]));
  for (const b of BLOCOS) if (b) for (const t of [...(b.tiles || []), b.icone]) if (t != null && !deBloco.get(t)) deBloco.set(t, b.nome);
  const donos = {};
  // item feito do material de um bloco (material: id do bloco; ex.: a bola de argila, do barro) pode usar o desenho dele;
  // item com desenho feito à mão na mochila (a pederneira) só usa o tile emprestado quando está caído no chão;
  // item com tinta (blocos.js TINTAS: ferramentas de ouro) é outro desenho: o mesmo tile repintado
  for (const k in ITENS) if (!ITENS[k].desenho) (donos[ITENS[k].tile + (ITENS[k].tinta ? ':' + ITENS[k].tinta : '')] ||= []).push(ITENS[k].material && BLOCOS[ITENS[k].material] ? BLOCOS[ITENS[k].material].nome : ITENS[k].nome);
  // de propósito: o olho-do-céu encaixado na moldura é o próprio item (ceu-regras.js; faltam quadradinhos livres)
  const MESMO = { 'Olho-do-céu': 'Moldura do céu com olho' };
  const choques = Object.entries(donos).filter(([t, n]) => n.length > 1 || (deBloco.has(parseInt(t)) && deBloco.get(parseInt(t)) !== n[0] && MESMO[n[0]] !== deBloco.get(parseInt(t)) && !t.includes(':')));
  ok(!choques.length, 'nenhum item divide o desenho com outro item ou bloco' + (choques.length ? ': ' + JSON.stringify(choques) : ''));
}

// ---------- coordenadas 1:8 ----------
ok(R.naBrasa(R.BRASA_Z) && !R.naBrasa(R.BRASA_Z - 1), 'naBrasa: começa em BRASA_Z');
{
  const [bx, bz] = R.paraBrasa(800, -1600);
  ok(bx === 100 && bz === R.MEIO_BRASA - 200, 'lá em cima (800,-1600) -> Brasa (100, meio-200)');
  const [cx, cz] = R.paraCima(bx, bz);
  ok(cx === 800 && cz === -1600, 'e volta para o mesmo lugar');
  const [, bzLonge] = R.paraBrasa(0, -1e6);
  ok(bzLonge >= R.BRASA_Z + R.PAREDE + 8, 'nunca cai dentro da parede de rocha-mãe');
  // a faixa tem fim: tudo lá embaixo volta para um lugar válido em cima (antes da Brasa, dentro do LONGE da sala)
  for (const [x, z] of [[0, 52000], [0, 60000], [13000, 46000], [-99999, 99999], [5000, 50799]]) {
    const [ux, uz] = R.paraCima(x, z);
    ok(!R.naBrasa(uz) && Math.abs(ux) <= 100000 && Math.abs(uz) <= 100000, `Brasa (${x},${z}) volta para (${ux},${uz}): fora da Brasa e dentro do mundo`);
  }
  for (const [x, z] of [[99999, 39999], [-99999, -99999]]) {
    const [bx, bz] = R.paraBrasa(x, z);
    ok(!R.paredeBrasa(bx, bz) && R.naBrasa(bz), `lá em cima (${x},${z}) vai para a parte aberta da Brasa (${bx},${bz})`);
  }
  ok(R.paredeBrasa(0, R.FIM_BRASA) && R.paredeBrasa(R.LARG_BRASA, R.MEIO_BRASA) && !R.paredeBrasa(0, R.MEIO_BRASA), 'fim da faixa é parede (em z e em x)');
}

// ---------- moldura ----------
function mundoFake() {
  const m = new Map();
  const k = (x, y, z) => x + ',' + y + ',' + z;
  return { get: (x, y, z) => m.get(k(x, y, z)) || 0, set: (x, y, z, b) => m.set(k(x, y, z), b) };
}
function moldura(w, x0, y0, z0, eixo = 'x', semCantos = true) {
  for (let l = -1; l <= 2; l++) for (let h = -1; h <= 3; h++) {
    const borda = l === -1 || l === 2 || h === -1 || h === 3;
    const canto = (l === -1 || l === 2) && (h === -1 || h === 3);
    if (!borda || (canto && semCantos)) continue;
    eixo === 'x' ? w.set(x0 + l, y0 + h, z0, OBS) : w.set(x0, y0 + h, z0 + l, OBS);
  }
}
{
  const w = mundoFake(); moldura(w, 10, 20, 5);
  for (const [x, y] of [[10, 20], [11, 22], [11, 21]]) {
    const v = R.acharVao(w.get, x, y, 5);
    ok(v && v.eixo === 'x' && v.x0 === 10 && v.y0 === 20 && v.celulas.length === 6, `moldura sem cantos: acha o vão tocando em (${x},${y})`);
  }
  ok(!R.acharVao(w.get, 12, 21, 5), 'fora do vão (na moldura) não acende');
  w.set(11, 21, 5, 1); ok(!R.acharVao(w.get, 10, 20, 5), 'vão com pedra dentro não acende');
  w.set(11, 21, 5, FOGO); ok(R.acharVao(w.get, 10, 20, 5, (b) => b === 0 || b === FOGO), 'fogo no vão: acende por cima');
  const w2 = mundoFake(); moldura(w2, 0, 10, 0, 'z');
  ok(R.acharVao(w2.get, 0, 11, 1)?.eixo === 'z', 'moldura no eixo z também');
  const w3 = mundoFake(); moldura(w3, 0, 10, 0); w3.set(-1, 11, 0, 0);
  ok(!R.acharVao(w3.get, 0, 11, 0), 'moldura com buraco não acende');
}
// vão de qualquer tamanho de 2x3 até 21x21 (como no clássico)
function molduraWH(w, W, H, x0, y0, z0, eixo = 'x', cantos = false) {
  for (let l = -1; l <= W; l++) for (let h = -1; h <= H; h++) {
    const borda = l === -1 || l === W || h === -1 || h === H;
    const canto = (l === -1 || l === W) && (h === -1 || h === H);
    if (!borda || (canto && !cantos)) continue;
    eixo === 'x' ? w.set(x0 + l, y0 + h, z0, OBS) : w.set(x0, y0 + h, z0 + l, OBS);
  }
}
for (const [W, H, eixo, cantos] of [[2, 3, 'x', false], [3, 3, 'z', true], [4, 5, 'x', false], [2, 21, 'z', false], [21, 3, 'x', true], [21, 21, 'x', false], [21, 21, 'z', true], [7, 12, 'z', false]]) {
  const w = mundoFake(); molduraWH(w, W, H, 50, 30, -20, eixo, cantos);
  const P = (l, h) => (eixo === 'x' ? [50 + l, 30 + h, -20] : [50, 30 + h, -20 + l]);
  let certos = 0;
  for (const [l, h] of [[0, 0], [W - 1, H - 1], [W >> 1, H >> 1], [W - 1, 0], [0, H - 1]]) {
    const v = R.acharVao(w.get, ...P(l, h));
    if (v && v.eixo === eixo && v.larg === W && v.alt === H && v.celulas.length === W * H && v.y0 === 30 && (eixo === 'x' ? v.x0 === 50 : v.z0 === -20)) certos++;
  }
  ok(certos === 5, `vão ${W}x${H} no eixo ${eixo}${cantos ? ' com cantos' : ''}: acende tocando em qualquer lugar dele (${certos}/5)`);
  ok(!!R.vaoEm(w.get, eixo, ...P(0, 0), undefined, W, H), `vaoEm confere o vão ${W}x${H}`);
}
for (const [W, H, nome] of [[1, 3, 'estreito (1x3)'], [2, 2, 'baixo (2x2)'], [22, 3, 'largo demais (22x3)'], [2, 22, 'alto demais (2x22)'], [22, 22, 'grande demais (22x22)']]) {
  const w = mundoFake(); molduraWH(w, W, H, 0, 10, 0);
  ok(!R.acharVao(w.get, 0, 10, 0) && !R.acharVao(w.get, W - 1, 10 + H - 1, 0), `vão ${nome} não acende`);
}
{
  // L dentro da moldura (não é retângulo), bloco no meio, buraco na parede alta, teto pela metade
  const w = mundoFake(); molduraWH(w, 5, 6, 0, 10, 0); w.set(4, 15, 0, OBS);
  ok(!R.acharVao(w.get, 1, 11, 0), 'vão com obsidiana num canto de dentro (não é retângulo) não acende');
  const w2 = mundoFake(); molduraWH(w2, 6, 8, 0, 10, 0); w2.set(3, 14, 0, 1);
  ok(!R.acharVao(w2.get, 0, 10, 0) && !R.acharVao(w2.get, 5, 17, 0), 'vão grande com uma pedra dentro não acende');
  const w3 = mundoFake(); molduraWH(w3, 6, 8, 0, 10, 0); w3.set(6, 16, 0, 0);
  ok(!R.acharVao(w3.get, 2, 12, 0), 'vão grande com buraco na parede (lá em cima) não acende');
  const w4 = mundoFake(); molduraWH(w4, 6, 8, 0, 10, 0); w4.set(2, 18, 0, 0);
  ok(!R.acharVao(w4.get, 2, 12, 0), 'vão grande com buraco no teto não acende');
  const w5 = mundoFake(); molduraWH(w5, 6, 8, 0, 10, 0); w5.set(4, 9, 0, 1);
  ok(!R.acharVao(w5.get, 2, 12, 0), 'vão grande com buraco no chão não acende');
  const w6 = mundoFake(); molduraWH(w6, 9, 9, 0, 10, 0); for (const [x, y] of [[3, 14], [7, 11]]) w6.set(x, y, 0, FOGO);
  ok(R.acharVao(w6.get, 4, 13, 0, (b) => b === 0 || b === FOGO)?.celulas.length === 81, 'vão 9x9 com fogo dentro: acende por cima');
  // o portal aceso (vão cheio de portal) continua valendo; quebrar a moldura invalida
  const w7 = mundoFake(); molduraWH(w7, 10, 12, 0, 10, 0);
  for (const [x, y, z] of R.acharVao(w7.get, 5, 15, 0).celulas) w7.set(x, y, z, R.PORTAL);
  ok(!!R.acharVao(w7.get, 9, 21, 0, (b) => b === R.PORTAL), 'portal 10x12 aceso: a moldura vale');
  w7.set(10, 20, 0, 0);
  ok(!R.acharVao(w7.get, 9, 21, 0, (b) => b === R.PORTAL), 'portal 10x12: moldura quebrada apaga');
}
{
  // a sala não conhece o mundo (-1 conta como vão): moldura aberta não acende e o trabalho é limitado
  let n = 0;
  const pega = (x, y, z) => { n++; return y === 9 && x >= -50 && x <= 50 ? OBS : -1; };
  ok(!R.acharVao(pega, 0, 15, 0, (b) => b === -1 || b === 0), 'sala: só o chão de obsidiana, sem paredes: não acende');
  ok(n < 400, `sala: procurar o vão olha poucos blocos (${n})`);
  n = 0;
  const w = mundoFake(); molduraWH(w, 21, 21, 0, 10, 0);
  const pega2 = (x, y, z) => { n++; return w.get(x, y, z) || -1; };
  ok(R.acharVao(pega2, 20, 30, 0, (b) => b === -1 || b === 0)?.celulas.length === 441, 'sala: vão 21x21 acende');
  ok(n < 2000, `sala: o 21x21 olha no máximo uns mil blocos (${n})`);
}
{
  const blocos = R.molduraNova('x', 100, 40, 200);
  const w = mundoFake(); for (const [x, y, z, b] of blocos) w.set(x, y, z, b);
  ok(blocos.filter((b) => b[3] === R.PORTAL).length === 6, 'moldura nova: 6 células de portal');
  ok(!!R.acharVao(w.get, 100, 40, 200, (b) => b === R.PORTAL), 'moldura nova é uma moldura válida');
  ok(w.get(100, 39, 199) === OBS && w.get(101, 39, 201) === OBS && w.get(100, 40, 201) === 0, 'degrau firme e ar dos dois lados');
}

// ---------- quebra, queda, luz ----------
const pic = I.PICARETA_MADEIRA;
ok(tempoQuebrar(PORTAL_BRASA, 0) === Infinity, 'portal não se quebra com a mão (apaga pela moldura)');
ok(Number.isFinite(tempoQuebrar(PEDRA_BRASA, pic)) && tempoQuebrar(PEDRA_BRASA, pic) < tempoQuebrar(3, pic), 'pedra-de-brasa quebra mais rápido que a pedra');
ok(oQueCai(PORTAL_BRASA).length === 0, 'portal não cai nada');
{
  const c = oQueCai(MINERIO_BRASA, 0, 50, R.MEIO_BRASA, true, pic, true);
  ok(oQueCai(MINERIO_BRASA, 0, 50, R.MEIO_BRASA, true, 0, true).length === 0, 'minério de brasa com a mão: não cai nada');
  ok(c.length && c[0][0] === ITEM.CRISTAL_BRASA, 'minério de brasa dá cristal de brasa');
  const l = oQueCai(LUZITA, 1, 2, 3, true, 0, true);
  ok(l.length && l[0][0] === ITEM.PO_LUZITA && l[0][1] >= 2 && l[0][1] <= 4, 'luzita dá 2 a 4 pós');
}
ok(EMITE[LUZITA] === 8 && EMITE[PORTAL_BRASA] > 0, 'luzita e portal iluminam');

// ---------- sala ----------
ok(mudancaSemMao(PORTAL_BRASA, 0, true) === true, 'sala aceita o portal apagando (moldura quebrou)');
ok(mudancaSemMao(0, PORTAL_BRASA, true) !== true, 'sala não aceita portal posto sem isqueiro');

// ---------- terreno ----------
{
  const g = criarGerador(12345, ALT, null);
  ok(g.coluna(0, R.MEIO_BRASA).b === BIOMA.BRASA, 'bioma da faixa é o Mundo de Brasa');
  const t0 = performance.now();
  const conta = {}; let lavaFundo = 0, rocha = 0, n = 0;
  for (let cx = -2; cx < 2; cx++) for (let cz = 0; cz < 4; cz++) {
    const { dados } = g.terreno(cx, Math.floor(R.MEIO_BRASA / 16) + cz);
    n++;
    for (let i = 0; i < dados.length; i++) conta[dados[i]] = (conta[dados[i]] || 0) + 1;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      if (dados[x + z * 16 + 0] === 70) rocha++;
      if (dados[x + z * 16 + 10 * 256] === 215) lavaFundo++;
    }
  }
  const ms = (performance.now() - t0) / n;
  ok(rocha === n * 256, 'chão de rocha-mãe em tudo');
  ok(conta[PEDRA_BRASA] > 20000 && conta[215] > 5000 && conta[0] > 20000, `pedra, lava e salões abertos (${conta[PEDRA_BRASA]} pedra, ${conta[215]} lava, ${conta[0]} ar)`);
  ok(conta[LUZITA] > 0 && conta[MINERIO_BRASA] > 0 && conta[AREIA_CINZA] > 0, `tem luzita (${conta[LUZITA]}), minério (${conta[MINERIO_BRASA]}) e areia-cinza (${conta[AREIA_CINZA]})`);
  ok(!conta[1] && !conta[2] && !conta[5], 'nada de pedra, grama ou água de cima');
  ok(ms < 40, `leve: ${ms.toFixed(1)} ms por pedaço`);
  const { dados } = g.terreno(0, Math.floor(R.BRASA_Z / 16));
  ok(dados[5 + 5 * 16 + 40 * 256] === 70, 'começo da faixa é parede de rocha-mãe (não se chega a pé)');
  // o minério que o terreno pôs a sala reconhece
  let achou = 0, conf = 0;
  const cz0 = Math.floor(R.MEIO_BRASA / 16);
  const d2 = g.terreno(0, cz0).dados;
  for (let i = 0; i < d2.length; i++) if (d2[i] === MINERIO_BRASA) {
    achou++; const x = i % 16, z = Math.floor(i / 16) % 16, y = Math.floor(i / 256);
    if (R.minerioBrasaPossivel(12345, x, y, cz0 * 16 + z, MINERIO_BRASA)) conf++;
  }
  ok(achou > 0 && achou === conf, `sala reconhece o minério do terreno (${conf}/${achou})`);
  ok(!R.minerioBrasaPossivel(12345, 0, 30, 100, MINERIO_BRASA), 'minério de brasa lá em cima: a sala recusa');
  // lugar de chegada acha chão firme com espaço
  const pega = (x, y, z) => { const cx = Math.floor(x / 16), cz = Math.floor(z / 16); const d = g.terreno(cx, cz).dados; return d[(x - cx * 16) + (z - cz * 16) * 16 + y * 256]; };
  const l = R.lugarDeChegada(pega, 3, R.MEIO_BRASA + 3, true, ALT);
  ok(!l || (pega(l[0], l[1], l[2]) === 0 && pega(l[0], l[1] - 1, l[2]) !== 0 && l[1] > R.NIVEL_LAVA_BRASA), 'lugar de chegada: ar em cima de chão, acima da lava' + (l ? ` (${l})` : ' (nenhum: põe no ar com degrau)'));
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
