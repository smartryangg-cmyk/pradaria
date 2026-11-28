// Teste real do "Chamar amigos para cá" por QR code, com 3 aparelhos.
// Ana (PC) entra no mundo dela, abre a pausa, "Chamar amigos para cá" e "Chamar por QR code".
// O QR da tela é LIDO de verdade (jsQR, como a câmera do celular) e o link é aberto:
//  - Beto (celular, sem conta): vê o aviso do convite, cria a conta e cai direto no mundo da Ana; os dois se veem.
//  - Caio (tablet, já com conta): abre o link e entra direto.
//  - Duda (celular, 12 anos): o QR de um mundo com armas (16+) não deixa entrar.
// SAIDA=pasta das fotos, URL=site
import { createRequire } from 'module'; import { readFileSync } from 'fs';
const req = createRequire('/opt/'); let pw; try { pw = req('playwright'); } catch { pw = createRequire(import.meta.url)('playwright'); }
const { chromium, devices } = pw;
const jsqr = readFileSync(createRequire(import.meta.url).resolve('jsqr'), 'utf8');
const SAIDA = process.env.SAIDA || '/tmp/qr-convite';
const URL = process.env.URL || 'http://localhost:8788';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALHA ') + msg); if (!c) falhas++; };
const letras = () => Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 6);
const CELULAR = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const TABLET = { ...devices['Galaxy Tab S4 landscape'] };
const noJogo = (p) => p.waitForFunction(() => window.__jogo && window.__jogo.jog && window.__jogo.sala && !document.querySelector('#hud').hidden, null, { timeout: 60000 });

async function aparelho(nome, opc) {
  const ctx = await b.newContext(opc);
  const p = await ctx.newPage(); const erros = [];
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|403/.test(m.text())) erros.push('console: ' + m.text()); });
  const toque = !!opc.hasTouch;
  return { p, erros, nome, clica: (sel) => (toque ? p.tap(sel) : p.click(sel)), foto: async (n) => { await p.waitForTimeout(300); await p.screenshot({ path: `${SAIDA}/${n}.png` }); } };
}
async function criarConta(j, ano = '1990') {
  await j.clica('#bt-criar-conta');
  await j.p.fill('#c-nome', j.nome); await j.p.fill('#c-senha', 'senha123');
  if (await j.p.isVisible('#c-adulto-ok')) await j.p.check('#c-adulto-ok');
  if (await j.p.isVisible('#c-nasc .d-ano')) { await j.p.selectOption('#c-nasc .d-dia', '1'); await j.p.selectOption('#c-nasc .d-mes', '1'); await j.p.selectOption('#c-nasc .d-ano', ano); }
  await j.clica('#c-ok');
}
// lê o QR da tela como uma câmera: desenha o SVG num canvas e decodifica os pixels
let camera = null; // página em branco (sem a CSP do jogo) que faz o papel da câmera
async function lerQR(p) {
  const svg = await p.evaluate(() => new XMLSerializer().serializeToString(document.querySelector('#amigos-qr-img svg')));
  if (!camera) { camera = await (await b.newContext()).newPage(); await camera.setContent('<html><body></body></html>'); await camera.addScriptTag({ content: jsqr }); }
  return camera.evaluate(async (svg) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="400" height="400" '));
    await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 400;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 400, 400);
    const r = window.jsQR(g.getImageData(0, 0, 400, 400).data, 400, 400);
    return r ? r.data : null;
  }, svg);
}
async function abrirQRnaPausa(ana) {
  await ana.p.keyboard.press('Escape'); await ana.p.waitForTimeout(400);
  if (!(await ana.p.isVisible('#pausa'))) await ana.clica('#bt-menu');
  await ana.p.waitForSelector('#bt-chamar-amigos:not([hidden])');
  await ana.clica('#bt-chamar-amigos');
  await ana.p.waitForSelector('#amigos:not([hidden]) #amigos-qr-bt');
  await ana.clica('#amigos-qr-bt');
  await ana.p.waitForSelector('#amigos-qr-img svg');
}

// Ana no PC, no mundo dela
const ana = await aparelho('ana' + letras(), { viewport: { width: 1280, height: 800 } });
await ana.p.goto(URL + '/#teste'); await ana.p.evaluate(() => localStorage.clear()); await ana.p.reload(); await ana.p.waitForTimeout(800);
await criarConta(ana);
await ana.p.waitForSelector('#m-jogos:not([hidden])', { timeout: 15000 });
await ana.clica('.jogo[data-jogo=pradaria]'); await ana.p.waitForSelector('#m-mundos:not([hidden])');
await ana.clica('#bt-novo-mundo'); await ana.p.fill('#n-nome', 'Casa da Ana'); await ana.clica('#m-novo button[type=submit]');
await noJogo(ana.p);
const codigo = await ana.p.evaluate(() => window.__jogo.mundoAtual.codigo);
ok(!!codigo, `Ana entrou no mundo "Casa da Ana" (código ${codigo})`);

await abrirQRnaPausa(ana);
ok(await ana.p.isVisible('#amigos-qr-bt') && !(await ana.p.isHidden('#amigos-qr')), 'pausa > Chamar amigos para cá > Chamar por QR code mostra o QR');
ok((await ana.p.textContent('#amigos-qr-codigo')) === codigo, 'o código do mundo aparece embaixo do QR');
ok(await ana.p.locator('#amigos-lista').isVisible(), 'a lista de amigos (convite pelo nome) continua lá');
await ana.foto('1-pc-qr');
const link = await lerQR(ana.p);
ok(link === `${URL}/?mundo=${codigo}`, `o QR lido pela "câmera" é o link do mundo: ${link}`);

