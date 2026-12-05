// Repetidor e pistão como no clássico (pistao-regras.js): o repetidor deixa o sinal passar só para a frente e espera
// 1 a 4 tiques (tocar nele troca o atraso); o pistão com energia empurra até 12 blocos e sem energia recolhe a cabeça
// (não puxa). Não empurra rocha-mãe, obsidiana, portal, baú nem fornalha. Online quem empurra é a sala, que confere
// os blocos (um aparelho modificado não cria bloco do nada empurrando).
// Partes: regras (node: regras, receitas e a sala de verdade com um armazenamento de mentira), tablet (toques) e pc
// (mouse), sem internet, com o mod Máquinas: coloca tudo pela tela, liga a alavanca e vê o pistão e o atraso.
// Uso: (cd public && python3 -m http.server 8765) e
//   URL=http://localhost:8765 PARTES=regras,tablet,pc node testes/teste-pistao.mjs
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { register } from 'node:module';
import { BLOCOS, SOLIDO, PRECISA_CHAO, INVENTARIO_MAQUINAS } from '../public/js/blocos.js';
import { oQueCai, receitasDoMundo, receita, desenhoDe } from '../public/js/receitas.js';
import { normalizarOpcoes, PADRAO_NOVO } from '../public/js/opcoes-mundo.js';
import { aplicar, opcoesEcon, estadoNovo, normalizar } from '../public/js/economia.js';
import { mudancaSemMao } from '../public/js/blocos-rede.js';
import { lerArquivo, montarArquivo } from '../public/js/arquivo-mundo.js';
import {
  REPETIDOR, PISTAO, CABECA, LISTAS, planejarEmpurrao, metaAoColocar, proximoAtraso, atrasoRep, dirRep, metaRep, soAtrasoMudou,
} from '../public/js/pistao-regras.js';
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
const ONLINE = process.env.ONLINE || 'http://localhost:8788';
const PARTES = (process.env.PARTES || 'regras,tablet,pc,online').split(',');
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const PEDRA = 3, ALAVANCA = 102, ALAVANCA_LIGADA = 103, FIO = 100, LAMPADA = 108, LAMPADA_LIGADA = 109;

