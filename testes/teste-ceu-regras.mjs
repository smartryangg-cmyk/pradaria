// Céu Partido, regras puras: ids, terreno do Céu (vazio, ilha do meio, pilares com cristal, ilhas pequenas,
// portal de volta), parede de rocha-mãe, santuário escondido (determinístico, raro, molduras, vão do portal),
// o olho-do-céu (receita, aponta, encaixa) e o que a sala confere.
// node testes/teste-ceu-regras.mjs
import * as C from '../public/js/ceu-regras.js';
import { BLOCOS, ITEM, ITENS, INVENTARIO, MOLDURA_CEU, MOLDURA_OLHO, PORTAL_CEU, PEDRA_CLARA, CRISTAL_CEU } from '../public/js/blocos.js';
import { oQueCai, receita, podeCriar, IDS as I, guardavel } from '../public/js/receitas.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { EMITE } from '../public/js/luz-blocos.js';
import { criarGerador, BIOMA } from '../public/js/gerador.js';
import { aplicar, estadoNovo, opcoesEcon } from '../public/js/economia.js';
import { paraCima, MEIO_BRASA, BRASA_Z, FIM_BRASA, PAREDE } from '../public/js/brasa-regras.js';
import { TILES_PINTADOS } from '../public/js/texturas.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };
const ALT = 96, CX = 16, CZ = 16, OBS = 220, ROCHA = 70, TIJ = 246;
const idx = (x, y, z) => x + z * CX + y * CX * CZ;

// ---------- ids iguais nos arquivos ----------
ok(C.MOLDURA === MOLDURA_CEU && C.MOLDURA_OLHO === MOLDURA_OLHO && C.PORTAL_CEU === PORTAL_CEU && C.PEDRA_CLARA === PEDRA_CLARA && C.CRISTAL === CRISTAL_CEU, 'ids dos blocos iguais em blocos.js e ceu-regras.js');
ok(C.MOLDURA === I.MOLDURA_CEU && C.PORTAL_CEU === I.PORTAL_CEU && C.ITEM_OLHO === I.OLHO_CEU && C.ITEM_OLHO === ITEM.OLHO_CEU, 'ids iguais em receitas.js e blocos.js (item 1150)');
ok([206, 207, 208, 209, 210].every((b) => BLOCOS[b]) && ITENS[1150], 'blocos 206..210 e item 1150 existem');
ok(!BLOCOS[PORTAL_CEU].solido && BLOCOS[MOLDURA_CEU].solido && BLOCOS[CRISTAL_CEU].brilho > 0, 'portal do céu não é sólido; moldura é; cristal brilha');
ok([166, 167, 254, 255].every((t) => TILES_PINTADOS.includes(t)), 'tiles 166, 167, 254, 255 pintados em texturas.js');
ok(![206, 207, 208, 210].some((b) => INVENTARIO.includes(b)) && INVENTARIO.includes(PEDRA_CLARA), 'criativo: pedra-clara na lista; moldura, portal e cristal não');
ok([206, 207, 208].every((b) => tempoQuebrar(b, 1108, BLOCOS[b]) === Infinity), 'moldura e portal do céu não quebram (nem com picareta de diamante)');
ok(Number.isFinite(tempoQuebrar(209, 1001, BLOCOS[209])) && oQueCai(209, 0, 0, 0, true, 1001, true)[0][0] === 209 && !oQueCai(209, 0, 0, 0, true, 0, true).length, 'pedra-clara: picareta tira; com a mão não cai');
ok([206, 207, 208, 210].every((b) => !oQueCai(b, 0, 0, 0, true, 1108, true).length), 'moldura, portal e cristal não viram item');
ok(EMITE[208] > 0 && EMITE[210] > 0, 'portal e cristal-do-céu iluminam');
ok(guardavel(1150), 'olho-do-céu guarda na mochila');

