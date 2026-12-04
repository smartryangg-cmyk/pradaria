// Mariposa-Rainha, regras puras: o voo (o mesmo para todos, sem pulos), o pó, os cristais que curam,
// a vida (cura, golpe, limite do golpe, vencida), o que a sala confere, o portal de volta e a experiência.
// node testes/teste-mariposa-regras.mjs
import { readFileSync } from 'node:fs';
import * as M from '../public/js/mariposa-regras.js';
import * as C from '../public/js/ceu-regras.js';
import { aplicar, estadoNovo, opcoesEcon } from '../public/js/economia.js';
import { nivelDe } from '../public/js/xp-regras.js';
import { PROTEGE } from '../public/js/armadura-regras.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };
const SEM = 12345;
const terreno = (x, y, z) => C.blocoCeu(SEM, x, y, z);

// ---------- o voo ----------
{
  ok(JSON.stringify(M.voo(SEM, 123.4)) === JSON.stringify(M.voo(SEM, 123.4)), 'o voo é o mesmo para o mesmo relógio (todos veem igual)');
  let maior = 0, fases = new Set(), baixoOk = true, rodaOk = true, dentro = true;
  let ant = M.voo(SEM, 0).p;
  for (let t = 0.05; t < M.CICLO * 6; t += 0.05) {
    const v = M.voo(SEM, t);
    fases.add(v.fase);
    maior = Math.max(maior, Math.hypot(v.p[0] - ant[0], v.p[1] - ant[1], v.p[2] - ant[2]));
    ant = v.p;
    if (v.fase === 'baixa' && (v.p[1] < C.TOPO_ILHA + 1.8 || v.p[1] > C.TOPO_ILHA + 3.5)) baixoOk = false;
    if (v.fase === 'roda' && v.p[1] < C.TOPO_ILHA + 20) rodaOk = false;
    if (Math.hypot(v.p[0], v.p[2] - C.MEIO_CEU) > C.R_ILHA) dentro = false;
  }
  ok(maior < 1.5, 'voo sem pulos (maior passo em 50 ms: ' + maior.toFixed(2) + ' blocos)');
  ok(['roda', 'desce', 'baixa', 'sobe'].every((f) => fases.has(f)), 'as 4 fases: roda, desce, baixa e sobe');
  ok(baixoOk, 'baixa: logo acima do chão da ilha (dá para bater em pé)');
  ok(rodaOk, 'em roda: bem alto (não dá para bater do chão)');
  ok(dentro, 'sempre em cima da ilha do meio');
  const al = [10, 0, C.MEIO_CEU + 5];
  const vb = M.voo(SEM, M.CICLO * 3 + 12.5, al);
  ok(vb.fase === 'baixa' && Math.hypot(vb.p[0] - 10, vb.p[2] - al[2]) < 2, 'sem internet: mergulha onde o jogo mandar (em cima do jogador)');
  const a1 = M.alvoDoMergulho(SEM, 4), a2 = M.alvoDoMergulho(SEM, 5);
  ok(JSON.stringify(a1) !== JSON.stringify(a2) && Math.hypot(a1[0], a1[2] - C.MEIO_CEU) <= 30, 'online: cada volta mergulha num lugar sorteado da ilha');
  // o pó
  const pm = [0, C.TOPO_ILHA + 2.6, C.MEIO_CEU];
  ok(M.noPo(pm, [1, C.TOPO_ILHA + 1, C.MEIO_CEU + 1]) && !M.noPo(pm, [5, C.TOPO_ILHA + 1, C.MEIO_CEU]) && !M.noPo(pm, [0, C.TOPO_ILHA + 9, C.MEIO_CEU]), 'pó: machuca embaixo dela, não longe nem em cima');
  ok(M.R_PO + 1 < 6, 'dá para bater de fora do pó (alcance da mão 6)');
}

