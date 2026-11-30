// Argila como no clássico: no jogo clássico o Barro nasce em manchinhas no fundo raso de rio e mar (gerador.js, pela
// semente: o aparelho e a sala dão o mesmo mundo); quebrado dá 4 bolas de argila (a pá tira mais rápido) e 4 bolas
// fazem o barro de volta (2x2, sem bancada). Fora do clássico o terreno não muda e o barro volta como bloco.
// Não há item de tijolo no jogo (o Tijolo é bloco): a bola de argila não vai para a fornalha.
// Regras no node, tablet (toques) e PC (mouse) sem internet.
// Uso: (cd public && python3 -m http.server 8765) e
//   node testes/teste-argila.mjs        (PARTES=regras,tablet,pc,online; online precisa da sala de teste)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { ITENS } from '../public/js/blocos.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { BLOCOS } from '../public/js/blocos.js';
import { oQueCai, receitasDoMundo, guardavel, receitaDaGrade, mundoClassico, tipoDoBloco } from '../public/js/receitas.js';
import { criarGerador, argilaPossivel, argilaPerto, NIVEL_MAR, ARGILA_FUNDO, G } from '../public/js/gerador.js';
import { FORNO_FAZ } from '../public/js/fornalha-regras.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
const ONLINE = process.env.ONLINE || 'http://localhost:8788';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const BARRO = 145, BOLA = 1024, PA = 1005, PICARETA = 1001;