// ---------- faixa do Céu longe da Brasa e do LONGE da sala ----------
ok(C.naCeu(C.MEIO_CEU) && !C.naCeu(0) && !C.naCeu(C.CEU_Z) && C.naCeu(C.CEU_Z - 1), 'naCeu: z < CEU_Z');
ok(Math.abs(C.MEIO_CEU) + 1000 < 100000, 'o Céu cabe no LONGE da sala (100000)');
{
  // tudo que se acha na Brasa volta lá em cima antes do Céu (o portal da Brasa nunca leva para o Céu)
  const [, zMin] = paraCima(0, BRASA_Z + PAREDE + 8), [, zMax] = paraCima(0, FIM_BRASA);
  ok(!C.naCeu(zMin) && zMin > C.CEU_Z + 1000 && zMax < BRASA_Z, 'volta da Brasa nunca cai no Céu (' + zMin + ')');
}

// ---------- terreno do Céu ----------
const SEM = 12345;
const g = criarGerador(SEM, ALT);
const chunkDe = (x, z) => [Math.floor(x / CX), Math.floor(z / CZ)];
const blocoG = (() => {
  const cache = new Map();
  return (x, y, z) => {
    const [cx, cz] = chunkDe(x, z), k = cx + ',' + cz;
    let t = cache.get(k);
    if (!t) { t = g.terreno(cx, cz); cache.set(k, t); }
    return t.dados[idx(x - cx * CX, y, z - cz * CZ)];
  };
})();
{
  const t0 = performance.now();
  const [cx, cz] = chunkDe(5, C.MEIO_CEU + 5);
  const t = g.terreno(cx, cz);
  ok(t.biomas[0] === BIOMA.CEU, 'bioma do pedaço é o Céu Partido');
  let n = 0; for (let i = 0; i < 40; i++) g.terreno(cx + i, cz - 30); const ms = (performance.now() - t0) / 41;
  ok(ms < 25, 'leve: ' + ms.toFixed(1) + ' ms por pedaço');
  void n;
}
ok(blocoG(10, C.TOPO_ILHA, C.MEIO_CEU + 10) === PEDRA_CLARA && blocoG(10, C.TOPO_ILHA + 1, C.MEIO_CEU + 10) === 0, 'ilha do meio: chão de pedra-clara em TOPO_ILHA');
ok(blocoG(10, 0, C.MEIO_CEU + 10) === 0 && blocoG(10, 1, C.MEIO_CEU + 10) === 0, 'embaixo da ilha é vazio (até o fundo)');
{
  let vazio = true;
  for (let y = 0; y < ALT; y++) if (blocoG(0, y, C.MEIO_CEU + 110)) vazio = false; // entre a ilha do meio e as de fora
  ok(vazio, 'em volta da ilha do meio: só vazio');
}
{
  const pil = C.pilares(SEM);
  ok(pil.length === C.N_PILARES && pil.every(([x, z, r, t]) => t >= 70 && t <= ALT - 4 && Math.hypot(x, z - C.MEIO_CEU) < C.R_ILHA - 10), C.N_PILARES + ' pilares em cima da ilha, altos (topo 70..92)');
  const okPil = pil.every(([x, z, , t]) => blocoG(x, t, z) === OBS && blocoG(x, C.TOPO_ILHA + 1, z) === OBS && blocoG(x, t + 1, z) === CRISTAL_CEU && blocoG(x, t + 2, z) === 0);
  ok(okPil, 'pilares de obsidiana com o cristal-do-céu no topo');
  ok(JSON.stringify(C.cristais(SEM)) === JSON.stringify(C.cristais(SEM)) && C.cristais(SEM).every(([x, y, z]) => blocoG(x, y, z) === CRISTAL_CEU), 'cristais() diz onde estão os cristais (para o chefe)');
  ok(JSON.stringify(C.pilares(999)) !== JSON.stringify(pil), 'outra semente, outros pilares');
}
{
  const vol = C.celulasVolta();
  ok(vol.length === 9 && vol.every(([x, y, z]) => blocoG(x, y, z) === (C.VOLTA_ACESA ? PORTAL_CEU : 0) && blocoG(x, y - 1, z) === ROCHA), 'portal de volta 3x3 no meio da ilha, em cima de rocha-mãe' + (C.VOLTA_ACESA ? ' (aceso)' : ' (apagado)'));
  ok(blocoG(2, C.TOPO_ILHA + 1, C.MEIO_CEU) === ROCHA && blocoG(-2, C.TOPO_ILHA, C.MEIO_CEU + 2) === ROCHA, 'a bacia de rocha-mãe em volta do portal de volta');
  const [x, y, z] = C.CHEGADA;
  ok(blocoG(x, y - 1, z) === PEDRA_CLARA && blocoG(x, y, z) === 0 && blocoG(x, y + 1, z) === 0, 'chegada: chão firme e ar para ficar em pé');
}
{
  // ilhas pequenas em volta (depois do vão de vazio)
  let chao = 0, tot = 0;
  for (let x = 160; x < 480; x += 4) for (let z = C.MEIO_CEU - 160; z < C.MEIO_CEU + 160; z += 4) { tot++; if (C.colunaCeu(SEM, x, z).length) chao++; }
  ok(chao > tot * 0.01 && chao < tot * 0.2, 'ilhas pequenas em volta (' + chao + '/' + tot + ' colunas com chão)');
}
{
  // a sala refaz o terreno do Céu por coluna (blocoCeu): igual ao pedaço do worker
  let iguais = 0, tot = 0;
  for (let k = 0; k < 400; k++) {
    const x = Math.floor(Math.sin(k * 7.1) * 90), z = C.MEIO_CEU + Math.floor(Math.cos(k * 3.3) * 90), y = 1 + (k * 13) % (ALT - 2);
    tot++; if (C.blocoCeu(SEM, x, y, z) === blocoG(x, y, z)) iguais++;
  }
  ok(iguais === tot, `sala confere pedra-clara e cristal pelo terreno (${iguais}/${tot})`);
}
ok(blocoG(0, 40, C.CEU_Z - 1) === ROCHA && blocoG(0, ALT - 1, C.CEU_Z - C.PAREDE_CEU) === ROCHA && blocoG(0, 80, C.CEU_Z - C.PAREDE_CEU - 1) === 0, 'começo da faixa é parede de rocha-mãe (não se chega a pé)');
ok(blocoG(0, ALT - 2, C.CEU_Z) === 0 && blocoG(0, 2, C.CEU_Z) !== 0, 'lá em cima, antes da parede, é terreno normal (céu aberto)');

