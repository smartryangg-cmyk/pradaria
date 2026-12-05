// Itens no chão (drops): o que cai ao quebrar, a lã/carne/couro dos bichos e o que o jogador larga.
// Aparecem girando e pulando de leve, caem com gravidade, boiam na água e somem depois de uns minutos.
// Passou perto, pega (vai para a mochila). As regras ficam em regras-chao.js; online quem decide é a sala.
//
// Bichos (lã, caça) mandam pela economia um evento com x, y, z: o que sai cai no chão (economia.js r.cai).
// Mensagens da sala: chao-pegar / chao-largar (daqui) e chao / chao-pegou (de lá).
// ('pegar'/'pegou' sem "chao-" são das armas.)
import * as THREE from '../vendor/three.module.min.js';
import { BLOCOS, SOLIDO, AGUA, uvTile, ITENS, ehItem, TINTAS } from './blocos.js';
import { Chao, publico, podePegar, VIDA_CHAO, podeNoChao } from './regras-chao.js';
import { temMochila } from './economia.js';

const LADO = 0.3;           // cubinho de bloco
const PLANO = 0.46;         // item/planta (dois planos cruzados)
const PEGA_H = 1.5;         // distância para pegar (no chão, em volta do jogador)
const GRAVIDADE = 18;
const PISCA = 10000;        // pisca nos últimos 10 s antes de sumir
const LONGE = 48;           // mais longe que isso do jogador não desenha nem calcula (tablet fraco)

// faces de um cubo (mesma ordem/UV da malha do mundo: t = 0 cima, 1 baixo, 2 lados)
const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], t: 2 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], t: 2 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], t: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], t: 1 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], t: 2 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], t: 2 },
];

// desenha como plano (ferramentas, plantas, fios...) ou como cubinho
const plano = (id) => {
  if (ehItem(id)) return true;
  const b = BLOCOS[id];
  return !b || b.planta || b.agua || b.icone !== null || b.forma === 'fio' || b.forma === 'placa';
};
const tileDe = (id) => (ehItem(id) ? (ITENS[id] ? ITENS[id].tile : 0) : BLOCOS[id].icone ?? BLOCOS[id].tiles[2]);

// forma de um item (em volta da origem): copiada a cada quadro para a malha única de todos os itens
const geometria = (P, U, Nn, I, brilho, cor = null) => ({ P, U, N: Nn, I, brilho, cor, n: P.length / 3 });
// item com tinta (blocos.js TINTAS, ex.: ferramentas de ouro): no 3D a cor do tile é multiplicada
const corDe = (id) => { const t = ehItem(id) && ITENS[id] && TINTAS[ITENS[id].tinta]; return t ? t.mult : null; };

function geoCubo(id) {
  const def = BLOCOS[id];
  const P = [], U = [], Nn = [], I = [];
  for (const f of FACES) {
    const [a, b, , d] = f.c;
    const Ue = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], Ve = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const [u0, v0, u1, v1] = uvTile(def.tiles[f.t]);
    const base = P.length / 3;
    for (const c of f.c) {
      P.push((c[0] - 0.5) * LADO, c[1] * LADO, (c[2] - 0.5) * LADO);
      const qx = c[0] - a[0], qy = c[1] - a[1], qz = c[2] - a[2];
      U.push(u0 + (qx * Ue[0] + qy * Ue[1] + qz * Ue[2]) * (u1 - u0), v0 + (qx * Ve[0] + qy * Ve[1] + qz * Ve[2]) * (v1 - v0));
      Nn.push(...f.n);
    }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return geometria(P, U, Nn, I, def.brilho ? 1 : 0);
}

