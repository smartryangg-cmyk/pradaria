// Jogo clássico: Céu Partido. Criar o olho-do-céu na bancada (livro de receitas), jogar o olho (aponta para o
// santuário escondido), achar o santuário debaixo da terra, encaixar os olhos nas molduras (de verdade: olho na
// mão, mira, usar), o portal acende, atravessar para a ilha do meio (céu roxo, pedra-clara, pilares com
// cristal), vencer a Mariposa-Rainha de uma vez (a luta está em teste-mariposa.mjs) e voltar pelo portal do meio, ir de novo e cair no vazio (morre). Moldura não quebra.
// Computador e celular/tablet sem internet; online (2 jogadores) a sala confere (molduras de verdade, olho na
// mochila, viagem) e o amigo vê o portal aceso e atravessa também.
// Uso: (cd public && python3 -m http.server 8773), a sala e o site locais (npm run dev:sala / npm run dev) e
//   URL=http://localhost:8773 ONLINE=http://localhost:8788 node testes/teste-ceu.mjs   (PARTES=pc,tablet,celular,online)
// Sozinho este arquivo roda só o computador; teste-ceu-tablet, teste-ceu-celular e teste-ceu-online rodam as outras
// partes (cada arquivo cabe em menos de 3 minutos).
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:8765', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let falhas = 0; const erros = [];
const PARTES = (process.env.PARTES || 'pc').split(',');
const T0 = Date.now();
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m + ' [' + Math.round((Date.now() - T0) / 1000) + 's]'); if (!c) falhas++; };
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(100); }
  return false;
}
const OLHO = 1150, PO = 1133, CRISTAL_BRASA = 1132, MOLD = 206, MOLD_OLHO = 207, PORTAL = 208, PEDRA_CLARA = 209, CRISTAL = 210, CEU_Z = -52000;
const clicar = (p, sel, toque) => (toque ? p.tap(sel) : p.click(sel));
async function mundo(ctx, toque) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404/.test(m.text())) erros.push(m.text()); });
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  await clicar(p, '#bt-sozinho', toque);
  await p.waitForSelector('#m-novo:not([hidden])');
  await clicar(p, '#m-novo button[type=submit]', toque);
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 2500);
  await J(p, () => { window.__jogo.vida.protegido = 999; window.__jogo.dia = 0.3; });
  return p;
}
const bloco = (p, [x, y, z]) => J(p, ([x, y, z]) => window.__jogo.mundo.bloco(x, y, z), [x, y, z]);
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
const pos = (p) => J(p, () => { const j = window.__jogo.jog.pos; return [j.x, j.y, j.z]; });
const segurar = (p, id) => J(p, (id) => { const J_ = window.__jogo, i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; return i; }, id);
const por = (p, x, y, z, yaw = 0, pitch = 0) => J(p, ([x, y, z, yaw, pitch]) => { const j = window.__jogo.jog; j.voando = false; j.pos.x = x; j.pos.y = y; j.pos.z = z; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = yaw; j.pitch = pitch; }, [x, y, z, yaw, pitch]);
// mira o ponto (x, y, z) a partir dos olhos (a câmera)
async function mirarEm(p, alvo) {
  // espera a câmera chegar onde o jogador está (no tablet fraco/swiftshader um quadro demora)
  await ate(p, () => { const g = window.__jogo, c = g.camera.position, j = g.jog.pos; return Math.hypot(c.x - j.x, c.z - j.z) < 0.6 && Math.abs(c.y - j.y - 1.6) < 0.6; }, null, 15000);
  await J(p, ([x, y, z]) => {
    const g = window.__jogo, e = g.camera.position, j = g.jog;
    const dx = x - e.x, dy = y - e.y, dz = z - e.z;
    j.yaw = Math.atan2(-dx, -dz); j.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, alvo);
  // e virar para lá
  await ate(p, ([x, y, z]) => {
    const g = window.__jogo, e = g.camera.position, d = new e.constructor(); g.camera.getWorldDirection(d);
    const v = new e.constructor(x - e.x, y - e.y, z - e.z).normalize();
    return d.dot(v) > 0.995;
  }, alvo, 15000);
}
// o santuário mais perto de (x, z) e as molduras (pelas regras do jogo)
const santuario = (p, x, z) => J(p, async ([x, z]) => {
  const C = await import('/js/ceu-regras.js'), m = window.__jogo.mundo;
  const s = C.santuarioPerto(m.semente, x, z, m.limite || null);
  return { s, molduras: C.molduras(s), vao: C.vaoSantuario(s), meio: C.MEIO_CEU, topo: C.TOPO_ILHA, chegada: C.CHEGADA, pilares: C.pilares(m.semente) };
}, [x, z]);
const aviso = (p) => J(p, () => document.querySelector('#aviso').textContent);
const corNevoa = (p) => J(p, () => { const c = window.__jogo.cena.fog && window.__jogo.cena.fog.color; return c ? [c.r, c.g, c.b].map((v) => Math.round(v * 100) / 100) : null; });

// encaixa olhos nas molduras sem olho: em pé do lado de fora do anel, olho na mão, mira o encaixe e usa
async function encaixarTodas(p, S, nome, ate12 = true) {
  let n = 0;
  for (const [x, y, z] of S.molduras) {
    if (await bloco(p, [x, y, z]) === MOLD_OLHO) continue;
    const dx = x - S.s.x, dz = z - S.s.z, ox = Math.abs(dx) === 2 ? Math.sign(dx) : 0, oz = Math.abs(dz) === 2 ? Math.sign(dz) : 0;
    await por(p, x + ox * 1.5 + 0.5, y, z + oz * 1.5 + 0.5);
    await segurar(p, OLHO);
    await mirarEm(p, [x + 0.5, y + 1, z + 0.5]);
    await J(p, () => window.__jogo.usar(null)); await esperar(p, 250);
    n++;
    if (!ate12 && n >= 2) break;
  }
  return n;
}

// completo: o computador faz tudo; no tablet e no celular (para o teste caber no tempo) as molduras já vêm com olho,
// menos `faltam`, e cada um faz uma parte da volta (tablet: cair no vazio; celular: portal do meio)
async function sozinho(nome, ctx, toque, completo = true, faltam = 12) {
  const p = await mundo(ctx, toque);
  ok(await J(p, () => window.__jogo.vida.classico() && !!window.__jogo.mundo.gen), nome + ': mundo novo é o jogo clássico');
  const j0 = (await pos(p)).map(Math.floor);
  // palco: chão de pedra com a bancada na frente
  await J(p, ([x, y, z]) => {
    const m = window.__jogo.mundo, y0 = 70;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) { m.definir(x + dx, y0, z + dz, 3); for (let dy = 1; dy <= 6; dy++) m.definir(x + dx, y0 + dy, z + dz, 0); }
    m.definir(x, y0 + 1, z - 2, 34);
  }, j0);
  await por(p, j0[0] + 0.5, 71, j0[2] + 0.5);
  await J(p, (l) => { const m = window.__jogo.mercado; for (const [id, n] of l) m.mexer({ t: 'pegar', id, n }, true); }, [[PO, 14], [CRISTAL_BRASA, 14], [1108, 1]]);
  await esperar(p, 300);
  // ---------- criar o olho na bancada: livro de receitas (cliques) e mais 13 de uma vez ----------
  for (let k = 0; k < 3 && (await p.textContent('#inv-titulo')) !== 'Bancada'; k++) {
    await segurar(p, 1108); await mirarEm(p, [j0[0] + 0.5, 71.5, j0[2] - 1.5]);
    await J(p, () => window.__jogo.usar(null)); await esperar(p, 700);
  }
  ok((await p.textContent('#inv-titulo')) === 'Bancada', nome + ': abriu a bancada');
  await clicar(p, '#inv-livro:visible', toque); await esperar(p, 300);
  ok(await p.isVisible('.receita[data-receita=olho-do-ceu]'), nome + ': o olho-do-céu está no livro de receitas');
  await clicar(p, '.receita[data-receita=olho-do-ceu]', toque); await esperar(p, 400);
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-bancada.png` });
  await clicar(p, '#inv-saida', toque); await esperar(p, 400);
  ok(await qtd(p, OLHO) === 1 && await qtd(p, PO) === 13 && await qtd(p, CRISTAL_BRASA) === 13, nome + ': criou 1 olho-do-céu (pó de luzita + cristal de brasa)');
  await J(p, () => window.__jogo.mercado.criar('olho-do-ceu', true, 13)); await esperar(p, 300);
  ok(await qtd(p, OLHO) === 14, nome + ': 14 olhos na mochila');
  if (await p.isVisible('#inventario')) await clicar(p, '#inventario [data-fechar]', toque);
  ok(await ate(p, () => document.querySelector('#inventario').hidden && !window.__jogo.pausado, null, 5000), nome + ': fechou a bancada');
  await esperar(p, 300);
  // ---------- jogar o olho: aponta para o santuário ----------
  const S = await santuario(p, j0[0], j0[2]);
  await segurar(p, OLHO);
  await por(p, j0[0] + 0.5, 71, j0[2] + 0.5, 0, 0.9); await esperar(p, 200);
  // (o nome da vila que aparece ao chegar perto dela pode tomar o lugar do aviso: aí joga de novo, como o jogador faria)
  let txt = '';
  for (let t = 0; t < 3 && !/uns \d+ blocos/.test(txt); t++) { if (t) await esperar(p, 1500); await J(p, () => window.__jogo.usar(null)); await esperar(p, 400); txt = await aviso(p); }
  const dist = Math.hypot(S.s.x - j0[0], S.s.z - j0[2]);
  const m = /uns (\d+) blocos/.exec(txt);
  ok(m && Math.abs(+m[1] - dist) <= 10, nome + `: jogou o olho: "${txt}" (de verdade ${Math.round(dist)})`);
  ok(await qtd(p, OLHO) === 14, nome + ': jogar não gasta o olho');
  await esperar(p, 300);
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-olho-voando.png` });
  // anda até lá (teleporte) e joga de novo: está embaixo
  const hS = await J(p, ([x, z]) => window.__jogo.mundo.chao(x, z), [S.s.x, S.s.z]);
  await por(p, S.s.x + 2.5, hS + 1, S.s.z + 1.5, 0, 0.9); await esperar(p, 800);
  for (let t = 0; t < 3; t++) { if (t) await esperar(p, 1500); await J(p, () => window.__jogo.usar(null)); await esperar(p, 300); if (/embaixo/.test(await aviso(p))) break; }
  ok(/embaixo/.test(await aviso(p)), nome + ': em cima do santuário o olho diz para cavar (' + (await aviso(p)) + ')');
  ok(hS > S.s.y + 7, nome + `: santuário escondido debaixo da terra (chão ${hS}, teto ${S.s.y + 7})`);
  // cava até lá (o buraco) e entra
  await J(p, ([x, y0, y1, z]) => { const g = window.__jogo; for (let y = y1; y >= y0; y--) for (const [a, c] of [[0, 0], [1, 0]]) if (g.mundo.bloco(x + a, y, z + c)) g.comoJogador(() => g.mundo.definir(x + a, y, z + c, 0)); }, [S.s.x + 3, S.s.y + 7, hS, S.s.z + 3]);
  await por(p, S.s.x + 3.5, S.s.y + 1, S.s.z + 3.5); await esperar(p, 1500);
  const dentro = await J(p, ([x, y, z]) => { const m = window.__jogo.mundo, c = {}; for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) for (let dy = 0; dy <= 7; dy++) { const b = m.bloco(x + dx, y + dy, z + dz); c[b] = (c[b] || 0) + 1; } return c; }, [S.s.x, S.s.y, S.s.z]);
  ok((dentro[MOLD] | 0) + (dentro[MOLD_OLHO] | 0) === 12 && dentro[246] > 400, nome + `: dentro do santuário: 12 molduras (${dentro[MOLD_OLHO] | 0} já com olho), paredes de tijolo de pedra`);
  await mirarEm(p, [S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5]); await esperar(p, 500);
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-santuario.png` });
  // moldura não quebra
  const M0 = S.molduras[0];
  await segurar(p, 1108); await mirarEm(p, [M0[0] + 0.5, M0[1] + 1, M0[2] + 0.5]);
  await J(p, () => window.__jogo.quebrar(null)); await esperar(p, 1500);
  ok([MOLD, MOLD_OLHO].includes(await bloco(p, M0)), nome + ': a moldura não quebra');
  // ---------- encaixar os olhos ----------
  if (faltam < 12) {
    // preparo (tablet e celular): as primeiras molduras já com olho; as últimas `faltam` são encaixadas de verdade
    // (só as vazias: algumas já nascem com olho; as últimas `faltam` vazias ficam para encaixar, senão o portal nunca acende)
    const vaziasAntes = [];
    for (const c of S.molduras) if ((await bloco(p, c)) === MOLD) vaziasAntes.push(c);
    await J(p, (L) => { for (const [x, y, z] of L) window.__jogo.mundo.definir(x, y, z, 207); }, vaziasAntes.slice(0, Math.max(0, vaziasAntes.length - faltam)));
  }
  const vazias = (await Promise.all(S.molduras.map((c) => bloco(p, c)))).filter((v) => v === MOLD).length;
  const antes = await qtd(p, OLHO);
  await encaixarTodas(p, S, nome);
  const cheias = (await Promise.all(S.molduras.map((c) => bloco(p, c)))).filter((v) => v === MOLD_OLHO).length;
  ok(cheias === 12, nome + `: encaixou os olhos (${cheias}/12 molduras com olho)`);
  ok(await qtd(p, OLHO) === antes - vazias, nome + `: gastou ${vazias} olhos (um por moldura vazia)`);
  ok((await Promise.all(S.vao.map((c) => bloco(p, c)))).every((v) => v === PORTAL), nome + ': com as 12 o portal acendeu (3x3)');
  await por(p, S.s.x + 3.5, S.s.y + 1, S.s.z + 3.5); await mirarEm(p, [S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5]); await esperar(p, 600);
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-portal-aceso.png` });
  // ---------- atravessar ----------
  await por(p, S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 6000), nome + ': atravessou para o Céu Partido');
  await esperar(p, 3000);
  const pc = await pos(p);
  ok(Math.hypot(pc[0] - S.chegada[0], pc[2] - S.chegada[2]) < 3 && Math.abs(pc[1] - S.chegada[1]) < 2, nome + `: chegou na ilha do meio (${pc.map(Math.round)})`);
  const fog = await corNevoa(p);
  ok(fog && fog[2] > fog[1] * 1.3 && fog[0] < 0.25 && fog[1] < 0.2, nome + ': céu escuro e roxo ' + JSON.stringify(fog));
  const em = await J(p, () => { const j = window.__jogo.jog.pos, m = window.__jogo.mundo, c = {}; for (let dx = -50; dx <= 50; dx += 2) for (let dz = -70; dz <= 30; dz += 2) for (let y = 1; y < 95; y++) { const b = m.bloco(Math.floor(j.x) + dx, y, Math.floor(j.z) + dz); c[b] = (c[b] || 0) + 1; } return c; });
  const cristais = (await Promise.all(S.pilares.map(([x, z, , t]) => bloco(p, [x, t + 1, z])))).filter((v) => v === CRISTAL).length;
  ok(em[PEDRA_CLARA] > 1000 && em[220] > 50 && cristais === 8 && !em[1] && !em[5], nome + `: pedra-clara (${em[PEDRA_CLARA]}), pilares de obsidiana (${em[220]}) com ${cristais} cristais no topo, sem grama nem água`);
  await J(p, () => { window.__jogo.jog.pitch = 0.35; }); await esperar(p, 1500);
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-ilha.png` });
  if (!completo && nome === 'tablet') return vazio(p, nome, S, toque);
  // ---------- voltar pelo portal do meio ----------
  // o portal de volta só acende vencendo a Mariposa-Rainha (a luta de verdade está em teste-mariposa.mjs): aqui ela
  // cai de uma vez e o mundo já conta como zerado (sem os créditos no meio do teste)
  ok(await bloco(p, [0, S.topo, S.meio]) === 0, nome + ': antes de vencer a Mariposa-Rainha o portal de volta está apagado');
  await J(p, () => { const g = window.__jogo; g.marcarZerado(); for (let i = 0; i < 100 && !g.mariposa.vencida(); i++) g.mariposa.bater(9); });
  ok(await ate(p, (L) => L.every((q) => window.__jogo.mundo.bloco(...q) === 208), [[0, S.topo, S.meio], [1, S.topo, S.meio - 1]], 3000), nome + ': vencida, o portal de volta acendeu');
  await por(p, 0.5, S.topo + 2, S.meio + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z >= Z, CEU_Z, 6000), nome + ': voltou pelo portal do meio da ilha');
  await esperar(p, 1500);
  const pv = await pos(p);
  ok(Math.hypot(pv[0], pv[2]) < 260, nome + `: voltou para o começo do mundo (${pv.map(Math.round)})`);
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-voltou.png` });
  if (!completo) return p;
  // ---------- ir de novo e cair no vazio ----------
  await por(p, S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 6000), nome + ': o portal do santuário continua aceso (foi de novo)');
  await esperar(p, 1000);
  return vazio(p, nome, S, toque);
}
// cair no vazio do Céu: morre (como no clássico) e renasce lá em cima
async function vazio(p, nome, S, toque) {
  await por(p, 0.5, 60, S.meio + 130.5);
  ok(await ate(p, () => !document.querySelector('#morte').hidden, null, 12000), nome + ': caiu no vazio e morreu');
  ok(/vazio/i.test(await p.textContent('#morte-txt')), nome + ': "' + (await p.textContent('#morte-txt')) + '"');
  await p.screenshot({ path: SAIDA + `/ceu-${nome}-vazio.png` });
  await p.waitForSelector('#bt-renascer', { state: 'visible', timeout: 20000 });
  await clicar(p, '#bt-renascer', toque); await esperar(p, 1500);
  ok(!(await J(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z)), nome + ': renasceu lá em cima');
  return p;
}