// ---------- santuário escondido ----------
{
  const s1 = C.santuarioDaRegiao(SEM, 3, -2), s2 = C.santuarioDaRegiao(SEM, 3, -2);
  ok(JSON.stringify(s1) === JSON.stringify(s2) && s1.x >= 3 * C.REG && s1.x < 4 * C.REG, 'santuário determinístico, dentro da sua região');
  ok(JSON.stringify(C.santuarioDaRegiao(999, 3, -2)) !== JSON.stringify(s1), 'outra semente, outro lugar');
  ok(!C.santuarioDaRegiao(SEM, 0, Math.floor((BRASA_Z - 100) / C.REG)) && !C.santuarioDaRegiao(SEM, 0, Math.floor((C.CEU_Z + 100) / C.REG)), 'nada de santuário encostado na Brasa ou no Céu');
  // raro: um por região de 512x512
  let n = 0;
  for (let rx = -4; rx < 4; rx++) for (let rz = -4; rz < 4; rz++) if (C.santuarioDaRegiao(SEM, rx, rz)) n++;
  ok(n === 64, 'um santuário por região de ' + C.REG + 'x' + C.REG + ' (' + n + ' em 64)');
  // no terreno: escavado depois das cavernas
  const s = C.santuarioPerto(SEM, 0, 0);
  ok(s && Math.hypot(s.x, s.z) < C.REG * 1.5, 'santuário mais perto do começo: ' + s.x + ',' + s.z);
  const M = C.molduras(s);
  ok(M.length === 12, '12 molduras');
  ok(M.every(([x, y, z]) => [MOLDURA_CEU, MOLDURA_OLHO].includes(blocoG(x, y, z))), 'as 12 molduras estão no terreno');
  ok(M.every(([x, y, z]) => blocoG(x, y, z) === (C.nasceComOlho(SEM, x, y, z) ? MOLDURA_OLHO : MOLDURA_CEU)), 'molduras que nascem com olho são sorteadas pela semente');
  ok(C.vaoSantuario(s).every(([x, y, z]) => blocoG(x, y, z) === 0 && blocoG(x, y - 1, z) === TIJ), 'vão 3x3 vazio em cima do piso');
  ok(blocoG(s.x + 6, s.y + 3, s.z) === TIJ && blocoG(s.x, s.y + 7, s.z) === TIJ && blocoG(s.x + 4, s.y + 3, s.z + 4) === 0, 'paredes e teto de tijolo de pedra, ar dentro');
  ok(blocoG(s.x + 4, s.y + 7, s.z + 4) === 21, 'lampiões no teto');
  ok(g.alturaEm(s.x, s.z) > s.y + 7 || g.alturaEm(s.x, s.z) < 40, 'escondido debaixo da terra (chão em ' + g.alturaEm(s.x, s.z) + ', teto do santuário em ' + (s.y + 7) + ')');
  let iguais = 0, tot = 0;
  for (let dx = -7; dx <= 7; dx++) for (let dz = -7; dz <= 7; dz++) for (let y = s.y - 1; y <= s.y + 8; y++) {
    const v = C.blocoSantuario(SEM, s.x + dx, y, s.z + dz);
    if (v < 0) continue;
    tot++; if (v === blocoG(s.x + dx, y, s.z + dz)) iguais++;
  }
  ok(iguais === tot && tot > 1000, `sala refaz o santuário igual ao terreno (${iguais}/${tot})`);
  // moldura completa
  const ed = new Map();
  const pega = (x, y, z) => ed.get(x + ',' + y + ',' + z) ?? blocoG(x, y, z);
  ok(!C.molduraCompleta(s, pega), 'moldura nasce incompleta');
  for (const [x, y, z] of M) ed.set(x + ',' + y + ',' + z, MOLDURA_OLHO);
  ok(C.molduraCompleta(s, pega), 'com os 12 olhos a moldura está completa');
  // o olho aponta
  const a = C.apontar(SEM, s.x + 200, s.z - 100);
  ok(a && Math.abs(a.dx * 200 + a.dz * -100 + Math.hypot(200, 100)) < 2 && !a.embaixo, 'o olho aponta para o santuário (' + a.dx.toFixed(2) + ', ' + a.dz.toFixed(2) + ')');
  ok(C.apontar(SEM, s.x + 2, s.z + 3).embaixo, 'em cima do santuário o olho diz "embaixo"');
  ok(C.santuarioEm(SEM, s.x + 6, s.z - 6) && !C.santuarioEm(SEM, s.x + 7, s.z), 'santuarioEm: só dentro das paredes');
}
{
  // mundo-ilha: um santuário só, perto do meio (dentro da ilha)
  for (const L of [128, 320]) {
    const gl = criarGerador(SEM, ALT, L), s = C.santuarioPerto(SEM, 900, -900, L);
    const [cx, cz] = chunkDe(s.x, s.z), t = gl.terreno(cx, cz);
    const [mx, my, mz] = C.molduras(s)[0];
    ok(Math.abs(s.x) <= L * 0.45 && Math.abs(s.z) <= L * 0.45 && [206, 207].includes(t.dados[idx(mx - cx * CX, my, mz - cz * CZ)]), 'mundo-ilha ' + L + ': santuário dentro da ilha (' + s.x + ',' + s.z + ')');
  }
}

// ---------- olho-do-céu: receita e encaixe ----------
{
  const r = receita('olho-do-ceu');
  ok(r && r.bancada && r.faz[0] === 1150 && r.usa.some(([id]) => id === I.PO_LUZITA) && r.usa.some(([id]) => id === I.CRISTAL_BRASA), 'receita: pó de luzita + cristal de brasa na bancada');
  const op = opcoesEcon({ sobrevivencia: true, dificuldade: 'normal' });
  const e = estadoNovo(op);
  e.itens = { [I.PO_LUZITA]: 2, [I.CRISTAL_BRASA]: 1 };
  ok(!podeCriar(e.itens, r, false) && podeCriar(e.itens, r, true), 'precisa da bancada');
  ok(aplicar(e, op, { t: 'criar', r: 'olho-do-ceu', bancada: true }).ok && e.itens[1150] === 1 && e.itens[I.PO_LUZITA] === 1 && !e.itens[I.CRISTAL_BRASA], 'criou 1 olho-do-céu');
  ok(aplicar(e, op, { t: 'olho' }).ok && !e.itens[1150], 'encaixar gasta o olho');
  ok(!aplicar(e, op, { t: 'olho' }).ok, 'sem olho não encaixa');
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
