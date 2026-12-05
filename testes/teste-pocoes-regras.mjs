// Poções do jogo clássico: suporte de poções (tempo, cristal, receitas), efeitos, ações da mochila,
// receitas do frasco e do suporte, fungo-de-brasa no Mundo de Brasa e os blocos/itens novos.
// node testes/teste-pocoes-regras.mjs
import * as PR from '../public/js/pocoes-regras.js';
import { P, ACUCAR, FATIA_MELANCIA, PEDRA_AZUL, CRISTAL_BRASA, PO_LUZITA, FUNGO_BRASA, SUPORTE, POCAO_FAZ, TEMPO_POCAO, DOSES_CRISTAL } from '../public/js/pocoes-regras.js';
import { aplicar, estadoNovo, opcoesEcon } from '../public/js/economia.js';
import { IDS as I, RECEITAS, receitasDoMundo, receitaDaGrade, desenhoDe, pilhaDe, guardavel, oQueCai } from '../public/js/receitas.js';
import { criarBrasa, fungoNasce, fungoPossivel, MEIO_BRASA, AREIA_CINZA, NIVEL_LAVA_BRASA } from '../public/js/brasa-regras.js';
import { BLOCOS, ITENS, SUPORTE_POCOES, FUNGO_BRASA as FUNGO_B } from '../public/js/blocos.js';
import { ALT } from '../public/js/mundo.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- receitas das poções (POCAO_FAZ) ----------
ok(POCAO_FAZ[FUNGO_BRASA][P.FRASCO_AGUA] === P.TURVA, 'fungo-de-brasa: frasco com água vira poção turva');
ok(POCAO_FAZ[ACUCAR][P.TURVA] === P.RAPIDEZ && POCAO_FAZ[CRISTAL_BRASA][P.TURVA] === P.FORCA && POCAO_FAZ[FATIA_MELANCIA][P.TURVA] === P.CURA, 'turva + açúcar/cristal/melancia = rapidez/força/cura');
ok(POCAO_FAZ[PEDRA_AZUL][P.RAPIDEZ] === P.RAPIDEZ_LONGA && POCAO_FAZ[PEDRA_AZUL][P.FORCA] === P.FORCA_LONGA && !POCAO_FAZ[PEDRA_AZUL][P.CURA], 'pedra-azul deixa longa (cura não tem longa)');
ok(POCAO_FAZ[PO_LUZITA][P.RAPIDEZ] === P.RAPIDEZ_FORTE && POCAO_FAZ[PO_LUZITA][P.RAPIDEZ_LONGA] === P.RAPIDEZ_FORTE && POCAO_FAZ[PO_LUZITA][P.FORCA_LONGA] === P.FORCA_FORTE && POCAO_FAZ[PO_LUZITA][P.CURA] === P.CURA_FORTE, 'pó de luzita deixa II');
ok(!POCAO_FAZ[ACUCAR][P.FRASCO_AGUA], 'açúcar no frasco com água não faz nada (precisa da turva)');
ok(TEMPO_POCAO === 20 && DOSES_CRISTAL === 20, '20 s por vez, cristal dá 20 vezes');
ok(PR.ehFrascoCheio(P.FRASCO_AGUA) && PR.ehFrascoCheio(P.CURA_FORTE) && !PR.ehFrascoCheio(P.FRASCO) && !PR.ehFrascoCheio(0), 'frasco vazio não vai no suporte; com água e poções vão');

