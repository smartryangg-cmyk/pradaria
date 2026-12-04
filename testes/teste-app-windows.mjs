// Teste real do app do Windows (Tauri v2 / WebView2). O app já está instalado e aberto com
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 (ver o workflow do Windows).
//  - liga no WebView2 do app pelo CDP: o jogo vem do site (?appw=), user agent PradariaWindows/<versão>, versão "App Windows", WebGL;
//  - cria duas contas de teste (Ana e Beto) pela API; Ana entra pela tela do app, cria um mundo online, anda e quebra um bloco;
//  - Beto, num Chromium comum fora do app, entra no site e no mundo da Ana pelo código; um vê o outro e o bloco quebrado chega ao Beto;
//  - mede os quadros por segundo no app (o runner não tem placa de vídeo: WebGL em software);
//  - sem erros de JavaScript no app.
//   CDP=http://127.0.0.1:9222 SAIDA=fotos URL=https://pradaria.pages.dev node testes/teste-app-windows.mjs
import { createRequire } from 'module';
let pw; for (const de of ['/opt/', process.cwd() + '/', import.meta.url]) { try { pw = createRequire(de)('playwright'); break; } catch {} }
if (!pw) { console.log('FALHOU playwright não instalado (npm i playwright)'); process.exit(1); }
const { chromium } = pw;
import { mkdirSync } from 'fs';
const URL = (process.env.URL || 'https://pradaria.pages.dev').replace(/\/$/, '');
const SAIDA = process.env.SAIDA || '.';
const CDP = process.env.CDP || 'http://127.0.0.1:9222';
const HOST = new globalThis.URL(URL).host;
try { mkdirSync(SAIDA, { recursive: true }); } catch {}

const ok = (cond, txt) => { passo = txt; console.log((cond ? 'OK   ' : 'FALHOU ') + txt); if (!cond) process.exitCode = 1; };
const info = (txt) => console.log('INFO ' + txt);
const aviso = (txt) => console.log('AVISO ' + txt);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const foto = async (p, nome) => { const f = `${SAIDA}/app-win-${String(++n).padStart(2, '0')}-${nome}.png`; try { await p.screenshot({ path: f, timeout: 60000 }); info('foto ' + f); } catch (e) { aviso(`foto ${nome} não saiu: ${e.message.split('\n')[0]}`); } };
const letras = () => Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 23)]).join('');
const api = (cam, corpo, token, metodo = 'POST') => fetch(URL + cam, { method: metodo, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(corpo) });

// vigia: se algo travar, falha com aviso antes do GitHub cancelar o job (cancelado, o registro some)
let passo = 'início';
setTimeout(() => { console.log('FALHOU o teste passou de 35 min (último passo: ' + passo + ')'); process.exit(1); }, 35 * 60000).unref();
const senha = 'senha123';
const contas = [{ nome: 'win' + letras() }, { nome: 'wib' + letras() }];
const [ana, beto] = contas;
const erros = [];
let cdp = null, local = null;

// tela inicial (#m-inicio) -> Entrar -> conta -> jogos -> Pradaria -> lista de mundos (como em teste-app-apk.mjs / teste-online.mjs)
async function entrarPelaTela(p, conta) {
  // no Windows do GitHub (2 núcleos, sem placa de vídeo) o app desenhando o mundo deixa o segundo navegador bem lento:
  // num run a tela inicial do Beto levou mais de 90 s para aparecer. Os prazos aqui são folgados de propósito.
  await p.waitForSelector('#m-inicio:not([hidden]), #m-jogos:not([hidden]), #m-mundos:not([hidden])', { timeout: 240000 });
  if (!(await p.isVisible('#m-jogos')) && !(await p.isVisible('#m-mundos'))) {
    // com a máquina lenta o clique às vezes chega antes do jogo ligar o botão: tenta de novo
    for (let vez = 1; !(await p.isVisible('#m-conta')); vez++) {
      if (vez > 10) throw new Error('o botão Entrar não abriu a tela da conta');
      await p.click('#bt-entrar', { timeout: 30000 }).catch(() => {});
      await p.waitForSelector('#m-conta:not([hidden])', { timeout: 15000 }).catch(() => {});
    }
    await p.fill('#c-nome', conta.nome);
    await p.fill('#c-senha', senha);
    await p.click('#c-ok');
  }
  await p.waitForSelector('#m-jogos:not([hidden]), #m-mundos:not([hidden])', { timeout: 180000 });
  if (await p.isVisible('#m-jogos')) {
    await p.click('#lista-jogos .jogo[data-jogo=pradaria], .jogo[data-jogo=pradaria]');
    await p.waitForSelector('#m-mundos:not([hidden])', { timeout: 180000 });
  }
}
const noMundo = (p, outros = 0) => p.waitForFunction((o) => window.__jogo && window.__jogo.jog && window.__jogo.sala && document.querySelector('#menu').hidden && !document.querySelector('#hud').hidden && window.__jogo.outros >= o, outros, { timeout: 180000, polling: 500 });