// dois planos cruzados, com frente e verso (o material do mundo só desenha a frente)
function geoPlano(id) {
  const [u0, v0, u1, v1] = uvTile(tileDe(id));
  const P = [], U = [], Nn = [], I = [];
  const h = PLANO / 2;
  for (const [dx, dz] of [[1, 0], [0, 1]]) {
    for (const lado of [1, -1]) {
      const base = P.length / 3;
      const cantos = [[-h, 0], [h, 0], [h, PLANO], [-h, PLANO]];
      const ordem = lado > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2];
      for (const k of ordem) {
        const [s, y] = cantos[k];
        P.push(s * dx, y, s * dz);
        U.push(k === 0 || k === 3 ? u0 : u1, k < 2 ? v0 : v1);
        Nn.push(-dz * lado, 0, dx * lado);
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return geometria(P, U, Nn, I, 0, corDe(id));
}

export class Drops {
  // ui: { mochila (Mercado), pegou(id, n), cheio(id), som }
  constructor(cena, mat, ui) {
    this.cena = cena; this.mat = mat; this.ui = ui;
    this.vivos = new Map();   // i -> { i, id, n, x, y, z, v, t, dono, c, g (forma), copias, giro, bob, fase, parado }
    this.voando = [];         // indo para a mão de quem pegou
    this.geos = new Map();
    this.chao = new Chao();   // sem internet o jogo mesmo guarda
    this.mundo = null; this.sala = null; this.eu = 'eu';
    this.recusados = new Map(); // i -> até quando não tentar de novo (a sala disse não)
    this.cheioEm = 0;
    // todos os itens do chão num desenho só (no tablet, 200 itens seriam 600 desenhos com sombra)
    this.cap = 0;
    this.malha = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.malha.castShadow = true;
    this.malha.frustumCulled = false; // muda a cada quadro; o que está longe nem entra (LONGE)
    this.malha.visible = false;
    cena.add(this.malha);
    this.desenhados = 0;
  }

  // garante espaço para v vértices e k índices na malha única
  espaco(v, k) {
    if (this.cap >= v && this.capI >= k) return;
    const cv = Math.max(512, this.cap, 1 << Math.ceil(Math.log2(v))), ck = Math.max(1024, this.capI || 0, 1 << Math.ceil(Math.log2(k)));
    const g = new THREE.BufferGeometry();
    const at = (n, t) => { const a = new THREE.BufferAttribute(new Float32Array(cv * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(t, a); return a; };
    at(3, 'position'); at(2, 'uv'); at(3, 'normal'); at(1, 'brilho');
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cv * 3).fill(1), 3));
    g.setAttribute('onda', new THREE.BufferAttribute(new Float32Array(cv), 1));
    g.setAttribute('borda', new THREE.BufferAttribute(new Float32Array(cv), 1));
    const ind = new THREE.BufferAttribute(new Uint32Array(ck), 1); ind.setUsage(THREE.DynamicDrawUsage);
    g.setIndex(ind);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.malha.geometry.dispose();
    this.malha.geometry = g;
    this.cap = cv; this.capI = ck;
  }

  get ativo() { return !!this.mundo && temMochila(this.ui.mochila.op); }

  usarMundo(mundo) { this.limpar(); this.mundo = mundo; this.sala = null; this.eu = 'eu'; this.chao = new Chao(); }
  // online: a sala manda a lista do que está no chão (ao entrar e ao reconectar)
  ligarSala(sala, eu, lista = []) {
    this.sala = sala; this.eu = eu;
    const tem = new Set(lista.map((d) => d.i));
    for (const i of [...this.vivos.keys()]) if (!tem.has(i)) this.sumir(i);
    for (const d of lista) this.aparecer(d);
  }
  limpar() {
    for (const i of [...this.vivos.keys()]) this.sumir(i);
    this.voando = [];
    this.malha.visible = false;
    this.recusados.clear();
  }

  geo(id) {
    let g = this.geos.get(id);
    if (!g) { g = plano(id) ? geoPlano(id) : geoCubo(id); this.geos.set(id, g); }
    return g;
  }

  // um item (formato de regras-chao.js publico()) aparece no mundo
  aparecer(p) {
    if (!podeNoChao(p.id, p.n)) return;
    const velho = this.vivos.get(p.i);
    if (velho) { if (velho.n !== p.n) this.diminuir(velho, p.n, p.c, null); return; }
    const e = {
      i: p.i, id: p.id, n: p.n, x: p.x, y: p.y, z: p.z, v: [...(p.v || [0, 0, 0])],
      t: Date.now() - (p.idade || 0), dono: p.dono || '', res: p.res || '', c: p.c || 0, dg: p.dg || null, fase: Math.random() * 6, parado: false,
      g: this.geo(p.id), copias: p.n >= 16 ? 3 : p.n > 1 ? 2 : 1, // pilha: mostra 1, 2 ou 3 cópias
      giro: 0, bob: 0, visivel: true,
    };
    this.vivos.set(p.i, e);
    const r = this.recusados.get(p.i);
    if (r) e.esperar = r;
  }

  // tira da tela (para = posição de quem pegou: o item voa até lá)
  sumir(i, para) {
    const e = this.vivos.get(i);
    if (!e) return;
    this.vivos.delete(i);
    if (para) this.voando.push({ e, de: new THREE.Vector3(e.x, e.y, e.z), para, t: 0 });
  }

  // ---------- pôr no chão ----------
  // sem internet: o que caiu (bloco quebrado, lã, caça; economia.js r.cai: [[id, n, comprados]]); online a sala manda
  cair(cai, x, y, z) {
    if (this.sala || !this.ativo) return;
    for (const [id, n, c] of cai) this.novoLocal(id, n, x, y, z, null, '', c);
  }
  novoLocal(id, n, x, y, z, v, dono = '', c = 0, dg = null) {
    const d = this.chao.novo(id, n, x, y, z, v || [(Math.random() - 0.5) * 2.4, 3.2, (Math.random() - 0.5) * 2.4], dono, Date.now(), null, c, '', dg);
    if (!d) return false;
    for (const f of this.chao.limpar()) this.sumir(f.i);
    if (this.chao.itens.has(d.i)) this.aparecer(publico(d));
    return true;
  }
  // larga da mochila na frente do jogador (jogado para onde ele olha: dá para passar para um amigo)
  largar(id, n, jog) {
    if (!this.ativo || !podeNoChao(id, n)) return false;
    const r = this.ui.mochila.mexer({ t: 'largar', id, n });
    if (!r) return false;
    const cp = Math.cos(jog.pitch);
    const v = [-Math.sin(jog.yaw) * cp * 4.5, 2.2 + Math.sin(jog.pitch) * 3, -Math.cos(jog.yaw) * cp * 4.5].map((c) => Math.round(c * 100) / 100);
    if (this.sala) this.sala.enviar({ t: 'chao-largar', id, n, v });
    else this.novoLocal(id, n, jog.pos.x - Math.sin(jog.yaw) * 0.6, jog.pos.y + 1.2, jog.pos.z - Math.cos(jog.yaw) * 0.6, v, this.eu, r.c, r.d);
    return true;
  }

  // ---------- mensagens da sala ----------
  recebeuChao(lista) { for (const d of lista || []) this.aparecer(d); }
  // alguém pegou (ou sumiu): voa até a pessoa, se der para ver
  recebeuPegou(m, posDe) {
    const e = this.vivos.get(m.i);
    if (!e) return;
    const p = m.j ? posDe(m.j) : null;
    if (m.resto > 0) { this.diminuir(e, m.resto, m.c, p); return; }
    this.sumir(m.i, p);
  }
  // pegaram só parte da pilha: uma cópia voa até quem pegou e o resto fica
  diminuir(e, resto, c, para) {
    if (e.n !== resto && para) this.voando.push({ e: { ...e }, de: new THREE.Vector3(e.x, e.y, e.z), para, t: 0 });
    e.n = resto; e.c = c | 0;
    e.copias = resto >= 16 ? 3 : resto > 1 ? 2 : 1;
  }

  // ---------- a cada quadro ----------
  quadro(dt, jog, podePegarAgora) {
    if (!this.mundo) return;
    const agora = Date.now();
    const seg = performance.now() / 1000;
    const px = jog ? jog.pos.x : 0, pz = jog ? jog.pos.z : 0;
    const desenhar = [];
    for (const e of [...this.vivos.values()]) {
      // sem internet o jogo some com os velhos; online a sala avisa (mas some daqui também, por garantia)
      if (agora - e.t > VIDA_CHAO + (this.sala ? 5000 : 0)) { if (!this.sala) this.chao.tirar(e.i); this.sumir(e.i); continue; }
      // longe do jogador: nem cai nem aparece (fica parado onde estava até alguém chegar perto)
      const dx = e.x - px, dz = e.z - pz;
      if (jog && dx * dx + dz * dz > LONGE * LONGE) continue;
      this.fisica(e, dt);
      e.giro += dt * 1.8;
      e.bob = 0.06 + Math.sin(seg * 2.6 + e.fase) * 0.05;
      if (agora - e.t < VIDA_CHAO - PISCA || Math.floor(seg * 6) % 2 === 0) desenhar.push([e, e.x, e.y + e.bob, e.z, 1]);
      if (podePegarAgora && jog) this.talvezPegar(e, jog, agora);
    }
    const alvoV = new THREE.Vector3();
    for (let k = this.voando.length - 1; k >= 0; k--) {
      const f = this.voando[k];
      f.t += dt / 0.22;
      const alvo = typeof f.para === 'function' ? f.para() : f.para;
      alvoV.lerpVectors(f.de, alvo, Math.min(1, f.t));
      if (f.t >= 1) { this.voando.splice(k, 1); continue; }
      desenhar.push([f.e, alvoV.x, alvoV.y + f.e.bob, alvoV.z, Math.max(0.2, 1 - f.t * 0.6)]);
    }
    this.montar(desenhar);
  }

  // escreve todos os itens visíveis na malha única (girando, com a pilha de cópias)
  montar(lista) {
    let nv = 0, ni = 0;
    for (const [e] of lista) { nv += e.g.n * e.copias; ni += e.g.I.length * e.copias; }
    this.desenhados = lista.length;
    if (!nv) { this.malha.visible = false; return; }
    this.espaco(nv, ni);
    const g = this.malha.geometry;
    const P = g.attributes.position.array, U = g.attributes.uv.array, N = g.attributes.normal.array, B = g.attributes.brilho.array, C = g.attributes.color.array, I = g.index.array;
    let v = 0, k = 0;
    for (const [e, x, y, z, esc] of lista) {
      const s = Math.sin(e.giro), c = Math.cos(e.giro), q = e.g;
      for (let cp = 0; cp < e.copias; cp++) {
        const ox = cp * 0.07, oy = cp * 0.05, oz = -cp * 0.06;
        const base = v;
        for (let j = 0; j < q.n; j++) {
          const lx = (q.P[j * 3] + ox) * esc, ly = (q.P[j * 3 + 1] + oy) * esc, lz = (q.P[j * 3 + 2] + oz) * esc;
          P[v * 3] = x + lx * c + lz * s; P[v * 3 + 1] = y + ly; P[v * 3 + 2] = z - lx * s + lz * c;
          const nx = q.N[j * 3], nz = q.N[j * 3 + 2];
          N[v * 3] = nx * c + nz * s; N[v * 3 + 1] = q.N[j * 3 + 1]; N[v * 3 + 2] = -nx * s + nz * c;
          U[v * 2] = q.U[j * 2]; U[v * 2 + 1] = q.U[j * 2 + 1];
          B[v] = q.brilho;
          const cor = q.cor;
          C[v * 3] = cor ? cor[0] : 1; C[v * 3 + 1] = cor ? cor[1] : 1; C[v * 3 + 2] = cor ? cor[2] : 1;
          v++;
        }
        for (let j = 0; j < q.I.length; j++) I[k++] = base + q.I[j];
      }
    }
    for (const a of ['position', 'uv', 'normal', 'brilho', 'color']) { g.attributes[a].needsUpdate = true; g.attributes[a].addUpdateRange ? (g.attributes[a].clearUpdateRanges(), g.attributes[a].addUpdateRange(0, v * g.attributes[a].itemSize)) : null; }
    g.index.needsUpdate = true;
    g.setDrawRange(0, k);
    this.malha.visible = true;
  }

  // cair, escorregar, quicar e boiar (só desenho; cada aparelho faz a sua)
  fisica(e, dt) {
    const m = this.mundo;
    const bl = (x, y, z) => m.bloco(Math.floor(x), Math.floor(y), Math.floor(z));
    // ficou preso dentro de um bloco (colocaram em cima): sobe
    if (SOLIDO[bl(e.x, e.y + 0.05, e.z)]) { e.y = Math.floor(e.y + 0.05) + 1; e.v[1] = 0; e.parado = false; }
    if (e.parado) {
      // continua parado enquanto o chão existir
      if (SOLIDO[bl(e.x, e.y - 0.05, e.z)] && !AGUA[bl(e.x, e.y + 0.1, e.z)]) return;
      e.parado = false;
    }
    if (e.y < -20) return;
    const naAgua = AGUA[bl(e.x, e.y + 0.12, e.z)];
    if (naAgua) {
      // boia: empurra para cima até a superfície e balança lá
      e.v[1] += (7 - e.v[1] * 2.2) * dt;
      e.v[0] *= 1 - Math.min(1, dt * 2); e.v[2] *= 1 - Math.min(1, dt * 2);
    } else e.v[1] -= GRAVIDADE * dt;
    e.v[1] = Math.max(-20, Math.min(8, e.v[1]));
    const nx = e.x + e.v[0] * dt;
    if (SOLIDO[bl(nx + Math.sign(e.v[0]) * 0.12, e.y + 0.1, e.z)]) e.v[0] *= -0.2; else e.x = nx;
    const nz = e.z + e.v[2] * dt;
    if (SOLIDO[bl(e.x, e.y + 0.1, nz + Math.sign(e.v[2]) * 0.12)]) e.v[2] *= -0.2; else e.z = nz;
    const ny = e.y + e.v[1] * dt;
    if (e.v[1] < 0 && SOLIDO[bl(e.x, ny, e.z)]) {
      e.y = Math.floor(ny) + 1;
      if (e.v[1] < -4) e.v[1] *= -0.3; // quica
      else { e.v[1] = 0; e.v[0] *= 0.5; e.v[2] *= 0.5; }
      if (Math.abs(e.v[0]) + Math.abs(e.v[2]) < 0.05 && e.v[1] === 0) { e.v[0] = e.v[2] = 0; e.parado = true; }
      else { e.v[0] *= 1 - Math.min(1, dt * 6); e.v[2] *= 1 - Math.min(1, dt * 6); }
    } else if (e.v[1] > 0 && SOLIDO[bl(e.x, ny + LADO, e.z)]) e.v[1] = 0;
    else e.y = ny;
  }

  talvezPegar(e, jog, agora) {
    if (e.esperar && agora < e.esperar) return;
    const dx = e.x - jog.pos.x, dz = e.z - jog.pos.z, dy = e.y - jog.pos.y;
    if (dx * dx + dz * dz > PEGA_H * PEGA_H || dy < -0.9 || dy > 2) return;
    if (!podePegar(e, this.eu, agora)) return;
    // cabe na mochila? (senão avisa de vez em quando e deixa no chão)
    const r = this.ui.mochila.mexer({ t: 'pegar', id: e.id, n: e.n, c: e.c, d: e.dg }, true);
    if (!r) {
      e.esperar = agora + 1500;
      if (agora - this.cheioEm > 4000) { this.cheioEm = agora; this.ui.cheio && this.ui.cheio(e.id); }
      return;
    }
    const k = r.pegou || e.n, perto = new THREE.Vector3(jog.pos.x, jog.pos.y + 0.9, jog.pos.z);
    if (this.sala) { this.sala.enviar({ t: 'chao-pegar', i: e.i }); this.recusados.set(e.i, agora + 1500); setTimeout(() => this.recusados.delete(e.i), 3000); }
    if (k < e.n) {
      // só coube parte: o resto fica no chão (como no clássico)
      if (!this.sala) { const d = this.chao.itens.get(e.i); if (d) { d.n -= k; d.c = r.restoC | 0; d.dg = r.restoD; } }
      e.dg = r.restoD || null;
      this.diminuir(e, e.n - k, r.restoC, perto);
      e.esperar = agora + 1500;
      this.ui.pegou && this.ui.pegou(e.id, k);
      if (agora - this.cheioEm > 4000) { this.cheioEm = agora; this.ui.cheio && this.ui.cheio(e.id); }
      return;
    }
    if (!this.sala) this.chao.tirar(e.i);
    this.sumir(e.i, perto);
    this.ui.pegou && this.ui.pegou(e.id, e.n);
  }

  // para testes e para o mapa: o que está no chão agora
  lista() { return [...this.vivos.values()].map(({ i, id, n, x, y, z, parado }) => ({ i, id, n, x, y, z, parado })); }
  // quantos desenhos a cena tem por causa dos itens no chão (sempre 0 ou 1) e quantos itens entraram nele
  custo() { return { desenhos: this.malha.visible ? 1 : 0, itens: this.desenhados }; }
}
