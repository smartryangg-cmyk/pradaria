// Jogo clássico: o que cai ao quebrar, como no original (com nomes e desenhos nossos).
// Pedra com picareta dá pedrisco (a fornalha faz a pedra de volta; as ferramentas de pedra saem do pedrisco), o pedrisco
// não cai como areia, o cascalho solta uma pederneira 1 vez em 10 (com a barra de ferro faz o isqueiro), a obsidiana só sai
// com a picareta de diamante, o vidro sempre estilhaça e a estante solta 3 livros. Nos mundos com mods fica como era.
// Regras no node; tablet (toques) e PC (mouse) sem internet. (Online: a sala usa o mesmo oQueCai de receitas.js.)
// Uso: (cd public && python3 -m http.server 8765) e
//   node testes/teste-drops-classicos.mjs        (PARTES=regras,tablet,pc)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { ITENS } from '../public/js/blocos.js';
import { oQueCai, receitasDoMundo, receitaDaGrade, arrumar, guardavel } from '../public/js/receitas.js';
import { CAI } from '../public/js/blocos-rede.js';
import { FORNO_FAZ } from '../public/js/fornalha-regras.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
const ONLINE = process.env.ONLINE || 'http://localhost:8788';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const PEDRA = 3, PEDRISCO = 20, CASCALHO = 65, OBSIDIANA = 220, VIDRO = 9, ESTANTE = 186, LIVRO = 1131, PEDERNEIRA = 1016, ISQUEIRO = 1010, BARRA_FERRO = 1101;
const PIC_MADEIRA = 1001, PIC_PEDRA = 1002, PIC_FERRO = 1105, PIC_DIAMANTE = 1108, PA = 1005;

