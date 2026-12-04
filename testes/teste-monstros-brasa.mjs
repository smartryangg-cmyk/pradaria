// Jogo clássico: monstros do Mundo de Brasa (fagulhão e cascudo). Lá embaixo eles nascem sozinhos (a qualquer hora),
// os da noite não; o fagulhão voa, joga bolas de fogo que machucam de verdade, desce perto e cai com a espada,
// deixando a vara de brasa; os cascudos nascem em bando na areia-cinza, vêm atrás, batem e caem deixando carne
// estragada (e às vezes cristal de brasa); ao voltar lá para cima eles somem. Computador, tablet e celular sem
// internet; online (2 jogadores) o que cai e a experiência vêm da sala.
// Uso: (cd public && python3 -m http.server 8765) e, para o online, a sala e o site locais (ONLINE=http://localhost:PORTA)
//   node testes/teste-monstros-brasa.mjs        (PARTES=pc; o resto: teste-monstros-brasa-toque.mjs e teste-monstros-brasa-online.mjs)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:8765', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let falhas = 0; const erros = [];
const PARTES = (process.env.PARTES || 'pc').split(','); // tablet/celular e online ficam em teste-monstros-brasa-toque.mjs e -online.mjs (cada um em menos de 3 min)
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(150); }
  return false;
}
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
function vigiar(p, nome) {
  p.on('pageerror', (e) => erros.push(nome + ' ' + (process.env.PILHA ? e.stack : e.message)));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404|Bad Request/.test(m.text())) erros.push(nome + ' ' + m.text()); });
}
async function mundo(ctx, toque, nome) {
  const p = await ctx.newPage(); vigiar(p, nome);
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  if (toque) await p.tap('#bt-sozinho'); else await p.click('#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])');
  if (toque) await p.tap('#m-novo button[type=submit]'); else await p.click('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 2000);
  return p;
}
const BRASA = [0, 46000], Y0 = 45;
// vai para o Mundo de Brasa (teleporte do jogo) e faz um salão: chão de areia-cinza, ar em cima (os monstros nascem nele)
async function irBrasa(p, R = 30) {
  await J(p, ([x, z, y]) => window.__jogo.cmd.teleportar(x + 0.5, y + 1, z + 0.5, 0), [...BRASA, Y0]);
  await ate(p, ([x, z]) => window.__jogo.mundo.bloco(x, 1, z) !== 0, BRASA, 15000); // terreno de lá carregado
  await salao(p, [BRASA[0], Y0, BRASA[1]], R);
}
// o salão em volta de c=[x,y,z] (só neste aparelho; online os monstros e o chão de cada um são do aparelho)
async function salao(p, c, R) {
  await J(p, ([x0, y0, z0, R]) => {
    const J_ = window.__jogo, j = J_.jog, m = J_.mundo;
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      m.definir(x0 + dx, y0 - 1, z0 + dz, 196); m.definir(x0 + dx, y0, z0 + dz, 199);
      for (let dy = 1; dy <= 9; dy++) m.definir(x0 + dx, y0 + dy, z0 + dz, 0);
    }
    j.voando = false; j.pos.x = x0 + 0.5; j.pos.y = y0 + 1; j.pos.z = z0 + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = 0;
    // anota os golpes que o jogador leva (quem, quanto, de que distância)
    window.__golpes = [];
    const L = J_.bichos, orig = L.aoMorder;
    L.aoMorder = (b, d) => { window.__golpes.push([b.especie, d, +Math.hypot(b.x - j.pos.x, b.z - j.pos.z).toFixed(1)]); orig(b, d); };
  }, [...c, R]);
  await esperar(p, 600);
}
const monstros = (p) => J(p, () => window.__jogo.bichos.lista.filter((b) => b.I.monstro && !b.caindo).map((b) => ({ e: b.especie, d: +b.distJog.toFixed(1), y: +b.y.toFixed(1), est: b.estado })));
const limpar = (p) => J(p, () => { const L = window.__jogo.bichos; L.tempoSpawn = 1e9; for (let i = L.lista.length - 1; i >= 0; i--) if (L.lista[i].I.monstro && !L.lista[i].caindo) L.remover(i); L.apagarBolas(); });
const curar = (p) => J(p, () => { const v = window.__jogo.vida; v.atual = v.max; v.protegido = 0; });
// na hora da luta com a espada o jogador não leva dano (o dano já foi conferido antes; senão o bando derruba ele)
const proteger = (p) => J(p, () => { const v = window.__jogo.vida; v.atual = v.max; v.protegido = 999; });
const dar = (p, l) => J(p, (l) => { for (const [id, n] of l) window.__jogo.mercado.mexer({ t: 'pegar', id, n }, true); }, l);
const segurar = (p, id) => J(p, (id) => { const J_ = window.__jogo, i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; return i; }, id);
// espera nascer (força a espécie; o lugar é a regra do jogo: salão aberto ou areia-cinza)
const nascer = (p, esp, ms = 15000) => ate(p, (esp) => { const J_ = window.__jogo, j = J_.jog; J_.bichos.tentarMonstroBrasa(j.pos.x, j.pos.y, j.pos.z, esp); return J_.bichos.lista.some((b) => b.especie === esp); }, esp, ms);
// luta: o monstro mais perto fica na frente da mira; bate de verdade (clicar = J_.quebrar)
async function lutar(p, esp, max = 40) {
  return J(p, async ([esp, max]) => {
    const J_ = window.__jogo, j = J_.jog;
    for (let i = 0; i < max; i++) {
      const m = J_.bichos.lista.find((b) => b.especie === esp && !b.caindo);
      if (!m) return true;
      j.yaw = 0; j.pitch = -Math.atan((1.6 - m.e.alt * 0.5) / 1.7);
      m.x = j.pos.x; m.z = j.pos.z - 1.7; m.y = j.pos.y; m.empX = m.empZ = 0;
      if (m.I.voa) m.desce = 4; // o fagulhão está na descida (perto)
      await new Promise((r) => setTimeout(r, 80));
      J_.quebrar(null);
      await new Promise((r) => setTimeout(r, 700));
    }
    return !J_.bichos.lista.some((b) => b.especie === esp && !b.caindo);
  }, [esp, max]);
}
async function pegarTudo(p) {
  // o último ainda está tombando (no navegador sem placa de vídeo o jogo anda devagar): espera ele sumir
  await ate(p, () => !window.__jogo.bichos.lista.some((b) => b.caindo > 0), null, 20000);
  await limpar(p);
  await esperar(p, 1500);
  await ate(p, () => window.__jogo.drops.lista().length > 0, null, 5000); // online o que caiu vem da sala
  for (let k = 0; k < 14; k++) {
    const l = await J(p, () => window.__jogo.drops.lista().map((d) => [d.x, d.y, d.z]));
    if (!l.length) break;
    await J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x; j.pos.z = z; j.pos.y = Math.max(j.pos.y, y); }, l[0]);
    await esperar(p, 900);
  }
}

