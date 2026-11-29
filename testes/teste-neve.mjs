// Neve, gelo e arenito como no clássico (o mundo base tem os três: montanha, taiga, mar gelado, praia e deserto).
// Grama com neve dá terra; bloco de neve só dá algo com pá (4 bolas de neve, e 4 bolas fazem o bloco); gelo quebrado
// não dá nada e vira água (fora do Mundo de Brasa e com algo embaixo); arenito só cai com picareta e sai de 4 areias; no gelo o jogador escorrega.
// Regras no node, tablet (toques) e PC (mouse e teclado) sem internet, e online (2 jogadores, a sala confere).
// Uso: (cd public && python3 -m http.server 8765), `npm run dev:sala` e `npm run dev` (8788), e
//   node testes/teste-neve.mjs        (PARTES=regras,tablet,pc,online)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { BLOCOS, INVENTARIO, ITENS } from '../public/js/blocos.js';
import { tempoQuebrar } from '../public/js/quebra-regras.js';
import { oQueCai, geloViraAgua, receitasDoMundo, guardavel } from '../public/js/receitas.js';
import { NIVEL_MAR } from '../public/js/gerador.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const GRAMA_NEVE = 137, GELO = 138, BLOCO_NEVE = 140, ARENITO = 146, ENTALHADO = 147, BOLA = 1014, AREIA = 4, TERRA = 2;
const PICARETA = 1001, PA = 1005;

