// Folhas como no clássico: a folha fica viva até 6 passos (por folhas) de um tronco; mais longe, cai sozinha.
// As folhas com neve (139) também caem; as folhas que o jogador colocou nunca caem.
// No jogo clássico as folhas quebradas dão graveto 2%, muda 5% e as folhas de árvore comum maçã 0,5% (item 1017,
// comida: 4 de fome, 2,4 de saturação). Nos mundos com extras as chances antigas continuam (graveto 35%, muda 10%).
// Regras no node, tablet (toques) e PC (mouse) sem internet.
// Uso: (cd public && python3 -m http.server 8765) e
//   node testes/teste-folhas.mjs        (PARTES=regras,tablet,pc)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { ITENS } from '../public/js/blocos.js';
import { oQueCai, guardavel } from '../public/js/receitas.js';
import { COMIDA, ehComida } from '../public/js/fome-regras.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
const ONLINE = process.env.ONLINE || 'http://localhost:8788';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const FOLHAS = 7, FOLHAS_PINHEIRO = 72, FOLHAS_SELVA = 74, FOLHAS_NEVE = 139, TRONCO = 6;
const GRAVETO = 1000, MUDA = 78, MUDA_PINHEIRO = 79, MACA = 1017;

// sorteia muitas posições e conta quantas vezes cada item cai (em %)
function taxas(b, classico, N = 200000) {
  const c = {};
  for (let i = 0; i < N; i++) {
    const x = (i % 400) - 200, z = Math.floor(i / 400) - 250, y = 40 + (i % 13);
    for (const [id, n] of oQueCai(b, x, y, z, true, 0, classico)) c[id] = (c[id] || 0) + n;
  }
  for (const k in c) c[k] = (100 * c[k]) / N;
  return c;
}
const perto = (v, alvo, tol) => Math.abs((v || 0) - alvo) <= tol;
const fmt = (t) => Object.entries(t).map(([k, v]) => k + ': ' + v.toFixed(2) + '%').join(', ');

