// Ferramentas de ouro como no clássico (só no jogo clássico): picareta, machado, pá e espada de ouro, feitas na bancada
// com barras de ouro e gravetos, no mesmo desenho das de ferro. São as mais rápidas para quebrar (velocidade 12), mas a
// picareta de ouro só tira o que a de madeira tira (minério de ferro, ouro e diamante quebram e não dão nada), gastam
// logo (32 usos), a espada bate como a de madeira e o ouro aceita muito encanto. O desenho é o das de ferro com o metal
// pintado de ouro (na mochila e no chão).
// Regras no node, tablet (toques) e PC (mouse e teclado) sem internet. (Não há enxada no jogo: sem enxada de ouro.)
// Uso: (cd public && python3 -m http.server 8765) e
//   node testes/teste-ouro.mjs        (PARTES=regras,tablet,pc)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { BLOCOS, ITENS, TINTAS, tingir } from '../public/js/blocos.js';
import { tempoQuebrar, velocidade } from '../public/js/quebra-regras.js';
import { oQueCai, receitasDoMundo, guardavel, pilhaDe, DURA, FERRAMENTAS, RECEITAS, nivelPicareta, nivelFalta, ESPADAS } from '../public/js/receitas.js';
import { encantabilidade, tipoEnc } from '../public/js/encantos-regras.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
const ONLINE = process.env.ONLINE || 'http://localhost:8788';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const PIC = 1019, MACH = 1020, PA = 1021, ESP = 1022, BARRA = 1102, GRAVETO = 1000;
const PEDRA = 3, TRONCO = 6, TERRA = 2, CARVAO_MIN = 66, FERRO_MIN = 67, OURO_MIN = 68, DIA_MIN = 69, TEIA = 245;
const OURO = [PIC, MACH, PA, ESP];

