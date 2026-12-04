// Créditos do jogo clássico (tela de "zerar"): abre pelo botão Créditos da pausa, o texto sobe sozinho,
// segurar (dedo, mouse ou tecla) acelera, Pular termina e chama o aoFim; marcarZerado/zerou por mundo.
// PC (mouse e teclado), tablet em pé e deitado e celular deitado (toque), e Modo TV (controle remoto: setas e OK).
// Uso: (cd public && python3 -m http.server 8774) e
//   node testes/teste-creditos.mjs
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:8774', SAIDA = process.env.SAIDA || '/tmp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const esperar = (p, ms) => p.waitForTimeout(ms);
const J = (p, fn, arg) => p.evaluate(fn, arg);
// screenshot: com a máquina muito ocupada pode demorar; não derruba o teste
const foto = (p, path) => p.screenshot({ path, timeout: 60000, animations: 'allow', caret: 'initial' }).catch((e) => console.log('aviso: screenshot ' + path + ' falhou: ' + e.message.split('\n')[0]));
const PARTES = (process.env.PARTES || 'pc,toque,tv').split(',');
const UA_TV = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36';

async function mundo(ctx, nome, toque) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(nome + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|404|ERR_/.test(m.text())) erros.push(nome + ': ' + m.text()); });
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await esperar(p, 500);
  if (toque) await p.tap('#bt-sozinho'); else await p.click('#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])');
  if (toque) await p.tap('#m-novo button[type=submit]'); else await p.click('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await esperar(p, 1200);
  return p;
}
// quanto o texto já subiu (px), lido do transform
const subiu = (p) => J(p, () => { const t = document.querySelector('#creditos .cred-rolo').style.transform; const m = /translate3d\(0px, (-?[\d.]+)px/.exec(t); return m ? -parseFloat(m[1]) : NaN; });
const aberto = (p) => J(p, () => !document.querySelector('#creditos').hidden);
// abre a pausa e toca/clica em Créditos
async function abrirPelaPausa(p, toque) {
  await J(p, () => document.querySelector('#bt-menu').click());
  await p.waitForSelector('#pausa:not([hidden])');
  const bt = p.locator('#bt-creditos');
  ok(await bt.isVisible(), 'botão "Créditos" aparece na pausa do mundo clássico');
  await bt.scrollIntoViewIfNeeded();
  if (toque) await bt.tap(); else await bt.click();
  await esperar(p, 200);
  ok(await aberto(p) && await J(p, () => document.querySelector('#pausa').hidden && window.__jogo.pausado), 'créditos abertos, pausa escondida, jogo parado');
}
// quanto subiu em ms, depois de a tela já estar (ou não) no modo rápido (a classe "rapido" segue o que está seguro)
async function medirSubida(p, ms, rapido = false) {
  await p.waitForFunction((r) => document.querySelector('#creditos').classList.contains('rapido') === r, rapido, { timeout: 8000 }).catch(() => {});
  const a = await subiu(p); await esperar(p, ms); return (await subiu(p)) - a; }

async function rodada(nome, opcoes, toque) {
  const ctx = await b.newContext(opcoes);
  const p = await mundo(ctx, nome, toque);
  ok(await J(p, () => window.__jogo.ctrl && !!window.__jogo.mundo.gen), nome + ': mundo clássico');
  await abrirPelaPausa(p, toque);
  // o texto sobe sozinho
  const normal = await medirSubida(p, 2000);
  ok(normal > 5, `${nome}: o texto sobe sozinho (${normal.toFixed(0)} px em 2 s)`);
  await esperar(p, 1500);
  await foto(p, `${SAIDA}/creditos-${nome}-texto.png`);
  // segurar acelera
  const vp = p.viewportSize();
  const x = vp.width / 2, y = vp.height / 3;
  let rapido;
  if (toque) {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    rapido = await medirSubida(p, 2000, true);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await p.mouse.move(x, y); await p.mouse.down();
    rapido = await medirSubida(p, 2000, true);
    await p.mouse.up();
  }
  await foto(p, `${SAIDA}/creditos-${nome}-texto2.png`);
  ok(rapido > normal * 2, `${nome}: segurar ${toque ? 'o dedo' : 'o mouse'} acelera (${rapido.toFixed(0)} px contra ${normal.toFixed(0)} px)`);
  await esperar(p, 200);
  const depois = await medirSubida(p, 2000);
  ok(depois < Math.max(rapido / 2, normal * 1.6) && !(await J(p, () => document.querySelector('#creditos').classList.contains('rapido'))), `${nome}: soltar volta ao normal (${depois.toFixed(0)} px em 2 s)`);
  ok(await aberto(p), `${nome}: continua aberto`);
  // o Pular fica à vista e dentro da tela
  const r = await J(p, () => { const r = document.querySelector('#creditos .cred-pular').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; });
  ok(r.l >= 0 && r.t >= 0 && r.r <= r.w && r.b <= r.h && r.r - r.l >= 100, `${nome}: botão Pular inteiro na tela`);
  // sem rolagem para o lado
  ok(await J(p, () => document.documentElement.scrollWidth <= innerWidth), `${nome}: sem rolagem para o lado`);
  return { ctx, p };
}

// ---------- PC: mouse e teclado ----------
if (PARTES.includes('pc')) {
  const { ctx, p } = await rodada('pc', { viewport: { width: 1280, height: 800 } }, false);
  // tecla segurada também acelera
  const normal0 = await medirSubida(p, 2000);
  await p.keyboard.down('ArrowDown');
  const rapido = await medirSubida(p, 2000, true);
  await p.keyboard.up('ArrowDown');
  ok(rapido > normal0 * 2, `pc: segurar uma tecla acelera (${rapido.toFixed(0)} px contra ${normal0.toFixed(0)} px em 2 s)`);
  ok(await J(p, () => !document.querySelector('#pausa').hidden) === false, 'pc: as teclas não abrem nada do jogo por trás');
  // vai até os créditos e confere o texto
  await p.mouse.move(640, 300); await p.mouse.down();
  await p.waitForFunction(() => { const e = [...document.querySelectorAll('#creditos .cred-nome')].pop(); const r = e.getBoundingClientRect(); return r.top < innerHeight * 0.7; }, null, { timeout: 60000 });
  const txt = await J(p, () => document.querySelector('#creditos .cred-rolo').innerText);
  ok(/Pradaria/.test(txt) && /um jogo de Ryan Krano/.test(txt) && /Testador principal/i.test(txt) && /o irmão do Ryan/.test(txt), 'pc: créditos com "Pradaria, um jogo de Ryan Krano" e o testador principal');
  ok(/Brasa/.test(txt) && /céu/.test(txt) && /pradaria/.test(txt), 'pc: o texto final fala da pradaria, da Brasa e do céu');
  ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(txt), 'pc: sem emojis');
  await foto(p, `${SAIDA}/creditos-pc-nomes.png`);
  // segue segurando até o fim: termina sozinho e volta para a pausa (o aoFim do botão da pausa)
  const acabou = await p.waitForFunction(() => document.querySelector('#creditos').hidden, null, { timeout: 60000 }).then(() => true, () => false);
  await p.mouse.up();
  ok(acabou && await J(p, () => !document.querySelector('#pausa').hidden), 'pc: chegando ao fim sozinho, volta para a pausa');
  // Pular (clique) termina e volta para a pausa
  await p.click('#bt-creditos');
  await esperar(p, 300);
  await p.click('#creditos .cred-pular');
  await esperar(p, 200);
  ok(!(await aberto(p)) && await J(p, () => !document.querySelector('#pausa').hidden), 'pc: Pular fecha e volta para a pausa');
  // aoFim de quem chama (o chefe): pelo window.__jogo.creditos, e Esc pula
  await J(p, () => { document.querySelector('#pausa').hidden = true; window.__fim = 0; window.__jogo.creditos(() => { window.__fim++; }); });
  await esperar(p, 400);
  await p.keyboard.press('Escape');
  await esperar(p, 200);
  ok(await J(p, () => window.__fim === 1 && document.querySelector('#creditos').hidden && !window.__jogo.pausado), 'pc: Esc pula, aoFim chamado uma vez e o jogo volta a andar');
  // Enter também pula (o Pular já vem escolhido)
  await J(p, () => { window.__fim = 0; window.__jogo.creditos(() => { window.__fim++; }); });
  await esperar(p, 300);
  ok(await J(p, () => document.activeElement === document.querySelector('#creditos .cred-pular')), 'pc: Pular já vem escolhido');
  await p.keyboard.press('Enter');
  await esperar(p, 200);
  ok(await J(p, () => window.__fim === 1 && document.querySelector('#creditos').hidden), 'pc: Enter pula');
  // zerou / marcarZerado por mundo
  ok(await J(p, () => window.__jogo.zerou() === false), 'pc: mundo novo ainda não zerado');
  await J(p, () => window.__jogo.marcarZerado());
  ok(await J(p, () => window.__jogo.zerou() === true && !!localStorage.getItem('pradaria.zerou.local')), 'pc: marcarZerado guarda que este mundo foi zerado');
  await ctx.close();
}

