// Jogo clássico: poções. Frascos e suporte de poções criados na bancada (pela tela de receitas), colocar o suporte,
// encher o frasco na água, abrir o suporte, pôr fungo-de-brasa + 3 frascos com água + cristal de brasa (cliques nos
// espaços), esperar (uma vez de verdade, 20 s; nas outras o teste adianta a hora do suporte), tirar as poções;
// beber rapidez (anda mais rápido), força (+3 no golpe) e cura (a vida volta), o fungo só pega na areia-cinza,
// quebrar o suporte com coisas dentro derruba tudo no chão.
// Computador e celular/tablet sem internet (a janela do suporte cabe na tela); online (2 jogadores) os dois usam o
// mesmo suporte e beber gasta a poção na sala.
// Uso: (cd public && python3 -m http.server 8765), `npm run dev:sala` e `npm run dev` (8788), e
//   node testes/teste-pocoes.mjs        (PARTES=pc,toque,online)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:8765', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let falhas = 0; const erros = [];
const PARTES = (process.env.PARTES || 'pc,toque,online').split(',');
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(100); }
  return false;
}
const SUP = 200, FUNGO = 201, VIDRO = 9, PEDREGULHO = 20, CRISTAL = 1132, ACUCAR = 1011, MELANCIA = 1013, AGUA = 5, AREIA_CINZA = 199, VARA = 1145;
const FRASCO = 1134, FRASCO_AGUA = 1135, TURVA = 1136, RAPIDEZ = 1137, FORCA = 1140, CURA = 1143;
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
const dar = (p, id, n) => J(p, ([id, n]) => window.__jogo.mercado.mexer({ t: 'pegar', id, n }, true), [id, n]);
async function mundo(ctx, toque) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404/.test(m.text())) erros.push(m.text()); });
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  if (toque) await p.tap('#bt-sozinho'); else await p.click('#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])');
  if (toque) await p.tap('#m-novo button[type=submit]'); else await p.click('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 2500);
  await J(p, () => { window.__jogo.vida.protegido = 999; window.__jogo.dia = 0.3; });
  return p;
}
// um chão de pedra lá no alto (igual em qualquer semente)
const palco = (p, c = null) => p.evaluate((c) => {
  const j = window.__jogo.jog, m = window.__jogo.mundo;
  const x0 = c ? c[0] : Math.floor(j.pos.x), z0 = c ? c[2] : Math.floor(j.pos.z), y0 = c ? c[1] : 60;
  for (let dx = -8; dx <= 8; dx++) for (let dz = -8; dz <= 8; dz++) {
    m.definir(x0 + dx, y0 - 1, z0 + dz, 3); m.definir(x0 + dx, y0, z0 + dz, 3);
    for (let dy = 1; dy <= 20; dy++) m.definir(x0 + dx, y0 + dy, z0 + dz, 0);
  }
  j.voando = false; j.pos.x = x0 + 0.5; j.pos.y = y0 + 1; j.pos.z = z0 + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = 0.6;
  return [x0, y0, z0];
}, c);
// fica de frente para o lugar do alvo (2 blocos à frente, na altura dos pés)
const olharAlvo0 = (p, c) => J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x + 0.5; j.pos.y = y + 1; j.pos.z = z + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = -0.48; }, c);
// espera uns quadros do jogo (aparelho lento: a câmera só vai para o lugar novo no quadro seguinte)
const quadros = (p, n = 3) => J(p, (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const olharAlvo = async (p, c) => { await olharAlvo0(p, c); await quadros(p); await olharAlvo0(p, c); };
const acharPerto = (p, c, b) => J(p, ([x, y, z, b]) => { const m = window.__jogo.mundo; for (let dy = 0; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) for (let dz = -5; dz <= 1; dz++) if (m.bloco(x + dx, y + dy, z + dz) === b) return [x + dx, y + dy, z + dz]; return null; }, [...c, b]);
const segurar = (p, id) => J(p, (id) => { const J_ = window.__jogo, i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; return i; }, id);
const alvo = (p, c, b) => J(p, ([x, y, z, b]) => window.__jogo.mundo.definir(x, y + 1, z - 2, b), [...c, b]);
const espaco = (p, id) => J(p, (id) => window.__jogo.inv.s.findIndex((s) => s && s.id === id), id);
const rotulo = (p, i) => J(p, (i) => document.querySelector(`#suporte-painel .slot-inv[data-l=p][data-i="${i}"]`)?.getAttribute('aria-label') || '', i);
// o suporte aberto, com o tempo que passou (o mesmo que a tela mostra)
const estado = (p) => J(p, async () => {
  const { avancar } = await import('/js/pocoes-regras.js');
  const g = window.__jogo, s = g.suportes.get(g.suporteAberto.k);
  if (!s) return null;
  const v = { ...s, e: s.e && [...s.e], c: s.c && [...s.c], f: [...s.f] }; avancar(v, Date.now()); return v;
});
// adianta o relógio do suporte aberto (como se tivessem passado `s` segundos)
const adiantar = (p, s) => J(p, (s) => { const g = window.__jogo, f = g.suportes.get(g.suporteAberto.k); f.t -= s * 1000; }, s);
// clica (ou toca) numa pilha da mochila e depois num espaço do suporte
async function porNoSuporte(p, id, i, toque = false) {
  const k = await espaco(p, id);
  if (k < 0) return false;
  const c = toque ? (s) => p.tap(s) : (s) => p.click(s);
  await c(`#grade .slot-inv[data-l=s][data-i="${k}"]`); await esperar(p, 150);
  await c(`#suporte-painel .slot-inv[data-l=p][data-i="${i}"]`); await esperar(p, 250);
  return true;
}
const tirar = async (p, i, toque = false) => { if (toque) await p.tap(`#suporte-painel .slot-inv[data-l=p][data-i="${i}"]`); else await p.click(`#suporte-painel .slot-inv[data-l=p][data-i="${i}"]`); await esperar(p, 250); };
// bebe a poção na mão: segura o botão direito (PC) até a barrinha acabar
async function beberPC(p, id) {
  await segurar(p, id); await J(p, () => { window.__jogo.jog.pitch = 1.4; }); await esperar(p, 200); // olhando para o céu: mirando o suporte ou a água, tocar abre ou enche em vez de beber (como no clássico)
  // o clique prende o mouse na tela (como o jogador faz)
  await p.mouse.move(640, 400);
  if (!(await J(p, () => !!document.pointerLockElement))) { await p.mouse.down(); await p.mouse.up(); }
  await ate(p, () => !!document.pointerLockElement, null, 5000);
  // aparelho lento: se o primeiro aperto se perdeu, solta e segura de novo (até 3 vezes), como o jogador faria
  let barrinha = false;
  for (let i = 0; i < 3 && !barrinha; i++) {
    if (i) { await p.mouse.up({ button: 'right' }); await esperar(p, 300); }
    await p.mouse.down({ button: 'right' }); await esperar(p, 600);
    barrinha = await p.isVisible('#comer');
  }
  await ate(p, (id) => window.__jogo.mercado.qtd(id) === 0, id, 30000); // aparelho lento: o tempo de beber é do jogo
  if (await qtd(p, id)) console.log('  (beber parou: ' + JSON.stringify(await J(p, () => ({ trava: !!document.pointerLockElement, pausado: window.__jogo.pausado, pausa: !document.querySelector('#pausa').hidden, comer: !document.querySelector('#comer').hidden, mao: window.__jogo.barra[0] }))) + ')');
  await p.mouse.up({ button: 'right' }); await esperar(p, 300);
  return barrinha;
}
// anda para a frente (tecla W) numa faixa livre do palco e devolve a velocidade (blocos por segundo) que o jogo deu
// ao jogador já embalado: medir a distância andada em 1 s depende de quantos quadros o aparelho lento consegue mostrar
async function andar1s(p, c) {
  await J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x + 5.5; j.pos.y = y + 1; j.pos.z = z + 7.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = 0; }, c);
  await esperar(p, 400);
  await p.keyboard.down('KeyW'); await esperar(p, 700);
  const v = await J(p, () => new Promise((r) => { let k = 0, m = 0; const f = () => { const j = window.__jogo.jog; m = Math.max(m, Math.hypot(j.vel.x, j.vel.z)); if (++k >= 8) r(m); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  await p.keyboard.up('KeyW'); await esperar(p, 300);
  return v;
}

// ================= computador, sem internet =================
if (PARTES.includes('pc')) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await mundo(ctx, false);
  ok(await J(p, () => window.__jogo.vida.classico()), 'mundo novo é o jogo clássico');
  const c = await palco(p); await esperar(p, 600);

  // frascos e suporte na bancada (pela tela de receitas)
  await dar(p, VIDRO, 3); await dar(p, PEDREGULHO, 3); await dar(p, VARA, 1); await esperar(p, 200);
  await alvo(p, c, 34); await olharAlvo(p, c); await esperar(p, 400); await segurar(p, VIDRO);
  await J(p, () => window.__jogo.usar(null)); await esperar(p, 500);
  ok(await p.isVisible('#inventario') && (await p.textContent('#inv-titulo')) === 'Bancada', 'tocou na bancada: abriu a bancada');
  for (const r of ['frasco', 'suporte-pocoes']) {
    await p.click('#inv-livro:visible, #abas-inv [data-aba=criar]:visible'); await esperar(p, 300);
    await p.click(`.receita[data-receita=${r}]`); await esperar(p, 400);
    await p.click('#inv-saida'); await esperar(p, 400);
  }
  await p.keyboard.press('Escape'); await esperar(p, 300);
  ok(await qtd(p, FRASCO) === 3 && await qtd(p, VIDRO) === 0, `criou 3 frascos com 3 vidros (${await qtd(p, FRASCO)})`);
  ok(await qtd(p, SUP) === 1 && await qtd(p, PEDREGULHO) === 0 && await qtd(p, VARA) === 0, 'criou o suporte de poções (vara de brasa + 3 pedregulhos)');

  // encher os frascos: água no chão bem na frente
  await alvo(p, c, 0);
  await J(p, ([x, y, z]) => { for (let dz = -1; dz >= -3; dz--) window.__jogo.mundo.definir(x, y, z + dz, 5); }, c);
  await olharAlvo(p, c); await esperar(p, 400); await segurar(p, FRASCO);
  for (let k = 0; k < 3; k++) { await J(p, () => window.__jogo.usar(null)); await esperar(p, 300); }
  ok(await qtd(p, FRASCO_AGUA) === 3 && await qtd(p, FRASCO) === 0, `encheu os 3 frascos na água (${await qtd(p, FRASCO_AGUA)} com água)`);
  await J(p, ([x, y, z]) => { for (let dz = -1; dz >= -3; dz--) window.__jogo.mundo.definir(x, y, z + dz, 3); }, c); await esperar(p, 300);

  // colocar o suporte e abrir
  await olharAlvo(p, c); await esperar(p, 300); await segurar(p, SUP);
  await J(p, () => window.__jogo.usar(null)); await esperar(p, 400);
  const onde = await acharPerto(p, c, SUP);
  ok(!!onde && await qtd(p, SUP) === 0, `colocou o suporte (${onde})`);
  await J(p, () => window.__jogo.usar(null)); await ate(p, () => !!document.querySelector('#suporte-painel'), null, 4000);
  ok((await p.textContent('#inv-titulo')) === 'Suporte de poções' && await p.isVisible('#suporte-painel'), 'tocou no suporte: abriu o suporte de poções');
  ok(await J(p, () => document.querySelectorAll('#suporte-painel .slot-inv[data-l=p]').length) === 5, 'o suporte tem 5 espaços');

  // fungo + 3 frascos com água + cristal, pelos cliques
  await dar(p, FUNGO, 1); await dar(p, CRISTAL, 1); await esperar(p, 300);
  await J(p, () => window.__jogo.abrirInventario('mochila')); await esperar(p, 200);
  await porNoSuporte(p, FUNGO, 0);
  for (const i of [2, 3, 4]) await porNoSuporte(p, FRASCO_AGUA, i);
  await porNoSuporte(p, CRISTAL, 1);
  ok(await qtd(p, FUNGO) === 0 && await qtd(p, FRASCO_AGUA) === 0 && await qtd(p, CRISTAL) === 0, 'pôs o fungo, os 3 frascos com água e o cristal');
  let s = await estado(p);
  ok(s && s.b === 1 && s.q === 19 && !s.c, `o suporte começou a fazer (fogo ${s && s.q}/20)`);
  // a espera de verdade: 20 s, a barrinha anda
  await esperar(p, 6000);
  const bolhas = await J(p, () => parseFloat(document.querySelector('#suporte-painel .sup-bolhas i').style.height) || 0);
  ok(bolhas > 15 && bolhas < 60 && await J(p, () => document.querySelector('#suporte-painel').classList.contains('fazendo')), `a barrinha anda (${bolhas}%)`);
  await p.screenshot({ path: SAIDA + '/pocoes-pc-fazendo.png' });
  ok(await ate(p, () => /Poção turva/.test(document.querySelector('#suporte-painel .slot-inv[data-l=p][data-i="4"]')?.getAttribute('aria-label') || ''), null, 17000), 'depois de 20 s os frascos viraram poção turva');
  ok(/Vazio|Ingrediente/.test(await rotulo(p, 0)), 'o fungo foi gasto');
  await p.screenshot({ path: SAIDA + '/pocoes-pc-suporte.png' });
  for (const i of [2, 3, 4]) await tirar(p, i);
  ok(await qtd(p, TURVA) === 3, 'tirou as 3 poções turvas');

  // açúcar = rapidez, cristal = força, fatia de melancia = cura (o teste adianta o relógio do suporte)
  await dar(p, ACUCAR, 1); await dar(p, CRISTAL, 1); await dar(p, MELANCIA, 1); await esperar(p, 300);
  await J(p, () => window.__jogo.abrirInventario('mochila')); await esperar(p, 200);
  for (const [ing, faz] of [[ACUCAR, RAPIDEZ], [CRISTAL, FORCA], [MELANCIA, CURA]]) {
    await porNoSuporte(p, TURVA, 2); await porNoSuporte(p, ing, 0);
    await adiantar(p, 21);
    await ate(p, (faz) => window.__jogo.suportes.size && document.querySelector('#suporte-painel .slot-inv[data-l=p][data-i="2"]')?.title !== 'Poção turva', faz, 2000);
    await tirar(p, 2);
    ok(await qtd(p, faz) === 1, `ingrediente ${ing}: saiu a poção ${faz}`);
  }
  await p.keyboard.press('Escape'); await esperar(p, 300);

  // beber rapidez: anda mais rápido
  const antes = await andar1s(p, c);
  ok(await beberPC(p, RAPIDEZ), 'segurando o botão direito: aparece a barrinha de beber');
  ok(await qtd(p, RAPIDEZ) === 0 && await qtd(p, FRASCO) === 1, 'bebeu a rapidez e voltou o frasco vazio');
  ok(await J(p, () => !!window.__jogo.vida.efeitos.rapidez && window.__jogo.vida.rapidez() > 1.19), 'efeito de rapidez (fator ' + await J(p, () => window.__jogo.vida.rapidez()) + ')');
  ok(await p.isVisible('#efeitos') && /Rapidez/.test(await p.textContent('#efeitos')), 'a rapidez aparece no canto (#efeitos)');
  const depois = await andar1s(p, c);
  ok(depois > antes * 1.05, `anda mais rápido: ${antes.toFixed(2)} -> ${depois.toFixed(2)} blocos por segundo`);
  // força
  await beberPC(p, FORCA);
  ok(await J(p, () => window.__jogo.vida.forca()) === 3 && await qtd(p, FRASCO) === 2, 'bebeu a força: +3 no golpe');
  await J(p, () => { window.__jogo.jog.pitch = 0; }); await esperar(p, 400);
  await p.screenshot({ path: SAIDA + '/pocoes-pc-efeitos.png' });
  ok(/Força/.test(await p.textContent('#efeitos')), 'a força aparece no canto');
  // cura com a vida baixa
  await J(p, () => { const v = window.__jogo.vida; v.fome.f = 10; v.fome.s = 0; v.protegido = 0; v.dano(10); v.protegido = 999; /* com fome a vida não volta sozinha */ });
  const v0 = await J(p, () => window.__jogo.vida.atual);
  await beberPC(p, CURA);
  const v1 = await J(p, () => window.__jogo.vida.atual);
  ok(v1 === v0 + 4, `bebeu a cura: a vida voltou 4 (${v0} -> ${v1})`);

  // fungo só pega na areia-cinza
  await dar(p, FUNGO, 2); await esperar(p, 200);
  const chao = (b) => J(p, ([x, y, z, b]) => { for (let dx = -2; dx <= 2; dx++) for (let dz = -4; dz <= 0; dz++) if (dx || dz) window.__jogo.mundo.definir(x + 3 + dx, y, z + dz, b); }, [...c, b]);
  const c3 = [c[0] + 3, c[1], c[2]];
  await chao(1); await olharAlvo(p, c3); await esperar(p, 400); await segurar(p, FUNGO);
  await J(p, () => window.__jogo.usar(null));
  await ate(p, () => /areia-cinza/.test(document.querySelector('#aviso')?.textContent || ''), null, 4000);
  const av = await J(p, () => document.querySelector('#aviso')?.textContent || '');
  ok(!(await acharPerto(p, c3, FUNGO)) && await qtd(p, FUNGO) === 2 && /areia-cinza/.test(av), `fungo na grama: não pegou ("${av}")`);
  await chao(AREIA_CINZA); await esperar(p, 300);
  await J(p, () => window.__jogo.usar(null)); await esperar(p, 400);
  ok(!!(await acharPerto(p, c3, FUNGO)) && await qtd(p, FUNGO) === 1, 'fungo na areia-cinza: pegou');

  // quebrar o suporte com coisa dentro: cai tudo no chão
  await olharAlvo(p, c); await esperar(p, 300);
  await J(p, () => window.__jogo.usar(null)); await ate(p, () => !!document.querySelector('#suporte-painel'), null, 4000);
  await porNoSuporte(p, FUNGO, 0);
  ok(await ate(p, () => /Fungo/.test(document.querySelector('#suporte-painel .slot-inv[data-l=p][data-i="0"]')?.getAttribute('aria-label') || ''), null, 3000), 'pôs o fungo de volta no suporte');
  await p.keyboard.press('Escape'); await esperar(p, 300);
  await dar(p, 1001, 1); await esperar(p, 200); await segurar(p, 1001); await olharAlvo(p, c);
  await J(p, async ([x, y, z]) => { for (let k = 0; k < 30 && window.__jogo.mundo.bloco(x, y, z); k++) { window.__jogo.quebrar(null); await new Promise((r) => setTimeout(r, 260)); } }, onde);
  await esperar(p, 700);
  const noChao = await J(p, () => window.__jogo.drops.lista().map((d) => d.id).sort());
  ok(noChao.includes(SUP) && noChao.includes(FUNGO), `quebrou o suporte: ele e o fungo caíram no chão (${noChao})`);
  ok(await J(p, () => window.__jogo.suportes.size) === 0, 'o suporte saiu da lista');
  await ctx.close();
}

// ================= toque, sem internet: a janela do suporte cabe na tela =================
for (const [nome, dev] of PARTES.includes('toque') ? [['celular-deitado', devices['iPhone 13 landscape']], ['tablet-em-pe', devices['iPad (gen 7)']], ['tablet-deitado', devices['iPad (gen 7) landscape']]] : []) {
  const ctx = await b.newContext({ ...dev });
  const p = await mundo(ctx, true);
  const c = await palco(p); await esperar(p, 600);
  await dar(p, FUNGO, 1); await dar(p, FRASCO_AGUA, 1); await esperar(p, 200);
  await alvo(p, c, SUP); await olharAlvo(p, c); await esperar(p, 400);
  await J(p, () => window.__jogo.usar(null)); await ate(p, () => !!document.querySelector('#suporte-painel'), null, 4000);
  ok(await p.isVisible('#suporte-painel'), `${nome}: abriu o suporte`);
  await porNoSuporte(p, FUNGO, 0, true); await porNoSuporte(p, FRASCO_AGUA, 3, true);
  ok(await qtd(p, FUNGO) === 0 && await qtd(p, FRASCO_AGUA) === 0, `${nome}: tocou e pôs o fungo e o frasco`);
  const fora = await J(p, () => {
    const dentro = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; };
    const l = [...document.querySelectorAll('#suporte-painel .slot-inv[data-l=p]'), ...document.querySelectorAll('#inventario .inv-topo button, #inventario .caixa > button, #inv-fechar')].filter((el) => el.offsetParent);
    return { n: l.length, fora: l.filter((el) => !dentro(el)).map((el) => (el.id || el.className) + ' ' + JSON.stringify(el.getBoundingClientRect())) };
  });
  ok(fora.n >= 6 && !fora.fora.length, `${nome}: os 5 espaços do suporte e os botões cabem na tela (${fora.n} coisas; fora: ${fora.fora.join(', ') || 'nada'})`);
  await p.screenshot({ path: SAIDA + `/pocoes-${nome}.png` });
  await tirar(p, 3, true);
  ok(await qtd(p, FRASCO_AGUA) === 1, `${nome}: tocou e tirou o frasco`);
  await ctx.close();
}

// ================= online: o suporte é do mundo (os dois usam o mesmo) =================
if (PARTES.includes('online')) {
  const letras = () => Array.from({ length: 6 }, () => 'bdgkmvwxyz'[Math.floor(Math.random() * 10)]).join('');
  const sfx = letras();
  async function pagina(nome, toque) {
    const ctx = await b.newContext(toque ? { ...devices['Galaxy Tab S4'] } : { viewport: { width: 1100, height: 720 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(nome + ' ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404|Bad Request/.test(m.text())) erros.push(nome + ' ' + m.text()); });
    await p.goto(ONLINE + '/#teste');
    return p;
  }
  async function conta(p, nome) {
    await p.click('#bt-criar-conta'); await p.fill('#c-nome', nome); await p.fill('#c-senha', 'senha123');
    if (await p.isVisible('#c-adulto-ok')) await p.check('#c-adulto-ok');
    await p.click('#c-ok');
    await p.waitForSelector('#m-jogos:not([hidden]), #m-mundos:not([hidden])', { timeout: 90000 }); if (await p.isVisible('#m-jogos')) await p.click('.jogo[data-jogo=pradaria]');
    await p.waitForSelector('#m-mundos:not([hidden])', { timeout: 90000 });
  }
  const comecar = (p, itens) => J(p, (itens) => window.__jogo.sala.enviar({ t: 'teste-dar', itens }), itens);
  const a = await pagina('Ana');
  await conta(a, 'Ana' + sfx);
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Pocoes');
  await a.click('#m-novo button[type=submit]');
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 2500);
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', true);
  await conta(bt, 'Beto' + sfx);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 2500);
  for (const p of [a, bt]) await J(p, () => { window.__jogo.vida.protegido = 999; window.__jogo.dia = 0.3; });
  ok(await J(a, () => window.__jogo.vida.classico()), 'online: o mundo é clássico');
  const c = await palco(a); await esperar(a, 800); await palco(bt, c);
  await comecar(a, { [SUP]: 1, [FUNGO]: 1, [FRASCO_AGUA]: 1, [CRISTAL]: 1 });
  await comecar(bt, { [FRASCO_AGUA]: 1, [RAPIDEZ]: 1 });
  ok(await ate(a, () => window.__jogo.mercado.qtd(200) === 1, null, 6000) && await ate(bt, () => window.__jogo.mercado.qtd(1137) === 1, null, 6000), 'online: os dois começaram com as coisas');
  // Ana coloca o suporte; o Beto vê no mesmo lugar
  await olharAlvo(a, c); await esperar(a, 400); await segurar(a, SUP);
  await J(a, () => window.__jogo.usar(null)); await esperar(a, 1200);
  const sa = await acharPerto(a, c, SUP);
  ok(!!sa && await ate(bt, (sa) => window.__jogo.mundo.bloco(...sa) === 200, sa, 5000), 'online: o Beto vê o suporte da Ana no mesmo lugar ' + JSON.stringify(sa));
  await J(a, () => window.__jogo.usar(null)); await esperar(a, 800);
  ok(await a.isVisible('#suporte-painel'), 'online: Ana abriu o suporte');
  await porNoSuporte(a, FUNGO, 0); await porNoSuporte(a, FRASCO_AGUA, 2); await porNoSuporte(a, CRISTAL, 1); await esperar(a, 1000);
  ok(await qtd(a, FUNGO) === 0 && await qtd(a, FRASCO_AGUA) === 0 && await qtd(a, CRISTAL) === 0, 'online: Ana pôs fungo, frasco e cristal (a sala confirmou)');
  // o Beto abre o mesmo suporte e vê; põe o frasco dele e a Ana vê
  await J(bt, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x + 0.5; j.pos.y = y + 1; j.pos.z = z + 2.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = -0.48; }, [sa[0], sa[1] - 1, sa[2]]);
  await esperar(bt, 600);
  await J(bt, (sa) => window.__jogo.abrirSuporte(...sa), sa); await esperar(bt, 1200);
  ok(await bt.isVisible('#suporte-painel'), 'online: o Beto abriu o mesmo suporte');
  ok(await ate(bt, () => /Fungo/.test(document.querySelector('#suporte-painel .slot-inv[data-l=p][data-i="0"]')?.getAttribute('aria-label') || '') && /Frasco com água|Poção turva/.test(document.querySelector('#suporte-painel .slot-inv[data-l=p][data-i="2"]')?.getAttribute('aria-label') || ''), null, 4000), 'online: o Beto vê o fungo e o frasco da Ana');
  await porNoSuporte(bt, FRASCO_AGUA, 3, true); await esperar(bt, 1000);
  ok(await qtd(bt, FRASCO_AGUA) === 0, 'online: o Beto pôs o frasco dele');
  ok(await ate(a, () => /Frasco com água|Poção turva/.test(document.querySelector('#suporte-painel .slot-inv[data-l=p][data-i="3"]')?.getAttribute('aria-label') || ''), null, 4000), 'online: a Ana vê o frasco do Beto');
  await a.screenshot({ path: SAIDA + '/pocoes-online-ana.png' });
  await bt.screenshot({ path: SAIDA + '/pocoes-online-beto.png' });
  await bt.tap('#suporte-painel .slot-inv[data-l=p][data-i="3"]'); await esperar(bt, 1200);
  ok(await qtd(bt, FRASCO_AGUA) === 1 || await qtd(bt, TURVA) === 1, 'online: o Beto tirou o frasco de volta (a sala deu para ele)');
  await bt.keyboard.press('Escape'); await esperar(bt, 300);
  // beber online: um toque com a poção na mão, a sala tira a poção e devolve o frasco
  await segurar(bt, RAPIDEZ); await J(bt, () => { window.__jogo.jog.pitch = 1.2; }); await esperar(bt, 300);
  { const vp = bt.viewportSize(); await bt.touchscreen.tap(vp.width / 2, vp.height / 2); } await esperar(bt, 400);
  ok(await ate(bt, () => window.__jogo.mercado.qtd(1137) === 0 && !!window.__jogo.vida.efeitos.rapidez, null, 20000), 'online: o Beto bebeu a rapidez');
  await esperar(bt, 800);
  await comecar(bt, {}); // a sala manda a mochila dela de volta
  await esperar(bt, 1500);
  ok(await qtd(bt, RAPIDEZ) === 0 && await qtd(bt, FRASCO) === 1, `online: na sala a poção saiu e o frasco voltou (${await qtd(bt, RAPIDEZ)} poções, ${await qtd(bt, FRASCO)} frasco)`);
  ok(await qtd(bt, FRASCO_AGUA) + await qtd(bt, TURVA) === 1, 'online: na sala o Beto ficou com o frasco que tirou do suporte');
  await bt.context().close();
  await a.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
