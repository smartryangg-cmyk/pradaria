// Jogo clássico: Mundo de Brasa. Montar a moldura de obsidiana, acender com o isqueiro (de verdade: na mão, mira,
// usar), ficar dentro do portal e atravessar; lá embaixo o céu é vermelho, tem pedra-de-brasa e mar de lava,
// o portal de chegada existe; voltar pelo mesmo portal cai perto do primeiro; quebrar a moldura apaga o portal.
// Computador e celular/tablet sem internet; online (2 jogadores) a sala confere o portal (moldura de verdade,
// isqueiro, viagem) e o amigo vê o portal aceso.
// Uso: (cd public && python3 -m http.server 8765), `npm run dev:sala` e `npm run dev` (8788), e
//   node testes/teste-brasa.mjs        (PARTES=pc,toque,online)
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
const OBS = 220, ISQ = 1010, PORTAL = 195, BRASA_Z = 40000;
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
const olharAlvo = (p, c) => J(p, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x + 0.5; j.pos.y = y + 1; j.pos.z = z + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; j.yaw = 0; j.pitch = -0.48; }, c);
const segurar = (p, id) => J(p, (id) => { const J_ = window.__jogo, i = J_.barra.indexOf(id); if (i >= 0) J_.slot = i; return i; }, id);
const bloco = (p, [x, y, z]) => J(p, ([x, y, z]) => window.__jogo.mundo.bloco(x, y, z), [x, y, z]);
// as peças da moldura (vão 2x3 no eixo x, canto de baixo do vão em F), sem os cantos (como no clássico)
const pecas = (F) => {
  const l = [];
  for (let a = -1; a <= 2; a++) for (let h = -1; h <= 3; h++) {
    const borda = a === -1 || a === 2 || h === -1 || h === 3, canto = (a === -1 || a === 2) && (h === -1 || h === 3);
    if (borda && !canto) l.push([F[0] + a, F[1] + h, F[2]]);
  }
  return l;
};
const vao = (F) => { const l = []; for (let a = 0; a < 2; a++) for (let h = 0; h < 3; h++) l.push([F[0] + a, F[1] + h, F[2]]); return l; };
// monta a moldura como jogador (online a sala confere a obsidiana na mochila)
// (o pé da moldura fica num buraco do chão: cava antes, como o jogador faria, para colocar no lugar vazio)
const montar = (p, F) => J(p, (P) => {
  const g = window.__jogo;
  for (const [x, y, z] of P) { if (g.mundo.bloco(x, y, z)) g.comoJogador(() => g.mundo.definir(x, y, z, 0)); g.comoJogador(() => g.mundo.definir(x, y, z, 220)); }
}, pecas(F));
// isqueiro na mão mirando o chão de obsidiana do vão: acende
async function acender(p, c) {
  await olharAlvo(p, c); await esperar(p, 350); await segurar(p, ISQ);
  await J(p, () => window.__jogo.usar(null)); await esperar(p, 500);
}
// entra no vão e espera atravessar
async function entrar(p, F) {
  await J(p, (F) => { const j = window.__jogo.jog; j.pos.x = F[0] + 1; j.pos.y = F[1]; j.pos.z = F[2] + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; }, F);
}
const naBrasa = (p) => J(p, (Z) => window.__jogo.jog.pos.z >= Z, BRASA_Z);
const ceuVermelho = (p) => J(p, () => { const c = window.__jogo.cena.fog && window.__jogo.cena.fog.color; return c ? [c.r, c.g, c.b].map((v) => Math.round(v * 100) / 100) : null; });

