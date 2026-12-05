// Aparelho modificado contra a sala: a sala de verdade (sala-worker/src/index.js) rodando em Node com storage e
// conexões falsas e relógio controlado. Confere que mensagens forjadas não estragam o mundo dos outros nem dão
// itens/moedas do nada, e que o jogo normal (andar, quebrar perto, teleporte aceito) continua funcionando.
// Uso: node testes/teste-sala-trapaca.mjs (não precisa de servidor)
import { register } from 'node:module';
register('./sala-node-ganchos.mjs', import.meta.url);

let agora = Date.UTC(2026, 10, 30, 12, 0, 0);
Date.now = () => agora;
const andar = (ms) => { agora += ms; };
class WsFalso {
  constructor() { this.att = null; this.caixa = []; this.fechado = false; }
  serializeAttachment(a) { this.att = a == null ? null : structuredClone(a); }
  deserializeAttachment() { return this.att == null ? null : structuredClone(this.att); }
  send(s) { this.caixa.push(JSON.parse(s)); }
  close() { this.fechado = true; }
  todos(t) { return this.caixa.filter((m) => m.t === t); }
}
globalThis.WebSocketPair = class { constructor() { this[0] = new WsFalso(); this[1] = new WsFalso(); } };
const R0 = globalThis.Response;
globalThis.Response = class extends R0 {
  constructor(b, i) { if (i && i.status === 101) { super(null, { status: 200 }); this.ws = i.webSocket; } else super(b, i); }
  static json(d) { return R0.json(d); }
};
class Guardado {
  constructor() { this.m = new Map(); }
  async get(k) { if (Array.isArray(k)) return new Map(k.filter((x) => this.m.has(x)).map((x) => [x, structuredClone(this.m.get(x))])); return this.m.has(k) ? structuredClone(this.m.get(k)) : undefined; }
  async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) this.m.set(a, structuredClone(b)); } else this.m.set(k, structuredClone(v)); }
  async delete(k) { for (const x of [].concat(k)) this.m.delete(x); }
  async list({ prefix = '' } = {}) { return new Map([...this.m].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])); }
  async deleteAll() { this.m.clear(); }
}
const { Sala } = await import('../sala-worker/src/index.js');
const { BAU } = await import('../public/js/bau-regras.js');

async function novaSala(opcoes) {
  const conexoes = [];
  const ctx = { storage: new Guardado(), blockConcurrencyWhile: (f) => f(), getWebSockets: () => conexoes.filter((w) => !w.fechado), acceptWebSocket: (w) => conexoes.push(w) };
  const sala = new Sala(ctx, {});
  await new Promise((r) => setTimeout(r, 0));
  const mundo = { codigo: 'ABC', semente: 1234, opcoes };
  sala.entrar = async (uid, nome) => {
    await sala.fetch(new Request('https://x/sala', { headers: { 'x-usuario': JSON.stringify({ id: uid, nome, cor: 1 }), 'x-mundo': JSON.stringify(mundo) } }));
    const ws = conexoes[conexoes.length - 1];
    ws.id = ws.deserializeAttachment().id;
    ws.manda = (m) => sala.webSocketMessage(ws, JSON.stringify(m));
    return ws;
  };
  return sala;
}
// anda de verdade até o ponto (5 blocos por segundo, um aviso de posição a cada 0,1 s)
async function andarAte(ws, de, ate) {
  const d = Math.hypot(ate[0] - de[0], ate[2] - de[2]), passos = Math.max(1, Math.ceil(d / 0.5));
  for (let i = 1; i <= passos; i++) {
    andar(100);
    await ws.manda({ t: 'pos', p: de.map((v, k) => v + (ate[k] - v) * i / passos), r: [0, 0] });
  }
}

let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if (!c) falhas++; };