// ---------- suporte de poções ----------
{
  const s = PR.suporteNovo(0);
  ok(igual(s, { e: null, c: null, f: [0, 0, 0], q: 0, b: 0, p: 0, t: 0 }), 'suporte novo vazio');
  ok(PR.caberNoSuporte(s, 'f0', P.FRASCO_AGUA, 5) === 1 && PR.caberNoSuporte(s, 'f0', P.FRASCO, 1) === 0, 'lugar de frasco: cabe 1 frasco com água; frasco vazio não');
  ok(PR.caberNoSuporte(s, 'e', ACUCAR, 70) === 64 && PR.caberNoSuporte(s, 'e', I.TERRA, 1) === 0, 'ingrediente: até 64, terra não');
  ok(PR.caberNoSuporte(s, 'c', CRISTAL_BRASA, 3) === 3 && PR.caberNoSuporte(s, 'c', I.CARVAO, 1) === 0 && PR.caberNoSuporte(s, 'x', ACUCAR, 1) === 0, 'combustível: só cristal de brasa; lugar errado não');
  ok(PR.lugarPara(s, CRISTAL_BRASA) === 'c' && PR.lugarPara(s, ACUCAR) === 'e' && PR.lugarPara(s, P.FRASCO_AGUA) === 'f0' && PR.lugarPara(s, I.TERRA) === null, 'lugarPara: cristal vai para o fogo primeiro, frasco no f0');

  // sem cristal não faz
  PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'f1', P.FRASCO_AGUA, 1);
  ok(PR.porNoSuporte(s, 'f1', P.FRASCO_AGUA, 1) === 0, 'lugar de frasco ocupado não aceita outro');
  ok(PR.lugarPara(s, P.FRASCO_AGUA) === 'f2', 'lugarPara: próximo lugar livre');
  PR.porNoSuporte(s, 'e', FUNGO_BRASA, 2);
  ok(PR.avancar(s, 60000) === 0 && s.b === 0 && s.f[0] === P.FRASCO_AGUA, 'sem cristal não faz nada');
  // com cristal: gasta no começo
  PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  PR.avancar(s, 60000);
  ok(!s.c && s.q === DOSES_CRISTAL - 1 && s.b === 1 && s.p === 0, 'cristal é gasto no começo (sobram 19 vezes)');
  PR.avancar(s, 70000);
  ok(s.b === 1 && Math.abs(s.p - 10) < 1e-6 && s.f[0] === P.FRASCO_AGUA, '10 s depois: na metade');
  // tirar o ingrediente no meio zera o progresso (a vez do fogo já foi)
  const t = PR.tirarDoSuporte(s, 'e');
  ok(igual(t, [FUNGO_BRASA, 2]) && !s.e && s.b === 0 && s.p === 0 && s.q === DOSES_CRISTAL - 1, 'tirou o ingrediente no meio: zera o progresso, o fogo já foi');
  PR.porNoSuporte(s, 'e', FUNGO_BRASA, 2);
  ok(PR.avancar(s, 89000) === 0 && Math.abs(s.p - 19) < 1e-6 && s.q === DOSES_CRISTAL - 2, 'pôs de novo: começa do zero (19 s não basta)');
  ok(PR.avancar(s, 90000) === 1 && s.f[0] === P.TURVA && s.f[1] === P.TURVA && s.f[2] === 0 && s.e[1] === 1, '20 s: os 2 frascos viram turva, gasta 1 fungo');
  ok(s.b === 0 && PR.avancar(s, 200000) === 0 && s.e[1] === 1 && s.q === DOSES_CRISTAL - 2, 'fungo não serve para a turva: para e não gasta fogo');
  // tirar a turva pronta
  ok(igual(PR.tirarDoSuporte(s, 'f0'), [P.TURVA, 1]) && s.f[0] === 0 && PR.tirarDoSuporte(s, 'f0') === null, 'tira a poção pronta do f0; vazio devolve null');
  ok(PR.tirarDoSuporte(s, 'c') === null && PR.tirarDoSuporte(s, 'zz') === null, 'tirar de lugar vazio/errado: null');
  ok(igual(PR.tirarDoSuporte(s, 'e', 5), [FUNGO_BRASA, 1]) && !s.e, 'tira o fungo que sobrou');
}
{
  // conta de tempo grande de uma vez: 3 ingredientes e 61 s
  const s = PR.suporteNovo(0);
  PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'f2', P.FRASCO_AGUA, 1);
  PR.porNoSuporte(s, 'e', FUNGO_BRASA, 1); PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  ok(PR.avancar(s, 20000) === 1 && s.f[0] === P.TURVA && s.f[2] === P.TURVA && !s.e, 'fungo: 2 turvas em 20 s');
  PR.porNoSuporte(s, 'e', ACUCAR, 1);
  PR.avancar(s, 20000);
  // troca: açúcar faz rapidez; depois pedra-azul e luzita
  ok(PR.avancar(s, 40000) === 1 && s.f[0] === P.RAPIDEZ && s.f[2] === P.RAPIDEZ && !s.e, 'açúcar: rapidez');
  const s2 = PR.suporteNovo(0);
  PR.porNoSuporte(s2, 'f1', P.TURVA, 1); PR.porNoSuporte(s2, 'c', CRISTAL_BRASA, 1);
  PR.porNoSuporte(s2, 'e', CRISTAL_BRASA, 1);
  ok(PR.avancar(s2, 20000) === 1 && s2.f[1] === P.FORCA, 'cristal de brasa como ingrediente: força');
  PR.porNoSuporte(s2, 'e', PEDRA_AZUL, 3);
  PR.avancar(s2, 20000);
  ok(PR.avancar(s2, 81000) === 1 && s2.f[1] === P.FORCA_LONGA && s2.e[1] === 2 && s2.b === 0 && s2.p === 0, 'pedra-azul: força longa; sobra pedra que não serve e para');
  PR.tirarDoSuporte(s2, 'e');
  PR.porNoSuporte(s2, 'e', PO_LUZITA, 1);
  ok(PR.avancar(s2, 101000) === 1 && s2.f[1] === P.FORCA_FORTE, 'pó de luzita na longa: força II');
  const s3 = PR.suporteNovo(0);
  PR.porNoSuporte(s3, 'f0', P.TURVA, 1); PR.porNoSuporte(s3, 'c', CRISTAL_BRASA, 1); PR.porNoSuporte(s3, 'e', FATIA_MELANCIA, 1);
  PR.avancar(s3, 20000);
  ok(s3.f[0] === P.CURA, 'melancia: cura');

  // conta de tempo grande de uma vez: 3 ingredientes e 61 s. Cada vez muda todos os frascos que servem,
  // então depois da primeira o ingrediente não serve mais: faz 1 vez só, sem gastar mais fogo nem ingrediente
  const g = PR.suporteNovo(0);
  for (const k of ['f0', 'f1', 'f2']) PR.porNoSuporte(g, k, P.RAPIDEZ, 1);
  PR.porNoSuporte(g, 'e', PO_LUZITA, 3); PR.porNoSuporte(g, 'c', CRISTAL_BRASA, 1);
  ok(PR.avancar(g, 61000) === 1 && g.f.every((id) => id === P.RAPIDEZ_FORTE) && g.e[1] === 2 && g.b === 0 && g.q === DOSES_CRISTAL - 1, '3 luzitas e 61 s: 1 vez (a II não melhora mais), sobram 2');
  const h = PR.suporteNovo(0);
  PR.porNoSuporte(h, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(h, 'e', FUNGO_BRASA, 3); PR.porNoSuporte(h, 'c', CRISTAL_BRASA, 1);
  ok(PR.avancar(h, 61000) === 1 && h.f[0] === P.TURVA && h.e[1] === 2 && h.q === DOSES_CRISTAL - 1, '3 fungos e 61 s: 1 turva, sobram 2 fungos e 19 vezes de fogo');
}
{
  // a última vez do fogo não queima cristal; a seguinte queima (na conta grande também)
  const s = PR.suporteNovo(0);
  PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'e', FUNGO_BRASA, 3); PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 2);
  s.q = 1;
  ok(PR.avancar(s, 20000) === 1 && s.q === 0 && s.c[1] === 2, 'última vez do fogo: não queima cristal ainda');
  for (const k of ['f0', 'f1', 'f2']) { PR.tirarDoSuporte(s, k); PR.porNoSuporte(s, k, P.FRASCO_AGUA, 1); }
  ok(PR.avancar(s, 20000 + 61000) === 1 && s.f.every((id) => id === P.TURVA) && s.e[1] === 1 && s.c[1] === 1 && s.q === DOSES_CRISTAL - 1, '3 frascos com água e 61 s: 3 turvas de uma vez, queimou 1 cristal');
}
{
  // frascos diferentes com 1 ingrediente: todos mudam na mesma vez
  const s = PR.suporteNovo(0);
  PR.porNoSuporte(s, 'f0', P.RAPIDEZ, 1); PR.porNoSuporte(s, 'f1', P.RAPIDEZ_LONGA, 1); PR.porNoSuporte(s, 'f2', P.CURA, 1);
  PR.porNoSuporte(s, 'e', PO_LUZITA, 1); PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  PR.avancar(s, 20000);
  ok(igual(s.f, [P.RAPIDEZ_FORTE, P.RAPIDEZ_FORTE, P.CURA_FORTE]), 'luzita: os 3 frascos diferentes ficam II de uma vez');
}
{
  // 1 cristal = 20 vezes; a 21ª precisa de outro cristal
  const s = PR.suporteNovo(0);
  PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  let t = 0, vezes = 0;
  for (let i = 0; i < 21; i++) {
    PR.tirarDoSuporte(s, 'f0'); PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'e', FUNGO_BRASA, 1);
    t += 20000; vezes += PR.avancar(s, t);
  }
  ok(vezes === 20 && s.q === 0 && !s.c && s.e && s.f[0] === P.FRASCO_AGUA && s.b === 0, '1 cristal = 20 vezes; a 21ª fica esperando cristal');
  PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  ok(PR.avancar(s, t + 20000) === 1 && s.q === 19, 'pôs outro cristal: volta a fazer');
}
{
  // muito tempo de uma vez (o corte de 3 dias) e relógio que volta
  const s = PR.suporteNovo(0);
  PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'e', FUNGO_BRASA, 3); PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  ok(PR.avancar(s, 10 * 86400 * 1000) === 1 && s.t === 10 * 86400 * 1000, 'muito tempo de uma vez: termina e guarda a hora');
  ok(PR.avancar(s, 5) === 0 && s.t === 5, 'relógio voltando não quebra nada');
}
{
  // pôr frasco no meio que estraga: tirar o frasco único no meio zera
  const s = PR.suporteNovo(0);
  PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'e', FUNGO_BRASA, 1); PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 1);
  PR.avancar(s, 15000);
  PR.tirarDoSuporte(s, 'f0');
  ok(s.b === 0 && s.p === 0, 'tirou o único frasco no meio: zera');
  PR.porNoSuporte(s, 'f0', P.FRASCO_AGUA, 1);
  ok(PR.avancar(s, 34000) === 0 && Math.abs(s.p - 19) < 1e-6 && PR.avancar(s, 35000) === 1, 'pôs de novo: precisa dos 20 s inteiros');
}
{
  // estado guardado / da rede
  const n = PR.normalizarSuporte({ e: [I.TERRA, 3], c: [CRISTAL_BRASA, 99], f: [P.FRASCO, P.TURVA, 'x'], q: 50, b: 0, p: 10, t: 999 }, 100);
  ok(!n.e && !n.c && igual(n.f, [0, P.TURVA, 0]) && n.q === DOSES_CRISTAL && n.p === 0 && n.t === 100, 'normalizarSuporte: o que veio errado volta certo');
  const m = PR.normalizarSuporte({ e: [ACUCAR, 2], c: [CRISTAL_BRASA, 3], f: [P.TURVA], q: 5, b: 1, p: 99, t: 50 }, 100);
  ok(igual(m.e, [ACUCAR, 2]) && igual(m.c, [CRISTAL_BRASA, 3]) && m.p === TEMPO_POCAO && m.b === 1 && m.t === 50, 'normalizarSuporte: o certo fica');
  ok(igual(PR.normalizarSuporte(null, 7), PR.suporteNovo(7)), 'normalizarSuporte(null) = suporte novo');
  const s = PR.suporteNovo(1000);
  PR.porNoSuporte(s, 'f1', P.FRASCO_AGUA, 1); PR.porNoSuporte(s, 'e', FUNGO_BRASA, 4); PR.porNoSuporte(s, 'c', CRISTAL_BRASA, 2);
  PR.avancar(s, 6000);
  const pub = PR.suportePublico(s, 9000);
  ok(pub.idade === 3000 && pub.b === 1 && pub.p === 5, 'suportePublico: manda a idade, não a hora');
  const r = PR.suporteDaRede(pub, 50000);
  ok(r.t === 47000 && igual(r.e, [FUNGO_BRASA, 4]) && r.q === 19 && r.p === 5 && igual(r.f, [0, P.FRASCO_AGUA, 0]), 'suporteDaRede: volta com a hora do aparelho');
  const c = PR.conteudoSuporte(s);
  ok(c.length === 3 && igual(c[0], [FUNGO_BRASA, 4]) && igual(c[1], [CRISTAL_BRASA, 1]) && igual(c[2], [P.FRASCO_AGUA, 1]), 'conteudoSuporte: tudo o que cai se quebrar');
  ok(PR.conteudoSuporte(PR.suporteNovo(0)).length === 0, 'suporte vazio não deixa nada');
}