// ================= computador, sem internet =================
if (PARTES.includes('pc')) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await mundo(ctx, false, 'pc');
  ok(await J(p, () => window.__jogo.vida.classico()), 'mundo novo é o jogo clássico');
  await irBrasa(p);
  ok(await J(p, (Z) => window.__jogo.jog.pos.z >= Z, 40000), 'está no Mundo de Brasa');
  // de "noite" (o relógio lá em cima) só nascem os de lá; sozinho, sem forçar
  await J(p, () => { window.__jogo.dia = 0.75; window.__jogo.bichos.tempoSpawn = 0; });
  ok(await ate(p, () => window.__jogo.bichos.lista.some((b) => b.I.monstro), null, 30000), 'na Brasa nasceu um monstro sozinho ' + JSON.stringify(await monstros(p)));
  const nasc = await monstros(p);
  ok(nasc.every((m) => m.e === 'fagulhao' || m.e === 'cascudo') && nasc.every((m) => m.d >= 14), 'só monstros da Brasa, e longe do jogador ' + JSON.stringify(nasc));
  await J(p, () => { window.__jogo.dia = 0.3; });

  // ---- fagulhão: bola de fogo de longe ----
  await limpar(p); await curar(p);
  ok(await nascer(p, 'fagulhao'), 'nasceu um fagulhão no salão');
  const v0 = await J(p, () => window.__jogo.vida.atual);
  await J(p, () => { const J_ = window.__jogo, j = J_.jog, m = J_.bichos.lista.find((b) => b.especie === 'fagulhao'); m.x = j.pos.x; m.z = j.pos.z - 9; m.y = j.pos.y + 3; m.ninhoY = m.y; m.tiro = 0.5; j.yaw = 0; j.pitch = 0.15; });
  ok(await ate(p, () => window.__jogo.bichos.lista.find((b) => b.especie === 'fagulhao')?.estado === 'atacar', null, 4000), 'o fagulhão viu o jogador');
  ok(await ate(p, () => window.__jogo.bichos.bolas.length > 0, null, 6000), 'o fagulhão jogou uma bola de fogo');
  await esperar(p, 350);
  await p.screenshot({ path: SAIDA + '/monstros-brasa-pc-fagulhao.png' });
  ok(await ate(p, () => window.__golpes.some((g) => g[0] === 'fagulhao' && g[2] > 3), null, 12000), 'a bola de fogo acertou de longe ' + JSON.stringify(await J(p, () => window.__golpes)));
  const v1 = await J(p, () => window.__jogo.vida.atual);
  ok(v1 < v0, `a bola machucou de verdade (${v0} -> ${v1})`);
  await proteger(p); // o resto do fagulhão (descer e queimar) não precisa derrubar o jogador
  // depois de duas bolas ele desce perto (sozinho)
  ok(await ate(p, () => { const m = window.__jogo.bichos.lista.find((b) => b.especie === 'fagulhao'); return m && m.distJog < 2.6; }, null, 15000), 'o fagulhão desceu perto do jogador ' + JSON.stringify(await monstros(p)));
  await p.screenshot({ path: SAIDA + '/monstros-brasa-pc-fagulhao-perto.png' });
  await proteger(p);
  await dar(p, [[1115, 1]]); await segurar(p, 1115);
  const xp0 = await J(p, () => window.__jogo.mercado.e.xp | 0);
  ok(await lutar(p, 'fagulhao'), 'derrubou o fagulhão com a espada de ferro');
  await pegarTudo(p);
  ok(await qtd(p, 1145) === 1, 'pegou a vara de brasa que ele deixou');
  ok(await J(p, () => window.__jogo.mercado.e.xp | 0) === xp0 + 10, 'ganhou 10 de experiência');
  await J(p, () => window.__jogo.abrirInventario && window.__jogo.abrirInventario()); await esperar(p, 500);
  await p.screenshot({ path: SAIDA + '/monstros-brasa-pc-mochila.png' });
  await p.keyboard.press('Escape'); await esperar(p, 300);

  // ---- cascudos: bando na areia-cinza ----
  ok(await J(p, () => window.__jogo.vida.atual > 0 && document.querySelector('#morte').hidden), 'o jogador continua vivo');
  await J(p, ([x, z, y]) => { const j = window.__jogo.jog; j.pos.x = x + 0.5; j.pos.z = z + 0.5; j.pos.y = y + 1; }, [...BRASA, Y0]);
  await limpar(p); await curar(p);
  ok(await nascer(p, 'cascudo'), 'nasceu um bando de cascudos');
  const c0 = await J(p, () => window.__jogo.vida.atual);
  const bando = await J(p, () => { const l = window.__jogo.bichos.lista.filter((b) => b.especie === 'cascudo'); return [l.length, new Set(l.map((b) => b.grupoId)).size, l.every((b) => window.__jogo.mundo.bloco(Math.floor(b.x), Math.floor(b.y) - 1, Math.floor(b.z)) === 199)]; });
  ok(bando[0] >= 2 && bando[1] === 1 && bando[2], 'cascudos em bando (mesmo grupo) em cima da areia-cinza ' + JSON.stringify(bando));
  await J(p, () => { const J_ = window.__jogo, j = J_.jog; let k = 0; for (const m of J_.bichos.lista.filter((b) => b.especie === 'cascudo')) { m.x = j.pos.x + (k++ - 1) * 1.5; m.z = j.pos.z - 5; m.y = j.pos.y; } j.yaw = 0; j.pitch = -0.15; });
  ok(await ate(p, () => window.__jogo.bichos.lista.some((b) => b.especie === 'cascudo' && b.estado === 'atacar'), null, 3000), 'os cascudos vieram atrás');
  await esperar(p, 1200);
  await p.screenshot({ path: SAIDA + '/monstros-brasa-pc-cascudos.png' });
  ok(await ate(p, () => window.__golpes.some((g) => g[0] === 'cascudo'), null, 15000), 'o cascudo bateu de perto');
  const c1 = await J(p, () => window.__jogo.vida.atual);
  await proteger(p); // um bando inteiro em volta derruba o jogador: o dano já foi visto
  ok(c1 < c0, `e machucou (${c0} -> ${c1})`);
  // é pesado: o golpe quase não empurra
  const emp = await J(p, () => { const J_ = window.__jogo, m = J_.bichos.lista.find((b) => b.especie === 'cascudo'); m.golpeEm = 0; const v = m.vida; J_.bichos.bater(m, 0.01); return [Math.hypot(m.empX, m.empZ), v]; });
  ok(emp[0] < 3, 'o cascudo leva pouco empurrão (' + emp[0].toFixed(2) + ')');
  await proteger(p);
  const n = bando[0], xp1 = await J(p, () => window.__jogo.mercado.e.xp | 0), carne0 = await qtd(p, 1112), cristal0 = await qtd(p, 1132);
  ok(await lutar(p, 'cascudo', 70), `derrubou os ${n} cascudos com a espada`);
  await pegarTudo(p);
  const carne = (await qtd(p, 1112)) - carne0, cristal = (await qtd(p, 1132)) - cristal0;
  ok(carne === n, `pegou ${carne} carnes estragadas (uma de cada) e ${cristal} cristal(is) de brasa ` + JSON.stringify(await J(p, () => [window.__jogo.drops.lista().map((d) => [d.id, d.n, +d.x.toFixed(1), +d.y.toFixed(1), +d.z.toFixed(1)]), window.__jogo.jog.pos])));
  ok(await J(p, () => window.__jogo.mercado.e.xp | 0) === xp1 + 5 * n, 'ganhou 5 de experiência por cascudo');

  // ---- voltando lá para cima, eles somem ----
  await limpar(p);
  await nascer(p, 'cascudo'); await nascer(p, 'fagulhao');
  ok((await monstros(p)).length >= 2, 'tem monstros da Brasa por perto');
  await J(p, () => window.__jogo.cmd.teleportar(0.5, 90, 0.5, 0)); await esperar(p, 1200);
  ok(!(await J(p, () => window.__jogo.bichos.lista.some((b) => b.especie === 'fagulhao' || b.especie === 'cascudo'))), 'lá em cima os monstros da Brasa sumiram');
  ok(await J(p, () => window.__jogo.bichos.tentarMonstroBrasa(window.__jogo.jog.pos.x, 70, window.__jogo.jog.pos.z) === 0), 'e não nascem lá em cima');
  await ctx.close();
}