// 1) quebrar e colocar com a mão: só perto de onde a pessoa andou
{
  const s = await novaSala({ sobrevivencia: true, dificuldade: 'normal' });
  const dono = await s.entrar(1, 'Dono'), chato = await s.entrar(2, 'Chato');
  const ed = await s.carregarEdicoes();
  for (let i = 0; i < 3; i++) ed.set(`${i},60,0`, 3); // a casa do dono (pedra)
  await dono.manda({ t: 'pos', p: [1.5, 61, 2.5], r: [0, 0] });
  await chato.manda({ t: 'pos', p: [90000, 70, 90000], r: [0, 0] });
  andar(50);
  await chato.manda({ t: 'pos', p: [1.5, 61, 2.5], r: [0, 0] }); // "pulou" 127 mil blocos em 50 ms
  const antes = dono.caixa.length;
  await chato.manda({ t: 'bloco', x: 0, y: 60, z: 0, b: 0, j: 1, de: 3, mao: 0 });
  await chato.manda({ t: 'bloco', x: 1, y: 61, z: 0, b: 4, de: 0 }); // "areia caindo" sem a mão
  ok(ed.get('0,60,0') === 3, 'de longe (pulo de 127 mil blocos) não quebra a casa do dono');
  ok(!ed.has('1,61,0'), 'de longe não põe areia "caindo" na casa do dono');
  ok(dono.caixa.slice(antes).filter((m) => m.t === 'bloco').length === 0, 'o dono não recebe nenhuma mudança');
  ok(chato.todos('bloco').some((m) => m.x === 0 && m.y === 60 && m.z === 0 && m.b === 3), 'o aparelho do chato recebe o bloco de volta');
  // o dono, perto, quebra e coloca normalmente
  (await s.econDe(1)).itens[3] = 2;
  await dono.manda({ t: 'bloco', x: 2, y: 60, z: 0, b: 0, j: 1, de: 3, mao: 0 });
  ok(ed.get('2,60,0') === 0, 'o dono, do lado, quebra o próprio bloco');
  andar(1100);
  await dono.manda({ t: 'bloco', x: 2, y: 60, z: 0, b: 3, j: 1, de: 0, mao: 0 });
  ok(ed.get('2,60,0') === 3, 'o dono, do lado, coloca o bloco de volta');
  // colocar "por cima" de um bloco: não troca a construção e não sai de graça
  const e1 = await s.econDe(1); const pedras = e1.itens[3] | 0;
  await dono.manda({ t: 'bloco', x: 1, y: 60, z: 0, b: 192, j: 1, de: 3, mao: 0 });
  ok(ed.get('1,60,0') === 3, 'colocar por cima de um bloco não troca o bloco');
  ok((e1.itens[3] | 0) === pedras && !(e1.itens[192] > 0), 'e não mexe na mochila');
  await dono.manda({ t: 'bloco', x: 5, y: 60, z: 5, b: 192, j: 1, de: 3, mao: 0 }); // lugar intocado: "ali tinha pedra"
  ok(!ed.has('5,60,5') || ed.get('5,60,5') !== 192, 'dizer que ali tinha um bloco não coloca diamante sem ter');
}

// 2) baú: tirar só de perto de onde a pessoa andou; andando até lá, pode
{
  const s = await novaSala({ sobrevivencia: true, dificuldade: 'normal' });
  const dono = await s.entrar(1, 'Dono'), chato = await s.entrar(2, 'Chato');
  (await s.carregarEdicoes()).set('5,60,5', BAU);
  await dono.manda({ t: 'pos', p: [5.5, 61, 6.5], r: [0, 0] });
  (await s.econDe(1)).itens[69] = 5;
  await dono.manda({ t: 'bau-por', x: 5, y: 60, z: 5, k: 0, id: 69, n: 5 });
  await chato.manda({ t: 'pos', p: [5000, 61, 5], r: [0, 0] });
  andar(50);
  await chato.manda({ t: 'pos', p: [5.5, 61, 4], r: [0, 0] });
  await chato.manda({ t: 'bau-tirar', x: 5, y: 60, z: 5, k: 0, n: 64 });
  ok(!((await s.econDe(2)).itens[69] > 0), 'baú: pulo de 5 mil blocos não tira nada');
  const amigo = await s.entrar(3, 'Amigo');
  await amigo.manda({ t: 'pos', p: [25.5, 61, 5.5], r: [0, 0] });
  await andarAte(amigo, [25.5, 61, 5.5], [5.5, 61, 4]);
  await amigo.manda({ t: 'bau-tirar', x: 5, y: 60, z: 5, k: 0, n: 2 });
  ok(((await s.econDe(3)).itens[69] | 0) === 2, 'baú: quem anda até lá tira normalmente');
}