if (PARTES.includes('regras')) {
  ok(ITENS[MACA] && ITENS[MACA].nome === 'Maçã' && guardavel(MACA), 'a maçã (1017) é um item guardável');
  ok(ehComida(MACA) && COMIDA[MACA].f === 4 && COMIDA[MACA].s === 2.4, 'a maçã é comida: 4 de fome e 2,4 de saturação (como no clássico)');
  const c7 = taxas(FOLHAS, true), c72 = taxas(FOLHAS_PINHEIRO, true), c74 = taxas(FOLHAS_SELVA, true);
  ok(perto(c7[GRAVETO], 2, 0.3) && perto(c7[MUDA], 5, 0.4) && perto(c7[MACA], 0.5, 0.12), `clássico, folhas: graveto 2%, muda 5%, maçã 0,5% (${fmt(c7)})`);
  ok(perto(c72[GRAVETO], 2, 0.3) && perto(c72[MUDA_PINHEIRO], 5, 0.4) && !c72[MACA] && !c72[MUDA], `clássico, folhas de pinheiro: graveto 2%, muda de pinheiro 5%, sem maçã (${fmt(c72)})`);
  ok(perto(c74[GRAVETO], 2, 0.3) && perto(c74[MUDA], 5, 0.4) && !c74[MACA], `clássico, folhas da selva: graveto 2%, muda 5% (não há muda da selva), sem maçã (${fmt(c74)})`);
  const n7 = taxas(FOLHAS, false), n72 = taxas(FOLHAS_PINHEIRO, false);
  ok(perto(n7[GRAVETO], 35, 1) && perto(n7[MUDA], 10, 0.6) && !n7[MACA], `mundos com extras: folhas continuam com graveto 35%, muda 10%, sem maçã (${fmt(n7)})`);
  ok(perto(n72[MUDA_PINHEIRO], 10, 0.6) && !n72[GRAVETO], `mundos com extras: folhas de pinheiro continuam com muda 10% (${fmt(n72)})`);
  // servidor (economia.js aplicar, igual na sala): o extra é sorteado a cada quebra (como no clássico), não pela casa.
  // Antes era sorteio fixo pela posição: achava a casa da sorte e, com a tesoura, pondo e quebrando ali tinha maçã sempre.
  const sorte = [5, 60, 7];
  const op = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true }));
  ok(!!op.fome, 'mundo novo é clássico (fome ligada)');
  const e = normalizar({ ...estadoNovo(op), itens: {} }, op);
  const rnd = Math.random;
  Math.random = () => 0.001; // a sorte grande
  const r = aplicar(e, op, { t: 'bloco', b: 0, de: FOLHAS, x: sorte[0], y: sorte[1], z: sorte[2], natural: true, mao: 0 });
  Math.random = rnd;
  ok(r.ok && r.cai.some(([id]) => id === MACA), `servidor: com sorte, a folha soltou a maçã (${JSON.stringify(r.cai)})`);
  let macas = 0, mudas = 0;
  for (let i = 0; i < 20000; i++) {
    const ri = aplicar(normalizar({ ...estadoNovo(op), itens: {} }, op), op, { t: 'bloco', b: 0, de: FOLHAS, x: sorte[0], y: sorte[1], z: sorte[2], natural: false, mao: 0 });
    for (const [id] of ri.cai) { if (id === MACA) macas++; if (id === MUDA) mudas++; }
  }
  ok(perto(macas / 200, 0.5, 0.15) && perto(mudas / 200, 5, 0.5), `servidor: a MESMA casa quebrada 20 mil vezes dá maçã ${(macas / 200).toFixed(2)}% e muda ${(mudas / 200).toFixed(2)}% (sorte a cada quebra, não casa da sorte)`);
  e.itens[MACA] = 2;
  ok(aplicar(e, op, { t: 'comer', id: MACA }).ok && e.itens[MACA] === 1, 'servidor: comer a maçã tira 1 da mochila');
  const opEx = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true, dificuldade: 'pacifico' }));
  Math.random = () => 0.001;
  const r2 = aplicar(normalizar({ ...estadoNovo(opEx), itens: {} }, opEx), opEx, { t: 'bloco', b: 0, de: FOLHAS, x: sorte[0], y: sorte[1], z: sorte[2], natural: true, mao: 0 });
  Math.random = rnd;
  ok(!opEx.fome && r2.ok && !r2.cai.some(([id]) => id === MACA), `servidor: fora do jogo clássico (pacífico) a mesma folha não dá maçã (${JSON.stringify(r2.cai)})`);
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
// palco no alto, longe do terreno: chão de pedra e ar em volta; o jogador fica em (X-2, Y, Z) olhando para +x.
// Devolve c (como o chao() dos outros testes): o alvo é (c.x+2, c.y+1, c.z)
async function palco(p, X, Y, Z) {
  return J(p, ([X, Y, Z]) => {
    const J_ = window.__jogo, j = J_.jog, m = J_.mundo;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -3; dz <= 3; dz++) { m.definir(X + dx, Y - 1, Z + dz, 3); for (let dy = 0; dy <= 3; dy++) m.definir(X + dx, Y + dy, Z + dz, 0); }
    j.voando = false; j.pos.x = X - 2 + 0.5; j.pos.z = Z + 0.5; j.pos.y = Y + 0.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2;
    return { x: X - 2, y: Y - 1, z: Z };
  }, [X, Y, Z]);
}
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
// come o que está na mão: tablet um toque no meio da tela; PC segura o botão direito (olhando para o céu)
async function comer(p, toque, id) {
  await J(p, (id) => { const J_ = window.__jogo, v = J_.vida; v.fome.f = 10; v.fome.s = 0; v.fome.x = 0; v.desenhar(); const i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; else { J_.barra[0] = id; J_.slot = 0; } J_.jog.pitch = 1.2; }, id);
  await esperar(p, 300);
  const vp = p.viewportSize();
  if (toque) await p.touchscreen.tap(vp.width / 2, vp.height / 2);
  else { await p.click('#tela'); await esperar(p, 300); await p.mouse.move(vp.width / 2, vp.height / 2); await p.mouse.down({ button: 'right' }); }
  await esperar(p, 400);
  const comendo = await p.isVisible('#comer');
  if (!comendo) console.log('       (diagnóstico) não começou a comer:', JSON.stringify(await J(p, () => { const J_ = window.__jogo; return { mao: J_.barra[J_.slot], qtd: J_.mercado.qtd(1017), pausado: J_.pausado, fome: J_.vida.fome.f, lock: !!document.pointerLockElement, janelas: [...document.querySelectorAll('.janela')].filter((e) => !e.hidden).map((e) => e.id), aviso: (document.querySelector('#aviso') || {}).textContent }; })));
  await ate(p, () => document.querySelector('#comer').hidden, null, 20000);
  if (!toque) await p.mouse.up({ button: 'right' });
  await esperar(p, 300);
  // no PC, com a máquina carregada, às vezes o jogo vê o botão direito solto no meio (parou de comer antes do fim):
  // segura de novo uma vez, como o jogador faria
  if (!toque && await J(p, () => window.__jogo.vida.fome.f) === 10) {
    console.log('       (parou de comer em ' + await J(p, () => document.querySelector('#comer').firstElementChild.style.width) + '; segurando de novo)');
    await p.mouse.down({ button: 'right' }); await esperar(p, 400);
    await ate(p, () => document.querySelector('#comer').hidden, null, 20000);
    await p.mouse.up({ button: 'right' }); await esperar(p, 300);
  }
  return { comendo, f: await J(p, () => window.__jogo.vida.fome.f), s: await J(p, () => window.__jogo.vida.fome.s) };
}

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => window.__jogo.vida.classico() && window.__jogo.mercado.op.sobrevivencia), `${nome}: mundo novo é o jogo clássico`);
  // ---- folhas caindo sozinhas ----
  // três fileiras de 8 folhas saindo de um tronco: folhas do mundo, folhas com neve do mundo e folhas colocadas pelo jogador.
  // As "do mundo" são montadas aqui e desmarcadas como edição (é o que a geração do mundo deixa)
  const pos = await J(p, () => { const j = window.__jogo.jog; return [Math.floor(j.pos.x), Math.floor(j.pos.z)]; });
  const Y = 80, X0 = pos[0] + 3, Z0 = pos[1] - 6;
  await J(p, ([X0, Y, Z0]) => {
    const J_ = window.__jogo, m = J_.mundo, j = J_.jog;
    j.voando = true; j.pos.x = X0 + 4.5; j.pos.y = Y + 6; j.pos.z = Z0 + 12; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = -0.5;
    for (let dx = -8; dx <= 14; dx++) for (let dz = -8; dz <= 14; dz++) for (let dy = -8; dy <= 8; dy++) if (m.bloco(X0 + dx, Y + dy, Z0 + dz)) m.definir(X0 + dx, Y + dy, Z0 + dz, 0);
    const fileiras = [[0, 7, true], [2, 139, true], [4, 7, false]]; // [dz, folha, do mundo]
    const desmarcar = (x, y, z) => { const cx = Math.floor(x / 16), cz = Math.floor(z / 16), e = m.edicoes.get(cx + ',' + cz); if (e) e.delete((x - cx * 16) + (z - cz * 16) * 16 + y * 256); };
    for (const [dz, f, doMundo] of fileiras) {
      m.definir(X0, Y, Z0 + dz, 6); desmarcar(X0, Y, Z0 + dz);
      for (let i = 1; i <= 8; i++) { m.definir(X0 + i, Y, Z0 + dz, f); if (doMundo) desmarcar(X0 + i, Y, Z0 + dz); }
    }
  }, [X0, Y, Z0]);
  await esperar(p, 1500);
  ok(await J(p, ([X0, Y, Z0]) => { const m = window.__jogo.mundo; return !m.editado(X0 + 3, Y, Z0) && !m.editado(X0 + 3, Y, Z0 + 2) && m.editado(X0 + 3, Y, Z0 + 4); }, [X0, Y, Z0]), `${nome}: fileiras montadas (duas do mundo, uma colocada)`);
  // mexe num bloco perto das folhas (vira ar): a física confere as folhas em volta
  await J(p, ([X0, Y, Z0]) => { const m = window.__jogo.mundo; m.definir(X0 + 5, Y + 1, Z0 + 2, 2); m.definir(X0 + 5, Y + 1, Z0 + 2, 0); }, [X0, Y, Z0]);
  const fileira = (dz) => J(p, ([X0, Y, Z0, dz]) => { const m = window.__jogo.mundo; return Array.from({ length: 8 }, (_, i) => m.bloco(X0 + 1 + i, Y, Z0 + dz)).join(','); }, [X0, Y, Z0, dz]);
  await ate(p, ([X0, Y, Z0]) => { const m = window.__jogo.mundo; return [0, 2].every((dz) => !m.bloco(X0 + 7, Y, Z0 + dz) && !m.bloco(X0 + 8, Y, Z0 + dz)); }, [X0, Y, Z0], 40000);
  await esperar(p, 1000);
  const a1 = await fileira(0), b1 = await fileira(2), c1 = await fileira(4);
  ok(a1 === '7,7,7,7,7,7,0,0', `${nome}: folhas do mundo ficam até 6 passos do tronco; a 7 e a 8 caem (${a1})`);
  ok(b1 === '139,139,139,139,139,139,0,0', `${nome}: folhas com neve também caem longe do tronco (${b1})`);
  ok(c1 === '7,7,7,7,7,7,7,7', `${nome}: folhas colocadas pelo jogador nunca caem (${c1})`);
  await p.screenshot({ path: SAIDA + `/folhas-${nome}-alcance.png` });
  // cortou os troncos: todas as folhas do mundo caem; as colocadas ficam
  await J(p, ([X0, Y, Z0]) => { const m = window.__jogo.mundo; for (const dz of [0, 2, 4]) m.definir(X0, Y, Z0 + dz, 0); }, [X0, Y, Z0]);
  await ate(p, ([X0, Y, Z0]) => { const m = window.__jogo.mundo; for (let i = 1; i <= 6; i++) if (m.bloco(X0 + i, Y, Z0) || m.bloco(X0 + i, Y, Z0 + 2)) return false; return true; }, [X0, Y, Z0], 40000);
  const a2 = await fileira(0), b2 = await fileira(2), c2 = await fileira(4);
  ok(a2 === '0,0,0,0,0,0,0,0' && b2 === '0,0,0,0,0,0,0,0', `${nome}: sem tronco as folhas do mundo caem todas (${a2} | ${b2})`);
  ok(c2 === '7,7,7,7,7,7,7,7', `${nome}: sem tronco as folhas colocadas continuam (${c2})`);
  await p.screenshot({ path: SAIDA + `/folhas-${nome}-sem-tronco.png` });
  // ---- folha da sorte: quebrada com a mão, solta a maçã ----
  // a sorte é sorteada a cada quebra (1 em 200): o teste força a sorte só durante a quebra
  const sorte = [X0 + 30, Y, Z0];
  if (sorte) {
    const c = await palco(p, sorte[0], sorte[1], sorte[2]);
    await J(p, ([x, y, z]) => { const J_ = window.__jogo; J_.mundo.definir(x, y, z, 7); J_.barra[0] = 0; J_.slot = 0; }, sorte);
    await esperar(p, 600);
    await J(p, () => { window.__rnd = Math.random; Math.random = () => 0.001; });
    const s = await quebrarSegurando(p, c);
    ok(s !== null, `${nome}: quebrou a folha com a mão em ${s && s.toFixed(2)} s`);
    const viu = await ate(p, () => window.__jogo.drops.lista().some((d) => d.id === 1017), null, 4000);
    await J(p, () => { if (window.__rnd) Math.random = window.__rnd; });
    ok(viu, `${nome}: a maçã caiu no chão`);
    await p.screenshot({ path: SAIDA + `/folhas-${nome}-maca-no-chao.png` });
    await recolher(p);
    ok(await qtd(p, 1017) === 1, `${nome}: pegou a maçã (${await qtd(p, 1017)})`);
    // ícone da maçã desenhado na barra (não é um quadrado vazio)
    // a maçã entrou na barra (a folha quebrada também pode ter vindo): escolhe a casa dela
    await J(p, () => { const J_ = window.__jogo, i = J_.barra.indexOf(1017); if (i >= 0) J_.slot = i; });
    await esperar(p, 500);
    await p.screenshot({ path: SAIDA + `/folhas-${nome}-barra.png` });
    const cf = await comer(p, toque, 1017);
    ok(cf.comendo && cf.f === 14 && Math.abs(cf.s - 2.4) < 0.3 && await qtd(p, 1017) === 0, `${nome}: comeu a maçã ${toque ? 'tocando' : 'segurando o botão direito'} (fome 10 -> ${cf.f}, saturação ${cf.s.toFixed(1)})`);
  }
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Folhas');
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
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 7: 2 } }));
  ok(await ate(a, () => window.__jogo.mercado.qtd(7) === 2, null, 5000), 'online: a Ana tem 2 folhas');
  // o extra é sorteado a cada quebra (1 em 200): o servidor de teste força a sorte durante esta quebra
  const perto = await J(a, () => { const j = window.__jogo.jog; return [Math.floor(j.pos.x), Math.floor(j.pos.z)]; });
  const Y = 86, alvo = [perto[0] + 6, perto[1] + 6]; // o mundo tem 96 de altura: o palco fica no céu, mas dentro dele
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-sorte', v: 0.001 }));
  // palco só no aparelho (daRede: a sala não fica sabendo e não desfaz o chão de pedra no céu)
  const palcoLocal = ([X, Y, Z]) => { const m = window.__jogo.mundo; for (let dx = -4; dx <= 4; dx++) for (let dz = -3; dz <= 3; dz++) { m.definir(X + dx, Y - 1, Z + dz, 3, true); for (let dy = 0; dy <= 3; dy++) m.definir(X + dx, Y + dy, Z + dz, 0, true); } };
  // vai até lá primeiro e espera o pedaço do mundo carregar (em pedaço não carregado o definir não fica)
  for (const p of [a, bt]) await J(p, ([X, Y, Z]) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = X + 0.5; j.pos.y = Y + 2; j.pos.z = Z + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; }, [alvo[0], Y, alvo[1]]);
  for (const p of [a, bt]) await ate(p, ([X, Z]) => window.__jogo.mundo.chao(X, Z) > 0, alvo, 30000);
  await esperar(a, 1500);
  await J(a, palcoLocal, [alvo[0], Y, alvo[1]]);
  const c = await J(a, ([X, Y, Z]) => { const j = window.__jogo.jog; j.voando = false; j.pos.x = X - 2 + 0.5; j.pos.z = Z + 0.5; j.pos.y = Y + 0.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2; return { x: X - 2, y: Y - 1, z: Z }; }, [alvo[0], Y, alvo[1]]);
  await J(bt, palcoLocal, [alvo[0], Y, alvo[1]]);
  await J(bt, ([X, Y, Z]) => {
    const j = window.__jogo.jog; j.voando = true; j.pos.x = X + 0.5; j.pos.y = Y + 3; j.pos.z = Z + 4.5; j.yaw = 0; j.pitch = -0.6; }, [alvo[0], Y, alvo[1]]);
  await esperar(a, 1000);
  // a Ana põe a folha (mira no chão de pedra e toca, como o jogador) e quebra com a mão
  await J(a, () => { const g = window.__jogo; g.barra[0] = 7; g.slot = 0; });
  let pos = false;
  for (let i = 0; i < 4 && !pos; i++) {
    await J(a, (c) => { const g = window.__jogo, cam = g.camera, j = g.jog; j.yaw = -Math.PI / 2; j.pitch = -Math.atan2(cam.position.y - (c.y + 1), (c.x + 2.5) - cam.position.x); }, c);
    await esperar(a, 250); await J(a, () => window.__jogo.usar(null)); await esperar(a, 500);
    pos = await J(a, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === 7, c);
  }
  if (!pos) console.log('       (diagnóstico) folha:', JSON.stringify(await J(a, (c) => { const g = window.__jogo, m = g.mundo, j = g.jog; return { alvo: m.bloco(c.x + 2, c.y + 1, c.z), chao: m.bloco(c.x + 2, c.y, c.z), jog: [j.pos.x - c.x, j.pos.y - c.y, j.pos.z - c.z].map((v) => +v.toFixed(2)), mao: g.barra[0], qtd: g.mercado.qtd(7), aviso: document.querySelector('#aviso').textContent }; }, c)));
  ok(pos && await ate(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === 7, c, 6000), 'online: a Ana pôs a folha e o Beto viu');
  await J(a, () => { const g = window.__jogo; g.barra[0] = 0; });
  const s = await quebrarSegurando(a, c);
  ok(s !== null && await ate(bt, (c) => !window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c, 6000), `online: quebrou a folha com a mão (${s && s.toFixed(2)} s) e ela sumiu para o Beto`);
  ok(await ate(bt, () => window.__jogo.drops.lista().some((d) => d.id === 1017), null, 6000), 'online: a maçã que caiu aparece para o Beto');
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-sorte' }));
  await recolher(a); await esperar(a, 1500);
  ok(await qtd(a, 1017) === 1 && await qtd(a, 7) === 1, `online: a sala deu a maçã e não a folha (maçã ${await qtd(a, 1017)}, folhas ${await qtd(a, 7)})`);
  const r = await comer(a, true, 1017);
  await esperar(a, 1500);
  ok(r.f === 14 && await qtd(a, 1017) === 0, `online: comeu a maçã (fome 10 -> ${r.f}) e a sala tirou da mochila`);
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
