// Monstros do Mundo de Brasa (fagulhão e cascudo), regras puras: onde nascem, o que deixam, experiência,
// e que a sala/economia só aceita o que caiu deles lá embaixo.
// node testes/teste-monstros-brasa-regras.mjs
import {
  MONSTROS_BRASA, ehMonstroBrasa, ehMonstro, MAX_BRASA, MAX_FAGULHAO, BANDO_CASCUDO, qualMonstroBrasa, lugarCascudo, lugarFagulhao,
  CAI_MONSTRO, CAI_ACASO, ITEM_VARA, MAX_MONSTROS, TIRO_ESPERA, BOLA_VEL,
} from '../public/js/monstros-regras.js';
import { AREIA_CINZA, NIVEL_LAVA_BRASA, ITEM_CRISTAL, BRASA_Z } from '../public/js/brasa-regras.js';
import { aplicar, estadoNovo, opcoesEcon, caiDoBicho } from '../public/js/economia.js';
import { IDS as I, guardavel, MAIOR_ITEM } from '../public/js/receitas.js';
import { XP_MONSTRO } from '../public/js/xp-regras.js';
import { INSTINTOS } from '../public/js/instintos.js';

let falhas = 0;
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FALHA ') + m); if (!c) falhas++; };

ok(MONSTROS_BRASA.length === 2 && MONSTROS_BRASA.every(ehMonstroBrasa) && MONSTROS_BRASA.every(ehMonstro) && !ehMonstroBrasa('barrento'), 'dois monstros da Brasa, contam como monstro');
ok(MAX_BRASA <= MAX_MONSTROS && MAX_FAGULHAO < MAX_BRASA && BANDO_CASCUDO[0] >= 2, 'limites por perto (tablet fraco) e bando de cascudos');
ok(qualMonstroBrasa(0.1) === 'fagulhao' && qualMonstroBrasa(0.9) === 'cascudo', 'sorteio da espécie');
ok(INSTINTOS.fagulhao.monstro && INSTINTOS.fagulhao.voa && INSTINTOS.fagulhao.danoBola > 0 && INSTINTOS.fagulhao.fuga === 0, 'fagulhão: monstro que voa e joga bola de fogo');
ok(INSTINTOS.cascudo.monstro && !INSTINTOS.cascudo.voa && INSTINTOS.cascudo.vida > INSTINTOS.barrento.vida && INSTINTOS.cascudo.corrida < INSTINTOS.barrento.corrida && INSTINTOS.cascudo.firme < 1,
  'cascudo: mais duro e mais lento que o barrento, leva menos empurrão');
ok(TIRO_ESPERA >= 2 && BOLA_VEL > 0, 'bola de fogo: espera entre tiros e velocidade');
// ids iguais aos de brasa-regras e receitas
ok(AREIA_CINZA === 199 && NIVEL_LAVA_BRASA === 22 && ITEM_CRISTAL === I.CRISTAL_BRASA, 'ids da Brasa iguais aos de monstros-regras');
ok(ITEM_VARA === I.VARA_BRASA && I.VARA_BRASA === 1145 && guardavel(1145) && MAIOR_ITEM >= 1145, 'vara de brasa (1145) é item que se guarda');

// onde nasce: um mundinho de mentira
const mapa = new Map();
const k = (x, y, z) => x + ',' + y + ',' + z;
const bloco = (x, y, z) => mapa.get(k(x, y, z)) || 0;
for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { mapa.set(k(x, 30, z), AREIA_CINZA); mapa.set(k(x, 29, z), 196); }
mapa.set(k(10, 30, 0), 196); // pedra comum: cascudo não nasce
ok(lugarCascudo(bloco, 0, 33, 0) === 31, 'cascudo nasce em cima da areia-cinza');
ok(lugarCascudo(bloco, 10, 33, 0) === null, 'cascudo não nasce na pedra-de-brasa');
mapa.set(k(1, 31, 1), 196);
ok(lugarCascudo(bloco, 1, 33, 1) === null, 'cascudo precisa de 2 de ar em cima da areia');
ok(lugarFagulhao(bloco, 0, 40, 0) && !lugarFagulhao(bloco, 0, 31, 0), 'fagulhão nasce em salão aberto, não dentro do chão');
ok(!lugarFagulhao(bloco, 50, NIVEL_LAVA_BRASA + 2, 0), 'fagulhão não nasce colado no mar de lava');

