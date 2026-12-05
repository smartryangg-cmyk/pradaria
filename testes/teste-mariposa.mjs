// Jogo clássico: a Mariposa-Rainha (o chefe do Céu Partido). Chegar no Céu pelo portal do santuário, ver o chefe
// voando com a barra de vida no alto, o raio de cura saindo dos cristais, o pó que machuca embaixo dela, bater nela
// de verdade (espada na mão, mira, golpe) quando ela mergulha, a cura dos cristais, quebrar os cristais subindo nos
// pilares (de verdade), vencer: experiência, portal de volta aceso, ovo na borda da bacia; atravessar o portal de
// volta pela primeira vez mostra os créditos (pular), a segunda vez não. Guardado no aparelho.
// Computador, tablet e celular sem internet; online (2 jogadores) a sala guarda a vida, todos veem o mesmo chefe,
// a sala confere os golpes (lugar e ritmo) e, vencida, acende o portal e dá a experiência para os dois.
// Uso: (cd public && python3 -m http.server 8775), a sala e o site locais (npm run dev:sala / npm run dev) e
//   URL=http://localhost:8775 ONLINE=http://localhost:8787 node testes/teste-mariposa.mjs   (PARTES=pc,tablet,celular,online)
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
const OLHO = 1150, ESPADA = 1116, MOLD = 206, MOLD_OLHO = 207, PORTAL = 208, CRISTAL = 210, CEU_Z = -52000;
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
const pos = (p) => J(p, () => { const j = window.__jogo.jog.pos; return [j.x, j.y, j.z]; });
const segurar = (p, id) => J(p, (id) => { const J_ = window.__jogo, i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; return i; }, id);
const por = (p, x, y, z, yaw = 0, pitch = 0) => J(p, ([x, y, z, yaw, pitch]) => { const j = window.__jogo.jog; j.voando = false; j.pos.x = x; j.pos.y = y; j.pos.z = z; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = yaw; j.pitch = pitch; }, [x, y, z, yaw, pitch]);
async function mirarEm(p, alvo) {
  await ate(p, () => { const g = window.__jogo, c = g.camera.position, j = g.jog.pos; return Math.hypot(c.x - j.x, c.z - j.z) < 0.6 && Math.abs(c.y - j.y - 1.6) < 0.6; }, null, 15000);
  await J(p, ([x, y, z]) => {
    const g = window.__jogo, e = g.camera.position, j = g.jog;
    const dx = x - e.x, dy = y - e.y, dz = z - e.z;
    j.yaw = Math.atan2(-dx, -dz); j.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, alvo);
  await ate(p, ([x, y, z]) => {
    const g = window.__jogo, e = g.camera.position, d = new e.constructor(); g.camera.getWorldDirection(d);
    const v = new e.constructor(x - e.x, y - e.y, z - e.z).normalize();
    return d.dot(v) > 0.995;
  }, alvo, 15000);
}
// mira na Mariposa (onde ela está agora) e bate (mão = quebrar; toque = usar)
async function baterNela(p, toque) {
  const q = await J(p, () => { const v = window.__jogo.mariposa.posicao(); return v && [v.x, v.y, v.z]; });
  await mirarEm(p, q);
  return J(p, (t) => { const g = window.__jogo; if (!g.mirar(null).chefe) return false; if (t) g.usar(null); else g.quebrar(null); return true; }, toque);
}
const R = (p) => J(p, async () => {
  const C = await import('/js/ceu-regras.js'), m = window.__jogo.mundo;
  const s = C.santuarioPerto(m.semente, 0, 0, m.limite || null);
  return { s, molduras: C.molduras(s), vao: C.vaoSantuario(s), meio: C.MEIO_CEU, topo: C.TOPO_ILHA, pilares: C.pilares(m.semente), cristais: C.cristais(m.semente), volta: C.celulasVolta() };
});
// fase do voo agora (o mesmo relógio do jogo)
const fase = (p) => J(p, async () => { const M = await import('/js/mariposa-regras.js'), g = window.__jogo; return M.voo(g.mundo.semente, (Date.now()) / 1000).fase; });
const esperarFase = (p, f, ms = 25000) => ate(p, async (f) => { const M = await import('/js/mariposa-regras.js'); return M.voo(window.__jogo.mundo.semente, Date.now() / 1000).fase === f; }, f, ms);
const vidaM = (p) => J(p, () => window.__jogo.mariposa.vida());
const aviso = (p) => J(p, () => document.querySelector('#aviso').textContent);
const barraChefe = (p) => J(p, () => { const e = document.querySelector('#chefe'); if (e.hidden) return null; const r = e.getBoundingClientRect(); const cruza = [...document.querySelectorAll('#topo button, #status, #minimapa')].some((o) => { const q = o.getBoundingClientRect(); return q.width && !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom); }); return { cruza, txt: e.querySelector('b').textContent, w: e.querySelector('i').style.width, r: [r.left, r.top, r.right, r.bottom], vw: innerWidth }; });
// quebra o bloco de verdade: mirando e segurando (quebrar() a cada 260 ms, como o controle)
async function quebrarDeVerdade(p, c) {
  await mirarEm(p, [c[0] + 0.5, c[1] + 0.5, c[2] + 0.5]);
  return J(p, async ([x, y, z]) => { for (let k = 0; k < 30 && window.__jogo.mundo.bloco(x, y, z); k++) { window.__jogo.quebrar(null); await new Promise((r) => setTimeout(r, 260)); } return window.__jogo.mundo.bloco(x, y, z); }, c);
}
// pula os créditos (o botão Pular) e espera o jogo voltar
async function pularCreditos(p, toque) {
  await clicar(p, '#creditos .cred-pular', toque);
  return ate(p, () => document.querySelector('#creditos').hidden && !window.__jogo.pausado, null, 6000);
}