// ---------- efeitos ----------
{
  const efs = {};
  ok(PR.beber(efs, P.CURA).cura === 4 && PR.beber(efs, P.CURA_FORTE).cura === 8 && !Object.keys(efs).length, 'cura: na hora (4 e 8 de vida), sem efeito');
  ok(PR.beber(efs, P.TURVA).cura === 0 && PR.beber(efs, P.FRASCO_AGUA).cura === 0 && !Object.keys(efs).length, 'água e turva não fazem nada');
  ok(PR.beber(efs, P.RAPIDEZ).efeito === 'rapidez' && igual(efs.rapidez, [1, 180]), 'rapidez: nível 1 por 180 s');
  ok(Math.abs(PR.fatorRapidez(efs) - 1.2) < 1e-9 && PR.bonusForca(efs) === 0, 'fatorRapidez 1.2, sem força');
  PR.beber(efs, P.RAPIDEZ_LONGA);
  ok(igual(efs.rapidez, [1, 480]), 'mesmo nível e mais longo: troca');
  PR.beber(efs, P.RAPIDEZ);
  ok(igual(efs.rapidez, [1, 480]), 'mesmo nível e mais curto: fica o longo');
  PR.beber(efs, P.RAPIDEZ_FORTE);
  ok(igual(efs.rapidez, [2, 90]) && Math.abs(PR.fatorRapidez(efs) - 1.4) < 1e-9, 'mais forte vence (mesmo mais curto)');
  PR.beber(efs, P.RAPIDEZ_LONGA);
  ok(igual(efs.rapidez, [2, 90]), 'mais fraco não troca o forte');
  PR.beber(efs, P.FORCA_FORTE);
  ok(PR.bonusForca(efs) === 6, 'força II: +6 de dano');
  ok(igual(PR.tiqueEfeitos(efs, 50), []) && efs.rapidez[1] === 40, 'tique: o tempo passa');
  const acabou = PR.tiqueEfeitos(efs, 40);
  ok(acabou.length === 2 && !efs.rapidez && !efs.forca && PR.fatorRapidez(efs) === 1 && PR.bonusForca(efs) === 0, 'tique: os dois acabam');
  const n = PR.normalizarEfeitos({ rapidez: [2, 9999], forca: [3, 10], cura: [1, 5], x: 1 });
  ok(igual(n, { rapidez: [2, 480] }), 'normalizarEfeitos: limita o tempo e tira o que não vale');
  ok(igual(PR.normalizarEfeitos(null), {}) && igual(PR.normalizarEfeitos({ forca: [1, 0] }), {}), 'normalizarEfeitos: vazio/acabado');
}