// Beto: celular sem conta abre o link do QR
const beto = await aparelho('beto' + letras(), CELULAR);
await beto.p.goto(URL + '/#teste'); await beto.p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await beto.p.goto(link.replace('/?', '/?') + '#teste'); await beto.p.waitForTimeout(900);
ok(await beto.p.isVisible('#inicio-convite'), 'Beto (sem conta) vê "Seu amigo chamou você para o mundo dele"');
ok(!/mundo=/.test(beto.p.url()), 'o código sai da barra de endereço');
await beto.foto('2-celular-convite-sem-conta');
await criarConta(beto);
await noJogo(beto.p);
ok((await beto.p.evaluate(() => window.__jogo.mundoAtual.codigo)) === codigo, 'Beto criou a conta e caiu direto no mundo da Ana');
await ana.clica('#amigos-fechar').catch(() => {});
await ana.p.waitForFunction(() => window.__jogo.outros >= 1, null, { timeout: 20000 });
await beto.p.waitForFunction(() => window.__jogo.outros >= 1, null, { timeout: 20000 });
ok(true, 'Ana e Beto se veem no mesmo mundo');
await beto.p.waitForTimeout(1500); await beto.foto('3-celular-no-mundo-da-ana'); await ana.foto('3-pc-ve-beto');

// Caio: tablet que já tem conta (entrou antes) abre o link e entra direto
const caio = await aparelho('caio' + letras(), TABLET);
await caio.p.goto(URL + '/#teste'); await caio.p.evaluate(() => localStorage.clear()); await caio.p.reload(); await caio.p.waitForTimeout(800);
await criarConta(caio);
await caio.p.waitForSelector('#m-jogos:not([hidden])', { timeout: 15000 });
await caio.p.goto(link + '#teste');
await noJogo(caio.p);
ok((await caio.p.evaluate(() => window.__jogo.mundoAtual.codigo)) === codigo, 'Caio (tablet, com conta) entrou direto no mundo pelo link');
await caio.p.waitForFunction(() => window.__jogo.outros >= 2, null, { timeout: 20000 });
ok(true, 'Caio vê os outros dois');
await caio.p.waitForTimeout(1500); await caio.foto('4-tablet-no-mundo-da-ana');
// QR no tablet e no celular (tamanho da tela): só o dono vê "Chamar amigos para cá"
await caio.p.keyboard.press('Escape'); await caio.p.waitForTimeout(400);
if (!(await caio.p.isVisible('#pausa'))) await caio.clica('#bt-menu');
await caio.p.waitForSelector('#pausa:not([hidden])');
ok(await caio.p.isHidden('#bt-chamar-amigos'), 'quem não é dono não vê "Chamar amigos para cá" (nem o QR)');

// Duda, 12 anos: QR de um mundo com armas não deixa entrar
const armas = await ana.p.evaluate(async () => { const { api } = await import('/js/rede.js'); return (await api('mundos', { nome: 'Guerra da Ana', opcoes: { armas: true } })).mundo; });
ok(!!(armas && armas.codigo), 'Ana tem também um mundo com armas (16+): ' + (armas && armas.codigo));
const duda = await aparelho('duda' + letras(), CELULAR);
await duda.p.goto(URL + '/#teste'); await duda.p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await duda.p.goto(`${URL}/?mundo=${armas.codigo}#teste`); await duda.p.waitForTimeout(900);
await criarConta(duda, String(new Date().getFullYear() - 12));
await duda.p.waitForSelector('#idade:not([hidden])', { timeout: 15000 }).catch(() => {});
const txt = await duda.p.textContent('#idade').catch(() => '');
ok(/16 anos/.test(txt || ''), 'Duda (12 anos) vê "Só com 16 anos ou mais"');
await duda.foto('5-celular-menor-bloqueado');
await duda.p.waitForTimeout(1500);
ok(!(await duda.p.evaluate(() => !!(window.__jogo && window.__jogo.sala))), 'Duda não entrou no mundo com armas');

// QR no celular e no tablet: cabe na tela (o dono pode estar no tablet)
await beto.p.evaluate(() => document.querySelector('#bt-sair-mundo').click());
await beto.p.waitForSelector('#m-mundos:not([hidden])');
const meu = await beto.p.evaluate(async () => { const { api } = await import('/js/rede.js'); return (await api('mundos', { nome: 'Casa do Beto' })).mundo; });
await beto.p.reload(); await beto.p.waitForSelector('#m-jogos:not([hidden])', { timeout: 15000 });
await beto.p.goto(`${URL}/?mundo=${meu.codigo}#teste`); await noJogo(beto.p);
await abrirQRnaPausa(beto);
const cabe = await beto.p.evaluate(() => { const r = document.querySelector('#amigos-qr-img svg').getBoundingClientRect(); return r.width >= 150 && r.left >= 0 && r.right <= innerWidth; });
ok(cabe, 'no celular o QR aparece grande e inteiro na tela');
ok((await lerQR(beto.p)) === `${URL}/?mundo=${meu.codigo}`, 'o QR do celular também é lido certo');
await beto.foto('6-celular-dono-qr');

for (const j of [ana, beto, caio, duda]) ok(j.erros.length === 0, `${j.nome} sem erros no console ` + j.erros.join(' | ').slice(0, 300));
await b.close();
console.log(falhas ? `${falhas} FALHA(S)` : 'TUDO CERTO');
process.exit(falhas ? 1 : 0);
