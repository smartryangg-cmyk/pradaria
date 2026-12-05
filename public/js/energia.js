// Engenharia: energia que corre pelos fios, de alavancas, botões e sensores até as máquinas.
//
// Como funciona (pensado para ficar igual em todos os aparelhos do mundo online):
//  * Só o que o jogador mexe é salvo e vai pela rede: colocar/tirar peças, ligar a alavanca,
//    apertar o botão, pisar na placa.
//  * O resto (fio aceso, lâmpada acesa, portão aberto...) cada aparelho calcula sozinho,
//    olhando os blocos. Mesmo mundo => mesmo resultado.
//  * Tudo que é elétrico e encosta conduz: fio, lâmpada, portão, ventilador, sino e confete.
//    Um grupo de peças encostadas fica ligado se alguma fonte ligada encostar nele.
//  * Repetidor: não é do grupo. Olha só o bloco de trás e, depois do atraso (1 a 4 tiques), liga ou desliga
//    o que está na frente (como uma fonte que só dá energia para a frente). O sinal não fica mais fraco com a
//    distância neste jogo, então "renovar o sinal" é o próprio repetidor virar uma fonte nova.
//  * Pistão: com energia encostada (menos na cara) empurra; sem energia recolhe. Mexer nos blocos é de verdade
//    (fica salvo): sem internet o mundo empurra aqui; online quem empurra é a sala (mundo.moverPistao).
import { desenharMovel } from './moveis.js';
import { E, M, ESTEIRA_DIRS, BLOCOS, OPACO, SOLIDO, BRILHO, uvTile } from './blocos.js';
import { REPETIDOR, PISTAO, CABECA, DIRS6, dirRep, atrasoRep } from './pistao-regras.js';
const ALT_MAX = 96; // altura do mundo (igual a ALT de mundo.js)

// pares desligado -> ligado
const PARES = [
  [E.FIO, E.FIO_LIGADO], [E.ALAVANCA, E.ALAVANCA_LIGADA], [E.BOTAO, E.BOTAO_LIGADO], [E.PLACA, E.PLACA_LIGADA],
  [E.LAMPADA, E.LAMPADA_LIGADA], [E.PORTAO, E.PORTAO_ABERTO], [E.VENTILADOR, E.VENTILADOR_LIGADO],
  [E.SINO, E.SINO_LIGADO], [E.CONFETE, E.CONFETE_LIGADO], [E.SENSOR, E.SENSOR_LIGADO], [E.PISCA, E.PISCA_LIGADO],
  [M.CATAVENTO, M.CATAVENTO_GIRANDO], [M.MO, M.MO_GIRANDO], [M.CABO, M.CABO_LIGADO],
];
export const BASE = new Uint8Array(256);
export const LIGADO = new Uint8Array(256);
export const ESTA_LIGADO = new Uint8Array(256);
for (let i = 0; i < 256; i++) BASE[i] = i;
for (const [d, l] of PARES) { BASE[l] = d; LIGADO[d] = l; LIGADO[l] = l; ESTA_LIGADO[l] = 1; }
// conduz energia (e liga quando recebe)
export const CONDUZ = new Uint8Array(256);
for (const b of [E.FIO, E.LAMPADA, E.PORTAO, E.VENTILADOR, E.SINO, E.CONFETE, M.MO, M.CABO]) { CONDUZ[b] = 1; CONDUZ[LIGADO[b]] = 1; }
// fontes de energia
export const FONTE = new Uint8Array(256);
for (const b of [E.ALAVANCA, E.BOTAO, E.PLACA, E.SENSOR, E.PISCA, M.CATAVENTO]) { FONTE[b] = 1; FONTE[LIGADO[b]] = 1; }
// fontes que mudam sozinhas com o tempo (calculadas em cada aparelho)
const DO_TEMPO = new Uint8Array(256);
for (const b of [E.SENSOR, E.PISCA, M.CATAVENTO]) { DO_TEMPO[b] = 1; DO_TEMPO[LIGADO[b]] = 1; }
// máquinas que precisam de energia (para a dica)
export const PRECISA_ENERGIA = new Set([E.LAMPADA, E.PORTAO, E.VENTILADOR, E.SINO, E.CONFETE, M.MO]);

