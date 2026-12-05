// Ruínas da Brasa, regras puras: lugar e desenho só pela semente (iguais sempre), nunca na parede de rocha-mãe,
// baú com tesouro igual sempre, a sala reconhece os blocos que o terreno pôs, quebra, receitas e desenhos.
// node testes/teste-ruinas-regras.mjs
import * as R from '../public/js/brasa-regras.js';
import { BLOCOS, TIJOLO_BRASA, TIJOLO_RACHADO, GRADE_BRASA, TIJOLO_ENTALHADO, INVENTARIO } from '../public/js/blocos.js';
import { oQueCai, IDS as I, RECEITAS, guardavel } from '../public/js/receitas.js';
import { FORNO_FAZ } from '../public/js/fornalha-regras.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { EMITE } from '../public/js/luz-blocos.js';
import { criarGerador } from '../public/js/gerador.js';
import { TILES_PINTADOS } from '../public/js/texturas.js';
import { BAU, normalizarBau } from '../public/js/bau-regras.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };
const ALT = 96, CEL = R.CEL_RUINA;
const RUINA = new Set([202, 203, 204, 205]);

// ---------- ids, desenhos, quebra, receitas ----------
ok(R.TIJOLO_BRASA === TIJOLO_BRASA && R.TIJOLO_RACHADO === TIJOLO_RACHADO && R.GRADE_BRASA === GRADE_BRASA && R.TIJOLO_ENTALHADO === TIJOLO_ENTALHADO
  && I.TIJOLO_BRASA === 202 && I.TIJOLO_ENTALHADO === 205 && R.BAU_RUINA === BAU, 'ids iguais em blocos.js, receitas.js, bau-regras.js e brasa-regras.js');
ok([250, 251, 252, 161].every((t) => TILES_PINTADOS.includes(t)), 'tiles 250, 251, 252 e 161 pintados em texturas.js');
ok(BLOCOS[202].tiles[0] === 250 && BLOCOS[203].tiles[0] === 251 && BLOCOS[204].tiles[0] === 252 && BLOCOS[205].tiles[0] === 161, 'cada bloco usa o seu desenho');
ok(BLOCOS[204].solido && !BLOCOS[204].opaco, 'grade: não se atravessa, mas deixa ver');
ok(EMITE[205] > 0 && !EMITE[202], 'o tijolo entalhado ilumina (o comum não)');
ok([202, 203, 204, 205].every((b) => INVENTARIO.includes(b)), 'criativo: os 4 blocos na lista');
const pic = I.PICARETA_MADEIRA;
for (const b of [202, 203, 204, 205]) {
  const c = oQueCai(b, 1, 30, R.MEIO_BRASA, true, pic, true);
  ok(oQueCai(b, 1, 30, R.MEIO_BRASA, true, 0, true).length === 0 && c.length === 1 && c[0][0] === b && c[0][1] === 1, `${BLOCOS[b].nome}: com a mão não dá nada, com picareta cai ele mesmo`);
}
ok(tempoQuebrar(202, pic) < tempoQuebrar(202, 0), 'picareta quebra o tijolo mais rápido');
ok(FORNO_FAZ[I.PEDRA_BRASA] === 202 && FORNO_FAZ[202] === 203, 'fornalha: pedra-de-brasa vira tijolo de brasa; tijolo assado racha');
ok(RECEITAS.some((r) => r.faz[0] === 204 && r.bancada) && RECEITAS.some((r) => r.faz[0] === 205 && r.usa.every(([id]) => guardavel(id))), 'bancada: grade e entalhado a partir do tijolo de brasa');