async function sozinho(nome, ctx, toque, completo) {
  const p = await mundo(ctx, toque);
  ok(await J(p, () => window.__jogo.vida.classico() && !!window.__jogo.mundo.gen), nome + ': mundo novo é o jogo clássico');
  const S = await R(p);
  await J(p, (l) => { const m = window.__jogo.mercado; for (const [id, n] of l) m.mexer({ t: 'pegar', id, n }, true); }, [[ESPADA, 1], [1108, 1]]);
  // o santuário com o portal aceso (encaixar os olhos está em teste-ceu.mjs): entra pelo portal
  await J(p, ([L, V]) => { const m = window.__jogo.mundo; for (const [x, y, z] of L) m.definir(x, y, z, 207); for (const [x, y, z] of V) m.definir(x, y, z, 208); }, [S.molduras, S.vao]);
  await por(p, S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 8000), nome + ': atravessou o portal para o Céu Partido');
  await esperar(p, 2500);
  // ---------- ela está lá ----------
  ok(await ate(p, () => window.__jogo.mariposa.visivel, null, 8000), nome + ': a Mariposa-Rainha voa em volta da ilha');
  const bc = await barraChefe(p);
  ok(bc && bc.txt === 'Mariposa-Rainha' && parseFloat(bc.w) === 100 && bc.r[0] >= 0 && bc.r[2] <= bc.vw && bc.r[1] >= 0 && !bc.cruza, nome + ': barra de vida no alto da tela com o nome (' + JSON.stringify(bc) + ')');
  ok(/Mariposa-Rainha guarda o Céu/.test(await aviso(p)), nome + ': aviso de chegada: "' + (await aviso(p)) + '"');
  ok(await J(p, () => window.__jogo.mariposa.cristais) === 8, nome + ': 8 cristais vivos');
  ok((await Promise.all(S.volta.map((c) => bloco(p, c)))).every((v) => v === 0), nome + ': o portal de volta está apagado (a bacia vazia)');
  await por(p, 0.5, S.topo + 2, S.meio + 0.5); await esperar(p, 1500);
  ok(await J(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z), nome + ': pisar na bacia apagada não leva de volta');
  // olhar para ela (screenshot)
  await por(p, 0.5, S.topo + 1, S.meio + 20.5);
  const q0 = await J(p, () => { const v = window.__jogo.mariposa.posicao(); return [v.x, v.y, v.z]; });
  await mirarEm(p, q0); await esperar(p, 500);
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-voando.png` });

  // ---------- o pó e os golpes (ela mergulha em cima de quem está na ilha) ----------
  const A = [8.5, S.topo + 1, S.meio + 8.5];
  await esperarFase(p, 'roda');
  await por(p, ...A);
  ok(await esperarFase(p, 'baixa', 25000), nome + ': ela mergulhou');
  await esperar(p, 300);
  const qb = await J(p, () => { const v = window.__jogo.mariposa.posicao(); return [v.x, v.y, v.z]; });
  ok(Math.hypot(qb[0] - A[0], qb[2] - A[2]) < 3 && qb[1] < S.topo + 4, nome + `: mergulhou em cima do jogador (${qb.map(Math.round)})`);
  // sai de baixo dela (do pó) e bate de verdade (espada na mão)
  await por(p, A[0] + 4, A[1], A[2]);
  await segurar(p, ESPADA);
  const antes = await vidaM(p);
  let acertos = 0;
  for (let k = 0; k < 6 && (await fase(p)) === 'baixa'; k++) { if (await baterNela(p, toque)) acertos++; await esperar(p, 650); }
  const depois = await vidaM(p);
  ok(acertos >= 1 && depois < antes - 2, nome + `: bateu nela de verdade (${acertos} golpes, vida ${antes.toFixed(1)} -> ${depois.toFixed(1)})`);
  // os cristais curam: o raio aparece e a vida sobe
  const c0 = await vidaM(p); await esperar(p, 1500); const c1 = await vidaM(p);
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-golpe.png` });
  ok(c1 > c0 + 0.8 && await J(p, () => window.__jogo.mariposa.raioVisivel), nome + `: o cristal cura (${c0.toFixed(1)} -> ${c1.toFixed(1)}) e o raio de luz aparece`);
  // ---------- o pó (na volta seguinte ela mergulha de novo em cima de quem está na ilha) ----------
  await por(p, ...A);
  await esperarFase(p, 'roda', 25000);
  ok(await esperarFase(p, 'baixa', 25000), nome + ': mergulhou de novo');
  const v0 = await J(p, () => { const v = window.__jogo.vida; v.protegido = 0; return v.atual; });
  await esperar(p, 1300);
  const v1 = await J(p, () => { const v = window.__jogo.vida, a = v.atual, mo = v.motivo; v.protegido = 999; v.atual = v.max; v.desenhar(); return [a, mo]; });
  ok(v1[0] < v0 && v1[1] === 'mariposa', nome + `: o pó embaixo dela machucou (${v0} -> ${v1[0]}, motivo ${v1[1]})`);
  await por(p, A[0] + 5, A[1], A[2] + 3);
  await mirarEm(p, await J(p, () => { const v = window.__jogo.mariposa.posicao(); return [v.x, v.y - 1, v.z]; }));
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-po.png` });
  // ---------- quebrar os cristais: sobe no pilar e quebra ----------
  const [px, pz, , pt] = S.pilares[0];
  await por(p, px + 1.5, pt + 1, pz + 0.5); await esperar(p, 800);
  await segurar(p, 1108);
  const r = await quebrarDeVerdade(p, [px, pt + 1, pz]);
  ok(r === 0, nome + ': subiu no pilar e quebrou o cristal');
  ok(await ate(p, () => window.__jogo.mariposa.cristais === 7, null, 3000) && /Sobraram 7/.test(await aviso(p)), nome + ': "' + (await aviso(p)) + '"');
  await mirarEm(p, [0.5, S.topo + 1, S.meio + 0.5]); await esperar(p, 300);
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-pilar.png` });
  if (completo) {
    // mais um de verdade (outro pilar), o resto de uma vez
    const [qx, qz, , qt] = S.pilares[1];
    await por(p, qx + 1.5, qt + 1, qz + 0.5); await esperar(p, 800);
    ok(await quebrarDeVerdade(p, [qx, qt + 1, qz]) === 0, nome + ': quebrou o segundo cristal');
  }
  await J(p, (L) => { const g = window.__jogo; for (const [x, y, z] of L) g.comoJogador(() => g.mundo.definir(x, y, z, 0)); }, S.cristais);
  ok(await ate(p, () => window.__jogo.mariposa.cristais === 0, null, 3000), nome + ': todos os cristais quebrados');
  const s0 = await vidaM(p); await esperar(p, 1500); const s1 = await vidaM(p);
  ok(Math.abs(s1 - s0) < 0.01 && !(await J(p, () => window.__jogo.mariposa.raioVisivel)), nome + ': sem cristal ela não cura mais e o raio some');
  // ---------- vencer ----------
  await por(p, 0.5, S.topo + 1, S.meio + 12.5);
  const xp0 = await J(p, () => window.__jogo.mercado.e.xp | 0);
  await J(p, () => { const m = window.__jogo.mariposa; for (let i = 0; i < 200 && !m.vencida(); i++) m.bater(8); });
  ok(await J(p, () => window.__jogo.mariposa.vencida()), nome + ': a Mariposa-Rainha caiu');
  ok(/caiu|nível/.test(await aviso(p)), nome + ': "' + (await aviso(p)) + '"');
  await esperar(p, 800);
  await mirarEm(p, [0.5, S.topo + 1, S.meio + 0.5]);
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-caindo.png` });
  ok(await J(p, () => window.__jogo.mercado.e.xp | 0) === xp0 + 500, nome + `: +500 de experiência (${xp0} -> ${await J(p, () => window.__jogo.mercado.e.xp | 0)})`);
  ok((await Promise.all(S.volta.map((c) => bloco(p, c)))).every((v) => v === PORTAL), nome + ': o portal de volta acendeu (3x3)');
  ok(await ate(p, () => window.__jogo.mariposa.ovoVisivel && document.querySelector('#chefe').hidden, null, 6000), nome + ': o ovo apareceu na borda da bacia e a barra sumiu');
  await esperar(p, 800);
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-vencida.png` });
  ok(await J(p, () => { try { return JSON.parse(localStorage.getItem('pradaria.mariposa.local.' + window.__jogo.mundo.semente)).vencida === true; } catch { return false; } }), nome + ': vencida fica guardada no aparelho');
  // ---------- a volta: créditos na primeira vez ----------
  ok(!(await J(p, () => window.__jogo.zerou())), nome + ': ainda não zerou');
  await por(p, 0.5, S.topo + 1, S.meio + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z >= Z, CEU_Z, 6000), nome + ': atravessou o portal de volta');
  ok(await ate(p, () => !document.querySelector('#creditos').hidden, null, 5000), nome + ': os créditos começaram');
  ok(await J(p, () => window.__jogo.zerou()), nome + ': o mundo conta como zerado');
  await esperar(p, 2500);
  await p.screenshot({ path: SAIDA + `/mariposa-${nome}-creditos.png` });
  ok(await pularCreditos(p, toque), nome + ': pulou os créditos e voltou a jogar');
  ok(!(await J(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z)) && !(await J(p, () => window.__jogo.pausado)), nome + ': em casa, jogando');
  if (!completo) return p;
  // ---------- de novo: sem créditos ----------
  await por(p, S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 8000), nome + ': foi de novo ao Céu');
  await esperar(p, 2000);
  ok(!(await J(p, () => window.__jogo.mariposa.visivel)) && await J(p, () => document.querySelector('#chefe').hidden) && await J(p, () => window.__jogo.mariposa.ovoVisivel), nome + ': a Mariposa continua vencida (sem barra), o ovo continua lá');
  await por(p, 0.5, S.topo + 1, S.meio + 0.5);
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z >= Z, CEU_Z, 6000), nome + ': voltou de novo');
  await esperar(p, 1500);
  ok(await J(p, () => document.querySelector('#creditos').hidden), nome + ': na segunda vez não tem créditos');
  return p;
}