// o que deixam
ok(CAI_MONSTRO.fagulhao[0][0] === 1145 && caiDoBicho('fagulhao')[0][0] === I.VARA_BRASA, 'fagulhão deixa a vara de brasa');
ok(caiDoBicho('cascudo')[0][0] === I.CARNE_ESTRAGADA && CAI_ACASO.cascudo[0][0] === I.CRISTAL_BRASA && CAI_ACASO.cascudo[0][2] < 1, 'cascudo: carne estragada e às vezes cristal de brasa');
ok(XP_MONSTRO.fagulhao > XP_MONSTRO.barrento && XP_MONSTRO.cascudo >= 5, 'experiência: fagulhão dá mais');

const cl = { sobrevivencia: true, dificuldade: 'normal' };
const op = opcoesEcon(cl);
const brasa = { x: 3, y: 40, z: BRASA_Z + 6000 }, cima = { x: 3, y: 70, z: 10 };
{
  const e = estadoNovo(op);
  const r = aplicar(e, op, { t: 'ev', e: 'caca', b: 'fagulhao', f: 0, ...brasa });
  ok(r.ok && r.cai.length === 1 && r.cai[0][0] === 1145 && r.cai[0][1] === 1 && e.xp === 10, 'derrubou o fagulhão na Brasa: vara de brasa no chão e 10 de experiência');
  ok(!aplicar(e, op, { t: 'ev', e: 'caca', b: 'fagulhao', f: 0, ...cima }).ok, 'fagulhão "derrubado" lá em cima: não vale');
  ok(!aplicar(e, op, { t: 'ev', e: 'caca', b: 'cascudo', f: 0 }).ok, 'cascudo sem dizer onde caiu: não vale');
  const sem = aplicar(e, op, { t: 'ev', e: 'caca', b: 'cascudo', f: 0, ...brasa }, { acaso: () => 0.9 });
  ok(sem.ok && sem.cai.length === 1 && sem.cai[0][0] === I.CARNE_ESTRAGADA, 'cascudo sem sorte: só a carne estragada');
  const com = aplicar(e, op, { t: 'ev', e: 'caca', b: 'cascudo', f: 0, ...brasa }, { acaso: () => 0.1 });
  ok(com.ok && com.cai.length === 2 && com.cai[1][0] === I.CRISTAL_BRASA, 'cascudo com sorte: carne estragada e cristal de brasa');
  ok(e.xp === 20, 'cada cascudo deu 5 de experiência (' + e.xp + ')');
  let cristais = 0;
  for (let i = 0; i < 400; i++) { const r2 = aplicar(estadoNovo(op), op, { t: 'ev', e: 'caca', b: 'cascudo', f: 0, ...brasa }); if (r2.cai.some(([id]) => id === I.CRISTAL_BRASA)) cristais++; }
  ok(cristais > 60 && cristais < 180, 'o cristal cai mais ou menos 1 vez em 3 (' + cristais + ' de 400)');
}
{
  const pac = opcoesEcon({ sobrevivencia: true, dificuldade: 'pacifico' }), e = estadoNovo(pac);
  ok(!aplicar(e, pac, { t: 'ev', e: 'caca', b: 'cascudo', f: 0, ...brasa }).ok, 'no Pacífico (mods) não existe monstro da Brasa');
}
console.log(falhas ? `${falhas} falha(s)` : 'TUDO OK');
process.exit(falhas ? 1 : 0);