// Vento: igual em todos os aparelhos (vem do relógio). Venta quase sempre; a cada 4 minutos
// tem uns 35 segundos de calmaria, e aí os cataventos param (e o que eles ligam desliga).
export function vento(agora = Date.now()) {
  const s = agora / 1000;
  const ciclo = s % 240;
  if (ciclo >= 205) return 0;
  // força varia devagar (0.55..1); começa e termina suave
  const borda = Math.min(1, ciclo / 6, (205 - ciclo) / 6);
  return borda * (0.78 + 0.22 * Math.sin(s / 17) * Math.cos(s / 41));
}
export const ehEsteira = (b) => b >= E.ESTEIRA && b < E.ESTEIRA + 4;
export const ELETRICO = (b) => CONDUZ[b] || FONTE[b];

const V6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const H4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const TICK = 100; // ms
const MAX_GRUPO = 2000; // peças por grupo (proteção)
const PISCA_MS = 800;

const k3 = (x, y, z) => x + ',' + y + ',' + z;

export class Energia {
  constructor(mundo) {
    this.m = mundo;
    this.fila = new Map(); // "x,y,z" -> silencioso
    this.relogio = new Map(); // fontes do tempo: "x,y,z" -> [x,y,z]
    this.noite = false;
    this.ultimo = 0;
    this.aoEvento = null; // (tipo, x, y, z) quando um sino toca ou o confete dispara
    this.tique = 0;
    this.repSaida = new Set(); // repetidores com a saída ligada ("x,y,z"): calculado aqui, não é salvo
    this.repAgenda = new Map(); // "x,y,z" -> { t: tique em que muda, v: ligado }
    this.mudados = []; // posições que mudaram neste passo: repetidores e pistões em volta são conferidos
  }

  // algo mudou em x,y,z: recalcular a energia em volta no próximo passo
  agendar(x, y, z, silencioso = false) {
    const k = k3(x, y, z);
    if (!this.fila.has(k) || !silencioso) this.fila.set(k, silencioso);
  }

  // o bloco em (x, y, z) dá energia para o vizinho (ax, ay, az)? (fonte ligada, peça ligada ou repetidor virado para ele)
  fornece(x, y, z, ax, ay, az) {
    if (y < 1 || y >= ALT_MAX || !this.carregado(x, z)) return false;
    const b = this.m.bloco(x, y, z);
    if (ESTA_LIGADO[b] && (FONTE[b] || CONDUZ[b])) return true;
    if (b !== REPETIDOR || !this.repSaida.has(k3(x, y, z))) return false;
    const v = DIRS6[dirRep(this.m.metaEm(x, y, z))];
    return x + v[0] === ax && y + v[1] === ay && z + v[2] === az;
  }
  saidaRep(x, y, z) { return this.repSaida.has(k3(x, y, z)); }

  // repetidores e pistões em volta do que mudou
  conferirConsumidores() {
    const m = this.m, lista = this.mudados;
    this.mudados = [];
    const vistos = new Set();
    for (const [x, y, z] of lista) {
      for (const [dx, dy, dz] of [[0, 0, 0], ...V6]) {
        const a = x + dx, b = y + dy, c = z + dz, k = k3(a, b, c);
        if (b < 1 || b >= ALT_MAX || vistos.has(k) || !this.carregado(a, c)) continue;
        vistos.add(k);
        const q = m.bloco(a, b, c);
        if (q === REPETIDOR) this.conferirRepetidor(a, b, c, k);
        else if (q === PISTAO) this.conferirPistao(a, b, c);
        else if (this.repSaida.has(k) || this.repAgenda.has(k)) { this.repSaida.delete(k); this.repAgenda.delete(k); }
      }
    }
  }

  conferirRepetidor(x, y, z, k) {
    const meta = this.m.metaEm(x, y, z), v = DIRS6[dirRep(meta)];
    const quer = this.fornece(x - v[0], y - v[1], z - v[2], x, y, z);
    const ag = this.repAgenda.get(k);
    const vai = ag ? ag.v : this.repSaida.has(k);
    if (quer === vai) return;
    this.repAgenda.set(k, { t: this.tique + atrasoRep(meta), v: quer });
  }