// ---------- ações da mochila (economia.js) ----------
const cl = { sobrevivencia: true, dificuldade: 'normal' };
{
  const op = opcoesEcon(cl);
  ok(op.fome, 'mundo clássico: op.fome');
  const e = estadoNovo(op);
  e.itens = { [P.FRASCO_AGUA]: 2, [FUNGO_BRASA]: 3, [CRISTAL_BRASA]: 1 };
  const f = PR.suporteNovo(0);
  ok(aplicar(e, op, { t: 'pocao-por', k: 'f0', id: P.FRASCO_AGUA, n: 1, f, agora: 0 }).ok && e.itens[P.FRASCO_AGUA] === 1 && f.f[0] === P.FRASCO_AGUA, 'pôs o frasco com água no f0 (saiu da mochila)');
  ok(!aplicar(e, op, { t: 'pocao-por', k: 'f0', id: P.FRASCO_AGUA, n: 1, f, agora: 0 }).ok && e.itens[P.FRASCO_AGUA] === 1, 'f0 ocupado: não tira da mochila');
  ok(aplicar(e, op, { t: 'pocao-por', k: 'e', id: FUNGO_BRASA, n: 1, f, agora: 0 }).ok && e.itens[FUNGO_BRASA] === 2, 'pôs 1 fungo');
  ok(!aplicar(e, op, { t: 'pocao-por', k: 'c', id: FUNGO_BRASA, n: 1, f, agora: 0 }).ok, 'fungo não é combustível');
  ok(!aplicar(e, op, { t: 'pocao-por', k: 'c', id: ACUCAR, n: 1, f, agora: 0 }).ok, 'não dá para pôr o que não tem');
  ok(!aplicar(e, op, { t: 'pocao-por', k: 'zz', id: FUNGO_BRASA, n: 1, f, agora: 0 }).ok, 'lugar que não existe: recusa');
  ok(aplicar(e, op, { t: 'pocao-por', k: 'c', id: CRISTAL_BRASA, n: 5, f, agora: 0 }).ok && !e.itens[CRISTAL_BRASA], 'pôs o único cristal');
  ok(!aplicar(e, op, { t: 'pocao-tirar', k: 'f1', f, agora: 1000 }).ok, 'lugar vazio: nada para tirar');
  const r = aplicar(e, op, { t: 'pocao-tirar', k: 'f0', f, agora: 20000 });
  ok(r.ok && igual(r.veio, [P.TURVA, 1]) && e.itens[P.TURVA] === 1 && f.f[0] === 0, '20 s depois tirou a poção turva (voltou para a mochila)');
  ok(aplicar(e, op, { t: 'pocao-tirar', k: 'c', f, agora: 20000 }).ok === false && f.q === DOSES_CRISTAL - 1, 'cristal já queimou (sobram 19 vezes)');

  e.itens = { [P.RAPIDEZ]: 1, [P.CURA]: 1 };
  ok(aplicar(e, op, { t: 'beber', id: P.RAPIDEZ }).ok && !e.itens[P.RAPIDEZ] && e.itens[P.FRASCO] === 1, 'beber: some a poção e volta 1 frasco vazio');
  ok(aplicar(e, op, { t: 'beber', id: P.CURA }).ok && e.itens[P.FRASCO] === 2, 'beber cura: mais um frasco vazio');
  ok(!aplicar(e, op, { t: 'beber', id: P.CURA }).ok, 'beber o que não tem: recusa');
  ok(!aplicar(e, op, { t: 'beber', id: P.FRASCO }).ok && e.itens[P.FRASCO] === 2, 'frasco vazio não se bebe');
  ok(!aplicar(e, op, { t: 'beber', id: I.PAO || 1001 }).ok, 'comida não é poção');
  ok(aplicar(e, op, { t: 'encher' }).ok && e.itens[P.FRASCO] === 1 && e.itens[P.FRASCO_AGUA] === 1, 'encher: 1 frasco vazio vira 1 frasco com água');
  aplicar(e, op, { t: 'encher' });
  ok(!e.itens[P.FRASCO] && e.itens[P.FRASCO_AGUA] === 2 && !aplicar(e, op, { t: 'encher' }).ok, 'encher sem frasco vazio: recusa');

  // fora do clássico: recusa
  const op2 = opcoesEcon({ sobrevivencia: true, dificuldade: 'pacifico' });
  const e2 = estadoNovo(op2);
  e2.itens = { [P.FRASCO_AGUA]: 1, [P.RAPIDEZ]: 1, [P.FRASCO]: 1 };
  const f2 = PR.suporteNovo(0);
  ok(!op2.fome && !aplicar(e2, op2, { t: 'pocao-por', k: 'f0', id: P.FRASCO_AGUA, n: 1, f: f2, agora: 0 }).ok && e2.itens[P.FRASCO_AGUA] === 1, 'fora do clássico: pocao-por recusa');
  ok(!aplicar(e2, op2, { t: 'pocao-tirar', k: 'f0', f: f2, agora: 0 }).ok, 'fora do clássico: pocao-tirar recusa');
  ok(!aplicar(e2, op2, { t: 'beber', id: P.RAPIDEZ }).ok && e2.itens[P.RAPIDEZ] === 1, 'fora do clássico: beber recusa');
  ok(!aplicar(e2, op2, { t: 'encher' }).ok && e2.itens[P.FRASCO] === 1, 'fora do clássico: encher recusa');
  ok(!aplicar(e2, opcoesEcon({}), { t: 'beber', id: P.RAPIDEZ }).ok, 'criativo: beber recusa');
}