if (PARTES.includes('regras')) {
  ok(BLOCOS[GRAMA_NEVE].nome === 'Grama com neve', 'a grama com neve se chama assim (antes era só "Neve")');
  ok([BLOCO_NEVE, GELO, ARENITO, ENTALHADO].every((b) => INVENTARIO.includes(b)), 'bloco de neve, gelo e os arenitos estão no inventário do criativo');
  ok(ITENS[BOLA] && ITENS[BOLA].nome === 'Bola de neve' && guardavel(BOLA), 'a bola de neve é um item guardável');
  const cai = (b, m) => JSON.stringify(oQueCai(b, 1, 2, 3, true, m, true));
  ok(cai(GRAMA_NEVE, 0) === JSON.stringify([[TERRA, 1]]), 'grama com neve dá terra (como a grama)');
  ok(cai(BLOCO_NEVE, 0) === '[]' && cai(BLOCO_NEVE, PA) === JSON.stringify([[BOLA, 4]]), 'bloco de neve: com a mão nada; com pá 4 bolas de neve');
  ok(cai(GELO, 0) === '[]' && cai(GELO, PICARETA) === '[]', 'gelo quebrado não dá nada');
  ok(geloViraAgua(GELO, 0, 3) && geloViraAgua(GELO, 0, undefined) && !geloViraAgua(GELO, 0, 0) && !geloViraAgua(GELO, 40000, 3) && !geloViraAgua(3, 0, 3),
    'gelo quebrado vira água (não com vazio embaixo, nem no Mundo de Brasa)');
  ok(cai(ARENITO, 0) === '[]' && cai(ARENITO, PICARETA) === JSON.stringify([[ARENITO, 1]]) && cai(ENTALHADO, PICARETA) === JSON.stringify([[ENTALHADO, 1]]), 'arenito: com a mão nada; com picareta volta');
  const t = (b, m) => tempoQuebrar(b, m, BLOCOS[b]);
  ok(Math.abs(t(GRAMA_NEVE, 0) - t(1, 0)) < 1e-9 && t(GRAMA_NEVE, PA) < t(GRAMA_NEVE, 0), `grama com neve quebra como a grama (mão ${t(GRAMA_NEVE, 0).toFixed(2)} s, pá ${t(GRAMA_NEVE, PA).toFixed(2)} s)`);
  ok(t(ARENITO, PICARETA) < 1 && t(ARENITO, 0) > 3 && t(GELO, PICARETA) < t(GELO, 0) && t(BLOCO_NEVE, PA) < t(BLOCO_NEVE, 0), `ferramentas certas: arenito picareta ${t(ARENITO, PICARETA).toFixed(2)} s (mão ${t(ARENITO, 0).toFixed(2)} s), gelo picareta, neve pá`);
  const ids = new Set(receitasDoMundo(normalizarOpcoes(PADRAO_NOVO)).map((r) => r.id));
  ok(ids.has('arenito') && ids.has('bloco-neve'), 'as receitas do arenito e do bloco de neve estão no jogo base');
  const op = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true }));
  const e = normalizar({ ...estadoNovo(op), itens: { [AREIA]: 4, [BOLA]: 4 } }, op);
  ok(aplicar(e, op, { t: 'criar', r: 'arenito' }).ok && e.itens[ARENITO] === 1 && !e.itens[AREIA], 'servidor: 4 areias = 1 arenito');
  ok(aplicar(e, op, { t: 'criar', r: 'bloco-neve' }).ok && e.itens[BLOCO_NEVE] === 1 && !e.itens[BOLA], 'servidor: 4 bolas de neve = 1 bloco de neve');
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
    // limpa até 8 acima: pedrisco, areia e cascalho de cima caíam no buraco e tapavam a mira (ou o lugar do gelo)
    for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 8; dy++) for (let dz = -1; dz <= 1; dz++) if (m.bloco(x + dx, y + dy, z + dz)) m.definir(x + dx, y + dy, z + dz, 0);
    for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) if (m.bloco(x + dx, y + dy, z) !== 3) m.definir(x + dx, y + dy, z, 3); // chão de pedra até o alvo (o terreno podia ter buraco ou água bem ali)
    j.voando = false; j.pos.x = x + 0.5; j.pos.z = z + 0.5; j.pos.y = y + 1.05; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = -Math.PI / 2;
    // morador da vila ou bicho parado na frente: o toque conversa com ele (ou bate) em vez de quebrar. Manda para longe.
    for (const q of [...(J_.aldeoes ? J_.aldeoes.lista : []), ...(J_.bichos ? J_.bichos.lista : [])]) if (q && Math.hypot(q.x - x - 2, q.z - z) < 6) { q.x += 30; q.z += 30; }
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
  await p.screenshot({ path: SAIDA + '/neve-colocar-falhou.png' });
  return false;
}
// segura o "quebrar" até o bloco sumir (no clássico quebrar é segurar); devolve os segundos ou null
async function quebrarSegurando(p, c, alto = 1.5) {
  return J(p, async ([c, alto]) => {
    const J_ = window.__jogo, t0 = performance.now();
    while (performance.now() - t0 < 30000) {
      const cam = J_.camera; J_.jog.pitch = -Math.atan2(cam.position.y - (c.y + alto), (c.x + 2.5) - cam.position.x);
      J_.quebrar(null); await new Promise((r) => setTimeout(r, 50));
      const v = J_.mundo.bloco(c.x + 2, c.y + 1, c.z);
      if (!v || v === 5) return (performance.now() - t0) / 1000; // gelo vira água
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
  // fecha pelo botão Fechar e espera fechar de verdade (com a mochila aberta o jogo fica parado e nada quebra)
  if (toque) await p.tap('#inventario [data-fechar]'); else await p.click('#inventario [data-fechar]');
  await p.waitForFunction(() => document.querySelector('#inventario').hidden && !window.__jogo.pausado, null, { timeout: 5000 }).catch(() => {});
  await esperar(p, 300);
}
// bloco b na frente (x+2, y+1, z) e quebra segurando com a ferramenta `mao`; devolve os segundos (tenta mirar 2 vezes)
let ultimoC = null;
async function quebrarCom(p, b, mao) {
  const c = ultimoC = await chao(p);
  await J(p, ([c, b, mao]) => { const J_ = window.__jogo; J_.mundo.definir(c.x + 2, c.y + 1, c.z, b); J_.barra[0] = mao; J_.slot = 0; }, [c, b, mao]); await esperar(p, 600);
  let s = await quebrarSegurando(p, c);
  if (s === null) { await esperar(p, 500); s = await quebrarSegurando(p, c); }
  if (s === null) console.log('  (diagnóstico) não quebrou:', JSON.stringify(await J(p, (c) => { const J_ = window.__jogo, j = J_.jog; return { bloco: J_.mundo.bloco(c.x + 2, c.y + 1, c.z), pausado: J_.pausado, janelas: [...document.querySelectorAll('.janela')].filter((e) => !e.hidden).map((e) => e.id), pos: [j.pos.x, j.pos.y, j.pos.z].map((v) => +v.toFixed(2)), alvo: [c.x + 2, c.y + 1, c.z], mao: J_.barra[J_.slot], perto: [...(J_.bichos && J_.bichos.lista ? J_.bichos.lista : []), ...(J_.aldeoes && J_.aldeoes.lista ? J_.aldeoes.lista : [])].filter((q) => q && q.x !== undefined && Math.hypot(q.x - c.x - 2, q.z - c.z) < 3).map((q) => [q.tipo || q.nome || '?', +q.x.toFixed(1), +(q.y || 0).toFixed(1), +q.z.toFixed(1)]) }; }, c)));
  await recolher(p);
  return s;
}
// anda 700 ms para a frente numa pista de 30 blocos de `chao` e solta; devolve quanto andou depois de soltar
async function deslizou(p, toque, chao) {
  const c = await J(p, (chao) => {
    const J_ = window.__jogo, m = J_.mundo, j = J_.jog, x0 = Math.floor(j.pos.x), z0 = Math.floor(j.pos.z), y0 = Math.max(m.chao(x0, z0) + 1, 40);
    for (let x = -2; x <= 2; x++) for (let z = -32; z <= 3; z++) { m.definir(x0 + x, y0 - 1, z0 + z, chao); for (let y = 0; y < 4; y++) m.definir(x0 + x, y0 + y, z0 + z, 0); }
    j.voando = false; j.pos.x = x0 + 0.5; j.pos.y = y0; j.pos.z = z0 + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = 0;
    return { x: x0, y: y0, z: z0 };
  }, chao);
  await esperar(p, 800);
  if (toque) {
    const cdp = await p.context().newCDPSession(p), vp = p.viewportSize(), x0 = vp.width * 0.18, y0 = vp.height * 0.7;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0, y: y0 - 60, id: 1 }] });
    await embalou(p);
    const z1 = await J(p, () => window.__jogo.jog.pos.z);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return { solto: z1 - await parou(p), gelo: await J(p, () => window.__jogo.jog.noGelo) };
  }
  await p.keyboard.down('KeyW'); await embalou(p);
  const z1 = await J(p, () => window.__jogo.jog.pos.z);
  await p.keyboard.up('KeyW');
  return { solto: z1 - await parou(p), gelo: await J(p, () => window.__jogo.jog.noGelo) };
}
// Medir pelo jogo, não pelo relógio: numa máquina carregada o quadro passa de 0,1 s e o jogo anda mais devagar que o
// relógio (o passo é limitado a 0,1 s). Segura até pegar quase toda a velocidade (no gelo demora) e, depois de soltar,
// espera parar de vez.
async function embalou(p) {
  await esperar(p, 300);
  await ate(p, () => Math.hypot(window.__jogo.jog.vel.x, window.__jogo.jog.vel.z) > 3.6, null, 8000);
}
async function parou(p) {
  await esperar(p, 300);
  await ate(p, () => Math.hypot(window.__jogo.jog.vel.x, window.__jogo.jog.vel.z) < 0.05, null, 12000);
  return J(p, () => window.__jogo.jog.pos.z);
}

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => !window.__jogo.opcoesMundo.criativo && window.__jogo.mercado.op.sobrevivencia), `${nome}: mundo novo é sobrevivência (coletar e criar)`);
  await J(p, () => { const me = window.__jogo.mercado; me.e.itens[4] = 4; me.e.itens[1001] = 1; me.e.itens[1005] = 1; me.recebeu(me.e); });
  await esperar(p, 400);
  // 4 areias = 1 arenito (receita tocada no livro)
  await receita(p, toque, 'arenito');
  ok(await qtd(p, ARENITO) === 1 && !await qtd(p, AREIA), `${nome}: fez 1 arenito com 4 areias`);
  // arenito com a picareta volta
  const s1 = await quebrarCom(p, ARENITO, PICARETA);
  ok(s1 !== null && s1 < 2 && await qtd(p, ARENITO) === 2, `${nome}: com a picareta o arenito saiu em ${s1 && s1.toFixed(2)} s e foi para a mochila`);
  // bloco de neve com pá: 4 bolas; 4 bolas fazem o bloco
  const s2 = await quebrarCom(p, BLOCO_NEVE, PA);
  ok(s2 !== null && await qtd(p, BOLA) === 4, `${nome}: com a pá o bloco de neve saiu em ${s2 && s2.toFixed(2)} s e deu ${await qtd(p, BOLA)} bolas de neve`);
  await receita(p, toque, 'bloco-neve');
  ok(await qtd(p, BLOCO_NEVE) === 1 && !await qtd(p, BOLA), `${nome}: fez o bloco de neve com 4 bolas`);
  // grama com neve com a mão: terra
  const s3 = await quebrarCom(p, GRAMA_NEVE, 0);
  ok(s3 !== null && await qtd(p, TERRA) === 1 && !await qtd(p, GRAMA_NEVE), `${nome}: grama com neve com a mão (${s3 && s3.toFixed(2)} s) deu terra`);
  if (!toque) {
    const s4 = await quebrarCom(p, GELO, PICARETA);
    ok(s4 !== null && !await qtd(p, GELO), `${nome}: o gelo quebrou (${s4 && s4.toFixed(2)} s) e não deu nada`);
    const agua = await J(p, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), ultimoC);
    ok(agua === 5, `${nome}: no lugar do gelo ficou água (bloco ${agua})`);
    await J(p, (c) => { const m = window.__jogo.mundo; for (let dx = -1; dx <= 5; dx++) for (let dz = -3; dz <= 3; dz++) m.definir(c.x + dx, c.y + 1, c.z + dz, 0); }, ultimoC); // tira a água para os próximos
    await esperar(p, 800);
    const s5 = await quebrarCom(p, ARENITO, 0);
    ok(s5 !== null && s5 > 3 && await qtd(p, ARENITO) === 2, `${nome}: arenito com a mão levou ${s5 && s5.toFixed(1)} s e não deu nada`);
  }
  // gelo escorrega: soltou o botão e continuou andando bem mais que na pedra
  const pedra = await deslizou(p, toque, 3);
  const gelo = await deslizou(p, toque, GELO);
  ok(gelo.gelo && gelo.solto > 1 && gelo.solto > pedra.solto * 3, `${nome}: soltou e escorregou ${gelo.solto.toFixed(2)} blocos no gelo (na pedra ${pedra.solto.toFixed(2)})`);
  // para ver: neve, gelo e arenito lado a lado
  await J(p, () => { const J_ = window.__jogo, j = J_.jog, m = J_.mundo, x = Math.floor(j.pos.x), y = Math.floor(j.pos.y), z = Math.floor(j.pos.z);
    [137, 140, 138, 146, 147].forEach((b, i) => { m.definir(x - 4 + i * 2, y, z - 4, b); m.definir(x - 4 + i * 2, y + 1, z - 4, b); });
    j.voando = true; j.pos.y = y + 1.6; j.yaw = 0; j.pitch = -0.25; });
  await esperar(p, 2500);
  await p.screenshot({ path: SAIDA + `/neve-${nome}-blocos.png` });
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Neve');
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
  // grama com neve "do mundo" na frente da Ana (nos dois aparelhos); ela quebra com a mão e a sala dá terra
  const c = await chao(a); await esperar(a, 1000);
  await J(bt, (c) => { const m = window.__jogo.mundo; for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) m.definir(c.x + dx, c.y + dy, c.z, 3); for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 3; dy++) for (let dz = -1; dz <= 1; dz++) m.definir(c.x + dx, c.y + dy, c.z + dz, 0); m.definir(c.x + 2, c.y + 1, c.z, 137);
    const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 2.5; j.pos.y = c.y + 4; j.pos.z = c.z + 4.5; j.pitch = -0.6; j.yaw = 0; }, c);
  await J(a, (c) => { const J_ = window.__jogo; J_.mundo.definir(c.x + 2, c.y + 1, c.z, 137); J_.barra[0] = 0; J_.slot = 0; }, c);
  await esperar(a, 800);
  let s = await quebrarSegurando(a, c);
  if (s === null) { await esperar(a, 500); s = await quebrarSegurando(a, c); }
  ok(s !== null, `online: a Ana quebrou a grama com neve com a mão em ${s && s.toFixed(2)} s`);
  let visto = 137;
  for (let i = 0; i < 20 && visto !== 0; i++) { await esperar(bt, 500); visto = await J(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c); }
  ok(visto === 0, 'online: a grama com neve sumiu para o Beto');
  // a terra cai (a sala manda) e a Ana passa por cima até a sala confirmar que foi para a mochila dela
  await ate(a, () => window.__jogo.drops.lista().some((d) => d.id === 2), null, 15000);
  for (let k = 0; k < 20 && (await qtd(a, 2)) !== 1; k++) {
    await J(a, () => { const d = window.__jogo.drops.lista().find((q) => q.id === 2); if (!d) return; const j = window.__jogo.jog; j.voando = true; j.pos.x = d.x; j.pos.y = d.y; j.pos.z = d.z; j.vel.x = j.vel.y = j.vel.z = 0; });
    await ate(a, () => window.__jogo.mercado.qtd(2) === 1, null, 1500);
  }
  await esperar(a, 1500); // a sala pode ainda voltar atrás (mandar a mochila de novo): confere depois
  const terra = await qtd(a, 2), grama = await qtd(a, 137);
  ok(terra === 1 && !grama, `online: a sala deu 1 terra para a Ana (e não a grama com neve)` + (terra === 1 && !grama ? '' : ` (terra ${terra}, grama ${grama}, no chão: ${JSON.stringify(await J(a, () => window.__jogo.drops.lista().map((d) => [d.id, d.n, +d.x.toFixed(1), +d.y.toFixed(1), +d.z.toFixed(1)])))}, Ana em ${JSON.stringify(await J(a, () => { const p = window.__jogo.jog.pos; return [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)]; }))})`));
  // aparelho modificado: diz "quebrei gelo do mundo" no ar, longe do nível do mar (lá o mundo original nunca tem
  // gelo). A sala não pode pôr água de graça ali.
  const falso = { x: c.x + 1, y: c.y + 3 === NIVEL_MAR ? c.y + 4 : c.y + 3, z: c.z - 1 };
  await J(a, (f) => window.__jogo.sala.enviar({ t: 'bloco', x: f.x, y: f.y, z: f.z, b: 0, de: 138, j: 1, mao: 0 }), falso);
  const aguaFalsa = await ate(bt, (f) => window.__jogo.mundo.bloco(f.x, f.y, f.z) === 5, falso, 4000);
  ok(!aguaFalsa, `online: gelo inventado no ar (altura ${falso.y}) não vira água na sala`);
  // um gelo "do mundo" no nível do mar (onde o rio e o oceano gelados têm gelo), num lugar ainda sem edição na sala:
  // a Ana quebra com a mão, a sala não dá nada e põe água no lugar
  const cg = { x: c.x, y: NIVEL_MAR - 1, z: c.z + 1 };
  const porGelo = (c) => { const m = window.__jogo.mundo; for (let dx = 0; dx <= 2; dx++) { m.definir(c.x + dx, c.y, c.z, 3); for (let y = c.y + 1; y <= 120; y++) m.definir(c.x + dx, y, c.z, 0); } m.definir(c.x + 2, c.y + 1, c.z, 138); }; // limpa até o céu: no nível do mar, embaixo de morro, areia ou cascalho de cima caía no lugar do gelo
  await J(a, porGelo, cg);
  await J(bt, porGelo, cg);
  const ca = await J(a, (c) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 0.5; j.pos.y = c.y + 1.05; j.pos.z = c.z + 0.5; j.yaw = -Math.PI / 2; return c; }, cg);
  await esperar(a, 800);
  let s2 = await quebrarSegurando(a, ca);
  if (s2 === null) { await esperar(a, 500); s2 = await quebrarSegurando(a, ca); }
  await esperar(a, 2500);
  const diagGelo = s2 !== null ? '' : ' ' + JSON.stringify(await J(a, (c) => { const J_ = window.__jogo, j = J_.jog; return { bloco: J_.mundo.bloco(c.x + 2, c.y + 1, c.z), alvo: [c.x + 2, c.y + 1, c.z], ana: [j.pos.x, j.pos.y, j.pos.z].map((v) => +v.toFixed(2)), yaw: +j.yaw.toFixed(2), pitch: +j.pitch.toFixed(2), voando: j.voando, mao: J_.barra[J_.slot], sala: !!(J_.sala && J_.sala.aberta !== false) }; }, ca)) + ' Beto vê ' + await J(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), cg);
  ok(s2 !== null && !await J(a, () => window.__jogo.drops.lista().some((d) => d.id === 138)) && !await qtd(a, 138), `online: gelo quebrado (${s2 && s2.toFixed(2)} s) não deu nada` + diagGelo);
  const aguaBeto = await ate(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === 5, cg, 8000);
  const aguaAna = await J(a, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), cg);
  ok(aguaBeto && aguaAna === 5, `online: o gelo virou água para a Ana (${aguaAna}) e para o Beto (${await J(bt, (c) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), cg)})`);
  await a.screenshot({ path: SAIDA + '/neve-online-ana.png' });
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
