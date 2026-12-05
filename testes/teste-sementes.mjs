// Sementes como no clássico (item 1018): só no jogo clássico (sobrevivência fora do Pacífico, op.fome).
// O capim do mundo solta sementes (1 em 8, em vez do trigo); o trigo maduro dá 1 trigo e 0 a 3 sementes; o trigo
// verde dá 1 semente. As sementes se plantam na Terra de plantar (viram o broto 76, a sala cobra 1 semente); o trigo
// não se planta mais (é para o pão, o feno e os bichos). A galinha come sementes para cruzar (e não trigo).
// Fora do clássico tudo fica como antes (capim dá trigo, o trigo se planta).
// Regras no node, tablet (toques) e PC (mouse e teclado) sem internet.
// Uso: (cd public && python3 -m http.server 8765) e
//   node testes/teste-sementes.mjs        (PARTES=regras,tablet,pc,online; online precisa da sala de teste)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { ITENS } from '../public/js/blocos.js';
import { oQueCai, guardavel, gastoDe } from '../public/js/receitas.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
const ONLINE = process.env.ONLINE || 'http://localhost:8788';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const SEM = 1018, CAPIM = 13, TRIGO = 32, BROTO = 76, VERDE = 77, ARADA = 31;

if (PARTES.includes('regras')) {
  ok(ITENS[SEM] && ITENS[SEM].nome === 'Sementes' && guardavel(SEM), 'as sementes são um item guardável');
  // capim do mundo: clássico 1 em 8 dá sementes (e nunca trigo); fora do clássico, trigo como antes
  let comSem = 0, comTrigo = 0, trigoFora = 0, semFora = 0, n = 0;
  for (let x = 0; x < 200; x++) for (let z = 0; z < 20; z++) {
    n++;
    const c = oQueCai(CAPIM, x, 64, z, true, 0, true), f = oQueCai(CAPIM, x, 64, z, true, 0, false);
    if (c.some(([id]) => id === SEM)) comSem++;
    if (c.some(([id]) => id === TRIGO)) comTrigo++;
    if (f.some(([id]) => id === TRIGO)) trigoFora++;
    if (f.some(([id]) => id === SEM)) semFora++;
  }
  ok(Math.abs(comSem / n - 0.125) < 0.01 && !comTrigo, `clássico: capim dá sementes em ${(100 * comSem / n).toFixed(1)}% (12,5%) e nunca trigo`);
  ok(trigoFora / n > 0.25 && !semFora, `fora do clássico: capim dá trigo (${(100 * trigoFora / n).toFixed(0)}%) e nunca sementes`);
  ok(!Array.from({ length: 200 }, (_, x) => oQueCai(CAPIM, x, 64, 3, false, 0, true)).some((r) => r.some(([id]) => id === SEM)), 'clássico: capim colocado e quebrado não dá sementes');
  // trigo maduro: 1 trigo e 0 a 3 sementes
  const conta = [0, 0, 0, 0]; let certo = true;
  for (let x = 0; x < 400; x++) {
    const r = oQueCai(TRIGO, x, 64, 7, false, 0, true);
    const tri = r.filter(([id]) => id === TRIGO).reduce((s, [, q]) => s + q, 0), sem = r.filter(([id]) => id === SEM).reduce((s, [, q]) => s + q, 0);
    if (tri !== 1 || sem > 3) certo = false; else conta[sem]++;
  }
  ok(certo && conta.every((c) => c > 50), `clássico: trigo maduro dá 1 trigo e 0 a 3 sementes (${conta.join('/')})`);
  const fora = Array.from({ length: 100 }, (_, x) => oQueCai(TRIGO, x, 64, 7, false, 0, false));
  ok(fora.every((r) => r.every(([id]) => id === TRIGO)) && fora.some((r) => r.length > 1), 'fora do clássico: trigo maduro rende trigo, como antes');
  ok(JSON.stringify([oQueCai(BROTO, 1, 2, 3, false, 0, true), oQueCai(VERDE, 1, 2, 3, false, 0, true)]) === JSON.stringify([[[SEM, 1]], [[SEM, 1]]]), 'clássico: trigo verde dá 1 semente');
  ok(JSON.stringify(oQueCai(BROTO, 1, 2, 3, false, 0, false)) === JSON.stringify([[TRIGO, 1]]), 'fora do clássico: trigo verde devolve o trigo');
  ok(gastoDe(BROTO, true) === SEM && gastoDe(BROTO, false) === TRIGO, 'plantar: clássico gasta semente, fora gasta trigo');
  // servidor (economia.js aplicar): plantar e dar de comer
  const opC = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true }));
  const opF = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true, dificuldade: 'pacifico' }));
  ok(opC.fome && !opF.fome, 'mundo novo é clássico; no Pacífico não');
  const e1 = normalizar({ ...estadoNovo(opC), itens: { [TRIGO]: 3 } }, opC);
  ok(!aplicar(e1, opC, { t: 'bloco', b: BROTO, de: 0, x: 1, y: 40, z: 1 }).ok && e1.itens[TRIGO] === 3, 'servidor clássico: só com trigo não planta');
  const e2 = normalizar({ ...estadoNovo(opC), itens: { [SEM]: 2, [TRIGO]: 3 } }, opC);
  ok(aplicar(e2, opC, { t: 'bloco', b: BROTO, de: 0, x: 1, y: 40, z: 1 }).ok && e2.itens[SEM] === 1 && e2.itens[TRIGO] === 3, 'servidor clássico: plantar gasta 1 semente');
  const e3 = normalizar({ ...estadoNovo(opF), itens: { [TRIGO]: 3 } }, opF);
  ok(aplicar(e3, opF, { t: 'bloco', b: BROTO, de: 0, x: 1, y: 40, z: 1 }).ok && e3.itens[TRIGO] === 2, 'servidor fora do clássico: plantar gasta 1 trigo (como antes)');
  ok(aplicar(e2, opC, { t: 'alimentar', id: SEM }).ok && !e2.itens[SEM] && e2.itens[TRIGO] === 3, 'servidor clássico: dar sementes gasta 1 semente');
  ok(!aplicar(e2, opC, { t: 'alimentar', id: SEM }).ok, 'servidor clássico: sem sementes não dá de comer');
  const e4 = normalizar({ ...estadoNovo(opF), itens: { [SEM]: 2, [TRIGO]: 1 } }, opF);
  ok(aplicar(e4, opF, { t: 'alimentar', id: SEM }).ok && e4.itens[SEM] === 2 && !e4.itens[TRIGO], 'servidor fora do clássico: dar de comer é sempre trigo');
}

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
function vigiar(p, nome) {
  p.on('pageerror', (e) => erros.push(nome + ' ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404|Bad Request/.test(m.text())) erros.push(nome + ' ' + m.text()); });
}
async function mundoSozinho(ctx, toque, nome) {
  const p = await ctx.newPage(); vigiar(p, nome);
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  if (toque) await p.tap('#bt-sozinho'); else await p.click('#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])');
  if (toque) await p.tap('#m-novo button[type=submit]'); else await p.click('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 2500);
  await J(p, () => { window.__jogo.dia = 0.3; window.__jogo.vida.protegido = 1e9; });
  return p;
}
// chão firme na frente do jogador: devolve {x,y,z} do bloco de cima
async function chao(p) {
  return J(p, () => {
    const J_ = window.__jogo, j = J_.jog, m = J_.mundo; const x = Math.floor(j.pos.x), z = Math.floor(j.pos.z);
    let y = 120; while (y > 1 && !m.bloco(x, y, z)) y--;
    for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 8; dy++) for (let dz = -1; dz <= 1; dz++) if (m.bloco(x + dx, y + dy, z + dz)) m.definir(x + dx, y + dy, z + dz, 0);
    for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) if (m.bloco(x + dx, y + dy, z) !== 3) m.definir(x + dx, y + dy, z, 3);
    j.voando = false; j.pos.x = x + 0.5; j.pos.z = z + 0.5; j.pos.y = y + 1.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2;
    for (const q of [...(J_.aldeoes ? J_.aldeoes.lista : []), ...(J_.bichos ? J_.bichos.lista : [])]) if (q && Math.hypot(q.x - x - 2, q.z - z) < 6) { q.x += 30; q.z += 30; }
    return { x, y, z };
  });
}
// mira o topo do bloco (x+2, y, z) e usa o que está na mão; devolve o bloco que ficou em cima
async function usarNoTopo(p, toque, c, mao) {
  await J(p, (mao) => { const J_ = window.__jogo; J_.barra[0] = mao; J_.slot = 0; }, mao);
  await J(p, (c) => { const J_ = window.__jogo, cam = J_.camera, j = J_.jog; j.yaw = -Math.PI / 2; j.pitch = -Math.atan2(cam.position.y - (c.y + 1), (c.x + 2.5) - cam.position.x); }, c);
  await esperar(p, 300);
  if (toque) { const vp = p.viewportSize(); await p.touchscreen.tap(vp.width / 2, vp.height / 2); } else await J(p, () => window.__jogo.usar(null));
  await esperar(p, 600);
  return J(p, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c);
}
async function quebrarSegurando(p, c, alto = 1.3) {
  return J(p, async ([c, alto]) => {
    const J_ = window.__jogo, t0 = performance.now();
    while (performance.now() - t0 < 15000) {
      const cam = J_.camera; J_.jog.pitch = -Math.atan2(cam.position.y - (c.y + alto), (c.x + 2.5) - cam.position.x);
      J_.quebrar(null); await new Promise((r) => setTimeout(r, 50));
      if (!J_.mundo.bloco(c.x + 2, c.y + 1, c.z)) return (performance.now() - t0) / 1000;
    }
    return null;
  }, [c, alto]);
}
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(150); }
  return false;
}
async function recolher(p) {
  await esperar(p, 1500);
  for (let t = 0; t < 4; t++) { const d = await J(p, () => window.__jogo.drops.lista().map((d) => [d.x, d.y, d.z])); if (!d.length) break; await J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x; j.pos.z = z; j.pos.y = y; }, d[0]); await esperar(p, 900); }
}
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
// planta b em cima de Terra de plantar (x+2, y, z) e quebra com a mão; devolve o chão usado
async function colher(p, b) {
  const c = await chao(p);
  // a plantação não cresce durante a colheita (senão o trigo verde pode amadurecer antes de quebrar)
  await J(p, () => { const P = window.__jogo.plantacoes; if (!P.__tique) { P.__tique = P.tique; P.tique = () => {}; } });
  await J(p, ([c, b]) => { const m = window.__jogo.mundo; m.definir(c.x + 2, c.y, c.z, 31); m.definir(c.x + 2, c.y + 1, c.z, b); const J_ = window.__jogo; J_.barra[0] = 0; J_.slot = 0; }, [c, b]);
  await esperar(p, 600);
  const s = await quebrarSegurando(p, c);
  await recolher(p);
  await J(p, () => { const P = window.__jogo.plantacoes; if (P.__tique) { P.tique = P.__tique; delete P.__tique; } });
  return { c, s };
}
// mira no bicho e toca/clica (usar); devolve se ele ficou apaixonado
async function darPara(p, toque, bicho) {
  for (let k = 0; k < 6; k++) {
    const r = await J(p, (id) => {
      const J_ = window.__jogo, v = J_.bichos.lista.find((q) => q.grupoId === id), j = J_.jog, c = J_.camera;
      if (!v) return true;
      // o bicho anda à toa; se saiu do alcance, volta para 2 blocos na frente (o teste é de comer, não de andar)
      if (Math.hypot(v.x - j.pos.x, v.z - j.pos.z) > 2.6) { v.x = j.pos.x; v.z = j.pos.z - 2; v.y = j.pos.y; }
      // os outros bichos saem da frente (o toque pegava a galinha que já comeu: "Já está procurando um par")
      if (J_.aldeoes) for (const q of J_.aldeoes.lista) if (Math.hypot(q.x - j.pos.x, q.z - j.pos.z) < 6) { q.x = j.pos.x - 12; q.z = j.pos.z + 12; } // morador na frente da mira (o toque conversa)
      for (const q of J_.bichos.lista) if (q !== v && Math.hypot(q.x - j.pos.x, q.z - j.pos.z) < 4) { q.x = j.pos.x + 5; q.z = j.pos.z + 3; }
      const dx = v.x - j.pos.x, dz = v.z - j.pos.z;
      j.yaw = Math.atan2(-dx, -dz); j.pitch = -Math.atan2(c.position.y - (v.y + v.e.alt * v.esc * 0.6), Math.hypot(dx, dz));
      return v.amor > 0 || v.cria > 0;
    }, bicho);
    if (r) return true;
    await esperar(p, 120);
    if (toque) { const vp = p.viewportSize(); await p.touchscreen.tap(vp.width / 2, vp.height / 2); } else await J(p, () => window.__jogo.usar(null));
    await esperar(p, 450);
  }
  return J(p, (id) => { const v = window.__jogo.bichos.lista.find((q) => q.grupoId === id); return !!v && (v.amor > 0 || v.cria > 0); }, bicho);
}

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => window.__jogo.mercado.op.sobrevivencia && window.__jogo.mercado.op.fome), `${nome}: mundo novo é o jogo clássico`);
  await J(p, () => { const me = window.__jogo.mercado; me.e.itens[32] = 3; me.e.itens[1018] = 2; me.recebeu(me.e); });
  await esperar(p, 400);
  // trigo verde: 1 semente
  const v = await colher(p, VERDE);
  ok(v.s !== null && await qtd(p, SEM) === 3 && await qtd(p, TRIGO) === 3, `${nome}: quebrou o trigo verde e ganhou 1 semente (sementes ${await qtd(p, SEM)}, trigo ${await qtd(p, TRIGO)})`);
  // trigo maduro: 1 trigo e as sementes da regra (mesmo sorteio da posição)
  const s0 = await qtd(p, SEM);
  const m = await colher(p, TRIGO);
  const esperado = oQueCai(TRIGO, m.c.x + 2, m.c.y + 1, m.c.z, false, 0, true).filter(([id]) => id === SEM).reduce((s, [, q]) => s + q, 0);
  await ate(p, ([s0, e]) => window.__jogo.mercado.qtd(1018) === s0 + e && window.__jogo.mercado.qtd(32) === 4, [s0, esperado], 3000);
  ok(m.s !== null && await qtd(p, TRIGO) === 4 && await qtd(p, SEM) === s0 + esperado, `${nome}: trigo maduro deu 1 trigo e ${esperado} semente(s) (sementes ${await qtd(p, SEM)})`);
  // plantar: na grama não; trigo na Terra de plantar não; sementes sim (gasta 1)
  const c = await chao(p);
  await J(p, (c) => window.__jogo.mundo.definir(c.x + 2, c.y, c.z, 1), c);
  const sem1 = await qtd(p, SEM);
  ok(await usarNoTopo(p, toque, c, SEM) === 0 && await qtd(p, SEM) === sem1, `${nome}: sementes na grama não plantam`);
  await J(p, (c) => window.__jogo.mundo.definir(c.x + 2, c.y, c.z, 31), c);
  await esperar(p, 1700); // o aviso anterior some
  const tri1 = await qtd(p, TRIGO);
  const comTrigo = await usarNoTopo(p, toque, c, TRIGO);
  const avisoTrigo = await J(p, () => document.querySelector('#aviso').textContent);
  ok(comTrigo === 0 && await qtd(p, TRIGO) === tri1 && /sementes/.test(avisoTrigo), `${nome}: o trigo não se planta e o aviso explica ("${avisoTrigo}")`);
  const plantou = await usarNoTopo(p, toque, c, SEM);
  ok(plantou === BROTO && await qtd(p, SEM) === sem1 - 1, `${nome}: sementes na Terra de plantar viram broto e gastam 1 (bloco ${plantou}, sementes ${await qtd(p, SEM)})`);
  // cresce sozinho até o trigo maduro
  const est = await J(p, (c) => { const J_ = window.__jogo; let t = 2e6; for (let i = 0; i < 400 && J_.mundo.bloco(c.x + 2, c.y + 1, c.z) !== 32; i++) J_.plantacoes.tique(J_.jog.pos.x, J_.jog.pos.z, t++); return J_.mundo.bloco(c.x + 2, c.y + 1, c.z); }, c);
  ok(est === TRIGO, `${nome}: o broto das sementes cresce até o trigo maduro (${est})`);
  // ícone das sementes na barra
  await J(p, () => { const J_ = window.__jogo; J_.barra[0] = 1018; J_.slot = 0; J_.jog.pitch = -0.2; });
  await esperar(p, 1200);
  await p.screenshot({ path: SAIDA + `/sementes-${nome}-plantacao.png` });

  // galinhas comem sementes (não trigo); vaca não come sementes
  const base = await J(p, () => {
    const J_ = window.__jogo, m = J_.mundo, j = J_.jog, x0 = Math.floor(j.pos.x), z0 = Math.floor(j.pos.z), y0 = Math.max(m.chao(x0, z0) + 1, 40);
    for (let x = -8; x <= 8; x++) for (let z = -10; z <= 4; z++) { m.definir(x0 + x, y0 - 1, z0 + z, 1); m.definir(x0 + x, y0 - 2, z0 + z, 3); for (let y = 0; y < 5; y++) m.definir(x0 + x, y0 + y, z0 + z, 0); }
    j.pos.x = x0 + 0.5; j.pos.z = z0 + 0.5; j.pos.y = y0; j.vel.x = j.vel.z = 0; j.voando = false; j.yaw = 0; j.pitch = -0.1;
    J_.bichos.limpar(); J_.bichos.tempoSpawn = 1e9;
    const me = J_.mercado; me.e.itens[1018] = 4; me.e.itens[32] = 4; me.recebeu(me.e);
    J_.bichos.criar('vaca', x0 + 0.5, y0, z0 - 3.5, { grupo: 962 });
    return [x0, y0, z0];
  });
  await esperar(p, 800);
  // primeiro a vaca sozinha (com sementes na mão ela nem vem atrás)
  await J(p, () => { const J_ = window.__jogo; J_.barra[0] = 1018; J_.slot = 0; });
  const vaca = await darPara(p, toque, 962);
  ok(!vaca && await qtd(p, SEM) === 4, `${nome}: a vaca não come sementes (sementes ${await qtd(p, SEM)})`);
  // depois só as galinhas
  await J(p, ([x0, y0, z0]) => { const B_ = window.__jogo.bichos; B_.limpar(); B_.criar('galinha', x0 - 0.5, y0, z0 - 2.5, { grupo: 960 }); B_.criar('galinha', x0 + 1.5, y0, z0 - 2.5, { grupo: 961 }); }, base);
  await J(p, () => { const J_ = window.__jogo; J_.barra[0] = 32; J_.slot = 0; });
  await esperar(p, 800);
  const g0 = await darPara(p, toque, 960);
  ok(!g0 && await qtd(p, TRIGO) === 4, `${nome}: a galinha não come trigo no clássico (trigo ${await qtd(p, TRIGO)})`);
  await J(p, () => { const J_ = window.__jogo; J_.barra[0] = 1018; J_.slot = 0; });
  const g1 = await darPara(p, toque, 960);
  const g2 = await darPara(p, toque, 961);
  ok(g1 && g2 && await qtd(p, SEM) === 2, `${nome}: as duas galinhas comeram sementes e ficaram apaixonadas (sementes ${await qtd(p, SEM)})`);
  await J(p, () => { window.__jogo.barra[0] = 0; });
  await p.screenshot({ path: SAIDA + `/sementes-${nome}-galinhas.png` });
  const nasceu = await ate(p, () => window.__jogo.bichos.lista.some((q) => q.especie === 'galinha' && q.filhote), null, 15000);
  ok(nasceu, `${nome}: nasceu um pintinho`);
  await ctx.close();
}