// 2b) suporte de poções: tirar só de perto de onde a pessoa andou (igual ao baú)
{
  const { SUPORTE, P: POC } = await import('../public/js/pocoes-regras.js');
  const s = await novaSala({ sobrevivencia: true, dificuldade: 'normal' });
  const dono = await s.entrar(1, 'Dono'), chato = await s.entrar(2, 'Chato');
  (await s.carregarEdicoes()).set('5,60,5', SUPORTE);
  await dono.manda({ t: 'pos', p: [5.5, 61, 6.5], r: [0, 0] });
  (await s.econDe(1)).itens[POC.CURA] = 1;
  await dono.manda({ t: 'pocao-por', x: 5, y: 60, z: 5, k: 'f0', id: POC.CURA, n: 1 });
  ok((await s.suporteDe('5,60,5')).f[0] === POC.CURA, 'suporte: o dono, do lado, põe a poção');
  await chato.manda({ t: 'pos', p: [5000, 61, 5], r: [0, 0] });
  andar(50);
  await chato.manda({ t: 'pos', p: [5.5, 61, 4], r: [0, 0] });
  await chato.manda({ t: 'pocao-tirar', x: 5, y: 60, z: 5, k: 'f0' });
  ok(!((await s.econDe(2)).itens[POC.CURA] > 0), 'suporte: pulo de 5 mil blocos não tira a poção');
  await andarAte(dono, [5.5, 61, 6.5], [5.5, 61, 4]);
  await dono.manda({ t: 'pocao-tirar', x: 5, y: 60, z: 5, k: 'f0' });
  ok(((await s.econDe(1)).itens[POC.CURA] | 0) === 1, 'suporte: quem está perto tira normalmente');
}

// 3) teleporte aceito: a posição vai junto (o baú do amigo fica perto na hora)
{
  const s = await novaSala({ sobrevivencia: true, dificuldade: 'normal' });
  const a = await s.entrar(1, 'Ana'), b = await s.entrar(2, 'Beto');
  (await s.carregarEdicoes()).set('5,60,5', BAU);
  await a.manda({ t: 'pos', p: [5.5, 61, 6.5], r: [0, 0] });
  (await s.econDe(1)).itens[69] = 3;
  await a.manda({ t: 'bau-por', x: 5, y: 60, z: 5, k: 0, id: 69, n: 3 });
  await b.manda({ t: 'pos', p: [3000, 61, 3000], r: [0, 0] });
  andar(5000);
  await b.manda({ t: 'tp-pedir', para: a.id, tipo: 'ir' });
  const pedido = a.todos('tp-pedido').pop();
  await a.manda({ t: 'tp-resp', pid: pedido && pedido.pid, ok: true });
  const ir = b.todos('tp-ir').pop();
  ok(!!ir, 'teleporte aceito');
  if (ir) await b.manda({ t: 'pos', p: ir.p, r: [0, 0] });
  await b.manda({ t: 'bau-tirar', x: 5, y: 60, z: 5, k: 0, n: 1 });
  ok(((await s.econDe(2)).itens[69] | 0) === 1, 'depois do teleporte aceito o baú do lado abre na hora');
}

// 4) obsidiana: "a lava virou obsidiana" num lugar onde a lava não nasce não dá obsidiana
{
  const s = await novaSala({ sobrevivencia: true, dificuldade: 'normal' });
  const c = await s.entrar(3, 'C');
  const e = await s.econDe(3); e.itens[1108] = 1;
  await c.manda({ t: 'pos', p: [50.5, 61, 50.5], r: [0, 0] });
  const ed = await s.carregarEdicoes();
  andar(1100);
  await c.manda({ t: 'bloco', x: 50, y: 60, z: 52, b: 220, de: 215 });
  ok(!ed.has('50,60,52'), 'lava inventada no alto não vira obsidiana');
  await c.manda({ t: 'bloco', x: 51, y: 60, z: 52, b: 0, j: 1, de: 220, mao: 1108 });
  andar(400);
  for (const d of [...s.chao.itens.values()]) await c.manda({ t: 'chao-pegar', i: d.i });
  ok(!(e.itens[220] > 0), 'quebrar "obsidiana do mundo" não dá obsidiana');
  await c.manda({ t: 'pos', p: [50.5, 6, 50.5], r: [0, 0] });
  andar(1100);
  await c.manda({ t: 'bloco', x: 50, y: 5, z: 52, b: 220, de: 215 });
  ok(ed.get('50,5,52') === 220, 'lava do fundo da caverna com água vira obsidiana');
}