if (PARTES.includes('regras')) {
  const cai = (b, m, cl = true, x = 1, y = 2, z = 3) => JSON.stringify(oQueCai(b, x, y, z, true, m, cl));
  ok(ITENS[PEDERNEIRA] && ITENS[PEDERNEIRA].nome === 'Pederneira' && guardavel(PEDERNEIRA) && typeof ITENS[PEDERNEIRA].desenho === 'function', 'a pederneira (1016) é um item guardável, com desenho próprio na mochila');
  ok(cai(PEDRA, 0) === '[]' && cai(PEDRA, PIC_MADEIRA) === JSON.stringify([[PEDRISCO, 1]]), 'clássico: pedra com a mão nada; com picareta dá pedrisco');
  ok(cai(PEDRA, 0, false) === JSON.stringify([[PEDRA, 1]]), 'mundo com mods: pedra continua dando pedra');
  ok(cai(PEDRISCO, PIC_MADEIRA) === JSON.stringify([[PEDRISCO, 1]]), 'pedrisco com picareta volta pedrisco');
  ok(FORNO_FAZ[PEDRISCO] === PEDRA, 'a fornalha faz pedra com o pedrisco');
  ok(!CAI.has(PEDRISCO) && CAI.has(4) && CAI.has(CASCALHO), 'o pedrisco não cai como a areia (a areia e o cascalho caem)');
  // cascalho: 1 em 10 dá pederneira, sempre o mesmo resultado no mesmo lugar (o jogo e a sala tiram igual)
  let flint = 0, resto = 0; const n = 2000;
  for (let i = 0; i < n; i++) { const c = oQueCai(CASCALHO, i * 3, 40 + (i % 30), -i * 7, true, PA, true); if (c.length === 1 && c[0][0] === PEDERNEIRA && c[0][1] === 1) flint++; else if (c.length === 1 && c[0][0] === CASCALHO) resto++; }
  ok(flint + resto === n && flint > n * 0.06 && flint < n * 0.14, `clássico: cascalho dá pederneira ${(flint / n * 100).toFixed(1)}% das vezes, senão o cascalho`);
  let mods = 0; for (let i = 0; i < 500; i++) if (oQueCai(CASCALHO, i * 3, 40, -i * 7, true, PA, false)[0][0] !== CASCALHO) mods++;
  ok(!mods, 'mundo com mods: o cascalho sempre dá cascalho');
  ok(cai(OBSIDIANA, PIC_FERRO) === '[]' && cai(OBSIDIANA, PIC_PEDRA) === '[]' && cai(OBSIDIANA, PIC_DIAMANTE) === JSON.stringify([[OBSIDIANA, 1]]), 'clássico: obsidiana só sai com picareta de diamante');
  ok(cai(OBSIDIANA, PIC_PEDRA, false) === JSON.stringify([[OBSIDIANA, 1]]), 'mundo com mods: obsidiana sai com qualquer picareta (como era)');
  ok([VIDRO, 35, 44, 251, 85, 89].every((v) => cai(v, PIC_DIAMANTE) === '[]' && cai(v, 0) === '[]'), 'clássico: vidro, vidro colorido e vidro fino estilhaçam sempre (nem com picareta)');
  ok(cai(VIDRO, PIC_MADEIRA, false) === JSON.stringify([[VIDRO, 1]]), 'mundo com mods: vidro com picareta continua inteiro');
  ok(cai(ESTANTE, 0) === JSON.stringify([[LIVRO, 3]]) && cai(ESTANTE, 0, false) === JSON.stringify([[ESTANTE, 1]]), 'clássico: estante dá 3 livros (com mods, volta a estante)');
  // receitas do clássico
  const opCl = normalizarOpcoes({ ...PADRAO_NOVO, sobrevivencia: true });
  const lista = receitasDoMundo(opCl), ids = lista.map((r) => r.id);
  ok(ids.includes('isqueiro-pederneira') && !ids.includes('isqueiro-ferro') && !ids.includes('isqueiro'), 'clássico: isqueiro com barra de ferro + pederneira (sem as receitas de pedrisco)');
  const mod = receitasDoMundo({ sobrevivencia: true, dificuldade: 'pacifico' }).map((r) => r.id);
  ok(mod.includes('isqueiro-ferro') && mod.includes('isqueiro') && !mod.includes('isqueiro-pederneira') && !mod.includes('picareta-pedrisco'), 'mundo com mods: receitas antigas do isqueiro');
  const isq = lista.find((r) => r.id === 'isqueiro-pederneira');
  ok(!isq.bancada && receitaDaGrade([BARRA_FERRO, PEDERNEIRA, 0, 0], 2, lista) === isq && receitaDaGrade([0, PEDERNEIRA, 0, BARRA_FERRO], 2, lista) === isq, 'isqueiro cabe na grade 2x2 da mochila, em qualquer lugar');
  for (const [id, faz] of [['picareta-pedrisco', PIC_PEDRA], ['machado-pedrisco', 1004], ['pa-pedrisco', 1006], ['espada-pedrisco', 1114]]) {
    const r = lista.find((q) => q.id === id);
    ok(r && r.faz[0] === faz && receitaDaGrade(arrumar(r, 3), 3, lista) === r, `clássico: ${id} (ferramenta de pedra feita de pedrisco)`);
  }
  // servidor (economia.js aplicar): o mesmo que o aparelho
  const op = opcoesEcon(opCl);
  ok(!!op.fome, 'o mundo novo de sobrevivência é o jogo clássico (op.fome)');
  const e = normalizar({ ...estadoNovo(op), itens: { [PIC_MADEIRA]: 1, [PA]: 1, [BARRA_FERRO]: 1 } }, op);
  const q = (de, mao, x = 1, y = 40, z = 1) => JSON.stringify((aplicar(e, op, { t: 'bloco', b: 0, de, x, y, z, natural: true, mao }).cai || []).map(([id, n]) => [id, n]));
  ok(q(PEDRA, PIC_MADEIRA) === JSON.stringify([[PEDRISCO, 1]]), 'servidor: pedra com picareta dá pedrisco');
  ok(q(VIDRO, PIC_MADEIRA) === '[]' && q(ESTANTE, 0) === JSON.stringify([[LIVRO, 3]]), 'servidor: vidro nada, estante 3 livros');
  let fx = null; for (let i = 0; i < 300 && fx === null; i++) if (oQueCai(CASCALHO, i, 40, 5, true, PA, true)[0][0] === PEDERNEIRA) fx = i;
  ok(fx !== null && q(CASCALHO, PA, fx, 40, 5) === JSON.stringify([[PEDERNEIRA, 1]]), 'servidor: o cascalho dá a pederneira no mesmo lugar que o aparelho');
  e.itens[PEDERNEIRA] = 1;
  ok(aplicar(e, op, { t: 'criar', r: 'isqueiro-pederneira' }).ok && e.itens[ISQUEIRO] === 1 && !e.itens[PEDERNEIRA] && !e.itens[BARRA_FERRO], 'servidor: barra de ferro + pederneira = isqueiro');
  ok(!aplicar(e, op, { t: 'criar', r: 'isqueiro-ferro' }).ok, 'servidor: no clássico a receita antiga do isqueiro não vale');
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
  await p.screenshot({ path: SAIDA + '/drops-colocar-falhou.png' });
  return false;
}
// segura o "quebrar" até o bloco sumir (no clássico quebrar é segurar); devolve os segundos ou null
async function quebrarSegurando(p, c, alto = 1.5) {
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
// procura um lugar na frente do jogador em que o cascalho dá pederneira (o sorteio é fixo pela posição)
async function lugarDaPederneira(p) {
  for (let i = 0; i < 120; i++) {
    const c = await chao(p);
    if (await J(p, async (c) => (await import('/js/receitas.js')).oQueCai(65, c.x + 2, c.y + 1, c.z, true, 1005, true)[0][0] === 1016, c)) return c;
    await J(p, () => { window.__jogo.jog.pos.z += 1; });
  }
  return null;
}
// põe o bloco b em (x+2, y+1, z) de um chão já pronto e quebra segurando com a ferramenta `mao`
async function quebrarAqui(p, c, b, mao) {
  await J(p, ([c, b, mao]) => { const J_ = window.__jogo; J_.mundo.definir(c.x + 2, c.y + 1, c.z, b); J_.barra[0] = mao; J_.slot = 0; }, [c, b, mao]); await esperar(p, 600);
  let s = await quebrarSegurando(p, c);
  if (s === null) { await esperar(p, 500); s = await quebrarSegurando(p, c); }
  await recolher(p);
  return s;
}

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  ok(await J(p, () => !window.__jogo.opcoesMundo.criativo && window.__jogo.mercado.op.fome), `${nome}: mundo novo é o jogo clássico`);
  await J(p, () => { const me = window.__jogo.mercado; me.e.itens[1001] = 1; me.e.itens[1005] = 1; me.e.itens[1003] = 1; me.e.itens[1108] = 1; me.e.itens[1101] = 1; me.recebeu(me.e); });
  await esperar(p, 400);
  // pedra com a picareta de madeira: pedrisco (e o pedrisco de cima fica no ar, não cai no buraco)
  let c = await chao(p);
  await J(p, (c) => window.__jogo.mundo.definir(c.x + 2, c.y + 2, c.z, 20), c);
  const s1 = await quebrarAqui(p, c, 3, 1001);
  await esperar(p, 1500);
  const emCima = await J(p, (c) => [window.__jogo.mundo.bloco(c.x + 2, c.y + 2, c.z), window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z)], c);
  ok(s1 !== null && await qtd(p, 20) === 1 && !await qtd(p, 3), `${nome}: pedra com a picareta (${s1 && s1.toFixed(2)} s) deu pedrisco, não pedra`);
  ok(emCima[0] === 20 && !emCima[1], `${nome}: o pedrisco de cima ficou no lugar (não caiu no buraco) ${JSON.stringify(emCima)}`);
  await J(p, (c) => window.__jogo.mundo.definir(c.x + 2, c.y + 2, c.z, 0), c);
  // vidro com a picareta: estilhaça
  const s2 = await quebrarCom(p, 9, 1001);
  ok(s2 !== null && !await qtd(p, 9) && !await J(p, () => window.__jogo.drops.lista().some((d) => d.id === 9)), `${nome}: o vidro quebrou com a picareta (${s2 && s2.toFixed(2)} s) e não deu nada`);
  // estante com o machado: 3 livros
  const s3 = await quebrarCom(p, 186, 1003);
  ok(s3 !== null && await qtd(p, 1131) === 3 && !await qtd(p, 186), `${nome}: a estante (${s3 && s3.toFixed(2)} s) deu ${await qtd(p, 1131)} livros`);
  // cascalho com a pá no lugar da sorte: pederneira; faz o isqueiro com a barra de ferro na grade da mochila
  c = await lugarDaPederneira(p);
  ok(!!c, `${nome}: achou um lugar em que o cascalho dá pederneira`);
  if (c) {
    const s4 = await quebrarAqui(p, c, 65, 1005);
    ok(s4 !== null && await qtd(p, 1016) === 1 && !await qtd(p, 65), `${nome}: o cascalho (${s4 && s4.toFixed(2)} s) deu 1 pederneira`);
    await receita(p, toque, 'isqueiro-pederneira');
    ok(await qtd(p, 1010) === 1 && !await qtd(p, 1016) && !await qtd(p, 1101), `${nome}: fez o isqueiro com barra de ferro e pederneira`);
  }
  if (!toque) {
    // obsidiana com a picareta de diamante (leva uns 9 s): sai inteira
    const s5 = await quebrarCom(p, 220, 1108);
    ok(s5 !== null && await qtd(p, 220) === 1, `${nome}: obsidiana com a picareta de diamante (${s5 && s5.toFixed(1)} s) saiu inteira`);
  }
  // para ver: a pederneira e os livros na mochila
  await J(p, () => { const me = window.__jogo.mercado; me.e.itens[1016] = 3; me.recebeu(me.e); });
  await J(p, () => window.__jogo.abrirInventario());
  await esperar(p, 800);
  await p.screenshot({ path: SAIDA + `/drops-${nome}-mochila.png` });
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
  const a = await pagina('Ana', false);
  await conta(a, 'Ana' + sfx);
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Pedra');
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
  // a Ana começa com 1 pedra, 1 vidro, 1 estante e uma picareta de pedra (só a sala de teste dá)
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 3: 1, 9: 1, 186: 1, 1002: 1 } }));
  ok(await ate(a, () => window.__jogo.mercado.qtd(186) === 1 && window.__jogo.mercado.qtd(1002) === 1, null, 5000), 'online: a Ana tem pedra, vidro, estante e picareta de pedra');
  // coloca cada um de verdade (a sala vê) e quebra segurando com a picareta: a sala decide o que cai
  const casos = [[3, 'a pedra vira pedrisco', (q) => q[20] === 1 && !q[3]], [9, 'o vidro não dá nada', (q) => !q[9]], [186, 'a estante dá 3 livros', (q) => q[1131] === 3 && !q[186]]];
  for (const [bl, txt, conf] of casos) {
    const c = await chao(a);
    const limpa = (c) => { const m = window.__jogo.mundo; for (let dx = 0; dx <= 3; dx++) for (let dy = -2; dy <= 0; dy++) m.definir(c.x + dx, c.y + dy, c.z, 3); for (let dx = -1; dx <= 3; dx++) for (let dy = 1; dy <= 8; dy++) for (let dz = -1; dz <= 1; dz++) m.definir(c.x + dx, c.y + dy, c.z + dz, 0); };
    await J(bt, limpa, c);
    await J(bt, (c) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = c.x + 2.5; j.pos.y = c.y + 4; j.pos.z = c.z + 4.5; j.pitch = -0.6; j.yaw = 0; }, c);
    await esperar(a, 800);
    const pos = await colocar(a, c, bl);
    const viu = pos && await ate(bt, ([c, bl]) => window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z) === bl, [c, bl], 6000);
    await J(a, () => { const g = window.__jogo; g.barra[0] = 1002; g.slot = 0; });
    let sq = await quebrarSegurando(a, c);
    if (sq === null) { await esperar(a, 500); sq = await quebrarSegurando(a, c); }
    const sumiu = await ate(bt, (c) => !window.__jogo.mundo.bloco(c.x + 2, c.y + 1, c.z), c, 6000);
    await recolher(a); await esperar(a, 2000);
    const q = await J(a, () => ({ ...window.__jogo.mercado.e.itens }));
    ok(viu && sq !== null && sumiu && conf(q), `online: ${txt} (a Ana colocou, o Beto viu, quebrou em ${sq && sq.toFixed(2)} s; mochila ${JSON.stringify(q)})`);
  }
  // aparelho modificado: diz que quebrou vidro "do mundo" no ar; a sala não dá vidro nenhum
  const longe = await J(a, () => { const j = window.__jogo.jog; return { x: Math.floor(j.pos.x) + 1, y: 118, z: Math.floor(j.pos.z) + 1 }; });
  await J(a, (f) => window.__jogo.sala.enviar({ t: 'bloco', x: f.x, y: f.y, z: f.z, b: 0, de: 9, j: 1, mao: 1002 }), longe);
  await esperar(a, 2500);
  ok(!await J(a, () => window.__jogo.mercado.qtd(9)) && !await J(a, () => window.__jogo.drops.lista().some((d) => d.id === 9)), 'online: vidro inventado não dá vidro');
  await bt.screenshot({ path: SAIDA + '/drops-classicos-online-beto.png' });
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
