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
  for (const k in ITENS) (donos[ITENS[k].tile] ||= []).push(ITENS[k].nome);
  // de propósito: o olho-do-céu encaixado na moldura é o próprio item (ceu-regras.js; faltam quadradinhos livres)
  const MESMO = { 'Olho-do-céu': 'Moldura do céu com olho' };
  const choques = Object.entries(donos).filter(([t, n]) => n.length > 1 || (deBloco.has(+t) && deBloco.get(+t) !== n[0] && MESMO[n[0]] !== deBloco.get(+t)));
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