// 5) nomes que não existem nas tabelas ('toString', 'constructor') não estragam as moedas
{
  const s = await novaSala({ mercado: true, sobrevivencia: true, veiculos: true });
  const a = await s.entrar(1, 'Ana'), b = await s.entrar(2, 'Beto');
  await a.manda({ t: 'comprarV', tipo: 'toString' });
  await a.manda({ t: 'contratar', of: 'constructor' });
  const ea = await s.econDe(1);
  ok(Number.isFinite(ea.moedas), `moedas continuam um número (${ea.moedas})`);
  andar(600);
  await a.manda({ t: 'dar', para: b.id, n: 1000 });
  ok((await s.econDe(2)).moedas < 1000, 'não dá para dar moedas que não tem');
}

// 6) portal da Brasa: a sala não deixa "acender" por cima da rocha-mãe (abriria buraco na parede da Brasa)
{
  const { BRASA_Z } = await import('../public/js/brasa-regras.js');
  const s = await novaSala({ gerador: 'classico', tipo: 'normal' });
  const c = await s.entrar(1, 'Ana');
  const ed = await s.carregarEdicoes();
  const moldura = (x0, y0, z) => {
    for (let x = x0 - 1; x <= x0 + 2; x++) { ed.set(`${x},${y0 - 1},${z}`, 220); ed.set(`${x},${y0 + 3},${z}`, 220); }
    for (let y = y0; y <= y0 + 2; y++) { ed.set(`${x0 - 1},${y},${z}`, 220); ed.set(`${x0 + 2},${y},${z}`, 220); }
  };
  const zParede = BRASA_Z + 5, zLivre = BRASA_Z + 6000;
  moldura(0, 40, zParede);
  await c.manda({ t: 'pos', p: [0.5, 40, zParede + 2.5], r: [0, 0] });
  andar(1100);
  await c.manda({ t: 'portal-acender', x: 0, y: 40, z: zParede });
  ok(!ed.has(`0,40,${zParede}`), 'portal na parede de rocha-mãe da Brasa não acende');
  moldura(0, 40, zLivre);
  const d = await s.entrar(2, 'Beto'); // outra pessoa, já lá (andar 6 mil blocos levaria minutos)
  await d.manda({ t: 'pos', p: [0.5, 40, zLivre + 2.5], r: [0, 0] });
  andar(1100);
  await d.manda({ t: 'portal-acender', x: 0, y: 40, z: zLivre });
  ok(ed.get(`0,40,${zLivre}`) === 195, 'portal no meio da Brasa acende');
}

// 7) volta do Céu Partido: só para a cama de verdade ou perto do começo do mundo (não vira teleporte para qualquer lugar)
{
  const { MEIO_CEU, PORTAL_CEU } = await import('../public/js/ceu-regras.js');
  const { ehCama } = await import('../public/js/dormir-regras.js');
  const CAMA = [...Array(256).keys()].find((b) => ehCama(b));
  const s = await novaSala({ gerador: 'classico', tipo: 'normal' });
  const ed = await s.carregarEdicoes();
  const P = [3, 80, MEIO_CEU];
  ed.set(P.join(','), PORTAL_CEU);
  ed.set('9000,40,9000', CAMA);
  const volta = async (uid, para) => {
    const c = await s.entrar(uid, 'J' + uid);
    await c.manda({ t: 'pos', p: [P[0] + 0.5, P[1], P[2] + 0.5], r: [0, 0] });
    await c.manda({ t: 'ceu-ir', x: P[0], y: P[1], z: P[2], volta: para });
    const r = c.todos('ceu-vai').pop();
    return r && r.p;
  };
  const longe = await volta(1, [30000.5, 60, 30000.5]);
  ok(longe && Math.hypot(longe[0], longe[2]) < 500, 'volta do Céu para longe sem cama vai para o começo do mundo (' + (longe && longe.slice(0, 3).map(Math.round)) + ')');
  const cama = await volta(2, [9000.5, 41.02, 9000.5]);
  ok(cama && cama[0] === 9000.5 && cama[2] === 9000.5, 'volta do Céu para a cama de verdade vale');
  const inicio = await volta(3, [40.5, 60, -25.5]);
  ok(inicio && inicio[0] === 40.5 && inicio[2] === -25.5, 'volta do Céu para perto do começo do mundo vale');
}

