// Receitas como no clássico (vidro só na fornalha, balde de ferro, cama de 3 lãs) e os mundos com mods com as antigas.
// node testes/teste-receitas-regras.mjs
import { IDS as I, RECEITAS, receitasDoMundo, receitaDaGrade, desenhoDe, arrumar, totalUsa, mundoClassico } from '../public/js/receitas.js';
import { fornoNovo, porNoForno, avancar } from '../public/js/fornalha-regras.js';
import { aplicar, estadoNovo, opcoesEcon } from '../public/js/economia.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };

const cl = { sobrevivencia: true, dificuldade: 'normal' }, mods = { sobrevivencia: true, dificuldade: 'pacifico' };
ok(mundoClassico(cl) && !mundoClassico(mods), 'mundo clássico x mundo com mods');
const nomes = (o) => receitasDoMundo(o).map((r) => r.id);
const R = (id) => RECEITAS.find((r) => r.id === id);
const grade = (linhas, w = 3) => { const g = Array(w * w).fill(0); linhas.forEach((l, y) => l.forEach((v, x) => { g[y * w + x] = v; })); return g; };

// ---------- toda receita com desenho bate com o que ela gasta ----------
{
  const erradas = RECEITAS.filter((r) => {
    const d = desenhoDe(r);
    if (!d) return false;
    const c = {};
    for (const v of d.flat()) if (v) c[v] = (c[v] || 0) + 1;
    return d.flat().some((v) => v === undefined) || r.usa.some(([id, n]) => c[id] !== n) || Object.keys(c).length !== r.usa.length;
  }).map((r) => r.id);
  ok(!erradas.length, 'desenho de cada receita gasta o que a receita diz' + (erradas.length ? ': ' + erradas : ''));
  const ids = RECEITAS.map((r) => r.id);
  ok(new Set(ids).size === ids.length, 'ids das receitas não repetem');
}
// nenhuma grade faz duas receitas do mesmo mundo (a primeira ganharia sem querer)
for (const [nome, o] of [['clássico', cl], ['mods', mods]]) {
  const lista = receitasDoMundo(o), choques = [];
  for (const r of lista) {
    const w = r.bancada ? 3 : 2;
    const achou = receitaDaGrade(arrumar(r, w), w, lista);
    if (achou && achou.id !== r.id) choques.push(r.id + '->' + achou.id);
  }
  ok(!choques.length, `${nome}: cada receita arrumada pelo livro faz ela mesma` + (choques.length ? ': ' + choques : ''));
}

// ---------- vidro: no clássico só da fornalha ----------
ok(!nomes(cl).includes('vidro') && nomes(mods).includes('vidro'), 'vidro na bancada: só nos mundos com mods');
ok(receitaDaGrade(grade([[I.AREIA, I.AREIA]]), 3, receitasDoMundo(cl)) === null, 'clássico: 2 areias na bancada não fazem vidro');
{
  const f = fornoNovo(0);
  porNoForno(f, 'e', I.AREIA, 1); porNoForno(f, 'c', I.CARVAO, 1);
  avancar(f, 10000);
  ok(f.s && f.s[0] === I.VIDRO && f.s[1] === 1, 'fornalha: 1 areia = 1 vidro');
  const op = opcoesEcon(cl), e = estadoNovo(op);
  e.itens[I.AREIA] = 2;
  ok(!aplicar(e, op, { t: 'criar', r: 'vidro', bancada: true }).ok && e.itens[I.AREIA] === 2, 'clássico: a sala recusa o vidro da bancada');
  const om = opcoesEcon(mods), em = estadoNovo(om);
  em.itens[I.AREIA] = 2;
  ok(aplicar(em, om, { t: 'criar', r: 'vidro', bancada: true }).ok && em.itens[I.VIDRO] === 1, 'mundo com mods: 2 areias = 1 vidro na bancada (como antes)');
}