if (PARTES.includes('pc')) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await sozinho('pc', ctx, false);
  await ctx.close();
}
{
  for (const [nome, d, faltam] of [['tablet', devices['Galaxy Tab S4'], 2], ['celular', { ...devices['Pixel 5'], viewport: { width: 851, height: 393 } }, 1]]) {
    if (!PARTES.includes(nome) && !PARTES.includes('toque')) continue;
    const ctx = await b.newContext({ ...d });
    await sozinho(nome, ctx, true, false, faltam);
    await ctx.close();
  }
}

// ================= online: a sala confere =================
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
  const a = await pagina('Ana');
  await conta(a, 'Ana' + sfx);
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Ceu');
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
  ok(await J(a, () => !!window.__jogo.mundo.gen), 'online: mundo clássico');
  const S = await santuario(a, 0, 0);
  // os dois descem para o santuário (como se tivessem cavado)
  await por(a, S.s.x + 3.5, S.s.y + 1, S.s.z + 3.5); await por(bt, S.s.x - 3.5, S.s.y + 1, S.s.z + 3.5);
  await esperar(a, 2500);
  await J(a, (itens) => window.__jogo.sala.enviar({ t: 'teste-dar', itens }), { [OLHO]: 12 });
  ok(await ate(a, (id) => window.__jogo.mercado.qtd(id) === 12, OLHO, 6000), 'online: Ana começou com 12 olhos-do-céu');
  // trapaças: portal posto direto, moldura quebrada mentindo o "de", encaixar onde não é moldura
  const T = S.vao[0], M0 = S.molduras[0];
  await J(a, ([T, M]) => {
    const s = window.__jogo.sala;
    s.enviar({ t: 'bloco', x: T[0], y: T[1], z: T[2], b: 208, de: 0, j: 1 });
    s.enviar({ t: 'bloco', x: M[0], y: M[1], z: M[2], b: 0, de: 3, j: 1 });
    s.enviar({ t: 'ceu-encaixar', x: T[0], y: T[1] - 1, z: T[2] });
    s.enviar({ t: 'ceu-ir', x: T[0], y: T[1], z: T[2] });
  }, [T, M0]);
  await esperar(a, 2000);
  ok(await bloco(bt, T) === 0 && [MOLD, MOLD_OLHO].includes(await bloco(bt, M0)) && await bloco(bt, [T[0], T[1] - 1, T[2]]) === 246, 'online: portal posto à mão, moldura quebrada e encaixe fora da moldura: a sala não aceita');
  ok(!(await J(a, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z)) && await qtd(a, OLHO) === 12, 'online: sem portal aceso ninguém vai para o Céu, e nenhum olho gasto');
  const vazias = (await Promise.all(S.molduras.map((c) => bloco(a, c)))).filter((v) => v === MOLD).length;
  await encaixarTodas(a, S, 'online');
  ok(await ate(bt, (L) => L.every((q) => window.__jogo.mundo.bloco(...q) === 207), S.molduras, 8000), 'online: Ana encaixou os olhos e o Beto vê as 12 molduras cheias');
  ok(await ate(bt, (L) => L.every((q) => window.__jogo.mundo.bloco(...q) === 208), S.vao, 8000), 'online: o Beto vê o portal aceso');
  ok(await ate(a, ([id, n]) => window.__jogo.mercado.qtd(id) === n, [OLHO, 12 - vazias], 6000), `online: a sala gastou ${vazias} olhos da mochila da Ana`);
  await por(bt, S.s.x - 3.5, S.s.y + 1, S.s.z + 3.5); await mirarEm(bt, [S.s.x + 0.5, S.s.y + 1.5, S.s.z + 0.5]); await esperar(bt, 800);
  await bt.screenshot({ path: SAIDA + '/ceu-online-beto-ve.png' });
  // Ana atravessa (a sala confere o portal e manda)
  await por(a, S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(a, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 10000), 'online: Ana atravessou para o Céu Partido');
  await por(bt, S.s.x - 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(bt, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 10000), 'online: o Beto (tablet) também atravessou');
  await esperar(bt, 3000);
  const pa = await pos(a), pb = await pos(bt);
  ok(Math.hypot(pa[0] - pb[0], pa[2] - pb[2]) < 4, `online: os dois na ilha do meio (${pa.map(Math.round)} e ${pb.map(Math.round)})`);
  ok(await ate(bt, (Z) => window.__jogo.outrosLista.some((o) => o.grupo.position.z < Z), CEU_Z, 6000), 'online: o Beto vê a Ana no Céu');
  await J(bt, () => { window.__jogo.jog.pitch = 0.3; }); await esperar(bt, 1200);
  await bt.screenshot({ path: SAIDA + '/ceu-online-beto-ceu.png' });
  // a volta pelo portal do meio (que só acende vencendo a Mariposa-Rainha) está em teste-mariposa.mjs
  await a.close(); await bt.close();
}

ok(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await b.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
