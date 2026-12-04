// Jogo clássico: ruínas do Mundo de Brasa. Achar uma ruína (o lugar sai da semente), ver os tijolos, abrir o baú
// do salão (tocando nele), pegar o tesouro (o mesmo que a regra diz), abrir de novo e ver que não volta, quebrar um
// tijolo com a picareta e pegar. Computador, tablet e celular sem internet; online (2 jogadores) os dois veem o
// mesmo baú e o que um tira some para o outro; a sala não dá tijolo nem baú que o terreno não pôs.
// Uso: (cd public && python3 -m http.server 8772), a sala e o site locais (npm run dev:sala / npm run dev), e
//   URL=http://localhost:8772 ONLINE=http://localhost:8788 node testes/teste-ruinas.mjs   (PARTES=pc,toque,online)
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:8772', ONLINE = process.env.ONLINE || 'http://localhost:8788', SAIDA = process.env.SAIDA || '/tmp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let falhas = 0; const erros = [];
const PARTES = (process.env.PARTES || 'pc,toque,online').split(',');
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
async function ate(p, fn, arg, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await p.evaluate(fn, arg)) return true; await p.waitForTimeout(150); }
  return false;
}
const BAU = 223, PIC = 1002, RUINA = [202, 203, 204, 205];
const qtd = (p, id) => J(p, (id) => window.__jogo.mercado.qtd(id), id);
const noBau = (p) => J(p, () => { const J_ = window.__jogo, a = J_.bauAberto; return a ? (J_.baus.get(a.k) || []).map((s) => (s ? [s[0], s[1]] : null)) : null; });
const segurar = (p, id) => J(p, (id) => { const J_ = window.__jogo, i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; return i; }, id);
const tocarMeio = async (p) => { const m = await J(p, () => ({ x: innerWidth / 2, y: innerHeight / 2 })); await p.touchscreen.tap(m.x, m.y); };
async function mundo(ctx, toque) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404/.test(m.text())) erros.push(m.text()); });
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  if (toque) await p.tap('#bt-sozinho'); else await p.click('#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])');
  if (toque) await p.tap('#m-novo button[type=submit]'); else await p.click('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 2000);
  await J(p, () => { window.__jogo.vida.protegido = 999; window.__jogo.dia = 0.3; });
  return p;
}
// a ruína mais perto do meio da Brasa, pela mesma regra do terreno (brasa-regras.js), e o tesouro do baú do salão
const acharRuina = (p) => J(p, async () => {
  const R = await import('/js/brasa-regras.js'), s = window.__jogo.mundo.semente, cz0 = Math.floor(R.MEIO_BRASA / R.CEL_RUINA);
  for (let d = 0; d < 8; d++) for (let cx = -d; cx <= d; cx++) for (let cz = cz0 - d; cz <= cz0 + d; cz++) {
    if (Math.max(Math.abs(cx), Math.abs(cz - cz0)) !== d) continue;
    const r = R.ruinaDoQuadrado(s, cx, cz);
    // mundo pequeno/médio (tablet e celular escolhem sozinhos): a borda da ilha também vale na Brasa; só serve ruína do lado de dentro
    const L = window.__jogo.mundo.limite;
    if (r && L && (Math.abs(r.X) > L - 14 || Math.abs(r.Z - R.MEIO_BRASA) > L - 14)) continue;
    if (r) return { X: r.X, Y: r.Y, Z: r.Z, tesouro: R.tesouroBau(s, r.X, r.Y + 1, r.Z).map((t) => (t ? [t[0], t[1]] : null)) };
  }
  return null;
});
// vai para dentro do salão, 2 blocos do baú (voando até o pedaço carregar, para não cair)
async function irPara(p, r, dz = 2.5) {
  await J(p, ([r, dz]) => { const j = window.__jogo.jog; j.voando = true; j.pos.x = r.X + 0.5; j.pos.y = r.Y + 1.01; j.pos.z = r.Z + dz; j.vel.x = j.vel.y = j.vel.z = 0; }, [r, dz]);
  const chegou = await ate(p, (r) => window.__jogo.mundo.bloco(r.X, r.Y + 1, r.Z) === 223 && window.__jogo.mundo.bloco(r.X, r.Y, r.Z + 2) !== 0, r, 40000);
  await J(p, ([r, dz]) => { const j = window.__jogo.jog; j.voando = false; j.pos.x = r.X + 0.5; j.pos.y = r.Y + 1.01; j.pos.z = r.Z + dz; j.vel.x = j.vel.y = j.vel.z = 0; }, [r, dz]);
  // online: a sala de teste também leva a "posição andada" (no jogo de verdade se chega pelo portal, teste-brasa.mjs)
  await J(p, ([r, dz]) => { const s = window.__jogo.sala; if (s) s.enviar({ t: 'teste-ir', p: [r.X + 0.5, r.Y + 1, r.Z + dz] }); }, [r, dz]);
  await esperar(p, 1200);
  return chegou;
}
// olha para o meio de um bloco
const olharUmaVez = (p, [x, y, z]) => J(p, ([x, y, z]) => { const J_ = window.__jogo, j = J_.jog, cam = J_.camera, dx = x + 0.5 - cam.position.x, dz = z + 0.5 - cam.position.z; j.yaw = Math.atan2(-dx, -dz); j.pitch = Math.atan2(y + 0.5 - cam.position.y, Math.hypot(dx, dz)); }, [x, y, z]);
// duas vezes: a câmera só acompanha o jogador no quadro seguinte
const olharPara = async (p, c) => {
  // espera a câmera chegar no jogador (com o computador ocupado os quadros demoram), mira, e mira de novo
  await ate(p, () => { const g = window.__jogo, a = g.camera.position, b = g.jog.pos; return Math.hypot(a.x - b.x, a.z - b.z) < 0.3; }, null, 15000);
  await olharUmaVez(p, c); await esperar(p, 250); await olharUmaVez(p, c); await esperar(p, 250);
};
async function quebrarEm(p, x, y, z) {
  return J(p, async ([x, y, z]) => {
    for (let i = 0; i < 60 && window.__jogo.mundo.bloco(x, y, z); i++) { window.__jogo.quebrar(null); await new Promise((r) => setTimeout(r, 200)); }
    return window.__jogo.mundo.bloco(x, y, z) === 0;
  }, [x, y, z]);
}
async function pegarTudo(p, volta) {
  await esperar(p, 700);
  for (let k = 0; k < 8; k++) {
    const l = await J(p, () => window.__jogo.drops.lista().map((d) => [d.x, d.y, d.z]));
    if (!l.length) break;
    // o que caiu pode ter ficado no buraco da parede: chega bem perto, de frente (online a sala confere a distância)
    await J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x; j.pos.z = z; j.pos.y = Math.max(j.pos.y, y); j.vel.x = j.vel.y = j.vel.z = 0; }, l[0]);
    await ate(p, (n) => window.__jogo.drops.lista().length < n, l.length, 3000);
  }
  await J(p, (v) => { const j = window.__jogo.jog; j.pos.x = v[0]; j.pos.y = v[1]; j.pos.z = v[2]; j.vel.x = j.vel.y = j.vel.z = 0; }, volta);
}
const blocosEmVolta = (p, r) => J(p, (r) => { const m = window.__jogo.mundo, c = {}; for (let dx = -12; dx <= 12; dx++) for (let dz = -12; dz <= 12; dz++) for (let y = r.Y - 1; y <= r.Y + 7; y++) { const b = m.bloco(r.X + dx, y, r.Z + dz); c[b] = (c[b] || 0) + 1; } return c; }, r);
// um tijolo da parede do salão que não é porta de corredor (x+2 fica fora dos corredores)
const tijoloDaParede = (r) => [r.X + 2, r.Y + 2, r.Z + 5];