async function sozinho(nome, ctx, toque) {
  const p = await mundo(ctx, toque);
  ok(await J(p, () => window.__jogo.vida.classico()), nome + ': mundo novo é o jogo clássico');
  const c = await palco(p); await esperar(p, 600);
  await J(p, () => { const m = window.__jogo.mercado; for (const [id, n] of [[220, 10], [1010, 1]]) m.mexer({ t: 'pegar', id, n }, true); });
  // o vão fica no chão de pedra à frente: o chão do vão é a obsidiana que o isqueiro toca
  const F = [c[0], c[1] + 1, c[2] - 3];
  await montar(p, F); await esperar(p, 300);
  ok((await Promise.all(pecas(F).map((P) => bloco(p, P)))).every((v) => v === OBS), nome + ': moldura de 10 obsidianas montada');
  ok(await J(p, () => window.__jogo.mercado.qtd(220)) === 0, nome + ': as 10 obsidianas saíram da mochila');
  // antes de acender: entrar no vão não faz nada
  await entrar(p, F); await esperar(p, 1500);
  ok(!(await naBrasa(p)), nome + ': moldura apagada não leva a lugar nenhum');
  await acender(p, [c[0], c[1], c[2]]);
  ok((await Promise.all(vao(F).map((P) => bloco(p, P)))).every((v) => v === PORTAL), nome + ': o isqueiro acendeu o portal (6 células)');
  ok(await J(p, () => window.__jogo.mercado.qtd(1010)) === 1, nome + ': o isqueiro continua na mochila (só gastou 1 uso)');
  await olharAlvo(p, [c[0], c[1], c[2]]); await J(p, () => { window.__jogo.jog.pitch = 0.05; });
  await esperar(p, 800); await p.screenshot({ path: SAIDA + `/brasa-${nome}-portal.png` });
  // (os monstros da Brasa têm teste próprio, teste-monstros-brasa.mjs: aqui não nascem, senão a bola de fogo de um
  // fagulhão empurra o jogador para fora do portal no meio da espera e o teste mede a sorte, não o portal)
  await J(p, () => { const B = window.__jogo.bichos; B.tentarMonstroBrasa = () => 0; for (let i = B.lista.length - 1; i >= 0; i--) if (B.lista[i].I.monstro) B.remover(i); });
  await entrar(p, F);
  ok(await ate(p, () => !document.querySelector('#portal-vinheta').hidden, null, 3000), nome + ': dentro do portal a tela fica roxa');
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z >= Z, BRASA_Z, 9000), nome + ': atravessou para o Mundo de Brasa');
  await esperar(p, 3500);
  const pos = await J(p, () => { const j = window.__jogo.jog.pos; return [Math.floor(j.x), Math.floor(j.y), Math.floor(j.z)]; });
  const esperado = [Math.floor(F[0] / 8), 46000 + Math.floor(F[2] / 8)];
  ok(Math.abs(pos[0] - esperado[0]) <= 13 && Math.abs(pos[2] - esperado[1]) <= 13, nome + `: chegou perto do lugar certo (1 para 8): ${pos} ~ ${esperado}`);
  ok(await bloco(p, pos) === PORTAL || await bloco(p, [pos[0], pos[1] + 1, pos[2]]) === PORTAL, nome + ': chegou dentro do portal de chegada');
  const fog = await ceuVermelho(p);
  ok(fog && fog[0] > fog[2] * 1.5 && fog[0] > fog[1], nome + ': céu e névoa vermelhos na Brasa ' + JSON.stringify(fog));
  const em = await J(p, () => { const j = window.__jogo.jog.pos, m = window.__jogo.mundo, c = {}; for (let dx = -12; dx <= 12; dx++) for (let dz = -12; dz <= 12; dz++) for (let y = 2; y < 90; y++) { const b = m.bloco(Math.floor(j.x) + dx, y, Math.floor(j.z) + dz); c[b] = (c[b] || 0) + 1; } return c; });
  ok(em[196] > 1000 && (em[215] > 0 || em[0] > 1000) && !em[2], nome + `: em volta é pedra-de-brasa (${em[196]}), lava (${em[215] | 0}), sem grama`);
  // fica parado dentro: não volta sozinho (precisa sair e entrar de novo)
  await esperar(p, 5000);
  ok(await naBrasa(p), nome + ': parado no portal de chegada não volta sozinho');
  await J(p, () => { window.__jogo.jog.pitch = 0.1; });
  await p.screenshot({ path: SAIDA + `/brasa-${nome}-dentro.png` });
  // sai e entra de novo: volta perto do primeiro portal
  const cel = await J(p, () => { const j = window.__jogo.jog.pos; return [Math.floor(j.x), Math.floor(j.y), Math.floor(j.z)]; });
  await J(p, (c) => { const j = window.__jogo.jog; j.pos.z = c[2] + 1.6; }, cel); await esperar(p, 600);
  await J(p, (c) => { const j = window.__jogo.jog; j.pos.x = c[0] + 0.5; j.pos.y = c[1]; j.pos.z = c[2] + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; }, cel);
  // (os 4 s do portal são do relógio do jogo, que anda no máximo 0,1 s por quadro: aparelho lento demora mais)
  ok(await ate(p, (Z) => window.__jogo.jog.pos.z < Z, BRASA_Z, 30000), nome + ': voltou lá para cima');
  const volta = await J(p, () => { const j = window.__jogo.jog.pos; return [j.x, j.y, j.z]; });
  ok(Math.hypot(volta[0] - F[0], volta[2] - F[2]) < 4, nome + `: voltou pelo mesmo portal (${volta.map(Math.round)} ~ ${F})`);
  // quebrar a moldura apaga o portal
  await J(p, (P) => { const g = window.__jogo; g.comoJogador(() => g.mundo.definir(P[0], P[1], P[2], 0)); }, [F[0] - 1, F[1] + 1, F[2]]);
  await esperar(p, 400);
  ok((await Promise.all(vao(F).map((P) => bloco(p, P)))).every((v) => v === 0), nome + ': quebrou a moldura, o portal apagou');
  await p.screenshot({ path: SAIDA + `/brasa-${nome}-voltou.png` });
  return p;
}