if (PARTES.includes('regras')) {
  ok(ITENS[BOLA] && ITENS[BOLA].nome === 'Bola de argila' && guardavel(BOLA), 'a bola de argila (1024) é um item guardável');
  ok(G.BARRO === BARRO && BLOCOS[BARRO].nome === 'Barro', 'o gerador usa o Barro (145) das eras');
  const cai = (b, m, cl) => JSON.stringify(oQueCai(b, 1, 2, 3, true, m, cl));
  ok(cai(BARRO, 0, true) === JSON.stringify([[BOLA, 4]]) && cai(BARRO, PA, true) === JSON.stringify([[BOLA, 4]]), 'clássico: o barro dá 4 bolas de argila (com a mão e com a pá)');
  ok(cai(BARRO, 0, false) === JSON.stringify([[BARRO, 1]]), 'fora do clássico o barro continua voltando como bloco');
  const t = (m) => tempoQuebrar(BARRO, m, BLOCOS[BARRO]);
  ok(tipoDoBloco(BARRO) === 'pa' && t(PA) < t(0) && Math.abs(t(PICARETA) - t(0)) < 1e-9, `a pá é a ferramenta do barro (mão ${t(0).toFixed(2)} s, pá ${t(PA).toFixed(2)} s, picareta ${t(PICARETA).toFixed(2)} s)`);
  const cl = normalizarOpcoes(PADRAO_NOVO), pac = normalizarOpcoes({ ...PADRAO_NOVO, dificuldade: 'pacifico' });
  ok(mundoClassico(cl) && !mundoClassico(pac), 'o mundo novo é clássico; o pacífico não');
  const r = receitasDoMundo(cl).find((x) => x.id === 'bloco-argila');
  ok(r && !r.bancada && JSON.stringify(r.faz) === JSON.stringify([BARRO, 1]) && !receitasDoMundo(pac).some((x) => x.id === 'bloco-argila'), 'a receita do barro (4 bolas) é do clássico, sem bancada');
  ok(receitaDaGrade([BOLA, BOLA, BOLA, BOLA], 2, receitasDoMundo(cl)) === r && receitaDaGrade([BOLA, BOLA, 0, BOLA], 2, receitasDoMundo(cl)) === null, 'na grade 2x2 da mochila: 4 bolas em quadrado fazem o barro (3 não)');
  const op = opcoesEcon(cl);
  const e = normalizar({ ...estadoNovo(op), itens: { [BOLA]: 4 } }, op);
  ok(aplicar(e, op, { t: 'criar', r: 'bloco-argila' }).ok && e.itens[BARRO] === 1 && !e.itens[BOLA], 'servidor: 4 bolas de argila = 1 barro');
  const e2 = normalizar({ ...estadoNovo(op), itens: {} }, op);
  const q = aplicar(e2, op, { t: 'bloco', b: 0, de: BARRO, x: 5, y: 37, z: 9, natural: true, mao: 0 });
  ok(q.ok && JSON.stringify(q.cai && q.cai.map(([id, n]) => [id, n])) === JSON.stringify([[BOLA, 4]]), `servidor (clássico): quebrar barro cai 4 bolas de argila (${JSON.stringify(q.cai)})`);
  ok(!Object.prototype.hasOwnProperty.call(FORNO_FAZ, BOLA) && !Object.values(ITENS).some((i) => /^tijolo$/i.test(i.nome)), 'não há item de tijolo: a bola de argila não vai para a fornalha');
  // gerador: manchas no fundo raso, iguais para a mesma semente, e nada sem a argila ligada
  const SEM = 20261108, g1 = criarGerador(SEM, 128), g2 = criarGerador(SEM, 128);
  let barros = 0, fora = 0, diferente = 0, semArgila = 0, colunas = 0;
  for (let cx = -12; cx < 12; cx++) for (let cz = -12; cz < 12; cz++) {
    const a = g1.terreno(cx, cz), b2 = g2.terreno(cx, cz), c = g1.terreno(cx, cz);
    g1.decorar(a.dados, cx, cz, a.alturas, a.biomas, () => false, true, true);
    g2.decorar(b2.dados, cx, cz, b2.alturas, b2.biomas, () => false, true, true);
    g1.decorar(c.dados, cx, cz, c.alturas, c.biomas, () => false, true, false);
    for (let i = 0; i < a.dados.length; i++) {
      if (a.dados[i] !== b2.dados[i]) diferente++;
      if (c.dados[i] === BARRO) semArgila++;
      if (a.dados[i] !== BARRO) continue;
      barros++;
      const x = i % 16, z = Math.floor(i / 16) % 16, y = Math.floor(i / 256);
      const h = a.alturas[x + z * 16];
      if (!argilaPossivel(SEM, cx * 16 + x, y, cz * 16 + z) || h >= NIVEL_MAR || NIVEL_MAR - h > ARGILA_FUNDO || y < h - 1 || y > h) fora++;
      else if (y === h) colunas++;
    }
  }
  ok(barros > 50 && fora === 0, `gerador: ${barros} barros em ${colunas} colunas, todos no fundo raso da água (até ${ARGILA_FUNDO} de fundo) e onde a sala aceita`);
  ok(diferente === 0, 'gerador: a mesma semente dá o mesmo barro (aparelho e sala iguais)');
  ok(semArgila === 0, 'gerador: sem a argila ligada (fora do clássico) não nasce barro nenhum');
  ok(!argilaPossivel(SEM, 0, NIVEL_MAR + 3, 0) && !argilaPossivel(SEM, 0, 10, 0), 'a sala não aceita barro do mundo fora do fundo raso');
  let manchas = 0; for (let x = 0; x < 400; x++) for (let z = 0; z < 400; z++) if (argilaPerto(SEM, x, z)) manchas++;
  ok(manchas > 0 && manchas / 160000 < 0.12, `as manchas são pequenas e raras (${(manchas / 1600).toFixed(1)}% da área, antes de olhar se ali é fundo raso)`);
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
// segura o "quebrar" até o bloco sumir; devolve os segundos ou null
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
  if (toque) await p.tap('#inventario [data-fechar]'); else await p.click('#inventario [data-fechar]');
  await p.waitForFunction(() => document.querySelector('#inventario').hidden && !window.__jogo.pausado, null, { timeout: 5000 }).catch(() => {});
  await esperar(p, 300);
}
async function quebrarCom(p, bl, mao) {
  const c = await chao(p);
  await J(p, ([c, bl, mao]) => { const J_ = window.__jogo; J_.mundo.definir(c.x + 2, c.y + 1, c.z, bl); J_.barra[0] = mao; J_.slot = 0; }, [c, bl, mao]); await esperar(p, 600);
  let s = await quebrarSegurando(p, c);
  if (s === null) { await esperar(p, 500); s = await quebrarSegurando(p, c); }
  await recolher(p);
  return s;
}

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => window.__jogo.mercado.op.fome && !!window.__jogo.mundo.gen), `${nome}: mundo novo é o jogo clássico, com o terreno clássico`);
  // procura uma mancha de barro do mundo (pelo gerador do próprio jogo), vai até lá e espera o pedaço chegar
  const alvo = await J(p, async () => {
    const { argilaPerto, NIVEL_MAR, ARGILA_FUNDO } = await import('/js/gerador.js');
    const J_ = window.__jogo, m = J_.mundo, x0 = Math.floor(J_.jog.pos.x), z0 = Math.floor(J_.jog.pos.z);
    for (let r = 0; r < 600; r += 1) for (let k = -r; k <= r; k++) for (const [x, z] of [[x0 + k, z0 - r], [x0 + k, z0 + r], [x0 - r, z0 + k], [x0 + r, z0 + k]]) {
      if (!argilaPerto(m.semente, x, z)) continue;
      const c = m.gen.coluna(x, z);
      if (c.h < NIVEL_MAR && NIVEL_MAR - c.h <= ARGILA_FUNDO && [0, 1, 3, 12].includes(c.b)) return { x, y: c.h, z };
    }
    return null;
  });
  ok(!!alvo, `${nome}: o gerador tem uma mancha de argila perto (${JSON.stringify(alvo)})`);
  if (alvo) {
    await J(p, (a) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = a.x + 0.5; j.pos.y = 44; j.pos.z = a.z + 4.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = -0.9; }, alvo);
    const achou = await ate(p, (a) => window.__jogo.mundo.bloco(a.x, a.y, a.z) === 145, alvo, 30000);
    const viz = await J(p, (a) => { const m = window.__jogo.mundo; let n = 0; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -1; dy <= 0; dy++) if (m.bloco(a.x + dx, a.y + dy, a.z + dz) === 145) n++; return { n, cima: m.bloco(a.x, a.y + 1, a.z) }; }, alvo);
    ok(achou && (viz.cima === 5 || viz.cima === 138), `${nome}: no fundo da água nasceu barro de verdade (${viz.n} blocos na mancha, em cima ${viz.cima})`);
    await esperar(p, 2500);
    await p.screenshot({ path: SAIDA + `/argila-${nome}-mancha.png` });
  }
  // barro com a pá: 4 bolas de argila (e a pá é mais rápida que a mão)
  await J(p, () => { const me = window.__jogo.mercado; me.e.itens[1005] = 1; me.recebeu(me.e); });
  await esperar(p, 400);
  // volta para terra firme (perto da mancha o mundo ainda está carregando e o primeiro quebrar demora)
  await J(p, () => { const J_ = window.__jogo, j = J_.jog; j.pos.x = J_.mundo.spawnX ?? 0; j.pos.z = J_.mundo.spawnZ ?? 0; j.pos.y = 110; });
  await esperar(p, 4000);
  const sMao = await quebrarCom(p, BARRO, 0);
  ok(sMao !== null && await qtd(p, BOLA) === 4 && !await qtd(p, BARRO), `${nome}: com a mão o barro saiu em ${sMao && sMao.toFixed(2)} s e deu ${await qtd(p, BOLA)} bolas de argila`);
  const sPa = await quebrarCom(p, BARRO, PA);
  ok(sPa !== null && sPa < sMao && await qtd(p, BOLA) === 8, `${nome}: com a pá levou ${sPa && sPa.toFixed(2)} s (menos que a mão) e deu mais 4 bolas (${await qtd(p, BOLA)})`);
  // 4 bolas = 1 barro, na grade 2x2 da mochila (sem bancada)
  await receita(p, toque, 'bloco-argila');
  ok(await qtd(p, BARRO) === 1 && await qtd(p, BOLA) === 4, `${nome}: fez 1 barro com 4 bolas de argila (sobraram ${await qtd(p, BOLA)})`);
  await J(p, () => window.__jogo.abrirInventario('criar'));
  await esperar(p, 800);
  await p.screenshot({ path: SAIDA + `/argila-${nome}-mochila.png` });
  await J(p, () => document.querySelector('#inventario [data-fechar]').click());
  await esperar(p, 500);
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Argila');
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
  // aparelho modificado: "quebrei barro do mundo" num lugar onde o gerador nunca põe argila; a sala não dá bolas
  const longe = await J(a, () => { const j = window.__jogo.jog; return { x: Math.floor(j.pos.x) + 2, y: 120, z: Math.floor(j.pos.z) }; });
  await J(a, (f) => window.__jogo.sala.enviar({ t: 'bloco', x: f.x, y: f.y, z: f.z, b: 0, de: 145, j: 1, mao: 0 }), longe);
  await esperar(a, 2500);
  ok(!await qtd(a, BOLA) && !await J(a, () => window.__jogo.drops.lista().some((d) => d.id === 1024)), 'online: barro inventado no ar não dá bolas de argila');
  // uma mancha de verdade: a Ana mergulha até ela e quebra segurando, olhando para baixo
  const alvo = await J(a, async () => {
    const { argilaPerto, NIVEL_MAR, ARGILA_FUNDO } = await import('/js/gerador.js');
    const J_ = window.__jogo, m = J_.mundo, x0 = Math.floor(J_.jog.pos.x), z0 = Math.floor(J_.jog.pos.z);
    for (let r = 0; r < 600; r += 1) for (let k = -r; k <= r; k++) for (const [x, z] of [[x0 + k, z0 - r], [x0 + k, z0 + r], [x0 - r, z0 + k], [x0 + r, z0 + k]]) {
      if (!argilaPerto(m.semente, x, z)) continue;
      const c = m.gen.coluna(x, z);
      if (c.h < NIVEL_MAR && NIVEL_MAR - c.h <= ARGILA_FUNDO && [0, 1, 3, 12].includes(c.b)) return { x, y: c.h, z };
    }
    return null;
  });
  ok(!!alvo, `online: o gerador tem uma mancha de argila (${JSON.stringify(alvo)})`);
  if (alvo) {
    for (const p of [a, bt]) await J(p, (q) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = q.x + 0.5; j.pos.y = q.y + 1.2; j.pos.z = q.z + (q.beto ? 4.5 : 0.5); j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = q.beto ? -0.5 : -Math.PI / 2 + 0.01; }, { ...alvo, beto: p === bt });
    const ok1 = await ate(a, (q) => window.__jogo.mundo.bloco(q.x, q.y, q.z) === 145, alvo, 30000);
    const ok2 = await ate(bt, (q) => window.__jogo.mundo.bloco(q.x, q.y, q.z) === 145, alvo, 30000);
    ok(ok1 && ok2, 'online: os dois veem o barro no fundo da água');
    await esperar(a, 1500);
    const s = await J(a, async (q) => {
      const J_ = window.__jogo, t0 = performance.now();
      while (performance.now() - t0 < 20000) {
        const j = J_.jog; j.voando = true; j.pos.x = q.x + 0.5; j.pos.z = q.z + 0.5; j.pos.y = q.y + 1.2; j.vel.x = j.vel.y = j.vel.z = 0; j.pitch = -Math.PI / 2 + 0.01;
        J_.quebrar(null); await new Promise((r) => setTimeout(r, 50));
        if (J_.mundo.bloco(q.x, q.y, q.z) !== 145) return (performance.now() - t0) / 1000;
      }
      return null;
    }, alvo);
    ok(s !== null, `online: a Ana quebrou o barro debaixo da água em ${s && s.toFixed(2)} s`);
    ok(await ate(bt, (q) => window.__jogo.mundo.bloco(q.x, q.y, q.z) !== 145, alvo, 6000), 'online: o barro sumiu para o Beto');
    await ate(a, () => window.__jogo.drops.lista().some((d) => d.id === 1024), null, 6000);
    for (let k = 0; k < 10 && (await qtd(a, BOLA)) !== 4; k++) {
      await J(a, () => { const d = window.__jogo.drops.lista().find((q) => q.id === 1024); if (!d) return; const j = window.__jogo.jog; j.voando = true; j.pos.x = d.x; j.pos.y = d.y; j.pos.z = d.z; j.vel.x = j.vel.y = j.vel.z = 0; });
      await ate(a, () => window.__jogo.mercado.qtd(1024) === 4, null, 1500);
    }
    await esperar(a, 1500);
    ok(await qtd(a, BOLA) === 4 && !await qtd(a, BARRO), `online: a sala deu 4 bolas de argila para a Ana (${await qtd(a, BOLA)})`);
    await bt.screenshot({ path: SAIDA + '/argila-online-beto.png' });
  }
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