// ---------- receitas e itens (receitas.js) ----------
{
  const lista = receitasDoMundo(cl);
  const fr = RECEITAS.find((r) => r.id === 'frasco'), sp = RECEITAS.find((r) => r.id === 'suporte-pocoes');
  ok(fr && igual(fr.faz, [I.FRASCO, 3]) && sp && igual(sp.faz, [I.SUPORTE_POCOES, 1]), 'receitas frasco (dá 3) e suporte-pocoes existem');
  const V = I.VIDRO;
  ok(receitaDaGrade([V, 0, V, 0, V, 0, 0, 0, 0], 3, lista)?.id === 'frasco', 'frasco: 3 vidros em V na bancada');
  ok(receitaDaGrade([0, 0, 0, V, 0, V, 0, V, 0], 3, lista)?.id === 'frasco', 'frasco: em V mais embaixo também');
  ok(receitaDaGrade([V, V, V, 0, 0, 0, 0, 0, 0], 3, lista)?.id !== 'frasco', 'frasco: 3 vidros em linha não');
  ok(receitaDaGrade([V, 0, 0, V], 2, lista)?.id !== 'frasco', 'frasco: precisa da bancada');
  const R = I.PEDRISCO, L = I.VARA_BRASA;
  ok(receitaDaGrade([0, L, 0, R, R, R, 0, 0, 0], 3, lista)?.id === 'suporte-pocoes', 'suporte: vara de brasa em cima de 3 pedregulhos');
  ok(receitaDaGrade(desenhoDe(sp).flat(), 3, lista)?.id === 'suporte-pocoes', 'suporte: o desenho da receita funciona');
  ok(receitaDaGrade([0, R, 0, L, L, L, 0, 0, 0], 3, lista)?.id !== 'suporte-pocoes', 'suporte: de cabeça para baixo não');
  ok(!receitasDoMundo({ sobrevivencia: true, dificuldade: 'pacifico' }).some((r) => r.id === 'frasco' || r.id === 'suporte-pocoes'), 'fora do clássico: sem as receitas de poção');
  let pilhas = true;
  for (let id = 1135; id <= 1144; id++) if (pilhaDe(id) !== 1) pilhas = false;
  ok(pilhas && pilhaDe(P.FRASCO) === 64, 'poções não empilham; frasco vazio empilha 64');
  let guarda = true;
  for (let id = 1134; id <= 1144; id++) if (!guardavel(id)) guarda = false;
  ok(guarda && guardavel(1145) && guardavel(1150) && !guardavel(1151), 'guardavel aceita 1134..1144 e a vara de brasa 1145');
  const nat = oQueCai(FUNGO_BRASA, 3, 30, 46000, true, 0, true);
  ok(nat.length === 1 && nat[0][0] === FUNGO_BRASA && nat[0][1] >= 2 && nat[0][1] <= 4, 'fungo-de-brasa do mundo dá 2 a 4');
  const qts = new Set();
  for (let x = 0; x < 50; x++) qts.add(oQueCai(FUNGO_BRASA, x, 30, 46000, true, 0, true)[0][1]);
  ok(igual([...qts].sort(), [2, 3, 4]), 'fungo do mundo: sai 2, 3 e 4 conforme o lugar');
  ok(igual(oQueCai(FUNGO_BRASA, 3, 30, 46000, false, 0, true), [[FUNGO_BRASA, 1]]), 'fungo colocado dá 1');
  ok(oQueCai(SUPORTE, 1, 2, 3, false, 0, true).length === 0, 'suporte com a mão no clássico: nada');
  ok(igual(oQueCai(SUPORTE, 1, 2, 3, false, I.PICARETA_MADEIRA, true), [[SUPORTE, 1]]), 'suporte com picareta: volta o suporte');
}