async function sozinho(nome, ctx, toque) {
  const t0 = Date.now();
  const p = await mundo(ctx, toque);
  ok(await J(p, () => window.__jogo.vida.classico() && window.__jogo.opcoesMundo.sobrevivencia), nome + ': mundo novo é o clássico de coletar e criar');
  const r = await acharRuina(p);
  ok(!!r, nome + ': a semente tem ruína perto do meio da Brasa ' + (r ? `(${r.X}, ${r.Y}, ${r.Z})` : ''));
  ok(await irPara(p, r), nome + ': chegou no salão da ruína (o terreno pôs o baú no meio)');
  const em = await blocosEmVolta(p, r);
  ok(em[202] > 200 && em[203] > 20 && em[205] >= 4 && em[223] >= 1, nome + `: em volta tem tijolo (${em[202]}), rachado (${em[203]}), grade (${em[204] | 0}), entalhado (${em[205]}) e o baú`);
  await olharPara(p, [r.X, r.Y + 1.2, r.Z - 3]); await esperar(p, 900);
  await p.screenshot({ path: SAIDA + `/ruinas-${nome}-salao.png` });
  // abre o baú do jeito do jogador: mira e usa (toque no meio da tela no tablet/celular)
  // (a mira pode pegar o quadro antes da câmera chegar: tenta até 3 vezes)
  for (let t = 0; t < 3 && !(await p.isVisible('#bau-painel')); t++) {
    await olharPara(p, [r.X, r.Y + 1, r.Z]); await esperar(p, 400);
    if (toque) await tocarMeio(p); else await J(p, () => window.__jogo.usar(null));
    await esperar(p, 900);
  }
  if (!(await p.isVisible('#bau-painel'))) console.log(`       (${nome} não abriu: ` + JSON.stringify(await J(p, (r) => { const g = window.__jogo, c = g.camera.position; const d = new g.camera.position.constructor(); g.camera.getWorldDirection(d); const h = g.mundo.raycast(c, d, 6); return { r: [r.X, r.Y, r.Z], pos: [g.jog.pos.x, g.jog.pos.y, g.jog.pos.z], cam: [c.x, c.y, c.z], hit: h && [h.x, h.y, h.z, h.b], yaw: g.jog.yaw, pitch: g.jog.pitch, pausado: g.pausado, inv: !document.querySelector('#inventario').hidden }; }, r)) + ')');
  ok(await p.isVisible('#bau-painel'), nome + ': abriu o baú da ruína');
  const dentro = await noBau(p);
  ok(JSON.stringify(dentro) === JSON.stringify(r.tesouro), nome + ': o tesouro é o da regra (igual em todo aparelho) ' + JSON.stringify((dentro || []).filter(Boolean)));
  await p.screenshot({ path: SAIDA + `/ruinas-${nome}-bau.png` });
  // tira tudo tocando em cada espaço
  const antes = {};
  for (const t of r.tesouro) if (t) antes[t[0]] = await qtd(p, t[0]);
  for (let i = 0; i < 27; i++) if (r.tesouro[i]) { if (toque) await p.tap(`#bau-painel .slot-inv[data-i="${i}"]`); else await p.click(`#bau-painel .slot-inv[data-i="${i}"]`); await esperar(p, 150); }
  let certo = true;
  const soma = {}; for (const t of r.tesouro) if (t) soma[t[0]] = (soma[t[0]] || 0) + t[1];
  for (const id in soma) if (await qtd(p, +id) !== antes[id] + soma[id]) certo = false;
  ok(certo && (await noBau(p)).every((s) => !s), nome + ': pegou o tesouro todo para a mochila e o baú ficou vazio');
  await p.click('#inventario [data-fechar]'); await esperar(p, 300);
  ok(await J(p, () => (JSON.parse(localStorage.getItem('pradaria.ruinas.local') || '[]')).length === 1), nome + ': o aparelho lembra que esse baú já foi aberto');
  // abre de novo: não volta tesouro
  if (toque) await tocarMeio(p); else await J(p, () => window.__jogo.usar(null));
  await esperar(p, 700);
  ok(await p.isVisible('#bau-painel') && (await noBau(p)).every((s) => !s), nome + ': abriu de novo e continua vazio (o tesouro não volta)');
  await p.click('#inventario [data-fechar]'); await esperar(p, 300);
  // quebra um tijolo da parede: com a mão não dá nada; com a picareta cai o tijolo
  const T = tijoloDaParede(r), tb = await J(p, (T) => window.__jogo.mundo.bloco(...T), T);
  ok(tb === 202 || tb === 203, nome + ': a parede do salão é de tijolo de brasa (' + tb + ')');
  await J(p, (PIC) => { const m = window.__jogo.mercado; m.e.itens[PIC] = 1; m.recebeu(m.e); }, PIC);
  await J(p, (T) => { const j = window.__jogo.jog; j.pos.x = T[0] + 0.5; j.pos.z = T[2] - 2.5; j.vel.x = j.vel.y = j.vel.z = 0; }, T);
  await ate(p, (PIC) => window.__jogo.barra.includes(PIC), PIC, 3000);
  await esperar(p, 800); await olharPara(p, T); await segurar(p, PIC); await esperar(p, 300); await olharPara(p, T);
  ok(await quebrarEm(p, ...T), nome + ': quebrou o tijolo com a picareta');
  const volta = await J(p, () => { const j = window.__jogo.jog.pos; return [j.x, j.y, j.z]; });
  await pegarTudo(p, volta);
  ok(await qtd(p, tb) === 1, nome + `: pegou o tijolo que caiu (${await qtd(p, tb)})`);
  await p.screenshot({ path: SAIDA + `/ruinas-${nome}-tijolo.png` });
  console.log(`       (${nome}: ${Math.round((Date.now() - t0) / 1000)} s)`);
  await p.close();
}

