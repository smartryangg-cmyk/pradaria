// Vidro colorido nas 16 cores do clássico (blocos 35..46 e 248..251), meio transparente (malha translúcida de mundo.js).
// 8 vidros em volta de 1 lã da cor, na bancada = 8 vidros coloridos (a lã tinge, como a tinta no clássico).
// Como o vidro: no jogo clássico estilhaça sempre (nem a picareta tira inteiro, como no original); nos mundos com mods
// a picareta tira inteiro e com a mão estilhaça.
// Regras no node, tablet (toques) e PC (mouse) sem internet, e online (2 jogadores, a sala confere).
// Uso: (cd public && python3 -m http.server 8765), `npm run dev:sala` e `npm run dev` (8788), e
//   node testes/teste-vidro-colorido.mjs        (PARTES=regras,tablet,pc,online)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { BLOCOS, INVENTARIO, VIDRO_COLORIDO, LAS } from '../public/js/blocos.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { oQueCai, receitasDoMundo, VIDROS_CORES, LAS_CORES } from '../public/js/receitas.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const VIDRO = 9, VERMELHO = 36, AZUL = 37, LA_VERMELHA = 15, PICARETA = 1001, BANCADA = 34;

if (PARTES.includes('regras')) {
  ok(VIDRO_COLORIDO.length === 16 && new Set(VIDRO_COLORIDO).size === 16 && JSON.stringify(VIDRO_COLORIDO) === JSON.stringify(VIDROS_CORES) && JSON.stringify(LAS) === JSON.stringify(LAS_CORES), '16 vidros coloridos, cada um com a sua lã (blocos.js e receitas.js iguais)');
  ok(VIDRO_COLORIDO.every((b) => BLOCOS[b] && /^Vidro /.test(BLOCOS[b].nome) && BLOCOS[b].solido && !BLOCOS[b].opaco && BLOCOS[b].translucido), 'são blocos inteiros, sólidos, meio transparentes e se chamam "Vidro ..."');
  ok(new Set(VIDRO_COLORIDO.map((b) => BLOCOS[b].tiles[0])).size === 16, 'cada cor tem a sua textura');
  ok(VIDRO_COLORIDO.every((b) => INVENTARIO.includes(b)), 'os 16 estão no inventário do criativo');
  const ids = new Set(receitasDoMundo(normalizarOpcoes(PADRAO_NOVO)).map((r) => r.id));
  ok(ids.has('vidro-vermelho') && ids.has('vidro-preto') && VIDRO_COLORIDO.every((b) => receitasDoMundo(normalizarOpcoes(PADRAO_NOVO)).some((r) => r.faz[0] === b && r.faz[1] === 8)), 'as 16 receitas estão no jogo base');
  ok(VIDRO_COLORIDO.every((b) => oQueCai(b, 1, 2, 3, false, 0, true).length === 0 && oQueCai(b, 1, 2, 3, false, PICARETA, true).length === 0), 'clássico: estilhaça sempre (nem com picareta dá nada)');
  ok(VIDRO_COLORIDO.every((b) => oQueCai(b, 1, 2, 3, false, 0, false).length === 0 && JSON.stringify(oQueCai(b, 1, 2, 3, false, PICARETA, false)) === JSON.stringify([[b, 1]])), 'mundo com mods: com a mão estilhaça (nada); com picareta volta o mesmo vidro');
  ok(VIDRO_COLORIDO.every((b) => Math.abs(tempoQuebrar(b, 0, BLOCOS[b]) - tempoQuebrar(VIDRO, 0, BLOCOS[VIDRO])) < 1e-9), `quebra no tempo do vidro (${tempoQuebrar(VIDRO, 0, BLOCOS[VIDRO]).toFixed(2)} s)`);
  const op = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true }));
  const e = normalizar({ ...estadoNovo(op), itens: { [VIDRO]: 8, [LA_VERMELHA]: 1 } }, op);
  ok(!aplicar(e, op, { t: 'criar', r: 'vidro-vermelho' }).ok && e.itens[VIDRO] === 8, 'servidor: longe da bancada não faz vidro colorido');
  ok(aplicar(e, op, { t: 'criar', r: 'vidro-vermelho', bancada: true }).ok && e.itens[VERMELHO] === 8 && !e.itens[VIDRO] && !e.itens[LA_VERMELHA], 'servidor: na bancada, 8 vidros + 1 lã vermelha = 8 vidros vermelhos');
  ok(!aplicar(e, op, { t: 'criar', r: 'vidro-azul', bancada: true }).ok, 'servidor: sem vidro e sem lã azul não sai vidro azul');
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
    for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 3; dy++) for (let dz = -1; dz <= 1; dz++) if (m.bloco(x + dx, y + dy, z + dz)) m.definir(x + dx, y + dy, z + dz, 0);
    for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) if (m.bloco(x + dx, y + dy, z) !== 3) m.definir(x + dx, y + dy, z, 3); // chão de pedra até o alvo (o terreno podia ter buraco ou água bem ali)
    j.voando = false; j.pos.x = x + 0.5; j.pos.z = z + 0.5; j.pos.y = y + 1.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2;
    return { x, y, z };
  });
}
// mira o topo do bloco (x+2, y, z) e coloca o que está na mão (usar), como o jogador faz
async function colocar(p, c, bloco) {
  await J(p, ([c, bloco]) => { const J_ = window.__jogo; J_.barra[0] = bloco; J_.slot = 0; }, [c, bloco]);
  for (let i = 0; i < 4; i++) {
    await J(p, (c) => { const J_ = window.__jogo, cam = J_.camera, j = J_.jog; j.yaw = -Math.PI / 2; j.pitch = -Math.atan2(cam.position.y - (c.y + 1), (c.x + 2.5) - cam.position.x); }, c);
    await esperar(p, 250);
    await J(p, () => window.__jogo.usar(null));
    await esperar(p, 500);
    if (await J(p, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c) === bloco) return true;
  }
  console.log('       colocar falhou:', JSON.stringify(await J(p, ([c, bloco]) => { const J_ = window.__jogo, m = J_.mundo, ach = []; for (let dx = -4; dx <= 6; dx++) for (let dy = -2; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) if (m.bloco(c.x + dx, c.y + dy, c.z + dz) === bloco) ach.push([dx, dy, dz]); return { ach, alvo: m.bloco(c.x + 2, c.y, c.z), cima: m.bloco(c.x + 2, c.y + 1, c.z), jog: [J_.jog.pos.x - c.x, J_.jog.pos.y - c.y, J_.jog.pos.z - c.z], inv: !document.querySelector('#inventario').hidden, mao: J_.barra[0], qtd: J_.mercado.qtd(bloco) }; }, [c, bloco])));
  await p.screenshot({ path: SAIDA + '/vidro-colorido-colocar-falhou.png' });
  return false;
}
// segura o "quebrar" até o bloco sumir (no clássico quebrar é segurar); devolve os segundos ou null
async function quebrarSegurando(p, c, alto = 1.5) {
  return J(p, async ([c, alto]) => {
    const J_ = window.__jogo, t0 = performance.now();
    while (performance.now() - t0 < 30000) {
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
async function receita(p, toque, id) {
  await J(p, () => window.__jogo.abrirInventario('criar'));
  await J(p, (id) => { const x = document.querySelector(`[data-receita=${id}]`); if (x) x.scrollIntoView({ block: 'center' }); }, id);
  await p.waitForSelector(`#inventario:not([hidden]) [data-receita=${id}]`, { timeout: 10000 });
  if (toque) await p.tap(`[data-receita=${id}]`); else await p.click(`[data-receita=${id}]`);
  await esperar(p, 300);
  if (toque) await p.tap('#inv-saida'); else await p.click('#inv-saida');
  await esperar(p, 400);
  await p.keyboard.press('Escape').catch(() => {}); await J(p, () => { const x = document.querySelector('#inventario [data-fechar]'); if (x) x.click(); }); await esperar(p, 400);
}
// bloco b na frente (x+2, y+1, z) e quebra segurando com a ferramenta `mao`; devolve os segundos (tenta mirar 2 vezes)
async function quebrarCom(p, b, mao) {
  const c = await chao(p);
  await J(p, ([c, b, mao]) => { const J_ = window.__jogo; J_.mundo.definir(c.x + 2, c.y + 1, c.z, b); J_.barra[0] = mao; J_.slot = 0; }, [c, b, mao]); await esperar(p, 600);
  let s = await quebrarSegurando(p, c);
  if (s === null) { await esperar(p, 500); s = await quebrarSegurando(p, c); }
  await recolher(p);
  return s;
}
// o pedaço do bloco (x, y, z) tem faces no grupo translúcido (materialIndex 2)?
const translucido = (p, c) => J(p, (c) => {
  const m = window.__jogo.mundo, ch = m.chunks.get(`${Math.floor(c[0] / 16)},${Math.floor(c[2] / 16)}`) || [...m.chunks.values()].find((q) => q.cx === Math.floor(c[0] / 16) && q.cz === Math.floor(c[2] / 16));
  const g = ch && ch.malha && ch.malha.geometry;
  return !!(g && g.groups.some((q) => q.materialIndex === 2 && q.count > 0));
}, c);

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => !window.__jogo.opcoesMundo.criativo && window.__jogo.mercado.op.sobrevivencia), `${nome}: mundo novo é sobrevivência (coletar e criar)`);
  // bancada do lado e 16 vidros + 1 lã vermelha + 1 lã azul
  const c = await chao(p);
  await J(p, (c) => { const J_ = window.__jogo, me = J_.mercado; J_.mundo.definir(c.x - 1, c.y + 1, c.z + 1, 34); me.e.itens[9] = 16; me.e.itens[15] = 1; me.e.itens[16] = 1; me.e.itens[1001] = 1; me.recebeu(me.e); }, c);
  await esperar(p, 600);
  await receita(p, toque, 'vidro-vermelho');
  ok(await qtd(p, VERMELHO) === 8 && await qtd(p, VIDRO) === 8 && !await qtd(p, LA_VERMELHA), `${nome}: na bancada, 8 vidros + 1 lã vermelha viraram 8 vidros vermelhos`);
  await receita(p, toque, 'vidro-azul');
  ok(await qtd(p, AZUL) === 8 && !await qtd(p, VIDRO), `${nome}: e 8 vidros + 1 lã azul viraram 8 vidros azuis`);
  // coloca com a mão: o pedaço ganha faces meio transparentes
  ok(await colocar(p, c, VERMELHO), `${nome}: colocou o vidro vermelho`);
  await esperar(p, 800);
  ok(await translucido(p, [c.x + 2, c.y + 1, c.z]), `${nome}: o vidro vermelho foi desenhado na malha meio transparente`);
  await J(p, () => { const J_ = window.__jogo; J_.barra[0] = 1001; J_.slot = 0; });
  let s = await quebrarSegurando(p, c);
  if (s === null) { await esperar(p, 500); s = await quebrarSegurando(p, c); }
  await recolher(p);
  ok(s !== null && await qtd(p, VERMELHO) === 7, `${nome}: com a picareta quebrou em ${s && s.toFixed(2)} s e estilhaçou (jogo clássico: não volta)`);
  if (!toque) {
    const s2 = await quebrarCom(p, AZUL, 0);
    ok(s2 !== null && await qtd(p, AZUL) === 8, `${nome}: com a mão o vidro azul estilhaçou (${s2 && s2.toFixed(2)} s) e não deu nada`);
  }
  // para ver: as 16 cores numa parede, com o céu e a grama atrás
  await J(p, () => { const J_ = window.__jogo, j = J_.jog, m = J_.mundo, x = Math.floor(j.pos.x), y = Math.max(Math.floor(j.pos.y), 60) + 6, z = Math.floor(j.pos.z);
    const V = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 248, 249, 250, 251];
    for (let dx = -6; dx <= 6; dx++) for (let dz = -9; dz <= 3; dz++) for (let dy = 0; dy <= 4; dy++) m.definir(x + dx, y + dy, z + dz, 0);
    V.forEach((b, i) => { m.definir(x - 4 + (i % 8), y + 1 + Math.floor(i / 8), z - 4, b); });
    for (let dx = -4; dx <= 3; dx++) m.definir(x + dx, y + 1 + (dx & 1), z - 7, 21); // lampiões atrás, para ver através
    j.voando = true; j.pos.x = x; j.pos.y = y + 0.6; j.pos.z = z + 1.5; j.yaw = 0; j.pitch = -0.05; });
  await esperar(p, 2500);
  await p.screenshot({ path: SAIDA + `/vidro-colorido-${nome}.png` });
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Vitral');
  await a.click('#m-novo button[type=submit]'); // sobrevivência
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 2500);
  await J(a, () => { window.__jogo.dia = 0.3; window.__jogo.vida.protegido = 1e9; });
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', false);
  await conta(bt, 'Beto' + sfx);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 2000);
  // um vidro vermelho na frente da Ana (nos dois aparelhos); o Beto vê meio transparente; a Ana quebra com a mão: some e não dá nada
  const c = await chao(a); await esperar(a, 1000);
  await J(bt, (c) => { const m = window.__jogo.mundo; for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) m.definir(c.x + dx, c.y + dy, c.z, 3); for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 3; dy++) for (let dz = -1; dz <= 1; dz++) m.definir(c.x + dx, c.y + dy, c.z + dz, 0); m.definir(c.x + 2, c.y + 1, c.z, 36);
    const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 2.5; j.pos.y = c.y + 4; j.pos.z = c.z + 4.5; j.pitch = -0.6; j.yaw = 0; }, c);
  await J(a, (c) => { const J_ = window.__jogo; J_.mundo.definir(c.x + 2, c.y + 1, c.z, 36); J_.barra[0] = 0; J_.slot = 0; }, c);
  await esperar(bt, 1200);
  ok(await translucido(bt, [c.x + 2, c.y + 1, c.z]), 'online: o Beto vê o vidro vermelho meio transparente');
  await bt.screenshot({ path: SAIDA + '/vidro-colorido-online-beto.png' });
  let s = await quebrarSegurando(a, c);
  if (s === null) { await esperar(a, 500); s = await quebrarSegurando(a, c); }
  ok(s !== null, `online: a Ana quebrou o vidro vermelho com a mão em ${s && s.toFixed(2)} s`);
  let visto = 36;
  for (let i = 0; i < 20 && visto !== 0; i++) { await esperar(bt, 500); visto = await J(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c); }
  ok(visto === 0, 'online: o vidro sumiu para o Beto');
  await esperar(a, 2500);
  ok(!await J(a, () => window.__jogo.drops.lista().some((d) => d.id === 36)) && !await qtd(a, 36), 'online: a sala não deu nada (com a mão o vidro estilhaça)');
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