// ---------- tablet em pé, tablet deitado, celular deitado (toque) ----------
if (PARTES.includes('toque')) for (const [nome, d] of [['tablet-em-pe', 'Galaxy Tab S4'], ['tablet-deitado', 'Galaxy Tab S4 landscape'], ['celular-deitado', 'Pixel 7 landscape']]) {
  const { ctx, p } = await rodada(nome, { ...devices[d] }, true);
  await p.tap('#creditos .cred-pular');
  await esperar(p, 200);
  ok(!(await aberto(p)) && await J(p, () => !document.querySelector('#pausa').hidden), `${nome}: tocar em Pular fecha e volta para a pausa`);
  await ctx.close();
}

// ---------- Modo TV: controle remoto (setas e OK), como em teste-tv.mjs ----------
if (PARTES.includes('tv')) {
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, userAgent: UA_TV, hasTouch: false });
  const p = await mundo(ctx, 'tv', false);
  ok(await J(p, () => document.body.classList.contains('modo-tv')), 'tv: Modo TV ligado');
  await p.keyboard.press('Escape'); // Voltar do controle remoto: pausa
  await p.waitForSelector('#pausa:not([hidden])');
  let chegou = false;
  for (let i = 0; i < 80 && !chegou; i++) {
    chegou = await J(p, () => document.activeElement && document.activeElement.id === 'bt-creditos');
    if (!chegou) { await p.keyboard.press('ArrowDown'); await esperar(p, 40); }
  }
  ok(chegou, 'tv: setas do controle remoto chegam no botão Créditos');
  await p.keyboard.press('Enter');
  await esperar(p, 300);
  ok(await aberto(p), 'tv: OK abre os créditos');
  ok(await J(p, () => document.querySelector('#creditos .cred-pular').classList.contains('foco-tv')), 'tv: Pular já escolhido (com a marca de foco da TV)');
  // com o zoom do Modo TV o texto também começa logo abaixo da tela e entra nela
  const entrou = await p.waitForFunction(() => { const r = document.querySelector('#creditos .cred-linha').getBoundingClientRect(); return r.top < innerHeight * 0.9; }, null, { timeout: 15000 }).then(() => true, () => false);
  ok(entrou, 'tv: o texto entra na tela (com o zoom da TV)');
  const normal = await medirSubida(p, 2000);
  await p.keyboard.down('ArrowDown');
  const rapido = await medirSubida(p, 2000, true);
  await p.keyboard.up('ArrowDown');
  ok(normal > 5 && rapido > normal * 2, `tv: segurar uma seta acelera (${rapido.toFixed(0)} contra ${normal.toFixed(0)} px)`);
  await foto(p, `${SAIDA}/creditos-tv.png`);
  // Voltar do controle (ou B do videogame, que o tv.js manda para fechar a janela) pula
  await J(p, () => window.__jogo.tv.voltar());
  await esperar(p, 200);
  ok(!(await aberto(p)) && await J(p, () => !document.querySelector('#pausa').hidden), 'tv: Voltar (controle/videogame) pula e volta para a pausa');
  // de novo, e OK pula
  await J(p, () => document.querySelector('#bt-creditos').click());
  await esperar(p, 300);
  await p.keyboard.press('Enter');
  await esperar(p, 200);
  ok(!(await aberto(p)), 'tv: OK no Pular termina');
  await ctx.close();
}

ok(!erros.length, 'sem erros no console' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await b.close();
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo');
process.exit(falhas ? 1 : 0);