// os três aparelhos ao mesmo tempo (cada um no seu contexto): o teste todo cabe em menos de 3 min
{
  const lista = [];
  if (PARTES.includes('pc')) lista.push(['pc', { viewport: { width: 1280, height: 800 } }, false]);
  if (PARTES.includes('toque')) lista.push(['tablet', devices['Galaxy Tab S4 landscape'], true], ['celular', devices['Pixel 5 landscape'], true]);
  await Promise.all(lista.map(async ([nome, d, toque]) => { const ctx = await b.newContext({ ...d }); await sozinho(nome, ctx, toque); await ctx.close(); }));
}

// ================= online: o mesmo baú para os dois =================
if (PARTES.includes('online')) {
  const sfx = Array.from({ length: 6 }, () => 'bdgkmvwxyz'[Math.floor(Math.random() * 10)]).join('');
  async function pagina(nome, toque) {
    const ctx = await b.newContext(toque ? { ...devices['Galaxy Tab S4 landscape'] } : { viewport: { width: 1100, height: 720 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(nome + ' ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404|Bad Request/.test(m.text())) erros.push(nome + ' ' + m.text()); });
    await p.goto(ONLINE + '/#teste');
    await p.click('#bt-criar-conta'); await p.fill('#c-nome', nome + sfx); await p.fill('#c-senha', 'senha123');
    if (await p.isVisible('#c-adulto-ok')) await p.check('#c-adulto-ok');
    await p.click('#c-ok');
    await p.waitForSelector('#m-jogos:not([hidden]), #m-mundos:not([hidden])', { timeout: 90000 }); if (await p.isVisible('#m-jogos')) await p.click('.jogo[data-jogo=pradaria]');
    await p.waitForSelector('#m-mundos:not([hidden])', { timeout: 90000 });
    return p;
  }
  const a = await pagina('Ana');
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Ruinas');
  await a.click('#m-novo button[type=submit]');
  await a.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala, null, { timeout: 30000 });
  await esperar(a, 2000);
  const codigo = await J(a, () => window.__jogo.sala.codigo);
  const bt = await pagina('Beto', true);
  await bt.click('#bt-codigo'); await bt.fill('#n-nome', codigo); await bt.click('#m-novo button[type=submit]');
  await bt.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.outros > 0, null, { timeout: 30000 });
  await esperar(bt, 2000);
  for (const p of [a, bt]) await J(p, () => { window.__jogo.vida.protegido = 999; window.__jogo.dia = 0.3; });
  const r = await acharRuina(a);
  ok(!!r && JSON.stringify(await acharRuina(bt)) === JSON.stringify(r), 'online: os dois aparelhos acham a mesma ruína ' + (r ? `(${r.X}, ${r.Y}, ${r.Z})` : ''));
  ok(await irPara(a, r, 2.5) && await irPara(bt, r, -2.5), 'online: os dois chegaram no salão');
  await J(bt, () => { window.__jogo.jog.yaw = Math.PI; });
  // abre o baú do salão (de pé no salão, mira e usa; tenta até 3 vezes, a câmera chega um quadro depois)
  async function abrirOnline(p, dz, toque) {
    for (let t = 0; t < 3; t++) {
      await J(p, ([r, dz]) => { const j = window.__jogo.jog; j.pos.x = r.X + 0.5; j.pos.y = r.Y + 1.01; j.pos.z = r.Z + dz; j.vel.x = j.vel.y = j.vel.z = 0; }, [r, dz]);
      await esperar(p, 500); await olharPara(p, [r.X, r.Y + 1, r.Z]);
      if (toque) await tocarMeio(p); else await J(p, () => window.__jogo.usar(null));
      if (await ate(p, () => !!window.__jogo.bauAberto, null, 2500)) return;
    }
    console.log('       (não abriu: ' + JSON.stringify(await J(p, (r) => { const g = window.__jogo; return { pos: [g.jog.pos.x, g.jog.pos.y, g.jog.pos.z], cam: [g.camera.position.x, g.camera.position.y, g.camera.position.z], r: [r.X, r.Y, r.Z], col: [0, 1, 2, 3, 4].map((d) => g.mundo.bloco(r.X, r.Y + 1, r.Z + d)), bau: g.mundo.bloco(r.X, r.Y + 1, r.Z), chao: g.mundo.bloco(Math.floor(g.jog.pos.x), Math.floor(g.jog.pos.y) - 1, Math.floor(g.jog.pos.z)), inv: !document.querySelector('#inventario').hidden, pausado: g.pausado, morto: g.vida && g.vida.morto }; }, r)) + ')');
    await p.screenshot({ path: SAIDA + '/ruinas-online-nao-abriu.png' });
  }
  // Ana abre o baú: a sala manda o tesouro (o mesmo da regra)
  await abrirOnline(a, 2.5, false);
  ok(await ate(a, (t) => { const J_ = window.__jogo, x = J_.bauAberto && J_.baus.get(J_.bauAberto.k); return !!x && JSON.stringify(x.map((s) => (s ? [s[0], s[1]] : null))) === JSON.stringify(t); }, r.tesouro, 5000), 'online: Ana abriu o baú e a sala mandou o tesouro da regra');
  await a.screenshot({ path: SAIDA + '/ruinas-online-ana.png' });
  // Beto (tablet) abre o mesmo baú com o toque
  await abrirOnline(bt, -2.5, true);
  ok(await ate(bt, (t) => { const J_ = window.__jogo, x = J_.bauAberto && J_.baus.get(J_.bauAberto.k); return !!x && JSON.stringify(x.map((s) => (s ? [s[0], s[1]] : null))) === JSON.stringify(t); }, r.tesouro, 5000) && await bt.isVisible('#bau-painel'), 'online: o Beto abriu o mesmo baú e vê o mesmo tesouro');
  await bt.screenshot({ path: SAIDA + '/ruinas-online-beto.png' });
  const cheios = r.tesouro.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
  const [i0, i1] = cheios, [id0, n0] = r.tesouro[i0];
  // Ana tira a primeira pilha: some para o Beto
  const antesA = await qtd(a, id0);
  await a.click(`#bau-painel .slot-inv[data-i="${i0}"]`); await esperar(a, 300);
  ok(await ate(a, ([id, n]) => window.__jogo.mercado.qtd(id) === n, [id0, antesA + n0], 4000), `online: Ana tirou ${n0} do item ${id0} e a sala deu para ela`);
  ok(await ate(bt, (i) => { const J_ = window.__jogo, x = J_.baus.get(J_.bauAberto.k); return !x[i]; }, i0, 5000), 'online: o que a Ana tirou sumiu do baú do Beto');
  // Beto tenta tirar a mesma pilha (direto para a sala): não ganha nada
  const antesB = await qtd(bt, id0);
  await J(bt, ([r, i]) => window.__jogo.sala.enviar({ t: 'bau-tirar', x: r.X, y: r.Y + 1, z: r.Z, k: i }), [r, i0]); await esperar(bt, 1500);
  ok(await qtd(bt, id0) === antesB, 'online: o Beto tentou tirar a mesma pilha e a sala não deu (ninguém duplica)');
  if (i1 !== undefined) {
    const [id1, n1] = r.tesouro[i1], antes1 = await qtd(bt, id1);
    await bt.tap(`#bau-painel .slot-inv[data-i="${i1}"]`);
    ok(await ate(bt, ([id, n]) => window.__jogo.mercado.qtd(id) === n, [id1, antes1 + n1], 4000), 'online: o Beto tirou outra pilha com o toque');
    ok(await ate(a, (i) => { const J_ = window.__jogo, x = J_.baus.get(J_.bauAberto.k); return !x[i]; }, i1, 5000), 'online: e ela sumiu do baú da Ana');
  }
  await a.click('#inventario [data-fechar]'); await bt.click('#inventario [data-fechar]'); await esperar(a, 300);
  // fecha e abre de novo: o que saiu não volta
  await abrirOnline(a, 2.5, false);
  ok(await ate(a, (i) => { const J_ = window.__jogo, x = J_.bauAberto && J_.baus.get(J_.bauAberto.k); return !!x && !x[i]; }, i0, 4000), 'online: Ana abriu de novo e o que saiu não voltou');
  await a.click('#inventario [data-fechar]'); await esperar(a, 300);
  // Ana quebra um tijolo da parede com a picareta: a sala dá o tijolo
  await J(a, (PIC) => window.__jogo.sala.enviar({ t: 'teste-dar', itens: { [PIC]: 1 } }), PIC);
  ok(await ate(a, (PIC) => window.__jogo.mercado.qtd(PIC) === 1, PIC, 5000), 'online: Ana ganhou uma picareta de pedra');
  const T = tijoloDaParede(r), tb = await J(a, (T) => window.__jogo.mundo.bloco(...T), T);
  // de pé encostada na parede (a sala só deixa pegar o que caiu perto de onde a pessoa andou)
  await J(a, (T) => { const j = window.__jogo.jog; j.pos.x = T[0] + 0.5; j.pos.z = T[2] - 0.45; j.vel.x = j.vel.y = j.vel.z = 0; }, T);
  await ate(a, (PIC) => window.__jogo.barra.includes(PIC), PIC, 3000);
  await esperar(a, 800); await olharPara(a, T); await segurar(a, PIC); await esperar(a, 300); await olharPara(a, T);
  ok(await quebrarEm(a, ...T), 'online: Ana quebrou um tijolo da ruína');
  ok(await ate(bt, (T) => window.__jogo.mundo.bloco(...T) === 0, T, 8000), 'online: o Beto vê o buraco na parede (' + await J(bt, (T) => window.__jogo.mundo.bloco(...T), T) + ')');
  const volta = await J(a, () => { const j = window.__jogo.jog.pos; return [j.x, j.y, j.z]; });
  // (a sala só deixa pegar onde a pessoa andou: espera a posição andada chegar perto do tijolo)
  ok(await ate(a, (tb) => window.__jogo.mercado.qtd(tb) === 1, tb, 20000), 'online: a sala deu o tijolo para a Ana');
  // trapaça: um aparelho dizer que quebrou tijolo (ou baú) onde o terreno não pôs: a sala não dá nada
  // (dois lugares de ar dentro do salão, perto da Ana; mandado direto para a sala, como um aparelho modificado faria)
  const chao0 = await J(a, () => window.__jogo.drops.lista().length);
  await J(a, (r) => { const g = window.__jogo; g.sala.enviar({ t: 'bloco', x: r.X + 3, y: r.Y + 3, z: r.Z + 3, b: 0, de: 202, j: 1, mao: 1002 }); g.sala.enviar({ t: 'bloco', x: r.X + 2, y: r.Y + 3, z: r.Z + 3, b: 0, de: 223, j: 1, mao: 1002 }); }, r);
  await esperar(a, 2500);
  ok(await J(a, () => window.__jogo.drops.lista().length) === chao0 && await qtd(a, tb) === 1 && await qtd(a, 202 + 203 - tb) === 0 && await qtd(a, BAU) === 0, `online: tijolo e baú que o terreno não pôs a sala não dá (nada caiu; tijolos ${await qtd(a, 202)}/${await qtd(a, 203)}, baú ${await qtd(a, BAU)})`);
  await a.screenshot({ path: SAIDA + '/ruinas-online-fim.png' });
  await a.context().close(); await bt.context().close();
}

ok(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await b.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