if (PARTES.includes('tablet')) await local('tablet', true, await b.newContext({ ...devices['Galaxy Tab S4'] }));
if (PARTES.includes('pc')) await local('pc', false, await b.newContext({ viewport: { width: 1280, height: 800 } }));

if (PARTES.includes('online')) {
  const sfx = Array.from({ length: 6 }, () => 'bdgkmvwxyz'[Math.floor(Math.random() * 10)]).join('');
  async function pagina(nome, toque) {
    const ctx = await b.newContext(toque ? { ...devices['Galaxy Tab S4'] } : { viewport: { width: 1100, height: 720 } });
    const p = await ctx.newPage(); vigiar(p, nome);
    await p.goto(ONLINE + '/#teste');
    return p;
  }
  async function conta(p, nome) {
    await p.click('#bt-criar-conta'); await p.fill('#c-nome', nome); await p.fill('#c-senha', 'senha123');
    if (await p.isVisible('#c-adulto-ok')) await p.check('#c-adulto-ok');
    if (await p.isVisible('#c-nasc .d-ano')) { await p.selectOption('#c-nasc .d-dia', '1'); await p.selectOption('#c-nasc .d-mes', '1'); await p.selectOption('#c-nasc .d-ano', '1990'); }
    await p.click('#c-ok');
    await p.waitForSelector('#m-jogos:not([hidden]), #m-mundos:not([hidden])', { timeout: 90000 }); if (await p.isVisible('#m-jogos')) await p.click('.jogo[data-jogo=pradaria]');
    await p.waitForSelector('#m-mundos:not([hidden])', { timeout: 90000 });
  }
  const a = await pagina('Ana', true);
  await conta(a, 'Ana' + sfx);
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Sementes');
  await a.click('#m-novo button[type=submit]');
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 2500);
  await J(a, () => { window.__jogo.dia = 0.3; window.__jogo.vida.protegido = 1e9; });
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', false);
  await conta(bt, 'Beto' + sfx);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 2000);
  // a Ana começa com 2 sementes, o Beto só com trigo (só a sala de teste faz isso)
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 1018: 2 } }));
  await J(bt, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 32: 3 } }));
  ok(await ate(a, () => window.__jogo.mercado.qtd(1018) === 2, null, 5000) && await ate(bt, () => window.__jogo.mercado.qtd(32) === 3, null, 5000), 'online: a Ana tem 2 sementes e o Beto 3 trigos');
  // Terra de plantar na frente da Ana, igual nos dois aparelhos
  const c = await chao(a);
  const terra = (c) => { const m = window.__jogo.mundo; for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) m.definir(c.x + dx, c.y + dy, c.z, 3); for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 3; dy++) m.definir(c.x + dx, c.y + dy, c.z, 0); m.definir(c.x + 2, c.y, c.z, 31); };
  await J(a, terra, c); await J(bt, terra, c);
  await J(bt, (c) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 2.5; j.pos.y = c.y + 4; j.pos.z = c.z + 4.5; j.pitch = -0.6; j.yaw = 0; }, c);
  // a plantação não cresce durante a conferência (senão o broto vira trigo verde antes de olhar)
  for (const q of [a, bt]) await J(q, () => { const P = window.__jogo.plantacoes; P.tique = () => {}; });
  await esperar(a, 800);
  const plantou = await usarNoTopo(a, true, c, SEM);
  ok(plantou === BROTO, `online: a Ana plantou as sementes (bloco ${plantou})`);
  ok(await ate(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === 76, c, 6000), 'online: o broto aparece para o Beto');
  await esperar(a, 1500);
  ok(await qtd(a, SEM) === 1, `online: a sala gastou 1 semente da Ana (${await qtd(a, SEM)})`);
  await bt.screenshot({ path: SAIDA + '/sementes-online-beto.png' });
  // aparelho modificado: o Beto diz "plantei" só com trigo no lugar ao lado; a sala não aceita
  const f = { x: c.x + 3, y: c.y + 1, z: c.z };
  await J(a, (f) => window.__jogo.mundo.definir(f.x, f.y - 1, f.z, 31), f); await J(bt, (f) => window.__jogo.mundo.definir(f.x, f.y - 1, f.z, 31), f);
  await J(bt, (f) => window.__jogo.sala.enviar({ t: 'bloco', x: f.x, y: f.y, z: f.z, b: 76, de: 0, j: 1, mao: 32 }), f);
  const viu = await ate(a, (f) => window.__jogo.mundo.bloco(f.x, f.y, f.z) === 76, f, 4000);
  await esperar(bt, 1500);
  ok(!viu && await qtd(bt, TRIGO) === 3, `online: com trigo (sem sementes) a sala não deixa plantar (trigo do Beto ${await qtd(bt, TRIGO)})`);
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