  conferirPistao(x, y, z) {
    const d = this.m.metaEm(x, y, z), v = DIRS6[d];
    if (!v) return;
    let quer = false;
    for (let j = 0; j < 6 && !quer; j++) {
      if (j === d) continue; // a cara não recebe energia
      const w = DIRS6[j];
      if (this.fornece(x + w[0], y + w[1], z + w[2], x, y, z)) quer = true;
    }
    const fx = x + v[0], fy = y + v[1], fz = z + v[2];
    const estendido = fy >= 1 && fy < ALT_MAX && this.carregado(fx, fz) && this.m.bloco(fx, fy, fz) === CABECA;
    if (quer !== estendido && this.m.moverPistao) this.m.moverPistao(x, y, z, d, quer);
  }

  // repetidores cujo atraso acabou: liga/desliga a saída e recalcula a frente
  passoRepetidores() {
    for (const [k, ag] of this.repAgenda) {
      if (ag.t > this.tique) continue;
      this.repAgenda.delete(k);
      const [x, y, z] = k.split(',').map(Number);
      if (!this.carregado(x, z) || this.m.bloco(x, y, z) !== REPETIDOR) { this.repSaida.delete(k); continue; }
      if (ag.v === this.repSaida.has(k)) continue;
      if (ag.v) this.repSaida.add(k); else this.repSaida.delete(k);
      this.m.marcarSujo(Math.floor(x / 16), Math.floor(z / 16)); // as tochinhas acendem/apagam
      const v = DIRS6[dirRep(this.m.metaEm(x, y, z))];
      this.agendar(x + v[0], y + v[1], z + v[2]);
      this.mudados.push([x + v[0], y + v[1], z + v[2]]);
      // a entrada pode ter mudado de novo durante a espera
      this.mudados.push([x, y, z]);
    }
  }