if (PARTES.includes('regras')) {
  // ---------- blocos, listas e receitas ----------
  ok(BLOCOS[REPETIDOR].nome === 'Repetidor' && BLOCOS[PISTAO].nome === 'Pistão' && BLOCOS[CABECA], 'repetidor (252), pistão (253) e cabeça (254) existem');
  ok(BLOCOS[REPETIDOR].tiles.includes(148) && BLOCOS[PISTAO].tiles.includes(149) && BLOCOS[PISTAO].tiles.includes(160) && BLOCOS[CABECA].tiles.includes(160), 'tiles 148, 149 e 160');
  ok(INVENTARIO_MAQUINAS.includes(REPETIDOR) && INVENTARIO_MAQUINAS.includes(PISTAO) && !INVENTARIO_MAQUINAS.includes(CABECA), 'na aba Engenharia: repetidor e pistão (a cabeça não)');
  const ns = []; const pc = [];
  for (let i = 0; i < 256; i++) { if (BLOCOS[i] && !SOLIDO[i]) ns.push(i); if (PRECISA_CHAO[i]) pc.push(i); }
  ok(ns.join() === [...LISTAS.NAO_SOLIDO].sort((a, b) => a - b).join(), 'lista de não sólidos do pistão igual à de blocos.js');
  ok(pc.join() === [...LISTAS.PRECISA_CHAO].sort((a, b) => a - b).join(), 'lista de "precisa de chão" do pistão igual à de blocos.js');
  ok(JSON.stringify(oQueCai(CABECA, 0, 0, 0, false)) === '[]' && JSON.stringify(oQueCai(PISTAO, 0, 0, 0, false)) === JSON.stringify([[PISTAO, 1]]), 'quebrar: a cabeça não dá nada, o pistão volta');
  const ids = new Set(receitasDoMundo(normalizarOpcoes({ ...PADRAO_NOVO, maquinas: true })).map((r) => r.id));
  ok(ids.has('repetidor') && ids.has('pistao'), 'receitas do repetidor e do pistão no mundo com Máquinas');
  ok(JSON.stringify(desenhoDe(receita('repetidor'))) === JSON.stringify([[221, 100, 221], [3, 3, 3]]), 'repetidor: tocha, fio, tocha em cima de 3 pedras');
  ok(JSON.stringify(desenhoDe(receita('pistao'))) === JSON.stringify([[8, 8, 8], [20, 1101, 20], [20, 100, 20]]), 'pistão: 3 tábuas, 4 pedriscos, 1 barra de ferro e 1 fio');
  const op = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, maquinas: true, sobrevivencia: true }));
  const e = normalizar({ ...estadoNovo(op), itens: { 221: 2, 100: 2, 3: 3, 8: 3, 20: 4, 1101: 1, 34: 1 } }, op);
  ok(aplicar(e, op, { t: 'criar', r: 'repetidor', bancada: true }).ok && e.itens[REPETIDOR] === 1 && !e.itens[221] && !e.itens[3], 'servidor: criou o repetidor (gastou tochas e pedras)');
  ok(aplicar(e, op, { t: 'criar', r: 'pistao', bancada: true }).ok && e.itens[PISTAO] === 1 && !e.itens[1101] && !e.itens[100], 'servidor: criou o pistão (gastou a barra de ferro e o fio)');

  // ---------- regras do repetidor ----------
  let m = metaRep(1, 1);
  ok(atrasoRep(m) === 1 && dirRep(m) === 1, 'repetidor novo: atraso 1');
  const vistos = [];
  for (let i = 0; i < 4; i++) { m = proximoAtraso(m); vistos.push(atrasoRep(m)); }
  ok(vistos.join() === '2,3,4,1' && dirRep(m) === 1, 'tocar troca o atraso 1 -> 2 -> 3 -> 4 -> 1 e não gira');
  ok(soAtrasoMudou(metaRep(0, 1), metaRep(0, 3)) && !soAtrasoMudou(metaRep(0, 1), metaRep(2, 1)), 'toque válido só muda o atraso');
  ok(dirRep(metaAoColocar(REPETIDOR, Math.PI / 2, 0)) === 2 && metaAoColocar(PISTAO, Math.PI / 2, 0) === 0, 'olhando para -x: o repetidor manda para -x, o pistão fica com a cara para +x (para o jogador)');
  ok(metaAoColocar(PISTAO, 0, -1.2) === 4 && metaAoColocar(PISTAO, 0, 1.2) === 5, 'pistão olhando de cima fica virado para cima; de baixo, para baixo');

  // ---------- regras do pistão ----------
  const mundo = (mapa) => (x, y, z) => mapa.get(x + ',' + y + ',' + z) || 0;
  const linha = (blocos) => { const mp = new Map(); blocos.forEach((b, i) => mp.set((i + 1) + ',10,0', b)); return mp; };
  let p = planejarEmpurrao(mundo(linha([PEDRA, PEDRA, 0])), 0, 10, 0, 0);
  ok(p && p.n === 2 && JSON.stringify(p.mudancas) === JSON.stringify([[3, 10, 0, PEDRA], [2, 10, 0, PEDRA], [1, 10, 0, CABECA]]), 'empurra 2 pedras e põe a cabeça (da ponta para o pistão)');
  ok(planejarEmpurrao(mundo(linha([...Array(12).fill(PEDRA), 0])), 0, 10, 0, 0)?.n === 12, 'empurra 12 blocos');
  ok(planejarEmpurrao(mundo(linha([...Array(13).fill(PEDRA), 0])), 0, 10, 0, 0) === null, '13 blocos: não empurra');
  for (const [b, nome] of [[70, 'rocha-mãe'], [220, 'obsidiana'], [195, 'portal'], [223, 'baú'], [188, 'fornalha'], [189, 'fornalha acesa'], [PISTAO, 'outro pistão']]) {
    ok(planejarEmpurrao(mundo(linha([PEDRA, b, 0])), 0, 10, 0, 0) === null, `não empurra ${nome}`);
  }
  ok(planejarEmpurrao(mundo(linha([PEDRA, 5])), 0, 10, 0, 0)?.n === 1, 'empurra para dentro da água (ela some)');
  ok(planejarEmpurrao(mundo(new Map([['0,95,0', 0]])), 0, 95, 0, 4) === null, 'não empurra para fora do mundo');
  ok(mudancaSemMao(CABECA, 0, true) === true && mudancaSemMao(0, CABECA, true) !== true && mudancaSemMao(0, PISTAO, true) !== true, 'sem a mão: a cabeça só pode sumir; ninguém põe cabeça nem pistão');
  // arquivo do mundo guarda o jeito
  const arq = lerArquivo(JSON.stringify(montarArquivo({ nome: 'x', semente: 1, opcoes: {}, edicoes: [[1, 10, 1, PISTAO, 3], [2, 10, 1, REPETIDOR, 99], [3, 10, 1, 3]] })));
  ok(JSON.stringify(arq.edicoes) === JSON.stringify([[1, 10, 1, PISTAO, 3], [2, 10, 1, REPETIDOR], [3, 10, 1, 3]]), 'arquivo do mundo: o jeito vai junto (e o inválido cai fora)');

  // ---------- a sala de verdade (sala-worker), com armazenamento e conexão de mentira ----------
  const hook = 'export async function resolve(s, c, n) { if (s === "cloudflare:workers") return { url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true }; return n(s, c); }';
  register('data:text/javascript,' + encodeURIComponent(hook));
  const { Sala } = await import('../sala-worker/src/index.js');
  function salaDeMentira(info) {
    const dados = new Map([['info', info]]);
    const storage = {
      async get(k) { if (Array.isArray(k)) { const r = new Map(); for (const q of k) if (dados.has(q)) r.set(q, dados.get(q)); return r; } return dados.get(k); },
      async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) dados.set(a, b); } else dados.set(k, v); },
      async delete(k) { for (const q of Array.isArray(k) ? k : [k]) dados.delete(q); },
      async list({ prefix }) { return new Map([...dados].filter(([k]) => k.startsWith(prefix))); },
      async deleteAll() { dados.clear(); },
    };
    const conexoes = [];
    const ctx = { storage, blockConcurrencyWhile: (fn) => fn(), getWebSockets: () => conexoes, acceptWebSocket: (w) => conexoes.push(w) };
    const sala = new Sala(ctx, {});
    const ws = { msgs: [], att: { id: 'a1', uid: 7, nome: 'Ana', p: [0, 11, 0], pv: [0, 11, 0], cota: 0, janela: 0 }, send(s) { this.msgs.push(JSON.parse(s)); }, serializeAttachment(a) { this.att = a; }, deserializeAttachment() { return this.att; } };
    conexoes.push(ws);
    return { sala, ws, dados, msg: (m) => sala.webSocketMessage(ws, JSON.stringify(m)) };
  }
  await new Promise((r) => setTimeout(r, 0));
  // mundo criativo (sem economia): construção livre
  {
    const { sala, ws, dados, msg } = salaDeMentira({ semente: 5, classico: true, regras: { construcao: true } });
    await new Promise((r) => setTimeout(r, 0));
    const ed = () => sala.edicoes;
    await msg({ t: 'bloco', x: 0, y: 10, z: 0, b: PISTAO, de: 0, d: 0, j: 1 });
    ok(ed().get('0,10,0') === PISTAO && sala.metas.get('0,10,0') === 0 && dados.get('d:0,10,0') === 0, 'sala: pistão colocado com o jeito guardado');
    await msg({ t: 'bloco', x: 1, y: 10, z: 0, b: PEDRA, de: 0, j: 1 });
    dados.set('c:1,10,0', 1); // pedra feita com material comprado
    ws.msgs.length = 0;
    await msg({ t: 'pistao', x: 0, y: 10, z: 0, e: 1, l: [PEDRA, 0] });
    ok(ed().get('1,10,0') === CABECA && ed().get('2,10,0') === PEDRA, 'sala: o pistão empurrou a pedra e pôs a cabeça');
    ok(ws.msgs.some((q) => q.t === 'blocos' && q.pist === 'a1' && q.l.length === 2), 'sala: mandou os blocos para todos (com quem pediu)');
    ok(!dados.has('c:1,10,0') && dados.get('c:2,10,0') === 1, 'sala: a marca de comprado andou com a pedra');
    await msg({ t: 'pistao', x: 0, y: 10, z: 0, e: 1, l: [PEDRA, PEDRA, 0] });
    ok(ed().get('3,10,0') === undefined, 'sala: pedir de novo com o pistão estendido não faz nada');
    await msg({ t: 'pistao', x: 0, y: 10, z: 0, e: 0 });
    ok(ed().get('1,10,0') === 0 && ed().get('2,10,0') === PEDRA, 'sala: recolheu a cabeça e a pedra ficou (não puxa)');
    // o aparelho mente: diz que no mundo original (ainda não mexido) tem bloco de diamante na frente
    await msg({ t: 'bloco', x: 0, y: 10, z: 5, b: PISTAO, de: 0, d: 0, j: 1 });
    await msg({ t: 'pistao', x: 0, y: 10, z: 5, e: 1, l: [192, 0] });
    ok(!ed().has('2,10,5') && !ed().has('1,10,5'), 'sala: bloco de diamante "do mundo" que não pode existir ali não é empurrado (não nasce do nada)');
    await msg({ t: 'pistao', x: 0, y: 10, z: 5, e: 1, l: [PEDRA, 70, 0] });
    ok(!ed().has('1,10,5'), 'sala: rocha-mãe na fila trava');
    await msg({ t: 'pistao', x: 0, y: 10, z: 5, e: 1, l: [PEDRA] });
    ok(!ed().has('1,10,5'), 'sala: sem dizer o que tem depois (fila cortada) não empurra');
    await msg({ t: 'pistao', x: 9, y: 10, z: 9, e: 1, l: [0] });
    ok(!ed().has('10,10,9'), 'sala: sem pistão posto por alguém, nada acontece');
    // pedir longe demais
    await msg({ t: 'bloco', x: 500, y: 10, z: 0, b: PISTAO, de: 0, d: 0, j: 1 });
    await msg({ t: 'pistao', x: 500, y: 10, z: 0, e: 1, l: [0] });
    ok(!ed().has('501,10,0'), 'sala: pistão longe de quem pede não mexe');
    // sem a mão: o pistão não gira e ninguém põe cabeça
    await msg({ t: 'bloco', x: 0, y: 10, z: 0, b: PISTAO, de: PISTAO, d: 2 });
    ok(sala.metas.get('0,10,0') === 0, 'sala: sem a mão o pistão não muda de jeito');
    await msg({ t: 'bloco', x: 4, y: 10, z: 4, b: CABECA, de: 0, j: 1 });
    await msg({ t: 'bloco', x: 4, y: 10, z: 5, b: CABECA, de: 0 });
    ok(!ed().has('4,10,4') && !ed().has('4,10,5'), 'sala: a cabeça não se coloca (nem com a mão)');
    // repetidor: o toque troca o atraso, não a direção
    await msg({ t: 'bloco', x: 0, y: 10, z: 8, b: REPETIDOR, de: 0, d: metaRep(1, 1), j: 1 });
    await msg({ t: 'bloco', x: 0, y: 10, z: 8, b: REPETIDOR, de: REPETIDOR, d: metaRep(1, 3) });
    ok(sala.metas.get('0,10,8') === metaRep(1, 3), 'sala: tocar no repetidor troca o atraso');
    await msg({ t: 'bloco', x: 0, y: 10, z: 8, b: REPETIDOR, de: REPETIDOR, d: metaRep(3, 3) });
    ok(sala.metas.get('0,10,8') === metaRep(1, 3), 'sala: sem a mão o repetidor não gira');
    // quem entra recebe o jeito nas edições
    ok(JSON.stringify(sala.edicaoDe('0,10,8', REPETIDOR)) === JSON.stringify([0, 10, 8, REPETIDOR, metaRep(1, 3)]), 'sala: as edições levam o jeito ([x, y, z, b, meta])');
    // quebrou o pistão: some o jeito; a cabeça (sem a mão) pode sumir junto
    await msg({ t: 'pistao', x: 0, y: 10, z: 0, e: 1, l: [0] });
    await msg({ t: 'bloco', x: 0, y: 10, z: 0, b: 0, de: PISTAO, j: 1 });
    await msg({ t: 'bloco', x: 1, y: 10, z: 0, b: 0, de: CABECA });
    ok(ed().get('0,10,0') === 0 && ed().get('1,10,0') === 0 && !sala.metas.has('0,10,0') && !dados.has('d:0,10,0'), 'sala: pistão quebrado leva a cabeça e o jeito');
  }
  // coletar e criar: o que vem "do mundo" é contado como na coleta (40 por minuto)
  {
    const econ = opcoesEcon(normalizarOpcoes({ ...PADRAO_NOVO, maquinas: true, sobrevivencia: true }));
    const { sala, msg } = salaDeMentira({ semente: 5, classico: true, regras: { construcao: true }, econ });
    await new Promise((r) => setTimeout(r, 0));
    const e2 = await sala.econDe(7); e2.itens[PISTAO] = 10;
    let empurrados = 0;
    for (let i = 0; i < 6; i++) {
      const z = i * 3;
      await msg({ t: 'bloco', x: 0, y: 10, z, b: PISTAO, de: 0, d: 0, j: 1 });
      if (sala.edicoes.get('0,10,' + z) !== PISTAO) continue;
      await msg({ t: 'pistao', x: 0, y: 10, z, e: 1, l: [...Array(12).fill(PEDRA), 0] });
      if (sala.edicoes.get('1,10,' + z) === CABECA) empurrados++;
    }
    ok(empurrados === 3, `sala (coletar e criar): blocos do mundo empurrados param na conta de 40 por minuto (${empurrados} de 6 pistões de 12)`);
  }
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
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(100); }
  return false;
}
// mundo novo sem internet, criativo e com o mod Máquinas
async function mundoSozinho(ctx, toque, nome) {
  const p = await ctx.newPage(); vigiar(p, nome);
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  const tocar = (sel) => (toque ? p.tap(sel) : p.click(sel));
  await tocar('#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])');
  if (await p.getAttribute('[data-modo=criativo]', 'aria-pressed') !== 'true') await tocar('[data-modo=criativo]');
  await J(p, () => document.querySelector('#m-novo [data-opcao=maquinas]').scrollIntoView({ block: 'center' }));
  await tocar('#m-novo [data-opcao=maquinas]');
  await tocar('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 2500);
  await J(p, () => { window.__jogo.dia = 0.3; window.__jogo.vida.protegido = 1e9; });
  return p;
}
// chão de pedra plano com ar em cima, perto do jogador; devolve a origem {x, y, z} (y = o chão)
async function palco(p) {
  return J(p, () => {
    const J_ = window.__jogo, j = J_.jog, m = J_.mundo, x0 = Math.floor(j.pos.x), z0 = Math.floor(j.pos.z), y0 = 50;
    for (let dx = -4; dx <= 18; dx++) for (let dz = -6; dz <= 6; dz++) { m.definir(x0 + dx, y0, z0 + dz, 3); for (let dy = 1; dy <= 10; dy++) m.definir(x0 + dx, y0 + dy, z0 + dz, 0); }
    for (const q of [...(J_.aldeoes ? J_.aldeoes.lista : []), ...(J_.bichos ? J_.bichos.lista : [])]) if (q && Math.hypot(q.x - x0, q.z - z0) < 30) { q.x += 60; q.z += 60; }
    j.voando = true; j.pos.x = x0 + 8.5; j.pos.y = y0 + 4; j.pos.z = z0 + 0.5; j.vel.x = j.vel.y = j.vel.z = 0;
    return { x: x0, y: y0, z: z0 };
  });
}
// põe o jogador em `de` olhando para o ponto `alvo` e usa (toque no meio da tela ou botão direito com o mouse travado)
async function olhar(p, de, alvo) {
  await J(p, (de) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = de[0]; j.pos.y = de[1]; j.pos.z = de[2]; j.vel.x = j.vel.y = j.vel.z = 0; }, de);
  // a câmera acompanha o jogador no quadro seguinte: só então dá para saber a altura do olho
  await ate(p, (de) => Math.abs(window.__jogo.camera.position.x - de[0]) < 0.3 && Math.abs(window.__jogo.camera.position.z - de[2]) < 0.3, de, 5000);
  await J(p, ([de, alvo]) => {
    const J_ = window.__jogo, j = J_.jog;
    j.pos.x = de[0]; j.pos.y = de[1]; j.pos.z = de[2]; j.vel.x = j.vel.y = j.vel.z = 0;
    const olho = J_.camera.position.y - j.pos.y; // altura do olho (a câmera acompanha no próximo quadro)
    const dx = alvo[0] - de[0], dy = alvo[1] - (de[1] + olho), dz = alvo[2] - de[2];
    j.yaw = Math.atan2(-dx, -dz); j.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, [de, alvo]);
  await esperar(p, 350);
}
async function usarAqui(p, toque) {
  if (toque) { const vp = p.viewportSize(); await p.touchscreen.tap(vp.width / 2, vp.height / 2); }
  else {
    // a foto (screenshot) pode soltar o mouse travado: clica para travar de novo antes de usar
    if (!await J(p, () => !!document.pointerLockElement)) { const vp = p.viewportSize(); await p.mouse.click(vp.width / 2, vp.height / 2); await esperar(p, 300); }
    await p.mouse.down({ button: 'right' }); await p.mouse.up({ button: 'right' });
  }
  await esperar(p, 400);
}
async function naMao(p, bloco) { await J(p, (bloco) => { const J_ = window.__jogo; J_.barra[0] = bloco; J_.slot = 0; }, bloco); }
// coloca `bloco` no topo do chão em (x, y+1, z), olhando de `de`
async function colocar(p, toque, bloco, x, y, z, de) {
  await naMao(p, bloco);
  for (let i = 0; i < 3; i++) {
    await olhar(p, de, [x + 0.5, y + 1.001, z + 0.5]);
    await usarAqui(p, toque);
    if (await J(p, ([x, y, z, bloco]) => window.__jogo.mundo.bloco(x, y + 1, z) === bloco, [x, y, z, bloco])) return true;
  }
  console.log('       colocar falhou:', bloco, x, y + 1, z, await J(p, ([x, y, z]) => window.__jogo.mundo.bloco(x, y + 1, z), [x, y, z]));
  return false;
}
const bl = (p, x, y, z) => J(p, ([x, y, z]) => window.__jogo.mundo.bloco(x, y, z), [x, y, z]);

async function local(nome, toque, ctx) {
  const p = await mundoSozinho(ctx, toque, nome);
  if (!toque) { const vp = p.viewportSize(); await p.mouse.click(vp.width / 2, vp.height / 2); await esperar(p, 300); }
  ok(await J(p, () => window.__jogo.opcoesMundo.maquinas !== false), `${nome}: mundo com Máquinas`);
  const c = await palco(p);
  const { x: X, y: Y, z: Z } = c;
  // ---- pistão: alavanca atrás, pistão virado para +x, 3 pedras na frente ----
  ok(await colocar(p, toque, PISTAO, X, Y, Z, [X + 4.5, Y + 2.5, Z + 0.5]), `${nome}: colocou o pistão pela tela`);
  const meta = await J(p, ([x, y, z]) => window.__jogo.mundo.metaEm(x, y, z), [X, Y + 1, Z]);
  ok(meta === 0, `${nome}: o pistão ficou com a cara para o jogador (+x): jeito ${meta}`);
  for (let i = 1; i <= 3; i++) ok(await colocar(p, toque, PEDRA, X + i, Y, Z, [X + i + 0.5, Y + 4, Z + 2.5]), `${nome}: pedra ${i} na frente do pistão`);
  ok(await colocar(p, toque, ALAVANCA, X - 1, Y, Z, [X - 0.5, Y + 4, Z + 2.5]), `${nome}: alavanca atrás do pistão`);
  await esperar(p, 400);
  ok(await bl(p, X + 1, Y + 1, Z) === PEDRA, `${nome}: sem energia o pistão fica parado`);
  // liga a alavanca (toque/clique nela)
  await olhar(p, [X - 0.5, Y + 4, Z + 2.5], [X - 0.5, Y + 1.15, Z + 0.5]);
  await usarAqui(p, toque);
  ok(await bl(p, X - 1, Y + 1, Z) === ALAVANCA_LIGADA, `${nome}: ligou a alavanca pela tela`);
  const empurrou = await ate(p, ([x, y, z]) => window.__jogo.mundo.bloco(x + 1, y + 1, z) === 254, [X, Y, Z], 8000);
  const fila = [];
  for (let i = 1; i <= 5; i++) fila.push(await bl(p, X + i, Y + 1, Z));
  ok(empurrou && fila.join() === [CABECA, PEDRA, PEDRA, PEDRA, 0].join(), `${nome}: o pistão empurrou as 3 pedras (${fila.join()})`);
  const salvas = await J(p, () => window.__jogo.mundo.listarEdicoes().filter((e) => e[3] === 253 || e[3] === 254));
  ok(salvas.some((e) => e[3] === PISTAO && e[4] === 0) && salvas.some((e) => e[3] === CABECA), `${nome}: fica salvo (pistão com o jeito e a cabeça)`);
  await olhar(p, [X + 2.5, Y + 3.5, Z + 4.5], [X + 1.5, Y + 1, Z + 0.5]);
  await esperar(p, 800);
  await p.screenshot({ path: SAIDA + `/pistao-${nome}-estendido.png`, timeout: 90000 });
  // desliga: recolhe, sem puxar
  await olhar(p, [X - 0.5, Y + 4, Z + 2.5], [X - 0.5, Y + 1.15, Z + 0.5]);
  await usarAqui(p, toque);
  const recolheu = await ate(p, ([x, y, z]) => window.__jogo.mundo.bloco(x + 1, y + 1, z) === 0, [X, Y, Z], 8000);
  ok(recolheu && await bl(p, X + 2, Y + 1, Z) === PEDRA && await bl(p, X + 4, Y + 1, Z) === PEDRA, `${nome}: desligou: a cabeça voltou e as pedras ficaram`);
  // obsidiana na frente: não empurra
  await J(p, ([x, y, z]) => window.__jogo.mundo.definir(x + 1, y + 1, z, 220), [X, Y, Z]);
  await olhar(p, [X - 0.5, Y + 4, Z + 2.5], [X - 0.5, Y + 1.15, Z + 0.5]);
  await usarAqui(p, toque);
  await esperar(p, 3000);
  ok(await bl(p, X + 1, Y + 1, Z) === 220 && await bl(p, X + 2, Y + 1, Z) === PEDRA, `${nome}: obsidiana na frente: o pistão não empurra`);
  await J(p, ([x, y, z]) => window.__jogo.mundo.definir(x + 1, y + 1, z, 0), [X, Y, Z]);
  const voltou = await ate(p, ([x, y, z]) => window.__jogo.mundo.bloco(x + 1, y + 1, z) === 254, [X, Y, Z], 8000);
  ok(voltou, `${nome}: tirou a obsidiana com a alavanca ligada: o pistão empurra`);
  // quebrar a cabeça quebra o pistão (e não sobra cabeça)
  if (!toque) {
    await naMao(p, 0);
    await olhar(p, [X + 1.5, Y + 4, Z + 2.5], [X + 1.5, Y + 1.9, Z + 0.5]);
    await p.mouse.down({ button: 'left' }); await esperar(p, 500); await p.mouse.up({ button: 'left' }); await esperar(p, 400);
    ok(await bl(p, X, Y + 1, Z) === 0 && await bl(p, X + 1, Y + 1, Z) === 0, `${nome}: quebrou a cabeça com o mouse: o pistão e a cabeça saíram`);
  }

  // ---- repetidor: alavanca -> fio -> repetidor (+x) -> lâmpada; mede o atraso em tiques ----
  const RZ = Z + 4;
  ok(await colocar(p, toque, REPETIDOR, X + 2, Y, RZ, [X - 1.5, Y + 2.5, RZ + 0.5]), `${nome}: colocou o repetidor olhando para +x`);
  ok(await colocar(p, toque, LAMPADA, X + 3, Y, RZ, [X + 3.5, Y + 4, RZ - 2.5]), `${nome}: lâmpada na frente do repetidor`);
  for (const [b, dx] of [[ALAVANCA, 0], [FIO, 1]]) ok(await colocar(p, toque, b, X + dx, Y, RZ, [X + dx + 0.5, Y + 4, RZ - 2.5]), `${nome}: ${b === FIO ? 'fio' : 'alavanca'} do repetidor`);
  const mr = await J(p, ([x, y, z]) => window.__jogo.mundo.metaEm(x, y, z), [X + 2, Y + 1, RZ]);
  ok(mr === 0, `${nome}: o repetidor manda o sinal para +x com atraso 1 (jeito ${mr})`);
  // liga a alavanca e conta os tiques até a lâmpada acender
  async function medir(ligar) {
    await J(p, ([x, y, z, alvo]) => {
      // anota o tique na hora em que cada bloco muda (olhar de tempos em tempos perdia tiques com o aparelho lento)
      const J_ = window.__jogo, m = J_.mundo, en = m.energia; window.__med = { alav: null, lamp: null };
      if (!m.__definir0) { m.__definir0 = m.definir; en.__deriv0 = en.definirDerivado; }
      m.definir = function (a, b, c, d, ...r) { if (window.__med && window.__med.alav === null && a === x && b === y && c === z && d === (alvo ? 103 : 102)) window.__med.alav = en.tique; return m.__definir0.call(this, a, b, c, d, ...r); };
      en.definirDerivado = function (a, b, c, d, ...r) { if (window.__med && window.__med.alav !== null && window.__med.lamp === null && a === x + 3 && b === y && c === z && d === (alvo ? 109 : 108)) window.__med.lamp = en.tique; return en.__deriv0.call(this, a, b, c, d, ...r); };
    }, [X, Y + 1, RZ, ligar]);
    await olhar(p, [X + 0.5, Y + 4, RZ - 2.5], [X + 0.5, Y + 1.15, RZ + 0.5]);
    await usarAqui(p, toque);
    await ate(p, () => window.__med.lamp !== null, null, 10000);
    const r = await J(p, () => window.__med);
    await J(p, () => { const m = window.__jogo.mundo; m.definir = m.__definir0; m.energia.definirDerivado = m.energia.__deriv0; });
    return r.lamp !== null && r.alav !== null ? r.lamp - r.alav : null;
  }
  const t1 = await medir(true);
  ok(t1 !== null && t1 >= 1 && t1 <= 3, `${nome}: atraso 1: a lâmpada acendeu ${t1} tiques depois da alavanca`);
  const fioLig = await bl(p, X + 1, Y + 1, RZ);
  ok(fioLig === 101, `${nome}: o fio de trás está ligado`);
  const t1d = await medir(false);
  ok(t1d !== null && t1d >= 1 && t1d <= 3, `${nome}: desligou: a lâmpada apagou ${t1d} tiques depois`);
  // toca 3 vezes no repetidor: atraso 4
  for (let i = 0; i < 3; i++) {
    const antes = await J(p, ([x, y, z]) => window.__jogo.mundo.metaEm(x, y, z), [X + 2, Y + 1, RZ]);
    for (let k = 0; k < 3; k++) {
      await olhar(p, [X + 2.5, Y + 4, RZ - 2.5], [X + 2.5, Y + 1.06, RZ + 0.5]); await usarAqui(p, toque);
      if (await J(p, ([x, y, z, a]) => window.__jogo.mundo.metaEm(x, y, z) !== a, [X + 2, Y + 1, RZ, antes])) break;
      console.log('       (diagnóstico) o toque no repetidor não pegou:', JSON.stringify(await J(p, ([x, y, z]) => { const J_ = window.__jogo, m = J_.mundo; return { meta: m.metaEm(x, y, z), bloco: m.bloco(x, y, z), travado: !!document.pointerLockElement, pausado: J_.pausado, mao: J_.barra[J_.slot] }; }, [X + 2, Y + 1, RZ])));
      if (process.env.DIAG) console.log('   toque no repetidor não pegou', i, k, JSON.stringify(await J(p, ([x, y, z]) => { const m = window.__jogo.mundo; return [m.metaEm(x, y, z), m.bloco(x, y, z), m.bloco(x - 2, y, z), !!document.pointerLockElement, window.__jogo.ctrl.travado]; }, [X + 2, Y + 1, RZ])));
    }
  }
  const m4 = await J(p, ([x, y, z]) => window.__jogo.mundo.metaEm(x, y, z), [X + 2, Y + 1, RZ]);
  ok(atrasoRep(m4) === 4 && dirRep(m4) === 0, `${nome}: tocou 3 vezes no repetidor: atraso ${atrasoRep(m4)} (direção ${dirRep(m4)})`);
  const t4 = await medir(true);
  ok(t4 !== null && t4 - t1 >= 2 && t4 - t1 <= 4, `${nome}: atraso 4: a lâmpada acendeu ${t4} tiques depois (atraso 1: ${t1})`);
  await olhar(p, [X + 2.5, Y + 2.6, RZ - 2], [X + 2.5, Y + 1, RZ + 0.5]);
  await esperar(p, 800);
  await p.screenshot({ path: SAIDA + `/pistao-${nome}-repetidor.png`, timeout: 90000 });
  // só para a frente: desliga a entrada, liga uma alavanca do lado da lâmpada; o fio de trás não acende
  await J(p, ([x, y, z]) => { const m = window.__jogo.mundo; m.definir(x, y, z, 102); m.definir(x + 4, y, z, 103); }, [X, Y + 1, RZ]);
  await esperar(p, 3000);
  ok(await bl(p, X + 3, Y + 1, RZ) === LAMPADA_LIGADA && await bl(p, X + 1, Y + 1, RZ) === FIO, `${nome}: energia na frente não volta pelo repetidor (o fio de trás fica apagado)`);
  // repetidor ligando um pistão (o sinal sai renovado da frente)
  await J(p, ([x, y, z]) => { const m = window.__jogo.mundo; m.definir(x + 4, y, z, 0); m.definir(x + 3, y, z, 253, false, 0); m.definir(x + 4, y, z, 3); m.definir(x, y, z, 103); }, [X, Y + 1, RZ]);
  const repPistao = await ate(p, ([x, y, z]) => window.__jogo.mundo.bloco(x + 4, y, z) === 254 && window.__jogo.mundo.bloco(x + 5, y, z) === 3, [X, Y + 1, RZ], 8000);
  ok(repPistao, `${nome}: o repetidor liga o pistão da frente`);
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Pistao');
  if (await a.getAttribute('[data-modo=criativo]', 'aria-pressed') !== 'true') await a.tap('[data-modo=criativo]');
  await J(a, () => document.querySelector('#m-novo [data-opcao=maquinas]').scrollIntoView({ block: 'center' }));
  await a.tap('#m-novo [data-opcao=maquinas]');
  await a.tap('#m-novo button[type=submit]');
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 2500);
  await J(a, () => { window.__jogo.dia = 0.3; window.__jogo.vida.protegido = 1e9; });
  const om = await J(a, () => ({ ...window.__jogo.opcoesMundo }));
  ok(om.maquinas !== false, 'online: mundo com Máquinas ' + JSON.stringify(om));
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', false);
  await conta(bt, 'Beto' + sfx);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 2000);
  // palco no céu (lá a sala só conhece ar): o chão de pedra fica só nos aparelhos (daRede), as peças a Ana põe de verdade
  const palcoCeu = ([x0, z0]) => { const J_ = window.__jogo, m = J_.mundo, y0 = 86;
    for (let dx = -4; dx <= 10; dx++) for (let dz = -4; dz <= 6; dz++) { m.definir(x0 + dx, y0, z0 + dz, 3, true); for (let dy = 1; dy <= 6; dy++) m.definir(x0 + dx, y0 + dy, z0 + dz, 0, true); }
    return { x: x0, y: y0, z: z0 }; };
  const xz = await J(a, () => [Math.floor(window.__jogo.jog.pos.x), Math.floor(window.__jogo.jog.pos.z)]);
  const c = await J(a, palcoCeu, xz);
  await J(bt, palcoCeu, xz);
  const { x: X, y: Y, z: Z } = c;
  await J(bt, ([X, Y, Z]) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = X + 2.5; j.pos.y = Y + 5; j.pos.z = Z + 6.5; j.yaw = 0; j.pitch = -0.5; }, [X, Y, Z]);
  await esperar(a, 2000);
  ok(await colocar(a, true, PISTAO, X, Y, Z, [X + 4.5, Y + 2.5, Z + 0.5]), 'online: a Ana colocou o pistão');
  for (let i = 1; i <= 2; i++) ok(await colocar(a, true, PEDRA, X + i, Y, Z, [X + i + 0.5, Y + 4, Z + 2.5]), `online: pedra ${i} na frente do pistão`);
  ok(await colocar(a, true, ALAVANCA, X - 1, Y, Z, [X - 0.5, Y + 4, Z + 2.5]), 'online: alavanca atrás do pistão');
  ok(await ate(bt, ([x, y, z]) => window.__jogo.mundo.bloco(x, y + 1, z) === 253 && window.__jogo.mundo.bloco(x + 2, y + 1, z) === 3, [X, Y, Z], 8000), 'online: o Beto vê o pistão e as pedras');
  await olhar(a, [X - 0.5, Y + 4, Z + 2.5], [X - 0.5, Y + 1.15, Z + 0.5]);
  await usarAqui(a, true);
  ok(await ate(a, ([x, y, z]) => window.__jogo.mundo.bloco(x + 1, y + 1, z) === 254, [X, Y, Z], 8000), 'online: a Ana ligou a alavanca e o pistão empurrou');
  const viuB = await ate(bt, ([x, y, z]) => { const m = window.__jogo.mundo; return m.bloco(x + 1, y + 1, z) === 254 && m.bloco(x + 2, y + 1, z) === 3 && m.bloco(x + 3, y + 1, z) === 3; }, [X, Y, Z], 8000);
  ok(viuB, 'online: o Beto viu a cabeça e as 2 pedras empurradas (a sala confirmou)');
  await bt.screenshot({ path: SAIDA + '/pistao-online-beto.png' });
  await olhar(a, [X - 0.5, Y + 4, Z + 2.5], [X - 0.5, Y + 1.15, Z + 0.5]);
  await usarAqui(a, true);
  ok(await ate(bt, ([x, y, z]) => window.__jogo.mundo.bloco(x + 1, y + 1, z) === 0 && window.__jogo.mundo.bloco(x + 2, y + 1, z) === 3, [X, Y, Z], 8000), 'online: desligou e o Beto viu o pistão recolher (as pedras ficam)');
  // aparelho modificado: pede para "estender" um pistão que não existe, empurrando um bloco inventado: a sala não faz nada
  const f = { x: X + 6, y: Y + 1, z: Z - 3 };
  await J(a, (f) => window.__jogo.sala.enviar({ t: 'pistao', x: f.x, y: f.y, z: f.z, e: 1, l: [190] }), f);
  await esperar(bt, 2500);
  ok(await J(bt, (f) => window.__jogo.mundo.bloco(f.x + 1, f.y, f.z) === 0 && window.__jogo.mundo.bloco(f.x + 2, f.y, f.z) === 0, f), 'online: pistão inventado não cria blocos');
  await a.context().close(); await bt.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