// ---------- lugar: perto do MEIO_BRASA, igual sempre, nunca na parede ----------
const ruinasPerto = (sem) => {
  const l = [];
  const cz0 = Math.floor(R.MEIO_BRASA / CEL);
  for (let cx = -4; cx <= 4; cx++) for (let cz = cz0 - 4; cz <= cz0 + 4; cz++) { const r = R.ruinaDoQuadrado(sem, cx, cz); if (r) l.push(r); }
  return l;
};
for (const sem of [12345, 7, 424242, 99]) {
  const l = ruinasPerto(sem);
  ok(l.length >= 3 && l.length <= 50, `semente ${sem}: ${l.length} ruínas em 81 quadrados perto do meio (raras, mas acha)`);
  ok(l.every((r) => r.baus.length >= 1 && r.partes.length >= 7), `semente ${sem}: toda ruína tem salão, 2+ braços e baú`);
}
{
  const a = JSON.stringify(ruinasPerto(12345).map((r) => [r.X, r.Y, r.Z, r.bb, r.baus]));
  const b = JSON.stringify(ruinasPerto(12346).map((r) => [r.X, r.Y, r.Z, r.bb, r.baus]));
  ok(a !== b, 'semente diferente, ruínas diferentes');
}
{
  // nunca na parede: as bordas da faixa (começo, fim e lados)
  let ruins = 0, ruim = 0;
  const zs = [R.BRASA_Z, R.BRASA_Z + 160, R.FIM_BRASA - 320, R.FIM_BRASA - 160, R.FIM_BRASA];
  for (const sem of [1, 2, 3, 12345]) for (const z of zs) for (let x = -R.LARG_BRASA - 320; x <= R.LARG_BRASA + 320; x += CEL) {
    const r = R.ruinaEm(sem, x, z);
    if (!r) continue;
    ruins++;
    for (const xx of [r.bb[0], r.bb[1]]) for (const zz of [r.bb[4], r.bb[5]]) if (R.paredeBrasa(xx, zz) || !R.naBrasa(zz)) ruim++;
  }
  for (const sem of [1, 2, 3, 12345]) for (let z = R.MEIO_BRASA - 2000; z <= R.MEIO_BRASA + 2000; z += CEL) for (const x of [-R.LARG_BRASA, -R.LARG_BRASA + 160, R.LARG_BRASA - 160]) {
    const r = R.ruinaEm(sem, x, z);
    if (!r) continue;
    ruins++;
    for (const xx of [r.bb[0], r.bb[1]]) for (const zz of [r.bb[4], r.bb[5]]) if (R.paredeBrasa(xx, zz)) ruim++;
  }
  ok(ruins > 10 && ruim === 0, `perto da parede: ${ruins} ruínas, nenhuma encosta na rocha-mãe`);
  ok(!R.ruinaEm(12345, 0, 100) && !R.ruinaEm(12345, 0, 30000), 'lá em cima não tem ruína');
}

// ---------- terreno: a ruína aparece nos pedaços, igual sempre ----------
{
  const r = ruinasPerto(12345)[0];
  const g1 = criarGerador(12345, ALT, null), g2 = criarGerador(12345, ALT, null);
  const cxs = [Math.floor(r.bb[0] / 16), Math.floor(r.bb[1] / 16)], czs = [Math.floor(r.bb[4] / 16), Math.floor(r.bb[5] / 16)];
  const conta = {}; let iguais = true, confere = 0, total = 0, baus = [], ms = 0, n = 0;
  for (let cx = cxs[0]; cx <= cxs[1]; cx++) for (let cz = czs[0]; cz <= czs[1]; cz++) {
    const t0 = performance.now();
    const d1 = g1.terreno(cx, cz).dados;
    ms += performance.now() - t0; n++;
    const d2 = g2.terreno(cx, cz).dados;
    if (d1.length !== d2.length || d1.some((v, i) => v !== d2[i])) iguais = false;
    for (let i = 0; i < d1.length; i++) {
      const b = d1[i];
      if (!RUINA.has(b) && b !== BAU) continue;
      conta[b] = (conta[b] || 0) + 1;
      const x = cx * 16 + (i % 16), z = cz * 16 + (Math.floor(i / 16) % 16), y = Math.floor(i / 256);
      total++;
      if (R.ruinaPossivel(12345, x, y, z, b)) confere++;
      if (b === BAU) baus.push([x, y, z]);
    }
  }
  ok(iguais, 'dois geradores com a mesma semente fazem a ruína igual, bloco por bloco');
  ok(conta[202] > 300 && conta[203] > 30 && conta[204] > 4 && conta[205] >= 20, `tijolo (${conta[202]}), rachado (${conta[203]}), grade (${conta[204]}), entalhado (${conta[205]})`);
  ok(total > 0 && confere === total, `a sala reconhece todos os blocos da ruína que o terreno pôs (${confere}/${total})`);
  ok(baus.length === r.baus.length && baus.every((p) => r.baus.some((q) => q.join() === p.join())), `os baús (${baus.length}) estão onde a ruína diz`);
  ok(baus.every(([x, y, z]) => R.bauDaRuina(12345, x, y, z)), 'a sala reconhece os baús da ruína');
  ok(ms / n < 40, `leve: ${(ms / n).toFixed(1)} ms por pedaço com ruína`);
  // dentro do salão é ar (dá para andar) e o chão é tijolo
  const pega = (x, y, z) => { const cx = Math.floor(x / 16), cz = Math.floor(z / 16); return g1.terreno(cx, cz).dados[(x - cx * 16) + (z - cz * 16) * 16 + y * 256]; };
  ok(pega(r.X + 1, r.Y + 2, r.Z) === 0 && pega(r.X + 1, r.Y + 1, r.Z) === 0 && RUINA.has(pega(r.X + 1, r.Y, r.Z)), 'salão: ar dentro e chão de tijolo');
  ok(pega(r.X, r.Y + 1, r.Z) === BAU, 'o baú do salão fica no meio');
  // trapaças que a sala recusa
  ok(!R.ruinaPossivel(12345, r.X + 1, r.Y + 2, r.Z, 202), 'tijolo no ar de dentro do salão: recusa');
  ok(!R.bauDaRuina(12345, r.X + 1, r.Y + 1, r.Z), 'baú ao lado do baú: recusa');
  ok(!R.ruinaPossivel(12345, r.X + 1, r.Y, r.Z, 205), 'entalhado no lugar de tijolo: recusa');
  ok(!R.ruinaPossivel(12345, 5, 30, 100, 202) && !R.bauDaRuina(12345, 5, 31, 100), 'lá em cima: recusa');
  // a parede e o começo da faixa não têm ruína nos pedaços
  let naParede = 0;
  for (let cx = -2; cx < 2; cx++) { const d = g1.terreno(cx, Math.floor(R.BRASA_Z / 16)).dados; for (const b of d) if (RUINA.has(b)) naParede++; }
  ok(naParede === 0, 'nenhum tijolo de ruína na parede de rocha-mãe');
}