try {
  // ---------- contas de teste ----------
  for (const c of contas) {
    const r = await api('/api/cadastrar', { nome: c.nome, senha, cor: 0, nascimento: '2000-01-01' });
    ok(r.ok, `conta de teste criada (${c.nome})` + (r.ok ? '' : ` HTTP ${r.status} ${await r.text().catch(() => '')}`));
  }

  // ---------- 1. liga no app pelo CDP ----------
  let p = null;
  const t0 = Date.now();
  while (!p && Date.now() - t0 < 90000) {
    try {
      if (!cdp) cdp = await chromium.connectOverCDP(CDP, { timeout: 15000 });
      for (const ctx of cdp.contexts()) for (const pg of ctx.pages()) if (!p && pg.url().includes(HOST)) p = pg;
    } catch (e) { if (cdp) { try { await cdp.close(); } catch {} cdp = null; } }
    if (!p) await espera(2000);
  }
  ok(!!p, `achou a janela do app pelo CDP (${CDP}) em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (!p) throw new Error('o app não abriu o jogo (nenhuma página de ' + HOST + ')');
  p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  await p.waitForLoadState('load', { timeout: 90000 }).catch(() => {});
  await p.waitForSelector('#m-inicio:not([hidden]), #m-jogos:not([hidden])', { timeout: 90000 });
  info('endereço do app: ' + p.url());
  ok(/[?&]appw=/.test(p.url()), 'abre o jogo do site com ?appw=');
  const ua = await p.evaluate(() => navigator.userAgent);
  info('user agent: ' + ua);
  ok(/PradariaWindows\/[\w.]+$/.test(ua) || /PradariaWindows\//.test(ua), 'user agent tem PradariaWindows/<versão>');
  const versoes = await p.evaluate(() => [...document.querySelectorAll('.versao')].map((e) => e.textContent).filter(Boolean));
  info('versão na tela: ' + (versoes[0] || '(vazia)'));
  if (versoes.some((t) => t.includes('App Windows'))) ok(true, 'versão diz "App Windows"');
  else aviso('a versão ainda não diz "App Windows" (o site no ar ainda não tem essa mudança?)');
  const gl = await p.evaluate(() => {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    if (!g) return null;
    const d = g.getExtension('WEBGL_debug_renderer_info');
    return { versao: g.getParameter(g.VERSION), placa: d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) };
  });
  ok(!!gl, 'WebGL funciona no app' + (gl ? ` (${gl.versao})` : ''));
  if (gl) info('placa de vídeo (WebGL): ' + gl.placa);
  info('janela: ' + await p.evaluate(() => `${innerWidth}x${innerHeight} (devicePixelRatio ${devicePixelRatio})`));
  await foto(p, 'abriu');

  // o teste lê o estado do jogo por window.__jogo, que só existe com #teste: recarrega o app com o # (o ?appw= e o user agent continuam)
  await p.evaluate(() => { try { localStorage.removeItem('pradaria.token'); } catch {} location.hash = '#teste'; location.reload(); });
  await p.waitForLoadState('load', { timeout: 90000 }).catch(() => {});
  await p.waitForSelector('#m-inicio:not([hidden]), #m-jogos:not([hidden])', { timeout: 90000 });
  ok(/PradariaWindows\//.test(await p.evaluate(() => navigator.userAgent)) && /appw=/.test(p.url()), 'recarregou com #teste e continua sendo o app');

  // ---------- 2. Ana entra pela tela do app e cria um mundo online ----------
  await entrarPelaTela(p, ana);
  ok(true, `Ana (${ana.nome}) entrou na conta pela tela do app`);
  await foto(p, 'mundos');
  // ---------- Beto abre o site num navegador comum e entra na conta ANTES da Ana entrar no mundo ----------
  // (com o app desenhando o mundo, o Windows do GitHub fica sem CPU e o segundo navegador quase não anda)
  local = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // o Beto joga com gráficos leves e tela pequena: o que se testa é o app (Ana); o Beto só precisa entrar e ver
  const ctxB = await local.newContext({ viewport: { width: 640, height: 400 } });
  await ctxB.addInitScript(() => { try { if (!localStorage.getItem('pradaria.ajustes')) localStorage.setItem('pradaria.ajustes', JSON.stringify({ graf: 'baixa', grafManual: true, dist: 2, qual: 0.5, fpsMax: 10, som: false })); } catch {} });
  const pb = await ctxB.newPage();
  pb.setDefaultTimeout(180000);
  const errosB = [];
  pb.on('pageerror', (e) => errosB.push(e.message));
  await pb.goto(URL + '/#teste', { waitUntil: 'load', timeout: 240000 });
  await entrarPelaTela(pb, beto);
  ok(true, `Beto (${beto.nome}) entrou na conta no site (fora do app)`);
  await p.click('#bt-novo-mundo');
  await p.waitForSelector('#m-novo:not([hidden])', { timeout: 30000 });
  await p.fill('#n-nome', 'Janela da Ana');
  await p.click('#m-novo button[type=submit]');
  await noMundo(p);
  await espera(4000);
  const codigo = await p.evaluate(() => window.__jogo.sala.codigo);
  ok(!!codigo, 'Ana entrou no mundo online "Janela da Ana" (código ' + codigo + ')');
  await foto(p, 'no-mundo');

  // anda com o teclado de verdade (W)
  await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const antes = await p.evaluate(() => ({ ...window.__jogo.jog.pos }));
  await p.keyboard.down('KeyW'); await espera(2000); await p.keyboard.up('KeyW');
  const depois = await p.evaluate(() => ({ ...window.__jogo.jog.pos }));
  const andou = Math.hypot(depois.x - antes.x, depois.z - antes.z);
  if (andou > 0.3) ok(true, `andou segurando W (${andou.toFixed(1)} blocos)`);
  else aviso(`segurando W andou só ${andou.toFixed(2)} blocos (quadros muito lentos sem placa de vídeo?)`);

  // ---------- 3. Beto (já esperando na tela do código) entra no mundo da Ana pelo código ----------
  await pb.click('#bt-codigo');
  await pb.waitForSelector('#m-novo:not([hidden])', { timeout: 60000 });
  // preenche e envia pelo próprio formulário (sem esperar a página "parar quieta", que com a CPU cheia demora minutos)
  await pb.evaluate((c) => { const n = document.querySelector('#n-nome'); n.value = c; n.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#m-novo form, form#m-novo, #m-novo').querySelector('button[type=submit]').click(); }, codigo);
  await noMundo(pb, 1);
  ok(true, 'Beto entrou no mundo da Ana pelo código e vê a Ana');
  ok(await p.waitForFunction(() => window.__jogo.outros >= 1, null, { timeout: 60000 }).then(() => true, () => false), 'a Ana (no app) vê o Beto');

  // Ana quebra o bloco debaixo dela; o bloco quebrado chega ao Beto
  const edAntes = await pb.evaluate(() => window.__jogo.mundo.listarEdicoes().length);
  await p.evaluate(async () => {
    const j = window.__jogo; j.jog.pitch = -1.4;
    for (let i = 0; i < 40; i++) { j.quebrar(null); await new Promise((r) => setTimeout(r, 60)); }
    for (let t = 0; t < 200 && j.cq; t++) await new Promise((r) => setTimeout(r, 50));
  });
  const edA = await p.evaluate(() => window.__jogo.mundo.listarEdicoes().length);
  ok(edA > 0, `Ana quebrou um bloco no app (${edA} mudança(s) no mundo)`);
  ok(await pb.waitForFunction((n) => window.__jogo.mundo.listarEdicoes().length > n, edAntes, { timeout: 30000 }).then(() => true, () => false), 'o bloco quebrado pela Ana chegou ao Beto');

  // Beto chega perto da Ana e olha para ela, para as fotos
  const pa = await p.evaluate(() => ({ ...window.__jogo.jog.pos }));
  await pb.evaluate((pa) => { const j = window.__jogo.jog; j.pos.x = pa.x + 4; j.pos.z = pa.z; j.pos.y = pa.y + 1; j.yaw = Math.PI / 2; j.pitch = -0.1; }, pa);
  await p.evaluate(() => { const j = window.__jogo.jog; j.yaw = -Math.PI / 2; j.pitch = 0; });
  await espera(3000);
  await foto(p, 'ana-ve-beto');
  await foto(pb, 'beto-ve-ana');
  ok(errosB.length === 0, 'Beto sem erros de JavaScript ' + errosB.join(' | ').slice(0, 300));

  // ---------- 4. quadros por segundo no app ----------
  const fps = await p.evaluate(() => new Promise((res) => { let q = 0; const t0 = performance.now(); const f = () => { q++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else res(q / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
  info(`quadros por segundo no app (5 s, ${gl ? gl.placa : 'sem WebGL'}): ${fps.toFixed(1)}`);
  ok(fps > 0, 'o app desenha quadros');

  // sai do mundo (Ana) para não deixar o app num mundo
  await pb.evaluate(() => document.querySelector('#bt-sair-mundo').click()).catch(() => {});
  await p.evaluate(() => document.querySelector('#bt-sair-mundo').click()).catch(() => {});
  await espera(2000);
  await foto(p, 'saiu');
} catch (e) {
  ok(false, 'erro: ' + (e.stack || e.message));
}
if (local) await local.close().catch(() => {});
// não fecha o app: só desliga o CDP
if (cdp) await cdp.close().catch(() => {});

// apaga as contas de teste
for (const c of contas) {
  try {
    const ent = await (await api('/api/entrar', { nome: c.nome, senha })).json();
    const r = await api('/api/eu', { senha }, ent.token, 'DELETE');
    ok(r.ok, `conta de teste apagada (${c.nome})`);
  } catch (e) { ok(false, `apagar conta ${c.nome}: ${e.message}`); }
}
const errosReais = erros.filter((e) => !/favicon|vibrate|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK|WebSocket|Failed to load resource|pointer ?lock/i.test(e));
console.log(errosReais.join('\n') || 'sem erros no console do app');
ok(errosReais.length === 0, 'sem erros de JavaScript no app');
process.exit(process.exitCode || 0);