// ================= tablet e celular deitado =================
if (PARTES.includes('toque')) for (const [nome, dev] of [['tablet', devices['Galaxy Tab S4 landscape']], ['celular', devices['Pixel 7 landscape']]]) {
  const ctx = await b.newContext({ ...dev });
  const p = await mundo(ctx, true, nome);
  await irBrasa(p, 22);
  await limpar(p);
  ok(await nascer(p, 'cascudo'), `${nome}: nasceu um bando de cascudos`);
  ok(await nascer(p, 'fagulhao'), `${nome}: nasceu um fagulhão`);
  await dar(p, [[1113, 1]]); await segurar(p, 1113);
  await J(p, () => { const J_ = window.__jogo, j = J_.jog, f = J_.bichos.lista.find((b) => b.especie === 'fagulhao'); f.x = j.pos.x + 2; f.z = j.pos.z - 7; f.y = j.pos.y + 2.5; f.ninhoY = f.y; j.yaw = 0; j.pitch = 0.05;
    let k = 0; for (const m of J_.bichos.lista.filter((b) => b.especie === 'cascudo')) { m.x = j.pos.x - 1 + k++ * 1.6; m.z = j.pos.z - 4; m.y = j.pos.y; } });
  await esperar(p, 900);
  await p.screenshot({ path: SAIDA + `/monstros-brasa-${nome}.png` });
  // segurar o dedo no meio da tela bate (como o jogador faz)
  const vp = p.viewportSize();
  const alvo = () => J(p, () => { const J_ = window.__jogo, j = J_.jog, m = J_.bichos.lista.find((b) => b.especie === 'cascudo' && !b.caindo); if (m) { j.yaw = 0; j.pitch = -0.2; m.x = j.pos.x; m.z = j.pos.z - 2; m.y = j.pos.y; } return m ? m.vida : 0; });
  const vida0 = await alvo();
  const cdp = await ctx.newCDPSession(p);
  for (let k = 0; k < 3; k++) {
    await alvo();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vp.width / 2, y: vp.height / 2 }] });
    await esperar(p, 700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await esperar(p, 200);
  }
  const vida1 = await J(p, () => Math.min(...window.__jogo.bichos.lista.filter((b) => b.especie === 'cascudo').map((b) => b.vida)));
  ok(vida1 < vida0, `${nome}: segurando o dedo bateu no cascudo com a espada (${vida0} -> ${vida1})`);
  ok(await ate(p, () => window.__golpes.length > 0, null, 12000), `${nome}: os monstros da Brasa machucaram ` + JSON.stringify(await J(p, () => window.__golpes)));
  await ctx.close();
}