if (PARTES.includes('regras')) {
  ok(OURO.every((id) => ITENS[id] && guardavel(id) && pilhaDe(id) === 1) && ITENS[PIC].nome === 'Picareta de ouro' && ITENS[ESP].nome === 'Espada de ouro',
    'picareta, machado, pá e espada de ouro existem, guardam na mochila e não empilham');
  ok(!guardavel(1023), 'o 1023 continua sem item');
  ok(OURO.every((id) => DURA[id] === 32), 'as de ouro gastam com 32 usos');
  // receitas: mesmo desenho das de ferro, com barra de ouro; só no clássico
  const forma = (id) => JSON.stringify((RECEITAS.find((r) => r.id === id) || {}).forma);
  ok(['picareta', 'machado', 'pa', 'espada'].every((t) => forma(t + '-ouro') === forma(t + '-ferro').replaceAll('F', 'O')), 'as receitas de ouro têm o desenho das de ferro');
  const cl = normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true }), mods = normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true, dificuldade: 'pacifico' });
  const nomes = (o) => new Set(receitasDoMundo(o).map((r) => r.id));
  ok(['picareta-ouro', 'machado-ouro', 'pa-ouro', 'espada-ouro'].every((id) => nomes(cl).has(id) && !nomes(mods).has(id)), 'as receitas de ouro só aparecem no jogo clássico');
  // quebrar: o mais rápido de todos, mas a picareta tem o nível da madeira
  const t = (b, m) => tempoQuebrar(b, m, BLOCOS[b]);
  ok(t(PEDRA, PIC) < t(PEDRA, 1108) && t(PEDRA, 1108) < t(PEDRA, 1105), `pedra: ouro ${t(PEDRA, PIC)} s, diamante ${t(PEDRA, 1108)} s, ferro ${t(PEDRA, 1105)} s`);
  ok(velocidade(PEDRA, PIC) === 12 && velocidade(TRONCO, MACH) === 12 && velocidade(TERRA, PA) === 12 && velocidade(PEDRA, MACH) === 1, 'velocidade 12 com a ferramenta certa de ouro, 1 com a errada');
  ok(nivelPicareta(PIC) === 1 && FERRAMENTAS[1001][2] === 1 && FERRAMENTAS[1108][2] === 4, 'os níveis das outras não mudaram; picareta de ouro = nível da madeira');
  const cai = (b, m) => JSON.stringify(oQueCai(b, 1, 2, 3, true, m, true));
  ok(cai(PEDRA, PIC) === JSON.stringify([[20, 1]]) && cai(CARVAO_MIN, PIC) === JSON.stringify([[1100, 1]]), 'picareta de ouro tira a pedra (vira pedrisco) e o carvão');
  ok([FERRO_MIN, OURO_MIN, DIA_MIN].every((b) => cai(b, PIC) === '[]' && nivelFalta(b, PIC) > 0), 'picareta de ouro não tira ferro, ouro nem diamante (como a de madeira)');
  ok(t(FERRO_MIN, PIC) === Math.round(3 * 5 / 12 * 100) / 100, `minério de ferro com a de ouro quebra devagar e sem nada (${t(FERRO_MIN, PIC)} s)`);
  ok(ESPADAS.has(ESP) && cai(TEIA, ESP) === JSON.stringify([[1111, 1]]) && velocidade(TEIA, ESP) === 15, 'a espada de ouro corta teia');
  ok(encantabilidade(PIC) === 22 && encantabilidade(ESP) === 22 && encantabilidade(1001) === 15 && encantabilidade(1108) === 10 && tipoEnc(ESP) === 'espada' && tipoEnc(PIC) === 'ferramenta',
    'o ouro aceita mais encanto (22) que os outros');
  // pintura: o metal cinza vira ouro, o cabo marrom fica
  const g = tingir(223, 227, 232, TINTAS.ouro), s = tingir(141, 148, 156, TINTAS.ouro);
  ok(g && s && g[0] > g[2] + 100 && g[0] > s[0] && tingir(154, 112, 64, TINTAS.ouro) === null, `tinta de ouro: ferro claro ${g} e escuro ${s}; o cabo fica`);
  // servidor (economia): cria na bancada, gasta, quebra
  const op = opcoesEcon(cl);
  ok(op.fome, 'mundo novo com sobrevivência é o clássico');
  const e = normalizar({ ...estadoNovo(op), itens: { [BARRA]: 9, [GRAVETO]: 7 } }, op);
  for (const r of ['picareta-ouro', 'machado-ouro', 'pa-ouro', 'espada-ouro']) ok(aplicar(e, op, { t: 'criar', r, bancada: true }).ok, 'servidor: criou ' + r + ' na bancada');
  ok(OURO.every((id) => e.itens[id] === 1) && !e.itens[BARRA] && !e.itens[GRAVETO], 'servidor: gastou 9 barras de ouro e 7 gravetos');
  ok(!aplicar(normalizar({ ...estadoNovo(op), itens: { [BARRA]: 3, [GRAVETO]: 2 } }, op), op, { t: 'criar', r: 'picareta-ouro', bancada: false }).ok, 'servidor: sem bancada não cria');
  const opMods = opcoesEcon(mods), em = normalizar({ ...estadoNovo(opMods), itens: { [BARRA]: 3, [GRAVETO]: 2 } }, opMods);
  ok(!aplicar(em, opMods, { t: 'criar', r: 'picareta-ouro', bancada: true }).ok, 'servidor: fora do clássico não cria');
  const r1 = aplicar(e, op, { t: 'bloco', b: 0, de: PEDRA, x: 1, y: 2, z: 3, natural: true, mao: PIC });
  ok(r1.ok && JSON.stringify(r1.cai.map(([id, n]) => [id, n])) === JSON.stringify([[20, 1]]) && e.desg[PIC][0] === 1, 'servidor: pedra com a picareta de ouro dá pedrisco e gasta 1');
  const r2 = aplicar(e, op, { t: 'bloco', b: 0, de: FERRO_MIN, x: 1, y: 3, z: 3, natural: true, mao: PIC });
  ok(!(r2.cai || []).length, 'servidor: minério de ferro com a picareta de ouro não dá nada');
  for (let k = 0; k < 31; k++) aplicar(e, op, { t: 'golpe', mao: ESP });
  ok(e.itens[ESP] === 1 && e.desg[ESP][0] === 31, 'a espada de ouro aguentou 31 golpes');
  aplicar(e, op, { t: 'golpe', mao: ESP });
  ok(!e.itens[ESP], 'no 32º golpe a espada de ouro quebrou');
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
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(150); }
  return false;
}
// chão de pedra liso lá no alto (o terreno, os bichos e a água não atrapalham); devolve {x,y,z} do chão.
// Espera a câmera chegar lá (no swiftshader o quadro depois de mexer em muitos blocos demora): a mira usa a câmera.
async function palco(p) {
  const c = await palco0(p);
  await ate(p, () => { const g = window.__jogo; return Math.abs(g.camera.position.y - g.jog.pos.y - 1.6) < 0.4; }, null, 20000);
  await esperar(p, 300);
  return c;
}
const palco0 = (p) => J(p, () => {
  const J_ = window.__jogo, j = J_.jog, m = J_.mundo;
  const x = Math.floor(j.pos.x), z = Math.floor(j.pos.z), y = 90;
  for (let dx = -8; dx <= 8; dx++) for (let dz = -8; dz <= 8; dz++) { m.definir(x + dx, y, z + dz, 3); for (let dy = 1; dy <= 5; dy++) m.definir(x + dx, y + dy, z + dz, 0); }
  j.voando = false; j.pos.x = x + 0.5; j.pos.y = y + 1; j.pos.z = z + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2;
  const L = J_.bichos; if (L) { L.tempoSpawn = 1e9; for (let i = L.lista.length - 1; i >= 0; i--) if (!L.lista[i].caindo) L.remover(i); }
  return { x, y, z };
});
// segura o "quebrar" até o bloco (x+2, y+1, z) sumir; devolve os segundos ou null
async function quebrarSegurando(p, c) {
  return J(p, async (c) => {
    const J_ = window.__jogo, t0 = performance.now();
    while (performance.now() - t0 < 30000) {
      const cam = J_.camera; J_.jog.yaw = -Math.PI / 2; J_.jog.pitch = -Math.atan2(cam.position.y - (c.y + 1.5), (c.x + 2.5) - cam.position.x);
      J_.quebrar(null); await new Promise((r) => setTimeout(r, 50));
      if (!J_.mundo.bloco(c.x + 2, c.y + 1, c.z)) return (performance.now() - t0) / 1000;
    }
    return null;
  }, c);
}
async function recolher(p) {
  await esperar(p, 1500);
  for (let t = 0; t < 4; t++) { const d = await J(p, () => window.__jogo.drops.lista().map((d) => [d.x, d.y, d.z])); if (!d.length) break; await J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x; j.pos.z = z; j.pos.y = y; }, d[0]); await esperar(p, 900); }
}
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
const dar = (p, l) => J(p, (l) => { for (const [id, n] of l) window.__jogo.mercado.mexer({ t: 'pegar', id, n }, true); }, l);
// bloco b na frente e quebra segurando com `mao`; devolve os segundos
async function quebrarCom(p, b, mao) {
  const c = await palco(p);
  await J(p, ([c, b, mao]) => { const J_ = window.__jogo, i = J_.barra.indexOf(mao); if (i >= 0) J_.slot = i; else { J_.barra[0] = mao; J_.slot = 0; } J_.mundo.definir(c.x + 2, c.y + 1, c.z, b); }, [c, b, mao]);
  await esperar(p, 600);
  let s = await quebrarSegurando(p, c);
  if (s === null) { await esperar(p, 500); s = await quebrarSegurando(p, c); }
  await recolher(p);
  return s;
}
// a bancada na frente do jogador; usar abre a grade 3x3
async function abrirBancada(p) {
  const c = await palco(p);
  await J(p, (c) => { const g = window.__jogo, j = g.jog; g.mundo.definir(c.x, c.y + 1, c.z - 2, 34); j.yaw = 0; j.pitch = -0.62; }, c);
  for (let k = 0; k < 4; k++) {
    await esperar(p, 600);
    await J(p, () => window.__jogo.usar(null));
    if (await ate(p, () => !document.querySelector('#inventario').hidden && window.__jogo.inv.w === 3, null, 2500)) return true;
  }
  return false;
}
async function fechar(p, toque) {
  if (toque) await p.tap('#inventario [data-fechar]'); else await p.click('#inventario [data-fechar]');
  await p.waitForFunction(() => document.querySelector('#inventario').hidden && !window.__jogo.pausado, null, { timeout: 5000 }).catch(() => {});
  await esperar(p, 300);
}
// pelo livro de receitas, com a bancada aberta: toca a receita (vai para a grade) e toca o resultado
async function criarPeloLivro(p, toque, id) {
  if (!await abrirBancada(p)) return false;
  await J(p, () => window.__jogo.abrirInventario('criar')); await esperar(p, 300);
  await J(p, (id) => { const x = document.querySelector(`[data-receita=${id}]`); if (x) x.scrollIntoView({ block: 'center' }); }, id);
  await p.waitForSelector(`#inventario:not([hidden]) [data-receita=${id}]`, { timeout: 10000 });
  if (toque) await p.tap(`[data-receita=${id}]`); else await p.click(`[data-receita=${id}]`);
  await esperar(p, 300);
  if (toque) await p.tap('#inv-saida'); else await p.click('#inv-saida');
  await esperar(p, 400);
  await fechar(p, toque);
  return true;
}
const slot = (l, i) => `#grade .slot-inv[data-l="${l}"][data-i="${i}"]`;
const espacoDe = (p, id) => J(p, (id) => window.__jogo.inv.s.findIndex((x, i) => x && x.id === id && i < 37), id);
// quantos pixels dourados (e cinzas de metal) tem o ícone de um espaço da mochila
const corIcone = (p, sel) => J(p, async (sel) => {
  const im = document.querySelector(sel + ' img');
  if (!im) return null;
  if (!im.complete) await new Promise((r) => { im.onload = r; });
  const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  const ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let ouro = 0, cinza = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; if (d[i] > 150 && d[i + 1] > 90 && d[i] - d[i + 2] > 120) ouro++; else if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 25 && d[i] > 120) cinza++; }
  return { ouro, cinza };
}, sel);

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => window.__jogo.vida.classico() && window.__jogo.mercado.op.fome), `${nome}: mundo novo é o jogo clássico`);
  await dar(p, [[BARRA, 9], [GRAVETO, 7]]); await esperar(p, 300);
  if (!toque) {
    // PC: a picareta pela grade de verdade (clique direito larga 1 em cada espaço), no desenho da de ferro
    ok(await abrirBancada(p), `${nome}: usar a bancada abriu a grade 3x3`);
    const eb = await espacoDe(p, BARRA), eg = await espacoDe(p, GRAVETO);
    await p.click(slot('s', eb));
    for (const i of [0, 1, 2]) await p.click(slot('g', i), { button: 'right' });
    await p.click(slot('s', eb)); // devolve o resto das barras
    await p.click(slot('s', eg));
    for (const i of [4, 7]) await p.click(slot('g', i), { button: 'right' });
    await p.click(slot('s', eg));
    const rot = await J(p, () => document.querySelector('#inv-saida').getAttribute('aria-label'));
    ok(await p.isVisible('#inv-saida.pronta') && rot === 'Criar Picareta de ouro', `${nome}: 3 barras de ouro em cima e 2 gravetos no meio fazem a picareta de ouro (${rot})`);
    await p.click('#inv-saida'); await esperar(p, 300);
    await fechar(p, toque);
  } else ok(await criarPeloLivro(p, toque, 'picareta-ouro'), `${nome}: abriu a bancada e tocou a receita da picareta de ouro`);
  ok(await qtd(p, PIC) === 1 && await qtd(p, BARRA) === 6 && await qtd(p, GRAVETO) === 5, `${nome}: criou a picareta de ouro (gastou 3 barras e 2 gravetos)`);
  for (const r of ['machado-ouro', 'pa-ouro', 'espada-ouro']) await criarPeloLivro(p, toque, r);
  ok(await qtd(p, MACH) === 1 && await qtd(p, PA) === 1 && await qtd(p, ESP) === 1 && !await qtd(p, BARRA) && !await qtd(p, GRAVETO),
    `${nome}: criou machado, pá e espada de ouro pelo livro de receitas`);
  // o ícone: dourado (o metal da de ferro pintado de ouro); a de ferro continua cinza
  await dar(p, [[1105, 1]]); await esperar(p, 300);
  await J(p, () => window.__jogo.abrirInventario('mochila')); await esperar(p, 500);
  const io = await corIcone(p, slot('s', await espacoDe(p, PIC))), ie = await corIcone(p, slot('s', await espacoDe(p, ESP))), fe = await corIcone(p, slot('s', await espacoDe(p, 1105)));
  ok(io && ie && fe && io.ouro > 20 && io.cinza < 5 && ie.ouro > 10 && fe.ouro === 0 && fe.cinza > 20, `${nome}: ícones de ouro dourados (picareta ${JSON.stringify(io)}, espada ${JSON.stringify(ie)}; ferro ${JSON.stringify(fe)})`);
  await p.screenshot({ path: SAIDA + `/ouro-${nome}-mochila.png` });
  await fechar(p, toque);
  // quebrar pedra: a de ouro é muito mais rápida que a de madeira, e a pedra vai para a mochila
  await dar(p, [[1001, 1]]); await esperar(p, 300);
  const sMad = await quebrarCom(p, PEDRA, 1001);
  const p0 = await qtd(p, 20); // no clássico a pedra quebrada vira pedrisco
  const sOuro = await quebrarCom(p, PEDRA, PIC);
  ok(sOuro !== null && sMad !== null && sOuro < sMad * 0.6 && await qtd(p, 20) === p0 + 1, `${nome}: pedra com a picareta de ouro em ${sOuro && sOuro.toFixed(2)} s (madeira ${sMad && sMad.toFixed(2)} s) e o pedrisco foi para a mochila`);
  const gasto = await J(p, () => (window.__jogo.mercado.e.desg?.[1019] || [])[0] | 0);
  ok(gasto === 1, `${nome}: a picareta de ouro gastou 1 uso (${gasto} de 32)`);
  // minério de ferro: quebra, mas não dá nada (nível da madeira)
  const sFerro = await quebrarCom(p, FERRO_MIN, PIC);
  ok(sFerro !== null && !await qtd(p, FERRO_MIN), `${nome}: minério de ferro com a picareta de ouro quebrou (${sFerro && sFerro.toFixed(2)} s) e não deu nada`);
  // tronco com o machado de ouro
  const sTronco = await quebrarCom(p, TRONCO, MACH);
  ok(sTronco !== null && sTronco < 1.5 && await qtd(p, TRONCO) === 1, `${nome}: tronco com o machado de ouro em ${sTronco && sTronco.toFixed(2)} s`);
  // no chão: a picareta largada aparece dourada (a cor do tile multiplicada) e volta para a mochila
  const c = await palco(p);
  await J(p, () => { const J_ = window.__jogo, i = J_.barra.indexOf(1019); if (i >= 0) J_.slot = i; else { J_.barra[0] = 1019; J_.slot = 0; } J_.jog.pitch = -0.5; });
  await esperar(p, 300);
  await J(p, () => window.__jogo.largarDaMao(false));
  // confere enquanto ela está no chão (logo depois o jogador pega de volta)
  await ate(p, () => { const g = window.__jogo; if (!g.drops.lista().some((d) => d.id === 1019)) return false; const m = g.drops.malha, a = m.geometry.attributes.color.array; let ouro = 0; for (let i = 0; i < a.length / 3; i++) if (Math.abs(a[i * 3 + 2] - 0.3) < 1e-3 && a[i * 3] === 1) ouro++; window.__corChao = { ouro, vis: m.visible }; return m.visible && ouro > 0; }, null, 5000);
  const corChao = await J(p, () => window.__corChao || { ouro: 0, vis: false });
  ok(corChao.vis && corChao.ouro > 0, `${nome}: a picareta de ouro no chão é pintada de ouro (${corChao.ouro} vértices)`);
  await J(p, (c) => { const j = window.__jogo.jog; j.pitch = -0.3; }, c);
  await esperar(p, 600);
  await p.screenshot({ path: SAIDA + `/ouro-${nome}-chao.png` });
  await recolher(p);
  ok(await ate(p, () => window.__jogo.mercado.qtd(1019) === 1, null, 4000), `${nome}: pegou a picareta de ouro de volta`);
  await ctx.close();
}