  // muda o estado visível sem salvar (cada aparelho calcula o mesmo)
  definirDerivado(x, y, z, b) {
    const m = this.m;
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16);
    const c = m.chunks.get(cx + ',' + cz);
    if (!c) return;
    const lx = x - cx * 16, lz = z - cz * 16;
    const antes = c.dados[lx + lz * 16 + y * 256];
    c.dados[lx + lz * 16 + y * 256] = b;
    this.mudados.push([x, y, z]);
    m.marcarSujo(cx, cz);
    if (m.sujarLuz) m.sujarLuz(x, z, antes, b); // lâmpada acendeu/apagou: a luz em volta muda
    if (lx === 0) m.marcarSujo(cx - 1, cz);
    if (lx === 15) m.marcarSujo(cx + 1, cz);
    if (lz === 0) m.marcarSujo(cx, cz - 1);
    if (lz === 15) m.marcarSujo(cx, cz + 1);
  }

  carregado(x, z) { return this.m.chunks.has(Math.floor(x / 16) + ',' + Math.floor(z / 16)); }

  atualizar(agora = performance.now()) {
    if (agora - this.ultimo < TICK) return;
    this.ultimo = agora;
    this.tique++;
    const m = this.m;
    if (this.repAgenda.size) this.passoRepetidores();
    // 1) sensores de noite e pisca-piscas
    const piscaAceso = Math.floor(Date.now() / PISCA_MS) % 2 === 0;
    const ventando = vento() > 0.2;
    for (const [k, [x, y, z]] of this.relogio) {
      if (!this.carregado(x, z)) continue;
      const b = m.bloco(x, y, z);
      if (!DO_TEMPO[b]) { this.relogio.delete(k); continue; }
      const quer = BASE[b] === E.SENSOR ? this.noite : BASE[b] === M.CATAVENTO ? ventando : piscaAceso;
      const alvo = quer ? LIGADO[BASE[b]] : BASE[b];
      if (alvo !== b) { this.definirDerivado(x, y, z, alvo); this.agendar(x, y, z); }
    }
    // 2) recalcula os grupos de peças perto do que mudou
    if (!this.fila.size) { if (this.mudados.length) this.conferirConsumidores(); return; }
    const fila = this.fila;
    this.fila = new Map();
    const visto = new Set();
    for (const [k, silencioso] of fila) {
      const [x, y, z] = k.split(',').map(Number);
      if (y < 1 || y >= ALT_MAX || !this.carregado(x, z)) continue;
      this.mudados.push([x, y, z]);
      const b = m.bloco(x, y, z);
      if (DO_TEMPO[b]) this.relogio.set(k, [x, y, z]);
      // sementes: a própria peça e as vizinhas (inclusive fio subindo/descendo degrau)
      const sementes = [[x, y, z]];
      for (const [dx, dy, dz] of V6) sementes.push([x + dx, y + dy, z + dz]);
      for (const [dx, dz] of H4) { sementes.push([x + dx, y + 1, z + dz]); sementes.push([x + dx, y - 1, z + dz]); }
      for (const [sx, sy, sz] of sementes) {
        const sk = k3(sx, sy, sz);
        if (visto.has(sk) || sy < 1 || sy >= ALT_MAX || !CONDUZ[m.bloco(sx, sy, sz)]) continue;
        this.resolverGrupo(sx, sy, sz, visto, silencioso);
      }
    }
    // 3) repetidores e pistões encostados no que mudou
    if (this.mudados.length) this.conferirConsumidores();
  }

  // acha todas as peças encostadas e liga ou desliga todas juntas
  resolverGrupo(x0, y0, z0, visto, silencioso) {
    const m = this.m;
    const grupo = [];
    const pilha = [[x0, y0, z0]];
    visto.add(k3(x0, y0, z0));
    let energia = false;
    while (pilha.length && grupo.length < MAX_GRUPO) {
      const [x, y, z] = pilha.pop();
      const b = m.bloco(x, y, z);
      grupo.push([x, y, z, b]);
      const viz = V6.map(([dx, dy, dz]) => [x + dx, y + dy, z + dz]);
      // fio sobe e desce degraus
      if (BASE[b] === E.FIO) for (const [dx, dz] of H4) { viz.push([x + dx, y + 1, z + dz]); viz.push([x + dx, y - 1, z + dz]); }
      for (const [nx, ny, nz] of viz) {
        if (ny < 1 || ny >= ALT_MAX) continue;
        const nb = m.bloco(nx, ny, nz);
        if (FONTE[nb] && ESTA_LIGADO[nb]) energia = true;
        else if (nb === REPETIDOR && this.fornece(nx, ny, nz, x, y, z)) energia = true;
        if (!CONDUZ[nb]) continue;
        // degrau: só fio com fio
        if (ny !== y && nx !== x || ny !== y && nz !== z) { if (BASE[nb] !== E.FIO || BASE[b] !== E.FIO) continue; }
        const nk = k3(nx, ny, nz);
        if (visto.has(nk)) continue;
        visto.add(nk);
        pilha.push([nx, ny, nz]);
      }
    }
    for (const [x, y, z, b] of grupo) {
      const alvo = energia ? LIGADO[BASE[b]] : BASE[b];
      if (alvo === b) continue;
      this.definirDerivado(x, y, z, alvo);
      if (energia && !silencioso && this.aoEvento && (BASE[b] === E.SINO || BASE[b] === E.CONFETE)) this.aoEvento(BASE[b], x, y, z);
    }
  }
}

// ---------- desenho das peças que não são cubos ----------
// A: arrays do gerador de malha { P, U, C, I, N, O, L }
function caixa(A, get, x, y, z, x0, y0, z0, x1, y1, z1, tile, luz, girarTopo = 0, tileTopo = tile) {
  const faces = [
    { n: [1, 0, 0], c: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], borda: x1 >= 1 },
    { n: [-1, 0, 0], c: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], borda: x0 <= 0 },
    { n: [0, 1, 0], c: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], borda: y1 >= 1, topo: true },
    { n: [0, -1, 0], c: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], borda: y0 <= 0 },
    { n: [0, 0, 1], c: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], borda: z1 >= 1 },
    { n: [0, 0, -1], c: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], borda: z0 <= 0 },
  ];
  for (const f of faces) {
    if (f.borda && OPACO[get(x + f.n[0], y + f.n[1], z + f.n[2])]) continue;
    const [u0, v0, u1, v1] = uvTile(f.topo ? tileTopo : tile);
    const k = A.P.length / 3;
    for (const c of f.c) {
      A.P.push(x + c[0], y + c[1], z + c[2]);
      A.C.push(1, 1, 1); A.N.push(f.n[0], f.n[1], f.n[2]); A.O.push(0); A.L.push(luz); if (A.BD) A.BD.push(0);
    }
    const q = [u0, v0, u1, v0, u1, v1, u0, v1];
    const r = f.topo ? girarTopo : 0;
    for (let i = 0; i < 4; i++) { const j = (i + r) % 4; A.U.push(q[j * 2], q[j * 2 + 1]); }
    A.I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
}