// ---------- balde: no clássico 3 barras de ferro em V ----------
ok(!nomes(cl).includes('balde') && nomes(cl).includes('balde-ferro'), 'clássico: balde de ferro (sem o de tábuas)');
ok(nomes(mods).includes('balde'), 'mundo com mods: o balde de tábuas continua');
{
  const F = I.BARRA_FERRO, T = I.TABUAS;
  ok(receitaDaGrade(grade([[F, 0, F], [0, F, 0]]), 3, receitasDoMundo(cl))?.id === 'balde-ferro', 'clássico: barras em V em cima fazem o balde');
  ok(receitaDaGrade(grade([[0, 0, 0], [F, 0, F], [0, F, 0]]), 3, receitasDoMundo(cl))?.id === 'balde-ferro', 'clássico: o V embaixo também');
  ok(receitaDaGrade(grade([[F, F, F]]), 3, receitasDoMundo(cl)) === null, 'clássico: 3 barras em fila não fazem balde');
  ok(receitaDaGrade(grade([[T, 0, T], [0, T, 0]]), 3, receitasDoMundo(cl)) === null, 'clássico: tábuas em V não fazem balde');
  ok(R('balde-ferro').bancada && R('balde-ferro').faz[0] === I.BALDE && totalUsa(R('balde-ferro')) === 3, 'balde de ferro: bancada, 3 barras, 1 balde');
  const op = opcoesEcon(cl), e = estadoNovo(op);
  e.itens[F] = 3; e.itens[T] = 3;
  ok(!aplicar(e, op, { t: 'criar', r: 'balde', bancada: true }).ok && e.itens[T] === 3, 'clássico: a sala recusa o balde de tábuas');
  ok(aplicar(e, op, { t: 'criar', r: 'balde-ferro', bancada: true }).ok && e.itens[I.BALDE] === 1 && !e.itens[F], 'clássico: 3 barras = 1 balde');
}

// ---------- cama: no clássico 3 lãs (vermelhas, a cor da nossa cama) em cima de 3 tábuas ----------
ok(!nomes(cl).includes('cama') && nomes(cl).includes('cama-la') && nomes(mods).includes('cama'), 'cama: clássico com 3 lãs, mods com a antiga');
{
  const A = I.LA_VERMELHA, T = I.TABUAS, B = I.LA_BRANCA;
  ok(receitaDaGrade(grade([[A, A, A], [T, T, T]]), 3, receitasDoMundo(cl))?.id === 'cama-la', 'clássico: 3 lãs vermelhas em cima de 3 tábuas = cama');
  ok(receitaDaGrade(grade([[0, 0, 0], [A, A, A], [T, T, T]]), 3, receitasDoMundo(cl))?.id === 'cama-la', 'clássico: mais embaixo na grade também');
  ok(receitaDaGrade(grade([[T, T, T], [A, A, A]]), 3, receitasDoMundo(cl)) === null, 'clássico: tábuas em cima da lã não é cama');
  ok(receitaDaGrade(grade([[A, B, A], [T, T, T]]), 3, receitasDoMundo(cl)) === null, 'clássico: lãs de cores diferentes não fazem cama');
  ok(receitaDaGrade(grade([[T, T, B], [A, 0, 0]]), 3, receitasDoMundo(cl)) === null, 'clássico: a receita antiga (2 tábuas + branca + vermelha) não vale');
  const op = opcoesEcon(cl), e = estadoNovo(op);
  e.itens[A] = 3; e.itens[T] = 3;
  ok(aplicar(e, op, { t: 'criar', r: 'cama-la', bancada: true }).ok && e.itens[176] === 1 && !e.itens[A] && !e.itens[T], 'clássico: a sala faz a cama com 3 lãs e 3 tábuas');
}

// ---------- o que ficou como estava (falta o item do clássico) ----------
ok(nomes(cl).includes('tijolo') && nomes(cl).includes('terra-arada') && nomes(cl).includes('bolo'), 'tijolo, terra arada e bolo continuam (ainda não há argila, enxada, leite nem ovo)');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