// ---------- cristais e vida ----------
{
  const cr = C.cristais(SEM);
  ok(M.cristaisVivos(SEM, terreno).length === 8, 'os 8 cristais do terreno contam');
  const ed = new Map([[cr[0].join(','), 0], [cr[3].join(','), 0]]);
  const pega = (x, y, z) => { const k = x + ',' + y + ',' + z; return ed.has(k) ? ed.get(k) : terreno(x, y, z); };
  ok(M.cristaisVivos(SEM, pega).length === 6, 'quebrou 2: sobram 6');
  const p = [cr[5][0], cr[5][1] + 3, cr[5][2]];
  ok(JSON.stringify(M.cristalMaisPerto(M.cristaisVivos(SEM, pega), p)) === JSON.stringify(cr[5]), 'o raio sai do cristal mais perto dela');

  const e = M.estadoNovo();
  ok(e.v === M.VIDA_MAX && !e.vencida, 'nasce com a vida cheia');
  M.golpear(e, 8, 1000, 8);
  ok(e.v === M.VIDA_MAX - 8, 'golpe tira vida');
  e.v = M.VIDA_MAX - 20; e.em = 1000;
  ok(Math.abs(M.vidaAgora(e, 11000, 8) - (M.VIDA_MAX - 10)) < 1e-6, 'com cristal ela cura (10 s = 10 de vida)');
  ok(M.vidaAgora(e, 11000, 0) === M.VIDA_MAX - 20, 'sem cristal não cura');
  ok(M.vidaAgora(e, 1e9, 8) === M.VIDA_MAX, 'a cura para na vida cheia');
  M.fixar(e, 6000, 8); // um cristal vai quebrar: guarda os 5 s que curou
  ok(Math.abs(e.v - (M.VIDA_MAX - 15)) < 1e-6 && M.vidaAgora(e, 60000, 0) === e.v, 'fixar guarda a cura até ali (depois, sem cristal, para)');
  M.golpear(e, 1000, 7000, 0);
  ok(e.v === M.VIDA_MAX - 15 - M.MAX_GOLPE && !e.vencida, 'golpe forte demais conta só até MAX_GOLPE (' + M.MAX_GOLPE + ')');
  ok(!M.golpear(e, -5, 7000, 0) && !M.golpear(e, NaN, 7000, 0), 'golpe negativo ou NaN não faz nada');
  let caiu = false, n = 0;
  while (!caiu && n < 200) { caiu = M.golpear(e, 3.5, 8000 + n, 0); n++; }
  ok(caiu && e.vencida && e.v === 0, 'cai quando a vida acaba (' + n + ' golpes de espada de diamante)');
  ok(!M.golpear(e, 5, 9000, 0) && M.vidaAgora(e, 99999, 8) === 0, 'vencida: não volta, nem com cristal');
  const g = M.normalizarEstado(JSON.parse(JSON.stringify(e)));
  ok(g.vencida && g.v === 0, 'vencida fica guardada (normalizarEstado)');
  ok(M.normalizarEstado(null).v === M.VIDA_MAX && M.normalizarEstado({ v: -40 }).v === 1 && M.normalizarEstado({ v: 1e9 }).v === M.VIDA_MAX && M.normalizarEstado({ vencida: 'sim' }).vencida === false, 'estado estranho vira estado certo');
}

// ---------- o que a sala confere ----------
{
  // relógio em que ela está baixa
  let t = 0; while (M.voo(SEM, t).fase !== 'baixa') t += 0.25;
  const q = M.voo(SEM, t).p;
  ok(M.golpeValido(SEM, [q[0] + 2, q[1] - 2, q[2]], t), 'golpe de perto dela vale');
  ok(!M.golpeValido(SEM, [q[0] + 30, q[1] - 2, q[2]], t), 'golpe de longe não vale');
  ok(!M.golpeValido(SEM, [q[0], q[1], 0], t), 'golpe de fora do Céu não vale');
  let tr = 0; while (M.voo(SEM, tr).fase !== 'roda') tr += 0.25;
  ok(!M.golpeValido(SEM, [0, C.TOPO_ILHA + 1, C.MEIO_CEU], tr + 2), 'em roda lá no alto: do chão não dá');
  ok(M.pertoDaLuta([0, 60, C.MEIO_CEU + 20]) && !M.pertoDaLuta([0, 60, 0]) && !M.pertoDaLuta([900, 60, C.MEIO_CEU]), 'experiência para quem está no Céu, perto da ilha');
  const sala = readFileSync(new URL('../sala-worker/src/index.js', import.meta.url), 'utf8');
  const lista = sala.match(/m\.t === 'ev' \|\| m\.t === 'vender'[^\n]*/)[0];
  ok(!lista.includes("'chefe'"), "o aparelho não consegue pedir a experiência do chefe ('chefe' só a sala manda)");
  const nomes = sala.match(/import \{([^}]*)\} from '..\/..\/public\/js\/mariposa-regras.js'/)[1].split(',').map((n) => n.trim().split(' as ')[0]).filter(Boolean);
  ok(nomes.length > 3 && nomes.every((n) => n in M), 'tudo que a sala importa de mariposa-regras.js existe (' + nomes.join(', ') + ')');
  ok(/'mariposa-golpe'/.test(sala) && /this\.balde\(ws, eu, 'mg', 3, 1000\)/.test(sala) && /golpeValido\(/.test(sala), 'a sala confere o golpe (ritmo e lugar)');
}

// ---------- vitória: portal de volta, ovo e experiência ----------
{
  ok(C.VOLTA_ACESA === false, 'a bacia do portal de volta nasce apagada');
  const pv = M.portalDaVitoria();
  ok(pv.length === 9 && pv.every(([x, y, z, b]) => b === C.PORTAL_CEU && terreno(x, y, z) === 0 && terreno(x, y - 1, z) === 70), 'vencida: as 9 casas vazias da bacia viram portal');
  ok(terreno(Math.floor(M.OVO[0]), M.OVO[1] - 1, Math.floor(M.OVO[2])) === 70 && terreno(Math.floor(M.OVO[0]), M.OVO[1], Math.floor(M.OVO[2])) === 0, 'o ovo fica em cima da borda de rocha-mãe');
  const op = opcoesEcon({ sobrevivencia: true, dificuldade: 'normal' });
  const e = estadoNovo(op);
  const r = aplicar(e, op, { t: 'chefe' });
  ok(r.ok && e.xp === M.XP_CHEFE && nivelDe(e.xp).nivel >= 15, 'experiência do chefe: ' + M.XP_CHEFE + ' (nível ' + nivelDe(e.xp).nivel + ')');
  const op2 = opcoesEcon({ sobrevivencia: true, dificuldade: 'pacifico' });
  ok(!aplicar(estadoNovo(op2), op2, { t: 'chefe' }).ok, 'fora do jogo clássico não dá');
  ok(PROTEGE.has('mariposa'), 'a armadura protege do pó');
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