// caixa com um desenho por face, virado: info(n) -> [tile, cima] (cima = para onde aponta o alto do tile na face).
// As UVs saem da posição (uma caixa menor pega só o pedaço do tile, como nos modelos do clássico).
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function caixaVirada(A, get, x, y, z, x0, y0, z0, x1, y1, z1, info, luz) {
  const faces = [
    { n: [1, 0, 0], c: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], borda: x1 >= 1 },
    { n: [-1, 0, 0], c: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], borda: x0 <= 0 },
    { n: [0, 1, 0], c: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], borda: y1 >= 1 },
    { n: [0, -1, 0], c: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], borda: y0 <= 0 },
    { n: [0, 0, 1], c: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], borda: z1 >= 1 },
    { n: [0, 0, -1], c: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], borda: z0 <= 0 },
  ];
  const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  for (const f of faces) {
    if (f.borda && OPACO[get(x + f.n[0], y + f.n[1], z + f.n[2])]) continue;
    const [tile, cima] = info(f.n);
    const dir = cruz(cima, f.n);
    const [u0, v0, u1, v1] = uvTile(tile);
    const k = A.P.length / 3;
    for (const c of f.c) {
      A.P.push(x + c[0], y + c[1], z + c[2]);
      A.C.push(1, 1, 1); A.N.push(f.n[0], f.n[1], f.n[2]); A.O.push(0); A.L.push(luz); if (A.BD) A.BD.push(0);
      const px = c[0] - 0.5, py = c[1] - 0.5, pz = c[2] - 0.5;
      const u = cl(px * dir[0] + py * dir[1] + pz * dir[2] + 0.5), v = cl(px * cima[0] + py * cima[1] + pz * cima[2] + 0.5);
      A.U.push(u0 + u * (u1 - u0), v0 + v * (v1 - v0));
    }
    A.I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
}
// modelo "em pé" (a frente para +y) girado para a direção d (pistao-regras.js DIRS6); giros de 90 graus
// (mantêm o sentido das faces). Devolve a caixa no bloco: [x0, y0, z0, x1, y1, z1]
const GIRO = [
  (u, v, w) => [v, 1 - u, w], (u, v, w) => [u, 1 - w, v], (u, v, w) => [1 - v, u, w], (u, v, w) => [u, w, 1 - v],
  (u, v, w) => [u, v, w], (u, v, w) => [u, 1 - v, 1 - w],
];
function caixaGirada(d, a0, b0, c0, a1, b1, c1) {
  const g = GIRO[d] || GIRO[4], p = g(a0, b0, c0), q = g(a1, b1, c1);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2])];
}
// tile de cada face de uma peça virada para f: frente, trás ou lado (no lado o alto do tile aponta para a frente)
function facesPorFrente(f, frente, tras, lado) {
  const outro = f[1] ? [0, 0, -1] : [0, 1, 0];
  return (n) => {
    const dot = n[0] * f[0] + n[1] * f[1] + n[2] * f[2];
    if (dot > 0.5) return [frente, outro];
    if (dot < -0.5) return [tras, outro];
    return [lado, f];
  };
}

// o fio liga visualmente com estas peças
const ligaFio = (b) => ELETRICO(b);
// esteira: quantos quartos de volta girar a seta do topo (a seta da arte aponta para -z)
const GIRO_ESTEIRA = [1, 2, 3, 0];

