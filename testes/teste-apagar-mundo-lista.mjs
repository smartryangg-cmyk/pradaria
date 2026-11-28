// Apagar mundo direto da lista (lixeira ao lado do lápis), no computador, tablet e celular.
// Precisa de `npm run dev:sala` e `npm run dev` rodando (porta 8788).  SAIDA=pasta para as fotos.
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8788';
const SAIDA = process.env.SAIDA || '/tmp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const erros = [], falhas = [];
const conferir = (ok, msg) => { console.log((ok ? 'OK   ' : 'FALHA ') + msg); if (!ok) falhas.push(msg); };
const ipx = () => '10.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
const sfx = Array.from({ length: 5 }, () => 'abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 23)]).join('');
const APARELHOS = [
  ['pc', { viewport: { width: 1280, height: 760 } }],
  ['tablet', devices['Galaxy Tab S4']],
  ['celular', devices['Pixel 5']],
];
for (const [nome, disp] of APARELHOS) {
  const ctx = await b.newContext({ ...disp, ...(BASE.includes('localhost') ? { extraHTTPHeaders: { 'cf-connecting-ip': ipx() } } : {}) });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(nome + ' PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|favicon|Failed to load resource/.test(m.text())) erros.push(nome + ' ' + m.text()); });
  const aperta = (sel) => disp.hasTouch ? p.tap(sel) : p.click(sel);
  await p.goto(BASE + '/#teste');
  // conta nova
  await aperta('#bt-criar-conta');
  await p.fill('#c-nome', 'Apaga' + nome.slice(0, 3) + sfx); await p.fill('#c-senha', 'senha123');
  if (await p.isVisible('#c-nasc .d-ano')) { await p.selectOption('#c-nasc .d-dia', '1'); await p.selectOption('#c-nasc .d-mes', '1'); await p.selectOption('#c-nasc .d-ano', '1990'); }
  await aperta('#c-ok');
  await p.waitForSelector('#m-mundos:not([hidden]), #m-jogos:not([hidden])');
  if (await p.isVisible('#m-jogos')) { await aperta('.jogo[data-jogo=pradaria]'); await p.waitForSelector('#m-mundos:not([hidden])'); }
  // dois mundos, criados pela API da conta (mais rápido que entrar e sair de cada um)
  for (const n of ['Casa Azul', 'Fazenda Grande']) await p.evaluate(async (n) => {
    const tok = localStorage.getItem('pradaria.token');
    const r = await fetch('/api/mundos', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ nome: n }) });
    if (!r.ok) throw new Error(await r.text());
  }, n);
  await aperta('#bt-voltar-jogos'); await aperta('.jogo[data-jogo=pradaria]');
  await p.waitForSelector('#m-mundos:not([hidden]) .bt-apagar-mundo');
  conferir(await p.locator('.linha-mundo').count() === 2, nome + ': dois mundos na lista');
  // lixeira fica logo ao lado do lápis, mesma altura, dentro da tela
  const [lapis, lixo, cartao] = await Promise.all([p.locator('.linha-mundo').first().locator('.bt-editar:not(.bt-apagar-mundo)').boundingBox(), p.locator('.linha-mundo').first().locator('.bt-apagar-mundo').boundingBox(), p.locator('.linha-mundo').first().locator('.mundo').boundingBox()]);
  const vw = p.viewportSize().width;
  conferir(lixo.x > lapis.x && lixo.x - (lapis.x + lapis.width) < 12 && Math.abs(lixo.y - lapis.y) < 2, nome + ': lixeira logo à direita do lápis');
  conferir(lixo.x + lixo.width <= vw && cartao.width > 140, nome + ': cabe na tela e o nome do mundo continua com espaço (' + Math.round(cartao.width) + 'px)');
  await p.screenshot({ path: `${SAIDA}/${nome}-1-lista.png` });
  // cancelar: nada some
  p.once('dialog', (d) => { conferir(/Apagar "Fazenda Grande"|Apagar "Casa Azul"/.test(d.message()), nome + ': pergunta antes de apagar'); d.dismiss(); });
  const alvo = await p.locator('.linha-mundo').first().locator('.mundo b').textContent();
  await aperta('.linha-mundo .bt-apagar-mundo');
  await p.waitForTimeout(800);
  conferir(await p.locator('.linha-mundo').count() === 2, nome + ': cancelou e o mundo ficou');
  // confirmar: some da lista e do servidor
  p.once('dialog', (d) => d.accept());
  await aperta('.linha-mundo .bt-apagar-mundo');
  await p.waitForFunction(() => document.querySelectorAll('.linha-mundo').length === 1 && !document.querySelector('#m-mundos').hidden, null, { timeout: 15000 });
  const restam = await p.locator('.linha-mundo .mundo b').allTextContents();
  conferir(restam.length === 1 && !restam.includes(alvo), nome + `: "${alvo}" sumiu, ficou ${JSON.stringify(restam)}`);
  await p.screenshot({ path: `${SAIDA}/${nome}-2-apagado.png` });
  // recarregar a página: continua apagado
  await p.reload(); await p.waitForSelector('#m-mundos:not([hidden]), #m-jogos:not([hidden])');
  if (await p.isVisible('#m-jogos')) { await aperta('.jogo[data-jogo=pradaria]'); await p.waitForSelector('#m-mundos:not([hidden])'); }
  await p.waitForTimeout(500);
  conferir((await p.locator('.linha-mundo .mundo b').allTextContents()).join() === restam.join(), nome + ': depois de recarregar continua apagado');
  // o mundo que ficou ainda abre
  await aperta('.linha-mundo .mundo');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog && !document.querySelector('#hud').hidden, null, { timeout: 60000 });
  conferir(true, nome + ': o outro mundo abre normal');
  await ctx.close();
}
conferir(erros.length === 0, 'sem erros no console ' + JSON.stringify(erros.slice(0, 5)));
await b.close();
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : '\nTUDO OK');
process.exit(falhas.length ? 1 : 0);