if (PARTES.includes('tablet')) await local('tablet', true, await b.newContext({ ...devices['Galaxy Tab S4'] }));
if (PARTES.includes('pc')) await local('pc', false, await b.newContext({ viewport: { width: 1280, height: 800 } }));

if (PARTES.includes('online')) {
  async function chaoO(p) {
    return J(p, () => {
      const J_ = window.__jogo, j = J_.jog, m = J_.mundo; const x = Math.floor(j.pos.x), z = Math.floor(j.pos.z);
      let y = 120; while (y > 1 && !m.bloco(x, y, z)) y--;
      // limpa até 8 acima: pedrisco, areia e cascalho de cima caíam no buraco e tapavam a mira (ou o lugar do gelo)
      for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 8; dy++) for (let dz = -1; dz <= 1; dz++) if (m.bloco(x + dx, y + dy, z + dz)) m.definir(x + dx, y + dy, z + dz, 0);
      for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) if (m.bloco(x + dx, y + dy, z) !== 3) m.definir(x + dx, y + dy, z, 3); // chão de pedra até o alvo (o terreno podia ter buraco ou água bem ali)
      j.voando = false; j.pos.x = x + 0.5; j.pos.z = z + 0.5; j.pos.y = y + 1.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2;
      // morador da vila ou bicho parado na frente: o toque conversa com ele (ou bate) em vez de quebrar. Manda para longe.
      for (const q of [...(J_.aldeoes ? J_.aldeoes.lista : []), ...(J_.bichos ? J_.bichos.lista : [])]) if (q && Math.hypot(q.x - x - 2, q.z - z) < 6) { q.x += 30; q.z += 30; }
      return { x, y, z };
    });
  }
  async function colocarO(p, c, bloco) {
    await J(p, ([c, bloco]) => { const J_ = window.__jogo; J_.barra[0] = bloco; J_.slot = 0; }, [c, bloco]);
    for (let i = 0; i < 4; i++) {
      await J(p, (c) => { const J_ = window.__jogo, cam = J_.camera, j = J_.jog; j.yaw = -Math.PI / 2; j.pitch = -Math.atan2(cam.position.y - (c.y + 1), (c.x + 2.5) - cam.position.x); }, c);
      await esperar(p, 250);
      await J(p, () => window.__jogo.usar(null));
      await esperar(p, 500);
      if (await J(p, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c) === bloco) return true;
    }
    console.log('       colocar falhou:', JSON.stringify(await J(p, ([c, bloco]) => { const J_ = window.__jogo, m = J_.mundo, ach = []; for (let dx = -4; dx <= 6; dx++) for (let dy = -2; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) if (m.bloco(c.x + dx, c.y + dy, c.z + dz) === bloco) ach.push([dx, dy, dz]); return { ach, alvo: m.bloco(c.x + 2, c.y, c.z), cima: m.bloco(c.x + 2, c.y + 1, c.z), jog: [J_.jog.pos.x - c.x, J_.jog.pos.y - c.y, J_.jog.pos.z - c.z], inv: !document.querySelector('#inventario').hidden, mao: J_.barra[0], qtd: J_.mercado.qtd(bloco) }; }, [c, bloco])));
    await p.screenshot({ path: SAIDA + '/ouro-colocar-falhou.png' });
    return false;
  }
  async function quebrarO(p, c, alto = 1.5) {
    return J(p, async ([c, alto]) => {
      const J_ = window.__jogo, t0 = performance.now();
      while (performance.now() - t0 < 60000) { // a obsidiana leva uns 9 s (mais numa máquina lenta)
        const cam = J_.camera; J_.jog.pitch = -Math.atan2(cam.position.y - (c.y + alto), (c.x + 2.5) - cam.position.x);
        J_.quebrar(null); await new Promise((r) => setTimeout(r, 50));
        const v = J_.mundo.bloco(c.x + 2, c.y + 1, c.z);
        if (!v || v === 5) return (performance.now() - t0) / 1000; // gelo vira água
      }
      return null;
    }, [c, alto]);
  }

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
  const a = await pagina('Ana', false);
  await conta(a, 'Ana' + sfx);
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Ouro');
  await a.click('#m-novo button[type=submit]');
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 2500);
  await J(a, () => { window.__jogo.dia = 0.3; window.__jogo.vida.protegido = 1e9; });
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', true);
  await conta(bt, 'Beto' + sfx);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 2000);
  // a Ana começa com a picareta de ouro, 1 pedra e 1 minério de ferro (só a sala de teste dá)
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 1019: 1, 3: 1, 67: 1 } }));
  ok(await ate(a, () => window.__jogo.mercado.qtd(1019) === 1 && window.__jogo.mercado.qtd(67) === 1, null, 5000), 'online: a Ana tem a picareta de ouro, pedra e minério de ferro');
  const casos = [[3, 'pedra com a picareta de ouro: a sala dá pedrisco', (q) => q[20] === 1 && !q[3]], [67, 'minério de ferro com a picareta de ouro: não dá nada (ouro é do nível da madeira)', (q) => !q[67] && !q[1101]]];
  for (const [bl, txt, conf] of casos) {
    const c = await chaoO(a);
    await J(bt, (c) => { const m = window.__jogo.mundo; for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) m.definir(c.x + dx, c.y + dy, c.z, 3); for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 8; dy++) for (let dz = -1; dz <= 1; dz++) m.definir(c.x + dx, c.y + dy, c.z + dz, 0);
      const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 2.5; j.pos.y = c.y + 4; j.pos.z = c.z + 4.5; j.pitch = -0.6; j.yaw = 0; }, c);
    await esperar(a, 800);
    const pos = await colocarO(a, c, bl);
    const viu = pos && await ate(bt, ([c, bl]) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === bl, [c, bl], 6000);
    await J(a, () => { const g = window.__jogo; g.barra[0] = 1019; g.slot = 0; });
    let sq = await quebrarO(a, c);
    if (sq === null) { await esperar(a, 500); sq = await quebrarO(a, c); }
    const sumiu = await ate(bt, (c) => !window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c, 6000);
    await recolher(a); await esperar(a, 2000);
    const q = await J(a, () => ({ ...window.__jogo.mercado.e.itens }));
    ok(viu && sq !== null && sumiu && conf(q), `online: ${txt} (quebrou em ${sq && sq.toFixed(2)} s; mochila ${JSON.stringify(q)})`);
  }
  ok(await J(a, () => { const d = window.__jogo.mercado.e.desg; return !!(d && d[1019] && d[1019][0] === 2); }), 'online: a sala gastou 2 usos da picareta de ouro (dura 32)');
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