// ---------- tesouro ----------
{
  const r = ruinasPerto(12345)[0], [x, y, z] = r.baus[0];
  const t1 = R.tesouroBau(12345, x, y, z), t2 = R.tesouroBau(12345, x, y, z);
  ok(JSON.stringify(t1) === JSON.stringify(t2), 'o tesouro do mesmo baú é igual sempre');
  ok(JSON.stringify(normalizarBau(t1)) === JSON.stringify(t1) && t1.length === 27, 'o tesouro é um baú válido (27 espaços)');
  const PODE = new Set([I.BARRA_FERRO, I.BARRA_OURO, I.DIAMANTE, I.CRISTAL_BRASA, I.OBSIDIANA, I.PO_LUZITA, I.CARVAO]);
  let todos = [], diamante = 0, n = 0;
  for (const sem of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) for (const rr of ruinasPerto(sem)) for (const [a, b, c] of rr.baus) {
    const t = R.tesouroBau(sem, a, b, c).filter(Boolean); n++;
    todos.push(...t);
    if (t.some((p) => p[0] === I.DIAMANTE)) diamante++;
    if (!t.length) todos.push([0, 0]);
  }
  ok(todos.every(([id, q]) => PODE.has(id) && q >= 1 && q <= 8), `${n} baús: só barras de ferro e ouro, diamante, cristal, obsidiana, pó de luzita e carvão (nada inventado), nunca vazio`);
  ok(diamante > 0 && diamante < n * 0.5, `diamante às vezes (${diamante} de ${n})`);
  const dif = new Set(); for (let k = 0; k < 20; k++) dif.add(JSON.stringify(R.tesouroBau(12345, x + k, y, z)));
  ok(dif.size > 10, `baús em lugares diferentes têm tesouros diferentes (${dif.size} de 20)`);
}

// ---------- mundo pequeno: sempre tem ruína dentro da ilha (borda de 128 blocos em volta do meio) ----------
{
  let ruins = 0;
  for (let sem = 1; sem <= 300; sem++) {
    const r = R.ruinaDoQuadrado(sem * 7919, 0, Math.floor(R.MEIO_BRASA / R.CEL_RUINA));
    if (r && Math.abs(r.X) <= 128 - 14 && Math.abs(r.Z - R.MEIO_BRASA) <= 128 - 14) ruins++;
  }
  ok(ruins === 300, `toda semente tem a ruína do meio dentro do mundo pequeno (${ruins} de 300)`);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