if (PARTES.includes('pc')) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await sozinho('pc', ctx, false, true);
  await ctx.close();
}
for (const [nome, d] of [['tablet', devices['Galaxy Tab S4']], ['celular', { ...devices['Pixel 5'], viewport: { width: 851, height: 393 } }]]) {
  if (!PARTES.includes(nome)) continue;
  const ctx = await b.newContext({ ...d });
  await sozinho(nome, ctx, true, false);
  await ctx.close();
}

// ================= online: a sala guarda o chefe =================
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Mariposa');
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
  const S = await R(a);
  // Ana acende o portal do santuário de verdade (olhos encaixados pela sala) e os dois atravessam
  await por(a, S.s.x + 3.5, S.s.y + 1, S.s.z + 3.5); await por(bt, S.s.x - 3.5, S.s.y + 1, S.s.z + 3.5);
  await esperar(a, 2000);
  for (const p of [a, bt]) await J(p, (itens) => window.__jogo.sala.enviar({ t: 'teste-dar', itens }), { [OLHO]: 12, [ESPADA]: 1 });
  ok(await ate(a, (id) => window.__jogo.mercado.qtd(id) === 12, OLHO, 6000), 'online: Ana com 12 olhos-do-céu e uma espada');
  // duas passadas: a sala confere a posição "andada", que demora uns segundos para chegar no santuário
  for (const [x, y, z] of [...S.molduras, ...S.molduras]) {
    if (await bloco(a, [x, y, z]) === MOLD_OLHO) continue;
    const dx = x - S.s.x, dz = z - S.s.z, ox = Math.abs(dx) === 2 ? Math.sign(dx) : 0, oz = Math.abs(dz) === 2 ? Math.sign(dz) : 0;
    await por(a, x + ox * 1.5 + 0.5, y, z + oz * 1.5 + 0.5);
    await segurar(a, OLHO); await mirarEm(a, [x + 0.5, y + 1, z + 0.5]);
    await J(a, () => window.__jogo.usar(null)); await esperar(a, 250);
  }
  const acendeu = await ate(bt, (L) => L.every((q) => window.__jogo.mundo.bloco(...q) === 208), S.vao, 10000);
  ok(acendeu, 'online: o portal do santuário acendeu (o Beto vê)' + (acendeu ? '' : ' ' + JSON.stringify([await Promise.all(S.molduras.map((c) => bloco(a, c))), await J(a, (id) => window.__jogo.mercado.qtd(id), OLHO), S.s])));
  await por(a, S.s.x + 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(a, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 10000), 'online: Ana atravessou para o Céu');
  await por(bt, S.s.x - 0.5, S.s.y + 1, S.s.z + 0.5);
  ok(await ate(bt, (Z) => window.__jogo.jog.pos.z < Z, CEU_Z, 10000), 'online: o Beto (tablet) também');
  ok(await ate(a, () => window.__jogo.mariposa.visivel, null, 8000) && await ate(bt, () => window.__jogo.mariposa.visivel, null, 8000), 'online: os dois veem a Mariposa-Rainha');
  // (o desenho anda a cada quadro e ela voa rápido: aparelho ocupado lê um quadro atrasado; olha até 5 vezes)
  let qa, qb;
  for (let t = 0; t < 5; t++) {
    [qa, qb] = await Promise.all([a, bt].map((p) => J(p, () => { const v = window.__jogo.mariposa.posicao(); return [v.x, v.y, v.z]; })));
    if (Math.hypot(qa[0] - qb[0], qa[1] - qb[1], qa[2] - qb[2]) < 4) break;
    await esperar(a, 500);
  }
  ok(Math.hypot(qa[0] - qb[0], qa[1] - qb[1], qa[2] - qb[2]) < 4, `online: no mesmo lugar para os dois (${qa.map(Math.round)} e ${qb.map(Math.round)})`);
  // os cristais: Ana quebra um de verdade em cima do pilar, o resto de uma vez; o Beto vê
  const [px, pz, , pt] = S.pilares[2];
  await por(a, px + 1.5, pt + 1, pz + 0.5); await esperar(a, 1500);
  await segurar(a, 1108);
  ok(await quebrarDeVerdade(a, [px, pt + 1, pz]) === 0, 'online: Ana subiu no pilar e quebrou um cristal');
  // (a sala só aceita quebrar com a mão perto de onde a pessoa andou: vai até cada cristal antes)
  for (const c of S.cristais) {
    if (!(await J(a, (c) => window.__jogo.mundo.bloco(...c), c))) continue;
    await por(a, c[0] + 1.5, c[1], c[2] + 0.5);
    await J(a, (q) => { const s = window.__jogo.sala; if (s) s.enviar({ t: 'teste-ir', p: q }); }, [c[0] + 1.5, c[1], c[2] + 0.5]); await esperar(a, 300);
    await J(a, (c) => { const g = window.__jogo; g.comoJogador(() => g.mundo.definir(c[0], c[1], c[2], 0)); }, c);
  }
  ok(await ate(bt, () => window.__jogo.mariposa.cristais === 0, null, 8000), 'online: o Beto vê os cristais quebrados');
  // trapaça: golpe de longe (ela lá no alto, em roda) não vale
  await por(a, 0.5, S.topo + 1, S.meio + 20.5);
  await esperarFase(a, 'roda'); await esperar(a, 1500);
  const v0 = await vidaM(bt);
  await J(a, () => window.__jogo.sala.enviar({ t: 'mariposa-golpe', d: 9 }));
  await esperar(a, 1500);
  ok(Math.abs((await vidaM(bt)) - v0) < 0.5, 'online: golpe de longe dela a sala não aceita (' + v0.toFixed(1) + ')');
  // os dois esperam onde ela vai mergulhar (online o lugar é sorteado, o mesmo para todos)
  async function irParaMergulho() {
    // a próxima volta em que dá tempo de chegar antes de ela descer
    const al = await J(a, async () => { const M = await import('/js/mariposa-regras.js'), t = Date.now() / 1000, n = Math.floor(t / M.CICLO) + (M.voo(window.__jogo.mundo.semente, t).fase === 'roda' ? 0 : 1); return M.alvoDoMergulho(window.__jogo.mundo.semente, n); });
    await por(a, al[0] + 3.5, S.topo + 1, al[2] + 0.5); await por(bt, al[0] - 3.5, S.topo + 1, al[2] + 0.5);
    await esperarFase(a, 'roda', 20000);
    return esperarFase(a, 'baixa', 20000);
  }
  await segurar(a, ESPADA); await segurar(bt, ESPADA);
  ok(await irParaMergulho(), 'online: ela mergulhou');
  await esperar(a, 300);
  await mirarEm(bt, await J(bt, () => { const v = window.__jogo.mariposa.posicao(); return [v.x, v.y, v.z]; }));
  await bt.screenshot({ path: SAIDA + '/mariposa-online-beto-luta.png' });
  // golpes de verdade (Ana com o mouse, Beto com toque) e a vida baixa para os dois
  const w0 = await vidaM(bt);
  let acertos = 0;
  for (let k = 0; k < 2; k++) { if (await baterNela(a, false)) acertos++; if (await baterNela(bt, true)) acertos++; await esperar(a, 650); }
  await esperar(a, 600);
  const w1 = await vidaM(bt), w1a = await vidaM(a);
  ok(acertos >= 2 && w1 < w0 - 3 && Math.abs(w1 - w1a) < 1.5, `online: golpes de verdade dos dois (${acertos}); a vida baixou igual para os dois (${w0.toFixed(1)} -> ${w1.toFixed(1)} / ${w1a.toFixed(1)})`);
  // trapaça: 10 golpes de uma vez, de 1000: a sala conta no máximo 3 por segundo e 9 cada
  await irParaMergulho(); await esperar(a, 300);
  const x0 = await vidaM(a);
  await J(a, () => { for (let i = 0; i < 10; i++) window.__jogo.sala.enviar({ t: 'mariposa-golpe', d: 1000 }); });
  await esperar(a, 700);
  const x1 = await vidaM(a);
  ok(x0 - x1 > 0 && x0 - x1 <= 27.5, `online: golpe gigante e golpes demais: a sala conta só até 3x9 (${x0.toFixed(1)} -> ${x1.toFixed(1)})`);
  // termina a luta (os dois batendo enquanto ela está baixa)
  const xpA = await J(a, () => window.__jogo.mercado.e.xp | 0), xpB = await J(bt, () => window.__jogo.mercado.e.xp | 0);
  for (let k = 0; k < 20 && !(await J(a, () => window.__jogo.mariposa.vencida())); k++) {
    if ((await fase(a)) !== 'baixa') await irParaMergulho();
    await Promise.all([a, bt].map((p) => J(p, () => { for (let i = 0; i < 3; i++) window.__jogo.sala.enviar({ t: 'mariposa-golpe', d: 9 }); })));
    await esperar(a, 1050);
  }
  ok(await ate(a, () => window.__jogo.mariposa.vencida(), null, 5000) && await ate(bt, () => window.__jogo.mariposa.vencida(), null, 5000), 'online: a Mariposa-Rainha caiu para os dois');
  ok(await ate(bt, (L) => L.every((q) => window.__jogo.mundo.bloco(...q) === 208), S.volta, 6000), 'online: o portal de volta acendeu (o Beto vê)');
  ok(await ate(a, (n) => (window.__jogo.mercado.e.xp | 0) >= n, xpA + 500, 6000) && await ate(bt, (n) => (window.__jogo.mercado.e.xp | 0) >= n, xpB + 500, 6000), 'online: +500 de experiência para os dois');
  await esperar(bt, 2500);
  await mirarEm(bt, [0.5, S.topo + 1, S.meio + 0.5]); await esperar(bt, 500);
  await bt.screenshot({ path: SAIDA + '/mariposa-online-beto-vencida.png' });
  ok(await J(bt, () => window.__jogo.mariposa.ovoVisivel && document.querySelector('#chefe').hidden), 'online: o Beto vê o ovo e a barra sumiu');
  // Ana volta pelo portal: créditos
  await por(a, 0.5, S.topo + 1, S.meio + 0.5);
  ok(await ate(a, (Z) => window.__jogo.jog.pos.z >= Z, CEU_Z, 10000), 'online: Ana voltou pelo portal do meio');
  ok(await ate(a, () => !document.querySelector('#creditos').hidden, null, 5000), 'online: os créditos para a Ana');
  await esperar(a, 1500);
  await a.screenshot({ path: SAIDA + '/mariposa-online-ana-creditos.png' });
  ok(await pularCreditos(a, false), 'online: Ana pulou os créditos');
  const qa2 = await J(a, () => [window.__jogo.jog.pos.x, window.__jogo.jog.pos.z]);
  ok(Math.hypot(qa2[0], qa2[1]) < 400, `online: Ana voltou para o começo do mundo (${qa2.map(Math.round)})`);
  // aparelho modificado: pede a volta para um lugar qualquer longe (a casa de alguém); a sala manda para o começo
  await por(bt, 3.5, S.topo + 1, S.meio + 0.5); await esperar(bt, 1200); // do lado da bacia (a sala confere: perto do portal)
  const vb = await J(bt, (P) => new Promise((ok) => {
    const s = window.__jogo.sala, ws = s.ws;
    const ouvir = (ev) => { try { const m = JSON.parse(ev.data); if (m.t === 'ceu-vai') { ws && ws.removeEventListener('message', ouvir); ok(m.p); } } catch {} };
    if (ws) ws.addEventListener('message', ouvir);
    s.enviar({ t: 'ceu-ir', x: P[0], y: P[1], z: P[2], volta: [30000.5, 70, 30000.5] });
    setTimeout(() => ok(null), 6000);
  }), S.volta[4]);
  ok(Array.isArray(vb) && Math.hypot(vb[0], vb[2]) < 400, 'online: pedir a volta do Céu para longe (30000, 30000) leva ao começo do mundo, não lá (' + (vb && vb.map(Math.round)) + ')');
  await a.close(); await bt.close();
}

ok(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await b.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