if (PARTES.includes('pc')) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await sozinho('pc', ctx, false);
  await ctx.close();
}
if (PARTES.includes('toque')) {
  for (const [nome, d] of [['tablet', devices['Galaxy Tab S4']], ['celular', devices['Pixel 5']]]) {
    const ctx = await b.newContext({ ...d });
    await sozinho(nome, ctx, true);
    await ctx.close();
  }
}

// ================= online: a sala confere o portal =================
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
  await a.click('#bt-novo-mundo'); await a.fill('#n-nome', 'Brasa');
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
  const c = await palco(a); await esperar(a, 800); await palco(bt, c);
  await J(bt, ([x, y, z]) => { const j = window.__jogo.jog; j.pos.x = x + 4.5; j.pos.z = z + 4.5; }, c);
  await comecar(a, { [OBS]: 10, [ISQ]: 1 });
  ok(await ate(a, () => window.__jogo.mercado.qtd(220) === 10 && window.__jogo.mercado.qtd(1010) === 1, null, 6000), 'online: Ana começou com 10 obsidianas e um isqueiro');
  const F = [c[0], c[1] + 1, c[2] - 3];
  // trapaça 1: portal posto direto (sem moldura nem isqueiro) a sala não aceita
  const T = [c[0] + 5, c[1] + 1, c[2] + 5];
  await J(a, (T) => window.__jogo.sala.enviar({ t: 'bloco', x: T[0], y: T[1], z: T[2], b: 195, de: 0, j: 1 }), T);
  // trapaça 2: acender um vão sem moldura de verdade
  await J(a, (T) => window.__jogo.sala.enviar({ t: 'portal-acender', x: T[0], y: T[1] + 2, z: T[2] }), T);
  await esperar(a, 1500);
  ok(await bloco(bt, T) !== PORTAL && await bloco(bt, [T[0], T[1] + 2, T[2]]) !== PORTAL, 'online: portal posto sem moldura e isqueiro: a sala não aceita');
  await montar(a, F); await esperar(a, 800);
  ok(await ate(a, () => window.__jogo.mercado.qtd(220) === 0, null, 5000), 'online: as 10 obsidianas saíram da mochila');
  ok(await ate(bt, (P) => P.every((q) => window.__jogo.mundo.bloco(...q) === 220), pecas(F), 6000), 'online: o Beto vê a moldura');
  await acender(a, c);
  ok(await ate(bt, (P) => P.every((q) => window.__jogo.mundo.bloco(...q) === 195), vao(F), 6000), 'online: Ana acendeu e o Beto vê o portal aceso');
  await J(bt, (F) => { const j = window.__jogo.jog; j.pos.x = F[0] + 1; j.pos.z = F[2] + 4; j.yaw = 0; j.pitch = 0.05; }, F);
  await esperar(bt, 1500); await bt.screenshot({ path: SAIDA + '/brasa-online-beto-ve.png' });
  // Ana atravessa: a sala manda para a Brasa e grava o portal de chegada
  await entrar(a, F);
  ok(await ate(a, (Z) => window.__jogo.jog.pos.z >= Z, BRASA_Z, 12000), 'online: Ana atravessou (a sala mandou)');
  await esperar(a, 3500);
  const pa = await J(a, () => { const j = window.__jogo.jog.pos; return [Math.floor(j.x), Math.floor(j.y), Math.floor(j.z)]; });
  ok(await bloco(a, pa) === PORTAL || await bloco(a, [pa[0], pa[1] + 1, pa[2]]) === PORTAL, 'online: Ana chegou num portal');
  await a.screenshot({ path: SAIDA + '/brasa-online-ana.png' });
  // o Beto (tablet) entra no mesmo portal e chega no portal que a Ana fez (a sala achou)
  await J(bt, (F) => { const j = window.__jogo.jog; j.pos.x = F[0] + 0.5; j.pos.y = F[1]; j.pos.z = F[2] + 0.5; j.vel.x = j.vel.y = j.vel.z = 0; }, F);
  ok(await ate(bt, (Z) => window.__jogo.jog.pos.z >= Z, BRASA_Z, 12000), 'online: o Beto também atravessou');
  await esperar(bt, 3000);
  const pb = await J(bt, () => { const j = window.__jogo.jog.pos; return [j.x, j.y, j.z]; });
  ok(Math.hypot(pb[0] - pa[0], pb[2] - pa[2]) < 3, `online: o Beto chegou no mesmo portal que a Ana (${pb.map(Math.round)} ~ ${pa})`);
  await bt.screenshot({ path: SAIDA + '/brasa-online-beto.png' });
  // quebrar a moldura lá em cima (o Beto quebra de volta lá em cima): o portal apaga para os dois
  await J(bt, (c) => { const j = window.__jogo.jog; j.pos.x = c[0] + 0.5; j.pos.z = c[2] + 1.6; }, pb.map(Math.floor)); await esperar(bt, 600);
  await J(bt, (c) => { const j = window.__jogo.jog; j.pos.x = c[0] + 0.5; j.pos.y = c[1]; j.pos.z = c[2] + 0.5; }, pb.map(Math.floor));
  ok(await ate(bt, (Z) => window.__jogo.jog.pos.z < Z, BRASA_Z, 12000), 'online: o Beto voltou lá para cima');
  await esperar(bt, 1500);
  const vb = await J(bt, () => { const j = window.__jogo.jog.pos; return [j.x, j.z]; });
  ok(Math.hypot(vb[0] - F[0], vb[1] - F[2]) < 4, `online: voltou pelo portal da Ana (${vb.map(Math.round)} ~ ${F})`);
  await J(bt, (P) => { const g = window.__jogo; g.comoJogador(() => g.mundo.definir(P[0], P[1], P[2], 0)); }, [F[0] - 1, F[1] + 1, F[2]]);
  ok(await ate(bt, (P) => P.every((q) => window.__jogo.mundo.bloco(...q) === 0), vao(F), 5000), 'online: o Beto quebrou a moldura e o portal apagou');
  await a.close(); await bt.close();
}

ok(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await b.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
