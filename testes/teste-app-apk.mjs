// Teste real do app do tablet (pradaria.apk) num emulador de tablet Android. O app já está instalado (teste-app-apk.sh).
//  - abre pelo ícone: o jogo vem de dentro do app (endereço do site, user agent PradariaApp), tela cheia e deitada;
//  - com internet: entra numa conta de teste (as contas e o online continuam pela internet) e o app confere se o jogo no ar é mais novo;
//  - modo avião: fecha e abre o app de novo e o jogo abre igual, avisa que está sem internet, cria um mundo sem conta e joga;
//  - segurar o dedo não abre menu de copiar; Voltar pausa e despausa; o mundo continua depois de fechar o app;
//  - na tela inicial, Voltar pergunta "Sair do Pradaria?".
//   SAIDA=/tmp node testes/teste-app-apk.mjs   (precisa do adb e do APK com DEPURAR_WEB=1)
import { createRequire } from 'module'; const req = createRequire(import.meta.url);
const { _android } = req('playwright');
import { execFileSync } from 'child_process';
const URL = process.env.URL || 'https://pradaria.pages.dev', SAIDA = process.env.SAIDA || '/tmp';
const PKG = 'dev.pradaria.jogo';
const ok = (cond, txt) => { console.log((cond ? 'OK   ' : 'FALHOU ') + txt); if (!cond) process.exitCode = 1; };
const info = (txt) => console.log('INFO ' + txt);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => { try { return execFileSync('adb', a, { encoding: 'utf8' }); } catch (e) { return String(e.stdout || '') + String(e.stderr || ''); } };
let foto = 0;
const fotoApp = (nome) => { const f = `${SAIDA}/app-${String(++foto).padStart(2, '0')}-${nome}.png`; execFileSync('sh', ['-c', `adb exec-out screencap -p > "${f}"`]); };
const telaTexto = () => { adb('shell', 'uiautomator', 'dump', '/sdcard/t.xml'); return adb('shell', 'cat', '/sdcard/t.xml'); };
const aberto = () => adb('shell', 'dumpsys', 'activity', 'activities').includes(PKG + '/.Principal');
const fs = req('fs');
const registrar = (arq, txt) => { try { fs.appendFileSync(`${SAIDA}/${arq}`, txt + '\n'); } catch {} };
// tempo de abertura: am start -W espera a primeira tela desenhada e diz TotalTime (ms, abertura a frio: o app foi fechado antes)
const tempos = [];
function abrirMedindo(quando) {
  let s = '';
  try { s = execFileSync('adb', ['shell', 'am', 'start', '-W', '-n', PKG + '/.Principal'], { encoding: 'utf8', timeout: 90000 }); } catch (e) { s = String(e.stdout || '') + String(e.stderr || ''); }
  const tot = (s.match(/TotalTime:\s*(\d+)/) || [])[1], wt = (s.match(/WaitTime:\s*(\d+)/) || [])[1], st = (s.match(/Status:\s*(\S+)/) || [])[1];
  const txt = `abertura (${quando}): TotalTime ${tot || '?'} ms, WaitTime ${wt || '?'} ms, Status ${st || '?'}`;
  info(txt); registrar('abertura.txt', txt);
  if (tot) tempos.push(Number(tot));
}
// barras do sistema escondidas? O pedido da janela do app (o que o WindowInsetsController.hide pediu) no dumpsys window.
// API 31-33: "mRequestedVisibilities=InsetsVisibilities{ITYPE_STATUS_BAR=false, ITYPE_NAVIGATION_BAR=false}";
// API 34+: "mRequestedVisibleTypes=ime" (só lista os tipos visíveis). Formato desconhecido: só registra, não falha.
function barrasEscondidas() {
  const tudo = adb('shell', 'dumpsys', 'window', 'windows');
  registrar('dumpsys-window.txt', tudo);
  const blocos = tudo.split(/\n(?=\s*Window #\d+)/).filter((b) => /^\s*Window #\d+/.test(b) && b.includes(PKG + '/'));
  const bloco = blocos.find((b) => /Principal/.test(b.split('\n')[0])) || blocos[0] || '';
  const linhas = bloco.split('\n').map((l) => l.trim()).filter((l) => /requestedVisib|RequestedVisibleTypes/i.test(l));
  info('barras do sistema (dumpsys window, janela do app): ' + (linhas.join(' | ') || 'nenhuma linha reconhecida'));
  const fontes = tudo.split('\n').map((l) => l.trim()).filter((l) => /InsetsSource type=(ITYPE_STATUS_BAR|ITYPE_NAVIGATION_BAR|statusBars|navigationBars)/.test(l));
  if (fontes.length) info('  fontes de insets: ' + [...new Set(fontes)].slice(0, 4).join(' | '));
  for (const l of linhas) {
    const st = l.match(/STATUS_BAR=(true|false)/), nav = l.match(/NAVIGATION_BAR=(true|false)/);
    if (st || nav) return !(st && st[1] === 'true') && !(nav && nav[1] === 'true') ? true : false;
    const m = l.match(/RequestedVisibleTypes=(.*)$/i);
    if (m) return !/statusBars|navigationBars/.test(m[1]);
  }
  return null; // sem sinal confiável
}

const nome = 'apk' + Math.random().toString(36).slice(2, 7), senha = 'senha123';
const r = await fetch(URL + '/api/cadastrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome, senha, cor: 0, nascimento: '2000-01-01' }) });
ok(r.ok, 'conta de teste criada (' + nome + ')');

const erros = [];
let dev;
const pidApp = () => adb('shell', 'pidof', PKG).trim();
// O Playwright confere a cada 0,5 s (adb shell cat /proc/net/unix) se o WebView ainda está lá. No emulador do CI,
// carregado, essa leitura às vezes volta vazia e ele dá a página por fechada ("Target page... closed") com o app
// funcionando. Então a página do teste é um "embrulho": se a conexão cai e o app continua o mesmo processo (mesmo pid),
// pega a página de novo e repete o passo; se o processo mudou, o app reiniciou de verdade e o teste falha dizendo isso.
const ASSINC = new Set(['evaluate', 'waitForSelector', 'waitForFunction', 'textContent', 'isVisible', 'fill']);
async function conectar(estado) {
  const wv = await dev.webView({ pkg: PKG }, { timeout: 60000 });
  estado.pg = await wv.page();
  estado.pg.on('pageerror', (e) => erros.push(e.message));
  estado.pg.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
}
function embrulhar(estado) {
  return new Proxy({}, {
    get(_, nome) {
      if (!ASSINC.has(nome)) { const v = estado.pg[nome]; return typeof v === 'function' ? v.bind(estado.pg) : v; }
      return async (...args) => {
        for (let vez = 1; ; vez++) {
          try { return await estado.pg[nome](...args); } catch (e) {
            if (vez >= 3 || !/closed/i.test(String(e && e.message))) throw e;
            const pid = pidApp();
            if (pid !== estado.pid) throw new Error(`o app reiniciou de verdade (processo ${estado.pid} -> ${pid || 'nenhum'}) durante ${nome}`);
            info(`o Playwright perdeu a página em ${nome} com o app vivo (mesmo processo ${pid}); pegando de novo (${vez}ª vez)`);
            await espera(1000);
            await conectar(estado);
          }
        }
      };
    },
  });
}
async function abrirApp(como) {
  adb('shell', 'am', 'force-stop', PKG);
  await espera(800);
  if (como === 'icone') adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  else abrirMedindo(como || 'am start');
  const t0 = Date.now();
  const estado = {};
  await conectar(estado);
  estado.pid = pidApp();
  const p = embrulhar(estado);
  await p.waitForSelector('#m-inicio:not([hidden]), #m-jogos:not([hidden])', { timeout: 60000 });
  info(`tela inicial em ${((Date.now() - t0) / 1000).toFixed(1)} s (processo ${estado.pid})`);
  return p;
}
// toque de verdade no tablet (adb input tap) no meio do botão
async function toque(p, sel) {
  await p.waitForSelector(sel, { state: 'visible', timeout: 30000 });
  const c = await p.evaluate((s) => { const e = document.querySelector(s); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [(r.left + r.width / 2) * devicePixelRatio, (r.top + r.height / 2) * devicePixelRatio]; }, sel);
  adb('shell', 'input', 'tap', String(Math.round(c[0])), String(Math.round(c[1])));
  await espera(600);
}
const internet = () => /bytes from/.test(adb('shell', 'ping', '-c', '1', '-W', '3', '8.8.8.8'));

try {
  [dev] = await _android.devices();
  ok(!!dev, 'emulador: ' + (dev && dev.model()));
  ok(adb('shell', 'cmd', 'package', 'query-activities', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER').includes(PKG), 'o app aparece na tela de apps');

  // ---------- 1. com internet, pelo ícone ----------
  let p = await abrirApp('icone');
  await espera(2500);
  fotoApp('abriu');
  ok(p.url().startsWith('https://pradaria.pages.dev/?appv='), 'abre o jogo no endereço do site (' + p.url() + ')');
  ok(await p.evaluate(() => /PradariaApp\//.test(navigator.userAgent)), 'o jogo sabe que está no app');
  ok(await p.evaluate(() => innerWidth > innerHeight), 'tela deitada (' + await p.evaluate(() => innerWidth + 'x' + innerHeight) + ')');
  ok(await p.evaluate(() => Math.abs(innerHeight * devicePixelRatio - screen.height * devicePixelRatio) < 2 || innerHeight >= screen.height - 1 || innerHeight >= screen.width - 1), 'tela cheia, sem barra (' + await p.evaluate(() => `${innerWidth}x${innerHeight} de ${screen.width}x${screen.height}`) + ')');
  // <html class="app"> (js/app.js): sem seleção de texto nem menu de toque longo fora dos campos
  ok(await p.evaluate(() => document.documentElement.classList.contains('app')), 'o jogo se marca como app (<html class="app">)');
  ok(await p.evaluate(() => { const c = getComputedStyle(document.body); return (c.userSelect || c.webkitUserSelect) === 'none'; }), 'texto da página não se seleciona (user-select: ' + await p.evaluate(() => { const c = getComputedStyle(document.body); return c.userSelect || c.webkitUserSelect; }) + ')');
  info('window.pradariaPoucaMemoria: ' + await p.evaluate(() => typeof window.pradariaPoucaMemoria));
  {
    let b = null;
    for (let i = 0; i < 3 && b !== true; i++) { b = barrasEscondidas(); if (b !== true) await espera(1000); }
    if (b === true) ok(true, 'barras do sistema escondidas (pedido da janela do app no dumpsys window)');
    else if (b === false) info('ATENÇÃO: o dumpsys window diz que a janela do app pede as barras do sistema visíveis (veja dumpsys-window.txt); não falha porque o formato varia');
    else info('barras do sistema: sem sinal confiável no dumpsys window (só registrado em dumpsys-window.txt)');
  }
  ok(await p.evaluate(() => document.querySelector('#bt-tela').hidden), 'sem botão de tela cheia (o app já é tela cheia)');
  ok(await p.evaluate(() => !navigator.serviceWorker || navigator.serviceWorker.getRegistrations().then((l) => l.length === 0)), 'sem service worker (o jogo já está no app)');
  ok(await p.evaluate(() => document.querySelector('#versao-inicio').textContent.includes('App Android')), 'versão: ' + await p.textContent('#versao-inicio'));
  // os arquivos saem do aparelho, não do Cloudflare: o app tem de pôr a mesma Content-Security-Policy do site (public/_headers)
  // (o eval do DevTools passa por cima da CSP; um <script> posto na página não)
  const errosAntes = erros.length;
  ok(await p.evaluate(() => new Promise((res) => { window.__cspX = 0; const s = document.createElement('script'); s.textContent = 'window.__cspX = 1'; document.head.appendChild(s); setTimeout(() => { s.remove(); res(window.__cspX === 0); }, 300); })), 'proteção do site também no app (Content-Security-Policy barra script posto na página)');
  await espera(500); erros.push(...erros.splice(errosAntes).filter((e) => !/Content Security Policy/.test(e))); // o aviso da CSP que o próprio teste provocou

  // entra na conta (o online usa a internet)
  await toque(p, '#bt-entrar');
  await p.waitForSelector('#m-conta:not([hidden])');
  await p.fill('#c-nome', nome);
  await p.fill('#c-senha', senha);
  await espera(1500);
  fotoApp('teclado');
  ok(await p.evaluate(() => { const r = document.querySelector('#c-senha').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), 'com o teclado aberto o campo de senha continua à vista (' + await p.evaluate(() => innerHeight) + ' de altura)');
  adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER'); // a tecla de enviar do teclado do Android
  await p.waitForSelector('#m-jogos:not([hidden])', { timeout: 30000 });
  ok(true, 'entrou na conta pelo app (internet)');
  fotoApp('conta');
  await toque(p, '#lista-jogos .jogo[data-jogo=pradaria]');
  await p.waitForSelector('#m-mundos:not([hidden])', { timeout: 30000 });
  ok(true, 'lista de mundos online abriu');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await espera(1500);
  ok(await p.evaluate(() => !document.querySelector('#m-jogos').hidden), 'Voltar do Android volta uma tela (mundos -> jogos)');
  ok(aberto(), 'o app continua aberto');

  // o app confere se o jogo no ar é mais novo (o APK de teste tem o jogo "teste": baixa o do site).
  // Pacote.java só começa 8 s depois de abrir (e no máximo a cada 10 min por processo; o force-stop zera): espera em laço
  // até 150 s (8 s + baixar o jogo todo no emulador), olhando o logcat.
  let log = '';
  const tAtual = Date.now();
  while (Date.now() - tAtual < 150000) {
    log = adb('logcat', '-d', '-s', 'PradariaPacote');
    if (/pronto|em dia|não atualizou/.test(log)) break;
    await espera(1500);
  }
  info(`atualização: resposta do app ${((Date.now() - tAtual) / 1000).toFixed(1)} s depois de começar a olhar`);
  console.log(log.split('\n').filter((l) => /PradariaPacote/.test(l)).map((l) => '     ' + l.replace(/^.*PradariaPacote\s*:?\s*/, '')).join('\n'));
  const baixou = /pronto/.test(log);
  if (baixou) ok(true, 'atualização: baixou o jogo do site e conferiu cada arquivo');
  else if (/HTTP 404|ainda não tem a lista/.test(log)) info('o site ainda não tem app-pacote.json (só depois de publicar): sem atualização agora');
  else ok(false, 'atualização: o app não terminou de conferir o site');

  // ---------- 2. modo avião ----------
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
  adb('shell', 'svc', 'wifi', 'disable');
  adb('shell', 'svc', 'data', 'disable');
  await espera(4000);
  ok(!internet(), 'modo avião ligado: sem internet no tablet');

  p = await abrirApp();
  await espera(3000);
  fotoApp('sem-internet');
  ok(true, 'sem internet o app abre o jogo do mesmo jeito');
  if (baixou) ok(/Versão \d+/.test(await p.textContent('#versao-inicio')), 'abriu o jogo baixado: ' + await p.textContent('#versao-inicio'));
  ok(await p.isVisible('#inicio-sem-rede'), 'avisa na tela que está sem internet (sem janela de erro)');
  ok(await p.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)), 'imagens do jogo carregadas sem internet');

  // novo mundo sem conta
  await toque(p, '#bt-sozinho');
  await p.waitForSelector('#m-novo:not([hidden])', { timeout: 15000 });
  fotoApp('novo-mundo');
  await toque(p, '#m-novo button[type=submit]');
  await p.waitForFunction(() => document.querySelector('#menu').hidden && !document.querySelector('#hud').hidden, null, { timeout: 120000 });
  await espera(8000);
  ok(await p.evaluate(() => { const c = document.querySelector('canvas'); return !!c && c.width > 300; }), 'o mundo 3D aparece sem internet');
  const fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
  info(`quadros por segundo no emulador (sem placa de vídeo): ${fps.toFixed(1)}`);
  fotoApp('jogando-sem-internet');

  // segurar o dedo no mundo: quebra, sem menu de copiar
  const [w, h] = (adb('shell', 'wm', 'size').match(/(\d+)x(\d+)/) || [0, 1920, 1200]).slice(1).map(Number);
  const W = Math.max(w, h), H = Math.min(w, h);
  adb('shell', 'input', 'swipe', String(Math.round(W * 0.6)), String(Math.round(H * 0.45)), String(Math.round(W * 0.6)), String(Math.round(H * 0.45)), '1800');
  await espera(800);
  ok(await p.evaluate(() => (getSelection() + '') === ''), 'segurar o dedo não seleciona texto');
  ok(!/Copiar|Copy|Selecionar|Select all/.test(telaTexto()), 'segurar o dedo não abre menu de copiar');
  fotoApp('segurou');

  // Voltar pausa e despausa
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await espera(1200);
  ok(await p.evaluate(() => !document.querySelector('#pausa').hidden), 'Voltar do Android pausa o jogo');
  fotoApp('pausa');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await espera(1200);
  ok(await p.evaluate(() => document.querySelector('#pausa').hidden), 'Voltar de novo volta para o jogo');
  ok(aberto(), 'o app continua aberto');

  // sai do app (botão de início) e fecha: o mundo fica salvo no aparelho
  const antes = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('pradaria.local')).semente; } catch { return null; } });
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await espera(2500);
  p = await abrirApp();
  await espera(1500);
  const depois = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('pradaria.local')).semente; } catch { return null; } });
  ok(antes != null && antes === depois, `mundo salvo no aparelho depois de fechar o app (semente ${antes})`);
  ok(await p.evaluate(() => !!localStorage.getItem('pradaria.token')), 'continua com a conta guardada (abre sozinha quando a internet voltar)');
  await toque(p, '#bt-sozinho');
  await p.waitForFunction(() => document.querySelector('#menu').hidden && !document.querySelector('#hud').hidden, null, { timeout: 120000 });
  ok(true, '"Jogar sem conta" continua o mesmo mundo');
  await espera(5000);
  fotoApp('continuou');
  // volta para a tela inicial pela pausa
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await espera(1000);
  await toque(p, '#bt-sair-mundo');
  await espera(2500);
  ok(await p.evaluate(() => !document.querySelector('#m-inicio').hidden), 'saiu do mundo para a tela inicial');

  // ---------- 3. internet volta: a conta abre sozinha ----------
  adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable');
  adb('shell', 'svc', 'wifi', 'enable');
  adb('shell', 'svc', 'data', 'enable');
  let voltou = false;
  for (let i = 0; i < 30 && !voltou; i++) { await espera(1500); voltou = await p.evaluate(() => !document.querySelector('#m-jogos').hidden); }
  ok(voltou, 'a internet voltou e a conta abriu sozinha');
  fotoApp('internet-voltou');

  // Voltar na primeira tela pergunta se quer sair
  if (voltou) { await p.evaluate(() => { document.querySelector('#bt-sair-conta2').click(); }); await espera(1000); }
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await espera(1500);
  fotoApp('sair');
  ok(/Sair do Pradaria/.test(telaTexto()), 'na tela inicial, Voltar pergunta "Sair do Pradaria?"');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await espera(800);
  ok(aberto(), 'fechar a pergunta continua no app');
  if (tempos.length) info(`tempo de abertura a frio (am start -W, TotalTime): ${tempos.join(', ')} ms`);
} catch (e) {
  ok(false, 'erro: ' + (e.stack || e.message));
  try { fotoApp('erro'); } catch {}
}
adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'disable');
adb('shell', 'svc', 'wifi', 'enable');
adb('shell', 'svc', 'data', 'enable');

// apaga a conta de teste
try {
  const ent = await (await fetch(URL + '/api/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome, senha }) })).json();
  const apagou = await fetch(URL + '/api/eu', { method: 'DELETE', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + ent.token }, body: JSON.stringify({ senha }) });
  ok(apagou.ok, 'conta de teste apagada');
} catch (e) { ok(false, 'apagar conta: ' + e.message); }
const errosReais = erros.filter((e) => !/vibrate|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK|WebSocket|Failed to load resource/.test(e));
console.log(errosReais.join('\n') || 'sem erros no console');
ok(errosReais.length === 0, 'sem erros de JavaScript');
process.exit(process.exitCode || 0);
