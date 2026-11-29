// Janelas do clássico (bancada, mochila, fornalha, baú, mesa de encantar) em tablet e celular deitados:
// todos os espaços e o X de fechar aparecem inteiros na tela, sem precisar rolar (os robôs jogadores acharam a
// grade da bancada cortada no tablet deitado; no celular deitado a mochila ficava escondida embaixo).
// Uso: (cd public && python3 -m http.server 8765) e node testes/teste-janela-deitada.mjs
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:8765', SAIDA = process.env.SAIDA || '/tmp';
let falhas = 0; const erros = [];
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) falhas++; };
const NOMES_T = { 34: 'bancada', 0: 'mochila', 188: 'fornalha', 223: 'baú', 194: 'mesa de encantar' };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const casos = [
  ['tab-s4-deitado', { ...devices['Galaxy Tab S4 landscape'] }],
  ['ipad-deitado', { ...devices['iPad (gen 7) landscape'] }],
  ['tablet-fraco-deitado', { viewport: { width: 1024, height: 600 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
  ['celular-deitado', { ...devices['Pixel 5 landscape'] }],
  ['celular-pequeno-deitado', { viewport: { width: 640, height: 300 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ['tablet-1280x800', { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
];
const TIPOS = (process.env.TIPOS || '34,0,188,223,194').split(',').map(Number);
// um mundo por aparelho (criar mundo é o que mais demora): abre as 5 janelas uma depois da outra, fechando pelo botão Fechar
for (const [nome, d] of casos.filter(([n]) => !process.env.NOMES || process.env.NOMES.split(',').includes(n))) {
  const ctx = await b.newContext(d); const p = await ctx.newPage();
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(URL + '/#teste'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  await p.tap('#bt-sozinho'); await p.waitForSelector('#m-novo:not([hidden])'); await p.tap('#m-novo button[type=submit]');
  await p.waitForFunction(() => window.__jogo && window.__jogo.jog, null, { timeout: 30000 }); await p.waitForTimeout(2500);
  for (const T of TIPOS) {
  await p.evaluate((T) => {
    const J = window.__jogo, m = J.mundo, j = J.jog, X = Math.floor(j.pos.x), Z = Math.floor(j.pos.z), Y = 60;
    J.vida.protegido = 999;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -4; dz <= 3; dz++) { m.definir(X + dx, Y, Z + dz, 3); for (let dy = 1; dy < 5; dy++) m.definir(X + dx, Y + dy, Z + dz, 0); }
    if (T) m.definir(X, Y + 1, Z - 2, T);
    j.voando = false; j.vel.x = j.vel.y = j.vel.z = 0; j.pos.x = X + 0.5; j.pos.z = Z + 0.5; j.pos.y = Y + 1; j.yaw = 0; j.pitch = -0.35;
    J.mercado.mexer({ t: 'pegar', id: 8, n: 3 }); J.mercado.mexer({ t: 'pegar', id: 1000, n: 2 });
  }, T);
  await p.waitForTimeout(800);
  if (T) await p.evaluate(() => window.__jogo.usar(null)); else await p.evaluate(() => window.__jogo.abrirInventario('mochila')); await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const vis = (el) => { const a = el.getBoundingClientRect(); let ok = a.top >= 0 && a.bottom <= innerHeight + 0.5 && a.left >= 0 && a.right <= innerWidth + 0.5; for (let q = el.parentElement; q; q = q.parentElement) { const s = getComputedStyle(q); if (/auto|scroll|hidden/.test(s.overflowY)) { const c = q.getBoundingClientRect(); if (a.top < c.top - 0.5 || a.bottom > c.bottom + 0.5) ok = false; }
      if (/auto|scroll|hidden/.test(s.overflowX)) { const c = q.getBoundingClientRect(); if (a.left < c.left - 0.5 || a.right > c.right + 0.5) ok = false; } } return ok; };
    const sl = [...document.querySelectorAll('#grade .slot-inv, #grade button, #inventario [data-fechar]')];
    const g = document.querySelector('#grade'), cx = document.querySelector('#inventario .caixa');
    return { aberta: !document.querySelector('#inventario').hidden, classico: document.querySelector('#inventario').classList.contains('classico'), escondidos: sl.filter((e) => !vis(e)).map((e) => e.className + ':' + (e.dataset.i ?? '')).slice(0, 12), n: sl.length, gradeRola: g.scrollHeight - g.clientHeight, caixaRola: cx.scrollHeight - cx.clientHeight, tela: [innerWidth, innerHeight] };
  });
  ok(r.aberta && r.classico && r.n > 40 && !r.escondidos.length, `${nome} ${r.tela.join('x')}: ${NOMES_T[T]} com os ${r.n} espaços e botões inteiros na tela` + (r.escondidos.length ? ' (fora: ' + r.escondidos.join(' ') + ')' : ''));
  await p.screenshot({ path: `${SAIDA}/janela-${nome}-${T}.png` });
  await p.tap('#inventario [data-fechar]');
  ok(await p.waitForFunction(() => document.querySelector('#inventario').hidden, null, { timeout: 5000 }).then(() => true, () => false), `${nome}: o botão Fechar fecha a ${NOMES_T[T]}`);
  }
  await ctx.close();
}
await b.close();
ok(!erros.length, 'sem erros na página' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
process.exit(falhas ? 1 : 0);