// md: o jeito da peça (mundo.js metaDesenho): repetidor = meta + 16 se a saída está ligada; pistão = meta;
// cabeça = a direção do pistão dela (-1 sem pistão)
export function desenharForma(A, get, x, y, z, b, md = 0) {
  const def = BLOCOS[b];
  const luz = BRILHO[b];
  const f = def.forma;
  if (f === 'fio') {
    const t = def.tiles[0], h = 0.0625;
    caixa(A, get, x, y, z, 0.375, 0, 0.375, 0.625, h, 0.625, t, luz);
    for (const [dx, dz] of H4) {
      const nb = get(x + dx, y, z + dz);
      const sobe = !OPACO[get(x, y + 1, z)] && BASE[get(x + dx, y + 1, z + dz)] === E.FIO;
      const desce = !SOLIDO[nb] && BASE[get(x + dx, y - 1, z + dz)] === E.FIO;
      if (!ligaFio(nb) && !sobe && !desce) continue;
      // braço até a borda
      const xa = dx > 0 ? 0.625 : dx < 0 ? 0 : 0.4, xb = dx > 0 ? 1 : dx < 0 ? 0.375 : 0.6;
      const za = dz > 0 ? 0.625 : dz < 0 ? 0 : 0.4, zb = dz > 0 ? 1 : dz < 0 ? 0.375 : 0.6;
      caixa(A, get, x, y, z, xa, 0, za, xb, h, zb, t, luz);
      // subindo na parede do bloco vizinho
      if (sobe) {
        const e = 0.06;
        const sx0 = dx > 0 ? 1 - e : dx < 0 ? 0 : 0.4, sx1 = dx > 0 ? 1 : dx < 0 ? e : 0.6;
        const sz0 = dz > 0 ? 1 - e : dz < 0 ? 0 : 0.4, sz1 = dz > 0 ? 1 : dz < 0 ? e : 0.6;
        caixa(A, get, x, y, z, sx0, 0, sz0, sx1, 1, sz1, t, luz);
      }
    }
  } else if (f === 'alavanca') {
    const lig = b === E.ALAVANCA_LIGADA;
    caixa(A, get, x, y, z, 0.28, 0, 0.22, 0.72, 0.14, 0.78, def.tiles[1], 0);
    // a haste deita para um lado ou para o outro
    const za = lig ? 0.56 : 0.34;
    caixa(A, get, x, y, z, 0.45, 0.12, za, 0.55, 0.36, za + 0.1, def.tiles[2], 0);
    const zb = lig ? 0.64 : 0.26;
    caixa(A, get, x, y, z, 0.45, 0.34, zb, 0.55, 0.56, zb + 0.1, def.tiles[2], 0);
    caixa(A, get, x, y, z, 0.41, 0.54, zb - 0.04, 0.59, 0.7, zb + 0.14, def.tiles[0], luz);
  } else if (f === 'botao') {
    caixa(A, get, x, y, z, 0.25, 0, 0.25, 0.75, 0.05, 0.75, 55, 0);
    caixa(A, get, x, y, z, 0.33, 0.05, 0.33, 0.67, b === E.BOTAO_LIGADO ? 0.09 : 0.18, 0.67, def.tiles[0], luz);
  } else if (f === 'placa') {
    caixa(A, get, x, y, z, 0.06, 0, 0.06, 0.94, b === E.PLACA_LIGADA ? 0.03 : 0.08, 0.94, def.tiles[0], luz);
  } else if (f === 'porta') {
    // porta fina: fechada fica no meio da parede; aberta encosta na dobradiça
    const naX = portaNaX(get, x, y, z);
    const e = 0.1875, aberta = b === M.PORTA_ABERTA, t = def.tiles[2];
    if (!aberta) {
      if (naX) caixa(A, get, x, y, z, 0, 0, 0.5 - e / 2, 1, 1, 0.5 + e / 2, t, luz);
      else caixa(A, get, x, y, z, 0.5 - e / 2, 0, 0, 0.5 + e / 2, 1, 1, t, luz);
    } else if (naX) caixa(A, get, x, y, z, 0, 0, 0.5 + e / 2, e, 1, 1, t, luz);
    else caixa(A, get, x, y, z, 0, 0, 0, 1, 1, e, t, luz);
  } else if (f === 'mo') {
    // base de pedra; a pedra de cima é desenhada à parte quando gira (mecanismos.js)
    caixa(A, get, x, y, z, 0.04, 0, 0.04, 0.96, 0.45, 0.96, def.tiles[2], 0, 0, 3);
    if (b === M.MO) caixa(A, get, x, y, z, 0.14, 0.45, 0.14, 0.86, 0.8, 0.86, def.tiles[2], 0, 0, def.tiles[0]);
  } else if (f === 'sarilho') {
    // dois pés de madeira, o rolo com a corda e o balde pendurado
    const naX = !SOLIDO[get(x, y, z - 1)] && !SOLIDO[get(x, y, z + 1)] ? true : !(SOLIDO[get(x - 1, y, z)] || SOLIDO[get(x + 1, y, z)]);
    const C = (a0, b0, c0, a1, b1, c1, t) => naX ? caixa(A, get, x, y, z, a0, b0, c0, a1, b1, c1, t, 0) : caixa(A, get, x, y, z, c0, b0, a0, c1, b1, a1, t, 0);
    C(0, 0.35, 0.42, 1, 0.55, 0.58, 7); // rolo
    C(0.92, 0.25, 0.4, 1, 0.65, 0.48, 55); // manivela
    C(0.47, 0.05, 0.47, 0.53, 0.35, 0.53, 9); // corda
    C(0.36, -0.25, 0.36, 0.64, 0.05, 0.64, 55); // balde
  } else if (f === 'movel') {
    desenharMovel((x0, y0, z0, x1, y1, z1, t, g, tt) => caixa(A, get, x, y, z, x0, y0, z0, x1, y1, z1, t, luz, g, tt), b);
  } else if (f === 'repetidor') {
    // laje de pedra fina com o topo virado para a saída e duas tochinhas: a de trás anda com o atraso
    const dir = DIRS6[dirRep(md)], lig = md & 16, at = atrasoRep(md);
    caixaVirada(A, get, x, y, z, 0, 0, 0, 1, 0.125, 1, (n) => (n[1] > 0.5 ? [def.tiles[0], dir] : [3, [0, 1, 0]]), 0);
    for (const t of [0.8125, 0.25 + (at - 1) * 0.125]) {
      const cx = 0.5 + (t - 0.5) * dir[0], cz = 0.5 + (t - 0.5) * dir[2];
      caixa(A, get, x, y, z, cx - 0.0625, 0.125, cz - 0.0625, cx + 0.0625, 0.4, cz + 0.0625, 9, 0);
      caixa(A, get, x, y, z, cx - 0.085, 0.4, cz - 0.085, cx + 0.085, 0.55, cz + 0.085, lig ? 49 : 48, lig ? 1 : 0);
    }
  } else if (f === 'pistao') {
    // corpo de pedra com a cara de tábuas; estendido (cabeça na frente), o corpo encolhe e aparece a haste
    const v = DIRS6[md] || DIRS6[4], d = DIRS6[md] ? md : 4;
    const estendido = get(x + v[0], y + v[1], z + v[2]) === CABECA;
    const info = facesPorFrente(v, estendido ? 3 : def.tiles[0], def.tiles[1], def.tiles[2]);
    caixaVirada(A, get, x, y, z, ...caixaGirada(d, 0, 0, 0, 1, estendido ? 0.75 : 1, 1), info, 0);
    if (estendido) caixaVirada(A, get, x, y, z, ...caixaGirada(d, 0.375, 0.75, 0.375, 0.625, 1, 0.625), facesPorFrente(v, 9, 9, 9), 0);
  } else if (f === 'cabeca') {
    // a placa de tábuas na ponta e a haste que volta até o pistão
    const d = DIRS6[md] ? md : 4, v = DIRS6[d];
    caixaVirada(A, get, x, y, z, ...caixaGirada(d, 0, 0.75, 0, 1, 1, 1), facesPorFrente(v, def.tiles[0], def.tiles[1], def.tiles[2]), 0);
    caixaVirada(A, get, x, y, z, ...caixaGirada(d, 0.375, 0, 0.375, 0.625, 0.75, 0.625), facesPorFrente(v, 9, 9, 9), 0);
  } else if (f === 'esteira') {
    const d = b - E.ESTEIRA;
    caixa(A, get, x, y, z, 0, 0, 0, 1, 1, 1, def.tiles[2], 0, GIRO_ESTEIRA[d], def.tiles[0]);
  }
}

// a porta fica no plano x (parede correndo em x) se tiver parede ou porta dos lados em x
export function portaNaX(get, x, y, z) {
  const p = (q) => SOLIDO[q] || BASE_PORTA[q];
  if (p(get(x - 1, y, z)) || p(get(x + 1, y, z))) return true;
  if (p(get(x, y, z - 1)) || p(get(x, y, z + 1))) return false;
  return true;
}
const BASE_PORTA = new Uint8Array(256);
BASE_PORTA[M.PORTA] = BASE_PORTA[M.PORTA_ABERTA] = 1;

export { ESTEIRA_DIRS };