// ================= online: o que cai e a experiência passam pela sala =================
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
    await p.click('#c-ok');
    await p.waitForSelector('#m-jogos:not([hidden]), #m-mundos:not([hidden])', { timeout: 90000 }); if (await p.isVisible('#m-jogos')) await p.click('.jogo[data-jogo=pradaria]');
    await p.waitForSelector('#m-mundos:not([hidden])', { timeout: 90000 });
  }
  const a = await pagina('Ana');
  await conta(a, 'Ana' + sfx);
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Brasa');
  await a.click('#m-novo button[type=submit]');
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 1000);
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', true);
  await conta(bt, 'Beto' + sfx);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 800);
  // online o jeito de chegar na Brasa é o portal de verdade (a sala só deixa pegar o que caiu onde o jogador "andou")
  await J(a, () => { window.__jogo.vida.protegido = 999; window.__jogo.dia = 0.3; });
  const c = await J(a, () => {
    const j = window.__jogo.jog, m = window.__jogo.mundo, x0 = Math.floor(j.pos.x), z0 = Math.floor(j.pos.z), y0 = 60;
    for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) { m.definir(x0 + dx, y0 - 1, z0 + dz, 3); m.definir(x0 + dx, y0, z0 + dz, 3); for (let dy = 1; dy <= 8; dy++) m.definir(x0 + dx, y0 + dy, z0 + dz, 0); }
    j.voando = false; j.pos.x = x0 + 0.5; j.pos.y = y0 + 1; j.pos.z = z0 + 0.5; j.vel.x = j.vel.y = j.vel.z = 0;
    return [x0, y0, z0];
  });
  await esperar(a, 800);
  await J(bt, (c) => { const j = window.__jogo.jog; j.pos.x = c[0] + 9.5; j.pos.z = c[2] + 9.5; }, c); // o Beto sai da frente da mira
  await J(a, () => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { 220: 10, 1010: 1 } }));
  ok(await ate(a, () => window.__jogo.mercado.qtd(220) === 10 && window.__jogo.mercado.qtd(1010) === 1, null, 6000), 'online: Ana tem obsidiana e isqueiro');
  const F = [c[0], c[1] + 1, c[2] - 3], pecas = [];
  for (let l = -1; l <= 2; l++) for (let h = -1; h <= 3; h++) if ((l === -1 || l === 2 || h === -1 || h === 3) && !((l === -1 || l === 2) && (h === -1 || h === 3))) pecas.push([F[0] + l, F[1] + h, F[2]]);
  await J(a, (P) => { const g = window.__jogo; for (const [x, y, z] of P) { if (g.mundo.bloco(x, y, z)) g.comoJogador(() => g.mundo.definir(x, y, z, 0)); g.comoJogador(() => g.mundo.definir(x, y, z, 220)); } }, pecas);
  await esperar(a, 800);
  await J(a, (c) => { const g = window.__jogo, j = g.jog; j.pos.x = c[0] + 0.5; j.pos.y = c[1] + 1; j.pos.z = c[2] + 0.5; j.yaw = 0; j.pitch = -0.48; const i = g.barra.indexOf(1010); if (i >= 0) g.slot = i; }, c);
  ok(await ate(a, () => window.__jogo.mercado.qtd(220) === 0, null, 6000), 'online: a moldura de obsidiana foi montada');
  await esperar(a, 400); await J(a, () => window.__jogo.usar(null)); await esperar(a, 800);
  ok(await ate(a, (F) => window.__jogo.mundo.bloco(F[0], F[1], F[2]) === 195, F, 6000), 'online: o isqueiro acendeu o portal');
  await J(a, (F) => { const j = window.__jogo.jog; j.pos.x = F[0] + 1; j.pos.y = F[1]; j.pos.z = F[2] + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; }, F);
  ok(await ate(a, () => window.__jogo.jog.pos.z >= 40000, null, 40000), 'online: Ana atravessou o portal para a Brasa');
  await esperar(a, 1500);
  const pa = await J(a, () => { const j = window.__jogo.jog.pos; return [Math.floor(j.x) + 4, Math.floor(j.y), Math.floor(j.z) + 4]; });
  await salao(a, pa, 12); await esperar(a, 1500); // anda um pouco (do portal até o salão)
  await limpar(a); await proteger(a);
  ok(await nascer(a, 'fagulhao'), 'online: nasceu um fagulhão para a Ana');
  ok(await lutar(a, 'fagulhao'), 'online: a Ana derrubou o fagulhão (com a mão)');
  await pegarTudo(a);
  ok(await ate(a, () => window.__jogo.mercado.qtd(1145) === 1, null, 6000), 'online: pegou a vara de brasa (a sala deu) ' + await J(a, () => window.__jogo.mercado.qtd(1145) + JSON.stringify(window.__jogo.drops.lista().map((d) => [d.id, d.n]))));
  ok(await J(a, () => window.__jogo.mercado.e.xp | 0) === 10, 'online: 10 de experiência');
  // lá em cima um "fagulhão derrubado" não vale (a sala confere onde o Beto está)
  const xpB = await J(bt, () => window.__jogo.mercado.e.xp | 0);
  await J(bt, () => window.__jogo.mercado.enviar({ t: 'ev', e: 'caca', b: 'fagulhao', f: 0, x: window.__jogo.jog.pos.x, y: window.__jogo.jog.pos.y, z: window.__jogo.jog.pos.z }, true));
  await esperar(bt, 2000);
  ok(await J(bt, (xpB) => window.__jogo.mercado.qtd(1145) === 0 && (window.__jogo.mercado.e.xp | 0) === xpB && window.__jogo.drops.lista().every((d) => d.id !== 1145 || d.z >= 40000), xpB), 'online: o Beto lá em cima não ganha vara de brasa nem experiência inventando um fagulhão');
  await a.screenshot({ path: SAIDA + '/monstros-brasa-online-ana.png' });
  await bt.screenshot({ path: SAIDA + '/monstros-brasa-online-beto.png' });
  await bt.context().close(); await a.context().close();
}

console.log(erros.length ? 'ERROS NO CONSOLE: ' + erros.join(' | ') : 'sem erros no console');
console.log(falhas || erros.length ? `FALHOU (${falhas})` : 'TUDO OK');
await b.close();
process.exit(falhas || erros.length ? 1 : 0);