// ---------- fungo-de-brasa no Mundo de Brasa ----------
{
  const sem = 12345;
  ok(typeof fungoNasce(1, 2, 3, sem) === 'boolean' && fungoNasce(1, 2, 3, sem) === fungoNasce(1, 2, 3, sem), 'fungoNasce: sorteio fixo pela posição');
  const B = criarBrasa(sem, ALT);
  const CX = 16, CZ = 16, idx = (x, y, z) => x + z * CX + y * CX * CZ;
  let fungos = 0, emCima = true, possivel = true, pedacosCom = 0;
  const cz0 = Math.floor(MEIO_BRASA / CZ);
  for (let cz = cz0 - 3; cz <= cz0 + 3; cz++) for (let cx = -3; cx <= 3; cx++) {
    const { dados } = B.terreno(cx, cz);
    let aqui = 0;
    for (let y = 1; y < ALT; y++) for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      if (dados[idx(x, y, z)] !== FUNGO_BRASA) continue;
      aqui++;
      if (dados[idx(x, y - 1, z)] !== AREIA_CINZA) emCima = false;
      if (!fungoPossivel(sem, cx * CX + x, y, cz * CZ + z, FUNGO_BRASA)) possivel = false;
    }
    fungos += aqui; if (aqui) pedacosCom++;
  }
  ok(fungos > 0 && pedacosCom > 1, `a Brasa tem fungo-de-brasa (${fungos} em ${pedacosCom} pedaços)`);
  ok(emCima, 'todo fungo-de-brasa está em cima de areia-cinza');
  ok(possivel, 'fungoPossivel confirma todo fungo que o terreno pôs (a sala confere)');
  ok(!fungoPossivel(sem, 0, NIVEL_LAVA_BRASA + 5, 100, FUNGO_BRASA) && !fungoPossivel(sem, 0, NIVEL_LAVA_BRASA + 5, MEIO_BRASA, AREIA_CINZA), 'fungoPossivel: fora da Brasa ou outro bloco não');
  ok(PR.chaoDoFungo(AREIA_CINZA) && !PR.chaoDoFungo(I.TERRA), 'fungo só fica em pé na areia-cinza');
}