// 8) o que o mundo pôs e não quebra (moldura do santuário, rocha-mãe da Brasa) também não vale "mentindo" que ali é ar:
//    nem com a mão, nem empurrando com o pistão
{
  const { santuarioPerto, molduras } = await import('../public/js/ceu-regras.js');
  const { BRASA_Z } = await import('../public/js/brasa-regras.js');
  const { PISTAO } = await import('../public/js/pistao-regras.js');
  const s = await novaSala({ gerador: 'classico', tipo: 'normal' });
  const c = await s.entrar(1, 'Ana');
  const ed = await s.carregarEdicoes();
  const san = santuarioPerto(1234, 0, 0);
  const [mx, my, mz] = molduras(san).find(([x, , z]) => x === san.x - 2 && z === san.z);
  // pistão em mx-2 virado para +x, uma pedra (posta) em mx-1, e a moldura em mx: o aparelho diz que a moldura é ar
  ed.set(`${mx - 2},${my},${mz}`, PISTAO); s.metas.set(`${mx - 2},${my},${mz}`, 0);
  ed.set(`${mx - 1},${my},${mz}`, 3);
  await c.manda({ t: 'pos', p: [mx - 3.5, my, mz + 2.5], r: [0, 0] });
  await c.manda({ t: 'pistao', x: mx - 2, y: my, z: mz, e: 1, l: [3, 0] });
  ok(ed.get(`${mx},${my},${mz}`) !== 3, 'pistão não empurra pedra para dentro da moldura do santuário (dizendo que ali é ar)');
  andar(1100);
  await c.manda({ t: 'bloco', x: mx, y: my, z: mz + 0, b: 0, j: 1, de: 3, mao: 0 });
  ok(!ed.has(`${mx},${my},${mz}`) || ed.get(`${mx},${my},${mz}`) !== 0, 'com a mão também não quebra a moldura (dizendo que é pedra)');
  // parede de rocha-mãe da Brasa
  const z0 = BRASA_Z + 5;
  const b = await s.entrar(2, 'Beto');
  await b.manda({ t: 'pos', p: [10.5, 40, z0 + 0.5], r: [0, 0] });
  andar(1100);
  await b.manda({ t: 'bloco', x: 10, y: 40, z: z0, b: 0, j: 1, de: 3, mao: 0 });
  ok(!ed.has(`10,40,${z0}`), 'com a mão não abre buraco na parede de rocha-mãe da Brasa (dizendo que é pedra)');
  ed.set(`8,40,${z0}`, PISTAO); s.metas.set(`8,40,${z0}`, 0);
  ed.set(`9,40,${z0}`, 3);
  andar(1100);
  await b.manda({ t: 'pistao', x: 8, y: 40, z: z0, e: 1, l: [3, 0] });
  ok(ed.get(`10,40,${z0}`) !== 3, 'pistão não empurra pedra para dentro da parede de rocha-mãe da Brasa');
  // o normal continua: pistão empurra a pedra para o ar de verdade longe da parede
  const z1 = BRASA_Z + 3000;
  b.att.p = b.att.pv = [10.5, 40, z1 + 0.5]; b.att.pvEm = Date.now(); // (o teste não anda 3 mil blocos)
  ed.set(`8,40,${z1}`, PISTAO); s.metas.set(`8,40,${z1}`, 0);
  ed.set(`9,40,${z1}`, 3);
  andar(1100);
  await b.manda({ t: 'pistao', x: 8, y: 40, z: z1, e: 1, l: [3, 0] });
  ok(ed.get(`10,40,${z1}`) === 3, 'longe da parede o pistão empurra normalmente');
}

if (falhas) { console.log(falhas + ' falha(s)'); process.exit(1); }
console.log('tudo certo');
