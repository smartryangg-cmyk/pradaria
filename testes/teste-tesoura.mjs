// Tesoura como no clássico: 2 barras de ferro fazem a tesoura (sem bancada). Na ovelha ela tosa: caem 1 a 3 lãs da
// cor da ovelha, a ovelha fica sem lã (mais fina) até crescer de novo, e a tesoura gasta. No jogo base o carinho não
// dá mais lã. Folha quebrada com a mão não vem (só graveto ou muda de vez em quando); com a tesoura a folha sai
// inteira e rápido. Teia: tesoura ou espada.
// Regras no node, tablet (toques) e PC (mouse) sem internet, e online (2 jogadores, a sala confere).
// Uso: (cd public && python3 -m http.server 8765), `npm run dev:sala` e `npm run dev` (8788), e
//   node testes/teste-tesoura.mjs        (PARTES=regras,tablet,pc,online; online precisa da sala de teste)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { ITENS } from '../public/js/blocos.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { oQueCai, receitasDoMundo, DURA } from '../public/js/receitas.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const TESOURA = 1015, BARRA = 1101, FOLHAS = 7, TEIA_B = 245, TEIA = 1111, LA = 14, LAS = [14, 19, 236], ESPADA = 1115;

if (PARTES.includes('regras')) {
  ok(ITENS[TESOURA] && ITENS[TESOURA].nome === 'Tesoura' && DURA[TESOURA] === 238, 'a tesoura existe e dura 238 usos (como no clássico)');
  const base = new Set(receitasDoMundo(normalizarOpcoes(PADRAO_NOVO)).map((r) => r.id));
  const extras = new Set(receitasDoMundo(normalizarOpcoes({ ...PADRAO_NOVO, dificuldade: 'pacifico' })).map((r) => r.id));
  ok(base.has('tesoura') && !extras.has('tesoura'), 'a receita da tesoura é do jogo base (o mundo com extras segue com o carinho)');
  const cai = (b, m, cl = true) => JSON.stringify(oQueCai(b, 1, 2, 3, true, m, cl));
  ok(cai(FOLHAS, TESOURA) === JSON.stringify([[FOLHAS, 1]]) && cai(72, TESOURA) === JSON.stringify([[72, 1]]), 'folha com tesoura: sai a folha inteira');
  let semFolha = true; for (let x = 0; x < 200; x++) if (oQueCai(FOLHAS, x, 5, -x, true, 0, true).some(([id]) => id === FOLHAS)) semFolha = false;
  ok(semFolha, 'folha com a mão no jogo base: a folha não vem (só graveto ou muda às vezes)');
  ok(oQueCai(FOLHAS, 1, 2, 3, true, 0, false)[0][0] === FOLHAS, 'no mundo com extras a folha continua vindo com a mão');
  ok(cai(TEIA_B, TESOURA) === JSON.stringify([[TEIA, 1]]) && cai(TEIA_B, 0) === '[]', 'teia: a tesoura tira o fio; com a mão some');
  const t = (b, m) => tempoQuebrar(b, m);
  ok(t(FOLHAS, TESOURA) < 0.05 && t(FOLHAS, 0) > 0.25, `folha: tesoura ${t(FOLHAS, TESOURA)} s, mão ${t(FOLHAS, 0)} s`);
  ok(t(LA, TESOURA) < t(LA, 0) && t(TEIA_B, TESOURA) < 1 && t(TEIA_B, 0) > 15, `lã ${t(LA, TESOURA)} s (mão ${t(LA, 0)}), teia ${t(TEIA_B, TESOURA)} s (mão ${t(TEIA_B, 0)})`);
  ok(t(3, TESOURA) === t(3, 0), 'na pedra a tesoura é como a mão');
  const op = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true }));
  const e = normalizar({ ...estadoNovo(op), itens: { [BARRA]: 2 } }, op);
  ok(op.fome && !aplicar(e, op, { t: 'ev', e: 'la', c: 19 }).ok && !e.itens[19] && !e.itens[LA], 'servidor: no jogo base sem tesoura a ovelha não dá lã');
  ok(aplicar(e, op, { t: 'criar', r: 'tesoura' }).ok && e.itens[TESOURA] === 1 && !e.itens[BARRA], 'servidor: 2 barras de ferro = 1 tesoura (sem bancada)');
  const ns = new Set();
  for (let i = 0; i < 30; i++) { const r = aplicar(e, op, { t: 'ev', e: 'la', c: 19, x: 0, y: 0, z: 0 }); if (!r.ok || !r.cai || r.cai[0][0] !== 19) { ns.add('erro'); break; } ns.add(r.cai[0][1]); }
  ok(!ns.has('erro') && [...ns].every((n) => n >= 1 && n <= 3) && ns.size >= 2, `servidor: a tesoura dá 1 a 3 lãs da cor da ovelha (saiu ${[...ns].sort().join(', ')})`);
  ok(e.desg && e.desg[TESOURA] && e.desg[TESOURA][0] === 30, `servidor: a tesoura gastou 30 usos (${JSON.stringify(e.desg && e.desg[TESOURA])})`);
  const r2 = aplicar(e, op, { t: 'ev', e: 'la', c: 77, x: 0, y: 0, z: 0 });
  ok(r2.ok && r2.cai[0][0] === LA, 'servidor: cor que ovelha não tem vira lã branca');
  const opx = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true, dificuldade: 'pacifico' }));
  const ex = normalizar(estadoNovo(opx), opx);
  const r3 = aplicar(ex, opx, { t: 'ev', e: 'la', x: 0, y: 0, z: 0 });
  ok(!opx.fome && r3.ok && r3.cai.length === 1 && r3.cai[0][0] === LA && r3.cai[0][1] === 1, 'mundo com extras: o carinho continua dando 1 lã');
}

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
function vigiar(p, nome) {
  p.on('pageerror', (e) => erros.push(nome + ' ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404|Bad Request/.test(m.text())) erros.push(nome + ' ' + m.text()); });
}
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(150); }
  return false;
}
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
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
// palco de pedra limpo em volta do jogador (sem moradores nem bichos perto); devolve {x,y,z} do chão
async function palco(p) {
  return J(p, () => {
    const g = window.__jogo, j = g.jog, m = g.mundo, x = Math.floor(j.pos.x), z = Math.floor(j.pos.z);
    let y = 120; while (y > 1 && !m.bloco(x, y, z)) y--;
    for (let dx = -3; dx <= 5; dx++) for (let dz = -3; dz <= 3; dz++) { for (let dy = -1; dy <= 0; dy++) m.definir(x + dx, y + dy, z + dz, 3); for (let dy = 1; dy <= 8; dy++) if (m.bloco(x + dx, y + dy, z + dz)) m.definir(x + dx, y + dy, z + dz, 0); }
    j.voando = false; j.pos.x = x + 0.5; j.pos.z = z + 0.5; j.pos.y = y + 1.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2; j.pitch = 0;
    if (g.aldeoes) g.aldeoes.atingir = () => null;
    g.bichos.tempoSpawn = 1e9; g.bichos.limpar && g.bichos.limpar();
    return { x, y, z };
  });
}
// ovelha parada 2,5 blocos à frente; o jogador olha para ela
async function ovelha(p, c, r = 0.05) {
  await J(p, ([c, r]) => {
    const g = window.__jogo, o = g.bichos.criar('ovelha', c.x + 3, c.y + 1, c.z + 0.5);
    o.calmo = 999; o.estado = 'parar'; o.timer = 999; o.andando = false; o.dir = Math.PI / 2; o.I = { ...o.I, fuga: 0 }; o.tosada = 0;
    // r decide a cor da lã (modelos.js): troca o modelo pela cor pedida
    if (o.r !== r) { g.bichos.lista.splice(g.bichos.lista.indexOf(o), 1); g.cena ? g.cena.remove(o.grupo) : o.grupo.removeFromParent(); }
    window.__ov = o.r === r ? o : (() => { const n = g.bichos.criar('ovelha', c.x + 3, c.y + 1, c.z + 0.5, { mae: { r } }); n.calmo = 999; n.estado = 'parar'; n.timer = 999; n.andando = false; n.dir = Math.PI / 2; n.I = { ...n.I, fuga: 0 }; return n; })();
  }, [c, r]);
  await esperar(p, 400);
}
async function olharOvelha(p) {
  await J(p, () => { const g = window.__jogo, j = g.jog, o = window.__ov; o.x = Math.floor(o.x) + 0.5; o.z = Math.floor(o.z) + 0.5; o.andando = false; o.timer = 999;
    const ey = g.camera.position.y; j.yaw = Math.atan2(-(o.x - j.pos.x), -(o.z - j.pos.z)); j.pitch = Math.atan2(o.y + 0.8 - ey, Math.hypot(o.x - j.pos.x, o.z - j.pos.z)); });
  await esperar(p, 250);
}
// toca (ou clica com o botão direito) no meio da tela, em cima da ovelha
async function usarNaOvelha(p, toque) {
  await olharOvelha(p);
  await J(p, () => window.__jogo.usar(null));
  await esperar(p, 300);
}
// tosa (mira de novo se o toque não pegou a ovelha: no aparelho lento a câmera chega a atrasar um quadro)
async function tosarOvelha(p, toque) {
  for (let i = 0; i < 3; i++) { await usarNaOvelha(p, toque); if (await J(p, () => window.__ov.tosada > 0)) return; await esperar(p, 500); }
}
async function recolher(p) {
  await esperar(p, 1500);
  for (let t = 0; t < 6; t++) { const d = await J(p, () => window.__jogo.drops.lista().map((d) => [d.x, d.y, d.z])); if (!d.length) break; await J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x; j.pos.z = z; j.pos.y = y; }, d[0]); await esperar(p, 900); }
}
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
// bloco b na frente (x+2, y+1, z) e segura "quebrar" com `mao` até sumir; devolve os segundos
// pronto = palco já montado com o bloco no lugar (online: posto de verdade pela mão)
async function quebrarCom(p, b, mao, pronto = null) {
  const c = pronto || await palco(p);
  await J(p, ([c, b, mao, pronto]) => { const g = window.__jogo; if (!pronto) g.mundo.definir(c.x + 2, c.y + 1, c.z, b); g.barra[0] = mao; g.slot = 0; }, [c, b, mao, !!pronto]); await esperar(p, 600);
  const s = await J(p, async (c) => {
    const g = window.__jogo, t0 = performance.now();
    while (performance.now() - t0 < 30000) {
      const cam = g.camera; g.jog.yaw = -Math.PI / 2; g.jog.pitch = -Math.atan2(cam.position.y - (c.y + 1.5), (c.x + 2.5) - cam.position.x);
      g.quebrar(null); await new Promise((r) => setTimeout(r, 50));
      if (!g.mundo.bloco(c.x + 2, c.y + 1, c.z)) return (performance.now() - t0) / 1000;
    }
    return null;
  }, c);
  await recolher(p);
  return s;
}
const lasNaMochila = (p) => J(p, (l) => l.reduce((s, id) => s + window.__jogo.mercado.qtd(id), 0), LAS);

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => window.__jogo.mercado.op.fome && window.__jogo.mercado.op.sobrevivencia), `${nome}: mundo novo é o jogo base (clássico)`);
  await J(p, () => { const me = window.__jogo.mercado; me.e.itens[1101] = 2; me.recebeu(me.e); });
  await esperar(p, 400);
  await receita(p, toque, 'tesoura');
  ok(await qtd(p, TESOURA) === 1 && !await qtd(p, BARRA), `${nome}: fez a tesoura com 2 barras de ferro (tocando na receita)`);
  // com a mão vazia a ovelha só recebe carinho: não dá lã no jogo base
  const c = await palco(p);
  await ovelha(p, c, 0.05); // rosa
  await J(p, () => { const g = window.__jogo; g.barra[0] = 0; g.slot = 0; });
  await usarNaOvelha(p, toque);
  await esperar(p, 1200);
  ok(!await J(p, () => window.__jogo.drops.lista().length || window.__ov.tosada), `${nome}: carinho com a mão não dá lã`);
  // tesoura na mão: tosa
  const antes = await lasNaMochila(p);
  await J(p, () => { const g = window.__jogo; g.barra[0] = 1015; g.slot = 0; });
  await tosarOvelha(p, toque);
  const tosou = await J(p, () => { const o = window.__ov; return { t: o.tosada, esc: o.grupo.children[0].scale.x }; });
  ok(tosou.t > 0 && tosou.esc < 0.9, `${nome}: a ovelha foi tosada e ficou mais fina (escala ${tosou.esc})`);
  ok(await ate(p, () => window.__jogo.drops.lista().some((d) => d.id === 19), null, 4000), `${nome}: caiu lã rosa no chão (a cor da ovelha)`);
  await esperar(p, 300);
  await J(p, () => { const j = window.__jogo.jog; j.pitch = -0.2; });
  await p.screenshot({ path: SAIDA + `/tesoura-${nome}-tosada.png` });
  await recolher(p);
  const rosa = await qtd(p, 19), depois = await lasNaMochila(p);
  ok(rosa >= 1 && rosa <= 3 && depois - antes === rosa, `${nome}: pegou ${rosa} lã(s) rosa (1 a 3)`);
  ok(await J(p, () => { const d = window.__jogo.mercado.e.desg; return !!(d && d[1015] && d[1015][0] === 1); }), `${nome}: a tesoura gastou 1 uso`);
  // de novo: já tosada, só avisa
  await J(p, () => { const j = window.__jogo.jog, o = window.__ov; j.pos.x = Math.floor(o.x) - 2.5; j.pos.z = Math.floor(o.z) + 0.5; j.pos.y = o.y + 0.05; });
  await esperar(p, 300);
  await usarNaOvelha(p, toque);
  await esperar(p, 1200);
  ok(!await J(p, () => window.__jogo.drops.lista().length) && /tosada/.test(await p.textContent('#aviso')), `${nome}: ovelha já tosada não dá lã de novo (aviso: "${(await p.textContent('#aviso')).trim()}")`);
  // a lã cresce de novo
  await J(p, () => { window.__ov.tosada = 0.05; });
  ok(await ate(p, () => !window.__ov.tosada && window.__ov.grupo.children[0].scale.x === 1, null, 3000), `${nome}: a lã cresceu de novo (a ovelha voltou ao tamanho)`);
  // folhas: com a mão não vem a folha; com a tesoura vem inteira e rápido
  const f0 = await qtd(p, FOLHAS);
  const sMao = await quebrarCom(p, FOLHAS, 0);
  ok(sMao !== null && await qtd(p, FOLHAS) === f0, `${nome}: folha com a mão (${sMao && sMao.toFixed(2)} s) não deu a folha`);
  const sTes = await quebrarCom(p, FOLHAS, TESOURA);
  ok(sTes !== null && await qtd(p, FOLHAS) === f0 + 1, `${nome}: folha com a tesoura (${sTes && sTes.toFixed(2)} s) deu 1 folha`);
  const sTeia = await quebrarCom(p, TEIA_B, TESOURA);
  ok(sTeia !== null && sTeia < 2 && await qtd(p, TEIA) === 1, `${nome}: teia com a tesoura em ${sTeia && sTeia.toFixed(2)} s deu 1 fio de teia`);
  await J(p, () => window.__jogo.abrirInventario());
  await esperar(p, 600);
  await p.screenshot({ path: SAIDA + `/tesoura-${nome}-mochila.png` });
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Tesoura');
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
  // o Beto não tem tesoura: um aparelho modificado que diz "tosei" não ganha lã
  const lb0 = await lasNaMochila(bt);
  await J(bt, () => window.__jogo.sala.enviar({ t: 'ev', e: 'la', c: 14 }));
  await esperar(bt, 2500);
  ok(await lasNaMochila(bt) === lb0 && !await J(bt, () => window.__jogo.drops.lista().some((d) => d.id === 14)), 'online: sem tesoura a sala não dá lã (aparelho modificado)');
  // a Ana começa com 2 barras de ferro (só a sala de teste faz isso) e faz a tesoura tocando na receita
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 1101: 2 } }));
  ok(await ate(a, () => window.__jogo.mercado.qtd(1101) === 2, null, 5000), 'online: a Ana tem 2 barras de ferro');
  await receita(a, true, 'tesoura');
  await esperar(a, 1200);
  ok(await qtd(a, TESOURA) === 1 && !await qtd(a, BARRA), 'online: a sala confirmou a tesoura da Ana');
  const c = await palco(a);
  await J(bt, (c) => { const m = window.__jogo.mundo; for (let dx = -3; dx <= 5; dx++) for (let dz = -3; dz <= 3; dz++) { for (let dy = -1; dy <= 0; dy++) m.definir(c.x + dx, c.y + dy, c.z + dz, 3); for (let dy = 1; dy <= 8; dy++) m.definir(c.x + dx, c.y + dy, c.z + dz, 0); }
    const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 1.5; j.pos.y = c.y + 4; j.pos.z = c.z + 5.5; j.yaw = 0; j.pitch = -0.6; }, c);
  await ovelha(a, c, 0.12); // cinza
  await J(a, () => { const g = window.__jogo; g.barra[0] = 1015; g.slot = 0; });
  await tosarOvelha(a, true);
  const diag = await J(a, () => { const g = window.__jogo, o = window.__ov; return { tosada: o.tosada, naLista: g.bichos.lista.includes(o), n: g.bichos.lista.length, o: [o.x, o.y, o.z].map((v) => +v.toFixed(2)), j: [g.jog.pos.x, g.jog.pos.y, g.jog.pos.z].map((v) => +v.toFixed(2)), mao: g.barra[0], qt: g.mercado.qtd(1015), pausado: g.pausado, aviso: document.querySelector('#aviso').textContent }; });
  ok(diag.tosada > 0, 'online: a Ana tosou a ovelha' + (diag.tosada > 0 ? '' : ' ' + JSON.stringify(diag)));
  ok(await ate(bt, () => window.__jogo.drops.lista().some((d) => d.id === 236), null, 6000), 'online: a lã cinza que caiu aparece para o Beto');
  await bt.screenshot({ path: SAIDA + '/tesoura-online-beto.png' });
  await recolher(a);
  await esperar(a, 1500);
  const cinza = await qtd(a, 236);
  ok(cinza >= 1 && cinza <= 3, `online: a sala deu ${cinza} lã(s) cinza para a Ana`);
  ok(await J(a, () => { const d = window.__jogo.mercado.e.desg; return !!(d && d[1015] && d[1015][0] === 1); }), 'online: a sala gastou 1 uso da tesoura');
  // folha com tesoura online: a sala dá a folha
  // a Ana coloca uma folha de verdade com a mão (um bloco que ninguém tem a sala desfaz, às vezes antes do corte)
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 7: 1 } }));
  await ate(a, () => window.__jogo.mercado.qtd(7) === 1, null, 5000);
  // lugar onde a frente já é ar no mundo de verdade (a sala só aceita a mão no vazio; o palco limpa só no aparelho)
  await J(a, () => {
    const g = window.__jogo, j = g.jog, m = g.mundo;
    for (let k = 0; k < 40; k++) {
      const x = Math.floor(j.pos.x), z = Math.floor(j.pos.z); let y = 120; while (y > 1 && !m.bloco(x, y, z)) y--;
      let livre = true; for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 3; dy++) if (m.bloco(x + dx, y + dy, z)) livre = false;
      if (livre && m.bloco(x + 2, y, z)) return;
      j.pos.x += 3; j.pos.y = 110;
    }
  });
  await esperar(a, 1500);
  const cf = await palco(a);
  await esperar(a, 800);
  await J(a, (c) => { const g = window.__jogo; g.comoJogador(() => g.mundo.definir(c.x + 2, c.y + 1, c.z, 7)); }, cf);
  await ate(a, () => window.__jogo.mercado.qtd(7) === 0, null, 5000);
  ok(await ate(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === 7, cf, 5000), 'online: a folha que a Ana pôs aparece para o Beto');
  const f0 = await qtd(a, FOLHAS);
  const s = await quebrarCom(a, FOLHAS, TESOURA, cf);
  await esperar(a, 1500);
  if (await qtd(a, FOLHAS) !== f0 + 1) await recolher(a);
  const fq = await qtd(a, FOLHAS);
  ok(s !== null && fq === f0 + 1, `online: folha cortada com a tesoura (${s && s.toFixed(2)} s): a sala deu a folha` + (fq === f0 + 1 ? '' : ` (folhas ${f0} -> ${fq}, no chão ${JSON.stringify(await J(a, () => window.__jogo.drops.lista().map((d) => d.id)))})`));
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