// ---------- blocos e itens (blocos.js) ----------
ok(SUPORTE_POCOES === 200 && FUNGO_B === 201 && SUPORTE === 200 && FUNGO_BRASA === 201, 'ids 200 e 201 iguais em blocos.js e pocoes-regras.js');
ok(BLOCOS[200] && BLOCOS[200].nome === 'Suporte de poções', 'bloco 200: Suporte de poções');
ok(BLOCOS[201] && BLOCOS[201].nome === 'Fungo-de-brasa' && !BLOCOS[201].solido, 'bloco 201: Fungo-de-brasa (não sólido)');
{
  let todos = true;
  for (let id = 1134; id <= 1144; id++) if (!ITENS[id] || !ITENS[id].nome || !Number.isInteger(ITENS[id].tile)) todos = false;
  ok(todos, 'itens 1134..1144 têm nome e desenho');
  // como em teste-brasa-regras: item com desenho próprio na mochila não conta; com tinta (ouro) é o tile repintado
  const tiles = Object.values(ITENS).filter((i) => !i.desenho).map((i) => i.tile + (i.tinta ? ':' + i.tinta : ''));
  ok(new Set(tiles).size === tiles.length, 'nenhum item divide o desenho com outro item');
}

console.log(falhas ? `${falhas} falha(s)` : 'TUDO OK');
process.exit(falhas ? 1 : 0);
