// Bichos com instintos de verdade (ver instintos.js): bandos que andam juntos, pastam, dormem na hora certa,
// fogem quando a gente chega perto demais, ficam curiosos, mães protegem os filhotes, predadores caçam com
// fome e as presas fogem deles. Os de fazenda ganham carinho com um toque; os selvagens não gostam de toque:
// tocar neles é "fazer barulho" e eles fogem. Com "Animais podem machucar", quem for provocado morde.
// Segurar o dedo (ou clicar, no computador) bate no bicho: cada um aguenta alguns golpes e reage pelo instinto
// (foge e avisa o bando, ou enfrenta: urso, onça, mãe com filhotes, lobos e vacas em grupo). Quando a vida
// acaba ele fica vermelho, tomba de lado e some numa fumacinha (nada de sangue); o que ele deixa cai no chão.
//
// Desempenho (tablet fraco): o "pensar" (olhar em volta, decidir) roda só de 0,3 em 0,3 s por bicho,
// espalhado entre os quadros; a cada quadro só anda e anima. Longe do jogador fica escondido e parado.
import { naBrasa, NIVEL_LAVA_BRASA } from './brasa-regras.js';
import { naCeu } from './ceu-regras.js';
import * as THREE from '../vendor/three.module.min.js';
import { ESPECIES, montarBicho, matModelo } from './modelos.js';
import { texturaIcone, nomeEmote } from './icones.js';
import { SOLIDO, AGUA, B, BRILHO } from './blocos.js';
import { G } from './gerador.js';
import { opcoesMundo } from './opcoes-mundo.js';
import { instinto, acordado } from './instintos.js';
import { classico } from './vida.js';
import { EMITE } from './luz-blocos.js';
import { MAX_MONSTROS, LONGE_MIN, LONGE_MAX, SEM_LUZ, escuroPara, aranhaBrava, qualMonstro, NOITE } from './monstros-regras.js';
import { MAX_BRASA, MAX_FAGULHAO, BANDO_CASCUDO, qualMonstroBrasa, lugarCascudo, lugarFagulhao, TIRO_ESPERA, TIRO_LONGE, BOLA_VEL, BOLA_VIDA, TIROS_ANTES_DE_DESCER } from './monstros-regras.js';

const MAX = 18; // bichos ao mesmo tempo perto do jogador
const MAX_PREDADORES = 3; // na natureza há bem menos caçadores que presas
const PENSAR = 0.3; // segundos entre uma decisão e outra
const TAU = Math.PI * 2;
// cruzar (como no clássico): bicho de fazenda adulto comendo trigo da mão fica "apaixonado" um tempo; dois
// da mesma espécie apaixonados se encontram e nasce um filhote. Depois os pais descansam 5 min. O filhote
// cresce sozinho. Quem segura trigo é seguido pelos bichos que comem trigo.
export const COMEM_TRIGO = new Set(['vaca', 'ovelha', 'porquinho', 'galinha', 'capivara', 'coelho']);
// jogo clássico: a galinha come sementes (e não trigo); os outros continuam no trigo
export const SEMENTES = 1018;
export const comeEsse = (especie, item, cl) => COMEM_TRIGO.has(especie) && (cl && especie === 'galinha' ? item === SEMENTES : item === B.TRIGO);
export const AMOR = 30;          // segundos apaixonado
const PEQUENOS = { cobra: 1, coelho: 1, galinha: 1 }; // somem no capim alto (o capim deita em volta)
export const ESPERA_CRIA = 300;  // pais descansam 5 min antes de ter outro filhote
export const CRESCER = 600;      // filhote vira adulto em 10 min
const MAX_COM_CRIAS = MAX + 6;   // filhotes nascidos podem passar um pouco do limite de bichos perto

// bioma do mundo clássico (gerador.js BIOMA) -> habitat dos instintos
const HABITAT_BIOMA = [null, null, 'praia', 'beira', 'prado', 'floresta', 'taiga', 'neve', 'deserto', 'savana', 'selva', 'montanha', 'beira'];
// chão onde bicho pode nascer
const CHAO_BOM = new Set([B.GRAMA, B.AREIA, B.PEDRA, B.TERRA, G.NEVE, G.GRAMA_NEVE]);
const sorteio = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const angulo = (dx, dz) => Math.atan2(dx, dz);

// golpe como no clássico: o bicho fica vermelho por meio segundo (e não leva outro golpe nesse tempo),
// é jogado para trás e um pouco para cima. Um material só para todos os bichos machucados (leve).
const INVULNERAVEL = 500; // ms
const VERMELHO = 0.5; // s
const EMPURRAO = 6.5, EMPURRAO_CIMA = 6; // blocos/s
const matFerido = matModelo.clone();
matFerido.color.setRGB(1, 0.42, 0.42);
matFerido.emissive.setRGB(0.42, 0, 0);
matFerido.userData.compartilhado = true;
function pintarFerido(b, ligar) {
  if (!!b.vermelho === ligar) return;
  b.vermelho = ligar;
  b.grupo.traverse((o) => {
    if (!o.isMesh) return;
    if (ligar && o.material === matModelo) { o.material = matFerido; o.userData.feridoTroca = true; }
    else if (!ligar && o.userData.feridoTroca) { o.material = matModelo; o.userData.feridoTroca = false; }
  });
}
// fumacinha cinza da hora que o bicho some (um desenho só, feito uma vez)
let texFumaca = null;
function fumaca() {
  if (texFumaca) return texFumaca;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 2, 16, 16, 15);
  gr.addColorStop(0, 'rgba(245,245,245,1)'); gr.addColorStop(0.6, 'rgba(215,215,220,0.85)'); gr.addColorStop(1, 'rgba(200,200,205,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  texFumaca = new THREE.CanvasTexture(c);
  return texFumaca;
}

export class Bichos {
  constructor(cena, mundo, som) {
    this.cena = cena; this.mundo = mundo; this.som = som;
    this.lista = [];
    this.particulas = [];
    this.bolas = []; // bolas de fogo do fagulhão (monstros da Brasa) voando
    this.tempoSpawn = 0;
    this.proxGrupo = 1;
    this.tempoUivo = 20;
    this.aoMorder = null; // (bicho, dano) => {}  main.js tira vida e empurra
    this.aoAvisar = null; // (bicho) => {}         main.js mostra o aviso "está bravo"
    this.aoCacar = null; // (predador, presa, pegou) => {}
    this.aoCair = null; // (bicho) => {}            main.js põe na mochila o que caiu
  }

  chao(x, z, yRef) {
    const m = this.mundo;
    const bx = Math.floor(x), bz = Math.floor(z);
    let y = Math.floor(yRef) + 2;
    for (; y > yRef - 6 && y > 0; y--) {
      const b = m.bloco(bx, y - 1, bz);
      // cerca e vidro fino são altos (1,5): bicho não pula por cima
      if (b === 84 || b === 85) return { y: y + 1, agua: false };
      if (SOLIDO[b] || AGUA[b]) return { y, agua: !!AGUA[b] };
    }
    return null;
  }

  criar(especie, x, y, z, { filhote = false, grupo = 0, mae = null } = {}) {
    const r = mae && mae.r !== undefined ? mae.r : Math.random(); // filhote puxa a cor da mãe
    const mod = montarBicho(especie, r, filhote);
    const e = ESPECIES[especie];
    const I = instinto(especie);
    const esc = filhote ? 0.55 : 1;
    if (filhote) mod.grupo.scale.setScalar(esc);
    const b = {
      especie, e, I, ...mod, r, x, y, z, vy: 0, dir: Math.random() * TAU, andando: false,
      timer: 1 + Math.random() * 3, fase: Math.random() * 10, segue: 0, pulo: 0,
      estado: 'vagar', vel: 0, pensa: Math.random() * PENSAR, folego: I.folego, fome: Math.random() * 0.5,
      medo: 0, de: null, alvo: null, filhote, mae, grupoId: grupo, esc, deita: 0, cabX: 0,
      calmo: 0, olhaLuz: 0, luz: null, avisou: 0, mordeu: 0, distJog: 99,
      vidaMax: I.vida ? Math.max(1, Math.round(I.vida * (filhote ? 0.5 : 1))) : 0, golpeEm: 0, golpe: 0,
      empX: 0, empZ: 0, semGolpe: 99, cura: 0, provocado: 0, caindo: 0,
      amor: 0, cria: 0, crescer: filhote ? CRESCER * (0.4 + Math.random() * 0.6) : 0,
    };
    b.vida = b.vidaMax;
    b.grupo.position.set(x, y, z);
    this.cena.add(b.grupo);
    this.lista.push(b);
    return b;
  }

  // Natural 3D: os bichos pequenos (filhotes, cobra, coelho, pintinho e galinha) mais perto de (px, pz), até n,
  // como [x, y, z, raio] para o capim em volta deitar (graficos.pisar). A cobra conta pelo meio do corpo.
  pequenosPerto(px, pz, n) {
    const r = [];
    for (const b of this.lista) {
      if (b.caindo || !(b.filhote || PEQUENOS[b.especie])) continue;
      const d2 = (b.x - px) ** 2 + (b.z - pz) ** 2;
      if (d2 > 30 * 30) continue;
      const ry = b.grupo.rotation.y, atras = b.especie === 'cobra' ? 0.55 : 0;
      r.push([d2, b.x - Math.sin(ry) * atras, b.y, b.z - Math.cos(ry) * atras, b.especie === 'cobra' ? 1.15 : 0.85]);
    }
    r.sort((a, b) => a[0] - b[0]);
    return r.slice(0, n).map((e) => e.slice(1));
  }

  // que lugar é este? (no mundo clássico vem do bioma; perto d'água vira "beira")
  habitat(x, z, y, topo) {
    const bio = this.mundo.biomaEm ? HABITAT_BIOMA[this.mundo.biomaEm(x, z)] : null;
    const agua = [[6, 0], [-6, 0], [0, 6], [0, -6]].some(([dx, dz]) => AGUA[this.mundo.bloco(x + dx, y, z + dz)]);
    if (bio) return agua && (bio === 'prado' || bio === 'floresta' || bio === 'selva' || bio === 'savana') ? 'beira' : bio;
    if (topo === B.AREIA) return 'praia';
    if (topo === B.PEDRA || y > 40) return 'montanha';
    if (agua) return 'beira';
    const r2 = this.mundo.ruido2;
    if (r2 && r2.fbm(x / 90 + 300, z / 90 - 200, 2) > 0.18) return 'floresta';
    return 'prado';
  }

  tentarSpawn(px, py, pz, sol) {
    if (this.lista.length >= MAX || naBrasa(pz) || naCeu(pz)) return; // no Mundo de Brasa não há bicho daqui de cima
    const domesticos = opcoesMundo.animais, selvagens = opcoesMundo.selvagens;
    if (!domesticos && !selvagens) return;
    const ang = Math.random() * TAU, dist = 18 + Math.random() * 16;
    const x = Math.floor(px + Math.cos(ang) * dist), z = Math.floor(pz + Math.sin(ang) * dist);
    const yTopo = this.mundo.chao(x, z);
    const topo = this.mundo.bloco(x, yTopo, z);
    if (!CHAO_BOM.has(topo)) return;
    if (Math.abs(yTopo - py) > 14) return;
    const lugar = this.habitat(x, z, yTopo, topo);
    let predadores = 0;
    for (const b of this.lista) if (b.I.dieta === 'carne' || b.I.presas) predadores++;
    // sorteia uma espécie pelo peso do habitat (quem está acordado agora aparece mais)
    const opcoes = [];
    let soma = 0;
    for (const esp of Object.keys(ESPECIES)) {
      const I = instinto(esp);
      if (I.selvagem ? !selvagens : !domesticos) continue;
      if (I.presas && predadores >= MAX_PREDADORES) continue;
      let p = (I.habitat && I.habitat[lugar]) || 0;
      if (!p) continue;
      if (acordado(I.atividade, sol)) p *= 2;
      opcoes.push([esp, p]); soma += p;
    }
    if (!soma) return;
    let r = Math.random() * soma, esp = opcoes[0][0];
    for (const [k, p] of opcoes) { r -= p; if (r <= 0) { esp = k; break; } }
    const I = instinto(esp);
    const grupo = this.proxGrupo++;
    const n = Math.min(sorteio(I.grupo[0], I.grupo[1]), MAX - this.lista.length);
    for (let i = 0; i < n; i++) {
      const bx = x + 0.5 + (i % 3) * 1.4 - 1.4, bz = z + 0.5 + Math.floor(i / 3) * 1.4;
      const mae = this.criar(esp, bx, yTopo + 1, bz, { grupo });
      if (I.filhotes && Math.random() < I.filhotes[0] && this.lista.length < MAX) {
        const nf = Math.min(sorteio(I.filhotes[1], I.filhotes[2]), MAX - this.lista.length);
        for (let f = 0; f < nf; f++) this.criar(esp, bx + 0.6 * (f + 1), yTopo + 1, bz - 0.6, { filhote: true, grupo, mae });
      }
    }
  }

  // monstros da noite (monstros-regras.js): só no jogo clássico, no escuro, longe de luz e do jogador
  tentarMonstro(px, py, pz, sol, forcar = null) {
    if (!classico() && !forcar) return 0;
    if ((naBrasa(pz) || naCeu(pz)) && !forcar) return 0; // os monstros de lá vêm no próximo passo (os daqui de cima não descem)
    let n = 0;
    for (const b of this.lista) if (b.I.monstro && !b.caindo) n++;
    if (n >= MAX_MONSTROS) return 0;
    const ang = Math.random() * TAU, dist = LONGE_MIN + Math.random() * (LONGE_MAX - LONGE_MIN);
    const x = Math.floor(px + Math.cos(ang) * dist), z = Math.floor(pz + Math.sin(ang) * dist);
    const chao = this.mundo.chao(x, z);
    let y = null;
    if (sol < NOITE && Math.abs(chao - py) <= 14) {
      const topo = this.mundo.bloco(x, chao, z);
      if (SOLIDO[topo] && !AGUA[topo] && topo !== B.FOLHAS) y = chao + 1;
    }
    // dentro das cavernas: um vão de 2 blocos com chão, perto da altura do jogador e bem abaixo da superfície
    if (y === null && py < this.mundo.chao(Math.floor(px), Math.floor(pz)) - 3) {
      for (let dy = -8; dy <= 8 && y === null; dy++) {
        const yy = Math.floor(py) + dy;
        if (yy >= chao - 4) continue;
        if (SOLIDO[this.mundo.bloco(x, yy - 1, z)] && !this.mundo.bloco(x, yy, z) && !this.mundo.bloco(x, yy + 1, z)) y = yy;
      }
    }
    if (y === null || !escuroPara(sol, y, chao)) return 0;
    if (this.luzPerto(x, y, z, SEM_LUZ)) return 0; // a luz espanta: perto de tocha não nasce
    const esp = forcar || qualMonstro(Math.random());
    this.criar(esp, x + 0.5, y, z + 0.5, { grupo: this.proxGrupo++ });
    return 1;
  }

  // o monstro decide: caça o jogador se estiver bravo e perto; o barrento queima no sol
  pensarMonstro(b, { p, sol }, jog) {
    const I = b.I, dist = b.distJog;
    const bx = Math.floor(b.x), bz = Math.floor(b.z), chao = this.mundo.chao(bx, bz);
    if (I.queimaNoSol && sol > 0.05 && b.y >= chao + 0.5) {
      b.queima = (b.queima || 0) + PENSAR;
      this.icone('fogo', b.x + (Math.random() - 0.5) * 0.5, b.y + b.e.alt * 0.7, b.z + (Math.random() - 0.5) * 0.5, 0.6, 0.35);
      if (b.queima > 3) { // virou pó com o sol (sem deixar nada)
        for (let k = 0; k < 4; k++) this.icone('brilho', b.x + (Math.random() - 0.5), b.y + 0.4 + Math.random(), b.z + (Math.random() - 0.5), 0.9, 0.4);
        const i = this.lista.indexOf(b); if (i >= 0) this.remover(i);
        return;
      }
    } else b.queima = 0;
    const bravo = (b.especie !== 'aranha' || aranhaBrava(sol, b.y, chao) || b.provocado > 0) && !(jog.voando && p.y - b.y > 4);
    if (bravo && dist < 20) {
      if (b.estado !== 'atacar' && this.aoAvisar) this.aoAvisar(b);
      b.estado = 'atacar'; b.cacandoGente = true; b.alvo = 'jog'; b.timer = 4;
      return;
    }
    if (b.estado === 'atacar') { b.estado = 'vagar'; b.timer = 2; b.cacandoGente = false; }
    if (b.timer > 0) return;
    if (Math.random() < 0.5) { this.mudar(b, 'vagar', 2 + Math.random() * 3); b.dir += (Math.random() - 0.5) * 2.5; }
    else this.mudar(b, 'parar', 1.5 + Math.random() * 3);
  }

  // ---------- monstros do Mundo de Brasa (monstros-regras.js) ----------
  // nascem lá embaixo em qualquer hora (lá não tem dia), longe do jogador e com limite por perto (tablet fraco).
  // O fagulhão precisa de um salão aberto; o cascudo nasce em bando na areia-cinza.
  tentarMonstroBrasa(px, py, pz, forcar = null) {
    if (!naBrasa(pz) || (!classico() && !forcar)) return 0;
    let n = 0, nf = 0;
    for (const b of this.lista) if (b.I.monstro && !b.caindo) { n++; if (b.I.voa) nf++; }
    if (n >= MAX_BRASA) return 0;
    let esp = forcar || qualMonstroBrasa(Math.random());
    if (esp === 'fagulhao' && nf >= MAX_FAGULHAO) { if (forcar) return 0; esp = 'cascudo'; }
    const ang = Math.random() * TAU, dist = LONGE_MIN + Math.random() * (LONGE_MAX - LONGE_MIN);
    const x = Math.floor(px + Math.cos(ang) * dist), z = Math.floor(pz + Math.sin(ang) * dist);
    if (!naBrasa(z)) return 0;
    const bloco = (a, b, c) => this.mundo.bloco(a, b, c);
    if (esp === 'fagulhao') {
      const y = Math.floor(py) + 2 + Math.floor(Math.random() * 6);
      if (!lugarFagulhao(bloco, x, y, z)) return 0;
      const b = this.criar('fagulhao', x + 0.5, y - 0.5, z + 0.5, { grupo: this.proxGrupo++ });
      b.ninhoY = b.y; b.tiro = 1.5; b.tiros = 0; b.desce = 0;
      return 1;
    }
    const y = lugarCascudo(bloco, x, py, z);
    if (y === null) return 0;
    const grupo = this.proxGrupo++, quantos = Math.min(sorteio(BANDO_CASCUDO[0], BANDO_CASCUDO[1]), MAX_BRASA - n);
    let feitos = 0;
    for (let i = 0; i < quantos; i++) {
      const bx = x + (i === 0 ? 0 : i === 1 ? 2 : -2), bz = z + (i === 0 ? 0 : 1);
      const yy = lugarCascudo(bloco, bx, y, bz);
      if (yy === null) continue;
      this.criar('cascudo', bx + 0.5, yy, bz + 0.5, { grupo });
      feitos++;
    }
    return feitos;
  }

  // dá para ver o jogador daqui? (nenhum bloco sólido no caminho; só olha quando pensa, poucas vezes por segundo)
  linhaLivre(ax, ay, az, bx, by, bz) {
    const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(d / 0.5);
    for (let k = 1; k < n; k++) {
      const t = k / n;
      if (SOLIDO[this.mundo.bloco(Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t), Math.floor(az + (bz - az) * t))]) return false;
    }
    return true;
  }

  // fagulhão: vê o jogador (perto e sem parede no meio) e vai atrás; senão passeia devagar pelo salão
  pensarFagulhao(b, p, jog) {
    const d = Math.hypot(p.x - b.x, p.y + 1 - b.y, p.z - b.z);
    const ve = d < TIRO_LONGE && !(jog.voando && p.y - b.y > 12);
    b.vejo = ve && this.linhaLivre(b.x, b.y + 0.5, b.z, p.x, p.y + 1.5, p.z);
    if (ve && (b.vejo || b.estado === 'atacar' || b.provocado > 0)) {
      if (b.estado !== 'atacar' && this.aoAvisar) this.aoAvisar(b);
      b.estado = 'atacar'; b.cacandoGente = true; b.alvo = 'jog'; b.timer = 4;
      return;
    }
    if (b.estado === 'atacar') { b.estado = 'vagar'; b.cacandoGente = false; b.desce = 0; }
    b.timer -= PENSAR;
    if (b.timer <= 0) { b.timer = 3 + Math.random() * 3; b.dir += (Math.random() - 0.5) * 2.5; b.ninhoY += (Math.random() - 0.5) * 2; }
  }

  // um bloco sólido no corpo do fagulhão (y = baixo do corpo)?
  batePedra(x, y, z) {
    const m = this.mundo, bx = Math.floor(x), bz = Math.floor(z);
    return !!(SOLIDO[m.bloco(bx, Math.floor(y + 0.1), bz)] || SOLIDO[m.bloco(bx, Math.floor(y + 0.95), bz)]);
  }

  // o fagulhão a cada quadro: vai devagar para onde quer ficar, atira e às vezes desce perto para queimar
  voar(b, dt, jog, tempo) {
    const p = jog.pos, I = b.I;
    if (b.provocado > 0) b.provocado -= dt;
    if (b.ninhoY === undefined) { b.ninhoY = b.y; b.tiro = 1.5; b.tiros = 0; b.desce = 0; }
    let tx, ty, tz, vel = b.e.vel;
    if (b.estado === 'atacar') {
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
      b.dir = angulo(dx, dz);
      if (b.desce > 0) {
        // desce até perto do jogador para queimar: é a hora de bater nele com a espada
        b.desce -= dt;
        tx = p.x - (dx / d) * 1.2; tz = p.z - (dz / d) * 1.2; ty = p.y + 0.5; vel = I.corrida * 1.6;
        if (d < 1.7 && Math.abs(p.y + 0.5 - b.y) < 1.6) this.morder(b, jog);
        if (b.desce <= 0) { b.tiros = 0; b.tiro = TIRO_ESPERA; }
      } else {
        // de longe: fica a uns 10 blocos, um pouco mais alto, e joga bolas de fogo
        tx = p.x - (dx / d) * 10; tz = p.z - (dz / d) * 10; ty = p.y + 3; vel = I.corrida * 0.7;
        b.tiro -= dt;
        if (b.tiro <= 0) {
          b.tiro = b.vejo ? TIRO_ESPERA : 0.6;
          if (b.vejo) { this.atirar(b, jog); if (++b.tiros >= TIROS_ANTES_DE_DESCER) b.desce = 5; }
        }
      }
    } else {
      tx = b.x + Math.sin(b.dir) * 3; tz = b.z + Math.cos(b.dir) * 3; ty = b.ninhoY;
    }
    ty = Math.max(ty, NIVEL_LAVA_BRASA + 3); // não desce no mar de lava
    // anda em linha reta até lá; parede no caminho: tenta subir, depois só de lado; senão vira
    const ddx = tx - b.x, ddy = ty - b.y, ddz = tz - b.z, len = Math.hypot(ddx, ddy, ddz);
    b.andando = len > 0.3;
    if (b.andando) {
      const passo = Math.min(len, vel * dt) / len;
      const nx = b.x + ddx * passo, ny = b.y + ddy * passo, nz = b.z + ddz * passo;
      if (!this.batePedra(nx, ny, nz)) { b.x = nx; b.y = ny; b.z = nz; }
      else if (!this.batePedra(b.x, b.y + vel * dt, b.z)) b.y += vel * dt;
      else if (!this.batePedra(nx, b.y, nz)) { b.x = nx; b.z = nz; }
      else { b.dir += Math.PI * (0.5 + Math.random()); b.ninhoY = b.y; }
    }
    // empurrão do golpe (sem gravidade: ele voa)
    if (b.empX || b.empZ) {
      const nx = b.x + b.empX * dt, nz = b.z + b.empZ * dt;
      if (!this.batePedra(nx, b.y, nz)) { b.x = nx; b.z = nz; }
      const f = Math.max(0, 1 - dt * 5);
      b.empX *= f; b.empZ *= f;
      if (Math.abs(b.empX) + Math.abs(b.empZ) < 0.05) b.empX = b.empZ = 0;
    }
    b.vy = 0;
    // desenho: sobe e desce de leve, bate as asas e vira para onde vai
    const atual = b.grupo.rotation.y, delta = ((b.dir - atual + Math.PI * 3) % TAU) - Math.PI;
    b.grupo.rotation.y = atual + delta * Math.min(1, dt * 4);
    const bate = Math.sin(tempo * 7 + b.fase) * 0.45;
    if (b.pernas[0]) b.pernas[0].rotation.z = -(1.25 + bate);
    if (b.pernas[1]) b.pernas[1].rotation.z = 1.25 + bate;
    b.cabeca.rotation.y = Math.sin(tempo * 3 + b.fase) * 0.3;
    b.grupo.position.set(b.x, b.y + Math.sin(tempo * 2 + b.fase) * 0.12, b.z);
    if (b.golpe > 0) { b.golpe = Math.max(0, b.golpe - dt); if (b.golpe <= 0) pintarFerido(b, false); }
  }

  // bola de fogo: sai do fagulhão na direção do peito do jogador (com um pouco de erro)
  atirar(b, jog) {
    const p = jog.pos;
    if (!this.matBola) this.matBola = new THREE.SpriteMaterial({ map: texturaIcone('fogo'), transparent: true, depthWrite: false });
    const ox = b.x, oy = b.y + 0.5, oz = b.z;
    const ax = p.x + (Math.random() - 0.5) * 0.6, ay = p.y + 1.1 + (Math.random() - 0.5) * 0.4, az = p.z + (Math.random() - 0.5) * 0.6;
    const d = Math.hypot(ax - ox, ay - oy, az - oz) || 1;
    const s = new THREE.Sprite(this.matBola);
    s.scale.set(0.55, 0.55, 1);
    s.position.set(ox, oy, oz);
    this.cena.add(s);
    this.bolas.push({ s, x: ox, y: oy, z: oz, vx: (ax - ox) / d * BOLA_VEL, vy: (ay - oy) / d * BOLA_VEL, vz: (az - oz) / d * BOLA_VEL, vida: BOLA_VIDA, dono: b });
    this.som.bicho('bola-fogo', false, b);
  }

  // as bolas voam; batem na pedra e apagam, ou acertam o jogador (queima e empurra)
  moverBolas(dt, jog) {
    const p = jog.pos;
    for (let i = this.bolas.length - 1; i >= 0; i--) {
      const q = this.bolas[i];
      q.vida -= dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.s.position.set(q.x, q.y, q.z);
      const t = 0.5 + Math.sin(q.vida * 20) * 0.06; q.s.scale.set(t, t, 1);
      const acertou = Math.hypot(q.x - p.x, q.z - p.z) < 0.55 && q.y > p.y - 0.2 && q.y < p.y + 1.9;
      const pedra = SOLIDO[this.mundo.bloco(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))];
      if (acertou) {
        const n = Math.hypot(q.vx, q.vz) || 1;
        jog.vel.x += (q.vx / n) * 4; jog.vel.z += (q.vz / n) * 4;
        if (!jog.voando) { jog.vel.y = Math.max(jog.vel.y, 3); jog.noChao = false; }
        if (this.aoMorder) this.aoMorder(q.dono, q.dono.I.danoBola || 1);
      }
      if (acertou || pedra || q.vida <= 0 || Math.hypot(q.x - p.x, q.z - p.z) > 60) this.apagarBola(i, acertou || pedra);
    }
  }
  apagarBola(i, estoura) {
    const q = this.bolas[i];
    this.cena.remove(q.s);
    this.bolas.splice(i, 1);
    if (!estoura) return;
    this.icone('fogo', q.x, q.y, q.z, 0.35, 0.7);
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fumaca(), transparent: true, depthWrite: false }));
      s.position.set(q.x + (Math.random() - 0.5) * 0.5, q.y + (Math.random() - 0.5) * 0.5, q.z + (Math.random() - 0.5) * 0.5);
      s.scale.set(0.3, 0.3, 1);
      this.cena.add(s);
      this.particulas.push({ s, vida: 0.5, v: [(Math.random() - 0.5), 0.8, (Math.random() - 0.5)], g: 0, cresce: 1 });
    }
  }
  apagarBolas() { for (let i = this.bolas.length - 1; i >= 0; i--) this.apagarBola(i, false); }

  // procura um bloco que brilha (lampião, lâmpada acesa) perto: bicho selvagem evita luz de noite
  luzPerto(x, y, z, r) {
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    for (let dy = -2; dy <= 3; dy++) for (let dz = -r; dz <= r; dz += 1) for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dz * dz > r * r) continue;
      const q = this.mundo.bloco(bx + dx, by + dy, bz + dz);
      if (BRILHO[q] > 0 || EMITE[q] > 0) return { x: bx + dx + 0.5, z: bz + dz + 0.5 };
    }
    return null;
  }

  atualizar(dt, jog, tempo, tempoDia = 0.3) {
    const p = jog.pos;
    const sol = opcoesMundo.cicloDia === false ? 1 : Math.sin(tempoDia * TAU);
    const noite = sol < -0.15;
    this.tempoSpawn -= dt;
    if (this.tempoSpawn <= 0) { this.tempoSpawn = 1.5; this.tentarSpawn(p.x, p.y, p.z, sol); this.tentarMonstro(p.x, p.y, p.z, sol); this.tentarMonstroBrasa(p.x, p.y, p.z); }
    // uivo de lobo ao longe, de noite (lobos uivam para chamar a matilha)
    if (noite && dt > 0) {
      this.tempoUivo -= dt;
      if (this.tempoUivo <= 0) {
        this.tempoUivo = 35 + Math.random() * 40;
        const lobo = this.lista.find((b) => b.especie === 'lobo' && b.distJog > 12);
        if (lobo) this.som.em(lobo, () => this.som.bicho('uivo'), 90);
      }
    }
    // de vez em quando um bicho perto "fala" (a vaca muge, a galinha cacareja), de onde ele está
    if (dt > 0) {
      this.tempoVoz = (this.tempoVoz ?? 4) - dt;
      if (this.tempoVoz <= 0) {
        this.tempoVoz = 5 + Math.random() * 9;
        const perto = this.lista.filter((b) => b.distJog < 22 && !b.caindo && b.estado !== 'dormir' && b.estado !== 'atacar');
        if (perto.length) { const b = perto[Math.floor(Math.random() * perto.length)]; this.som.bicho(b.e.som, false, b); }
      }
    }
    this._px = p.x; this._pz = p.z;
    const ctx = { p, sol, noite };
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const b = this.lista[i];
      // a vez de um bicho pode tirar outros da lista (o jogador desmaiou e os bravos foram embora): pula o que sumiu
      if (!b) continue;
      const dx = p.x - b.x, dz = p.z - b.z;
      const dist = Math.hypot(dx, dz);
      b.distJog = dist;
      if (dist > 60) { this.remover(i); continue; }
      if (dist > 40) { b.grupo.visible = false; continue; }
      b.grupo.visible = true;
      if (dt <= 0) continue; // pausado
      if (b.caindo > 0) { this.tombar(b, dt, i); continue; }
      b.pensa -= dt;
      if (b.pensa <= 0) { b.pensa = PENSAR * (0.8 + Math.random() * 0.4); this.pensar(b, ctx, jog); }
      if (!this.lista.includes(b)) continue;
      if (b.I.voa) { this.voar(b, dt, jog, tempo); continue; } // fagulhão: anda no ar
      this.agir(b, dt, jog);
      if (!this.lista.includes(b)) continue; // virou caça
      this.mover(b, dt);
      this.animar(b, dt, tempo);
      if (b.tosada) this.lanCresce(b, dt);
    }

    if (dt > 0) this.moverBolas(dt, jog);

    // partículas (corações etc.)
    for (let i = this.particulas.length - 1; i >= 0; i--) {
      const q = this.particulas[i];
      q.vida -= dt;
      if (q.v) { q.s.position.x += q.v[0] * dt; q.s.position.y += q.v[1] * dt; q.s.position.z += q.v[2] * dt; q.v[1] -= q.g * dt; }
      else q.s.position.y += dt * 0.9;
      if (q.cresce) q.s.scale.multiplyScalar(1 + q.cresce * dt);
      q.s.material.opacity = Math.min(1, q.vida * 1.5);
      if (q.vida <= 0) { this.cena.remove(q.s); q.s.material.dispose(); this.particulas.splice(i, 1); }
    }
  }

  mudar(b, estado, timer) { b.estado = estado; b.timer = timer; }

  // olhar em volta e decidir o que fazer (roda poucas vezes por segundo)
  pensar(b, { p, sol, noite }, jog) {
    const I = b.I;
    if (I.voa) { this.pensarFagulhao(b, p, jog); return; }
    if (I.monstro) { this.pensarMonstro(b, { p, sol }, jog); return; }
    const dist = b.distJog;
    const ativo = acordado(I.atividade, sol);
    const voando = jog.voando && p.y - b.y > 4; // lá do alto o bicho nem liga
    b.fome = Math.min(1, b.fome + PENSAR / (I.dieta === 'erva' ? 999 : 90));

    // de noite o bicho selvagem procura luz por perto (fogo e lâmpadas afastam)
    if (I.selvagem && noite) {
      b.olhaLuz -= PENSAR;
      if (b.olhaLuz <= 0) { b.olhaLuz = 1; b.luz = this.luzPerto(b.x, b.y, b.z, 6); }
    } else b.luz = null;

    // olha os outros bichos: predador mais perto, centro do bando, filhotes
    let pred = null, dPred = I.alerta;
    let cx = 0, cz = 0, nb = 0, filhoteAmeacado = false;
    for (const o of this.lista) {
      if (o === b || o.caindo) continue;
      const ox = o.x - b.x, oz = o.z - b.z;
      const d = Math.abs(ox) + Math.abs(oz);
      if (d > 24) continue;
      if (o.I.presas && o.I.presas.includes(b.especie) && !b.filhote) {
        const dd = Math.hypot(ox, oz);
        // presa foge do predador que está caçando, ou de qualquer um que chegue perto demais
        const limite = o.estado === 'cacar' ? I.alerta : I.alerta * 0.5;
        if (dd < limite && dd < dPred) { pred = o; dPred = dd; }
      }
      if (o.especie === b.especie && o.grupoId === b.grupoId && !o.filhote) { cx += o.x; cz += o.z; nb++; }
      if (o.mae === b && I.defende && Math.hypot(p.x - o.x, p.z - o.z) < I.defende && !voando) filhoteAmeacado = true;
    }

    // ---- 1. fugir (medo ainda valendo) ----
    if (b.estado === 'fugir' && b.medo > 0) {
      if (b.de === 'jog') b.dir = angulo(b.x - p.x, b.z - p.z);
      else if (b.de && b.de.x !== undefined) b.dir = angulo(b.x - b.de.x, b.z - b.de.z);
      b.dir += (Math.random() - 0.5) * (b.especie === 'coelho' ? 1.6 : 0.4); // coelho foge em zigue-zague
      return;
    }
    // ---- 2. luz de noite: o selvagem se afasta ----
    if (b.luz && b.estado !== 'fugir') { this.fugir(b, b.luz, 3); return; }
    // ---- 3. filhote: segue a mãe e faz o que ela faz ----
    if (b.filhote) {
      const m = b.mae;
      if (!m || !this.lista.includes(m)) b.mae = null; // órfão: segue a vida sozinho
      else {
        const dm = Math.hypot(m.x - b.x, m.z - b.z);
        if (m.estado === 'fugir') { b.estado = 'fugir'; b.medo = m.medo; b.de = m.de; return; }
        if (dm > 2.5) { b.estado = 'seguirMae'; b.dir = angulo(m.x - b.x, m.z - b.z); return; }
        b.estado = m.estado === 'dormir' || m.estado === 'repousar' ? m.estado : m.estado === 'pastar' ? 'pastar' : 'parar';
        return;
      }
    }
    // ---- 3b. apaixonado: procura um par da mesma espécie e chega perto ----
    if (b.amor > 0 && !pred) {
      let par = null, dp = 10;
      for (const o of this.lista) {
        if (o === b || o.especie !== b.especie || o.filhote || o.caindo || !(o.amor > 0)) continue;
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < dp) { dp = d; par = o; }
      }
      if (par) {
        if (dp < 1.2 + b.e.raio * 2) { this.cruzar(b, par); return; }
        b.estado = 'irPar'; b.dir = angulo(par.x - b.x, par.z - b.z); return;
      }
    }
    // ---- 3c. jogador segurando trigo: os que comem trigo vão atrás (e não fogem dele) ----
    if (((this.trigoNaMao && comeEsse(b.especie, B.TRIGO, this.comidaClassica)) || (this.sementesNaMao && comeEsse(b.especie, SEMENTES, this.comidaClassica))) && dist < 10 && !pred && !voando && b.estado !== 'fugir') {
      this.mudar(b, 'seguir', 1); return;
    }
    // ---- 4. presa com predador por perto: foge e avisa o bando ----
    if (pred) { this.fugir(b, pred, 4, true); return; }

    // ---- 5. gente chegando perto ----
    const calmo = b.calmo > 0;
    if (b.estado === 'avisar' || b.estado === 'atacar') {
      // se o jogador se afastou (ou saiu voando), o bicho se acalma
      b.defendendo = filhoteAmeacado;
      const longe = Math.max(I.territorio || 0, filhoteAmeacado ? I.defende : 0, 3) * 1.5 + 1;
      const segueBravo = b.estado === 'atacar' && (b.cacandoGente || b.provocado > 0) && dist < 18;
      if (voando || (dist > longe && !segueBravo)) { this.mudar(b, 'vagar', 2); b.calmo = 6; b.cacandoGente = false; }
      return;
    }
    if (!voando) {
      // mãe defendendo filhotes, ou bicho de território surpreendido de perto
      b.defendendo = filhoteAmeacado;
      const irrita = (filhoteAmeacado || (I.territorio && dist < I.territorio)) && !calmo;
      if (irrita && b.estado !== 'recuar') {
        this.mudar(b, 'avisar', I.naoPersegue ? 1.2 : 2.6); b.alvo = 'jog';
        this.som.bicho(b.e.som, true, b);
        if (this.aoAvisar) this.aoAvisar(b);
        return;
      }
      // fome demais à noite, longe de luz: o lobo e a onça podem espreitar o jogador
      if (I.cacaGente && noite && b.fome > 0.92 && dist < 16 && !calmo && b.estado !== 'recuar' && !b.filhote && opcoesMundo.selvagensMachucam) {
        b.estado = 'atacar'; b.cacandoGente = true; b.alvo = 'jog'; b.timer = 6;
        if (this.aoAvisar) this.aoAvisar(b);
        return;
      }
      // distância de fuga (dormindo deixa chegar mais perto); coelho primeiro congela
      const fuga = b.estado === 'dormir' ? I.fuga * 0.5 : I.fuga;
      if (fuga && dist < fuga && b.estado !== 'recuar' && b.segue <= 0) { this.fugir(b, 'jog', 3 + Math.random() * 2, true); return; }
      if (I.congela && dist < I.congela && b.estado !== 'fugir') { b.estado = 'congelar'; b.timer = 1; return; }
    }
    if (b.estado === 'recuar' || b.estado === 'comer' || b.estado === 'descansar') return;
    // ---- 6. cachorro que ganhou carinho segue o jogador ----
    if (b.segue > 0) { b.estado = 'seguir'; return; }
    // ---- 7. dormir fora da hora de atividade ----
    // (os de crepúsculo só repousam deitados no meio do dia/da noite, atentos: não dormem pesado)
    if (!ativo) {
      const modo = I.atividade === 'crepusculo' ? 'repousar' : 'dormir';
      if (b.estado !== modo) this.mudar(b, modo, 8 + Math.random() * 10);
      return;
    }
    if (b.estado === 'repousar' && b.timer > 0) return;
    if (b.estado === 'dormir' && b.timer > 0 && b.fome < 0.9) return; // ainda acordando devagar
    // ---- 8. predador com fome caça ----
    if (I.presas && b.fome > 0.55 && !b.filhote) {
      if (b.estado === 'cacar' && b.alvo && this.lista.includes(b.alvo)) return;
      let presa = null, dp = 22;
      for (const o of this.lista) {
        if (o.filhote || !I.presas.includes(o.especie)) continue;
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < dp) { dp = d; presa = o; }
      }
      if (presa) {
        b.estado = 'cacar'; b.alvo = presa; b.folego = I.folego;
        // matilha: os lobos do mesmo grupo caçam juntos
        for (const o of this.lista) if (o !== b && o.grupoId === b.grupoId && o.especie === b.especie && !o.filhote && o.estado !== 'fugir') { o.estado = 'cacar'; o.alvo = presa; o.folego = I.folego; }
        return;
      }
    }
    // ---- 9. curioso: chega perto para olhar ----
    if (I.curioso && !calmo && dist < 10 && dist > 3 && b.estado !== 'curioso' && Math.random() < I.curioso * PENSAR * 0.5) {
      this.mudar(b, 'curioso', 4 + Math.random() * 4); return;
    }
    // ---- 10. rotina: pastar, passear, parar (o bando fica junto) ----
    if (b.timer > 0 && (b.estado === 'vagar' || b.estado === 'pastar' || b.estado === 'parar' || b.estado === 'curioso')) {
      if (nb && b.estado === 'vagar') {
        const mx = cx / nb, mz = cz / nb;
        if (Math.hypot(mx - b.x, mz - b.z) > 5) b.dir = angulo(mx - b.x, mz - b.z) + (Math.random() - 0.5) * 0.6;
      }
      return;
    }
    const r = Math.random();
    const come = I.dieta !== 'carne' ? 0.4 : 0;
    if (r < come) this.mudar(b, 'pastar', 3 + Math.random() * 5);
    else if (r < come + 0.35) { this.mudar(b, 'vagar', 2 + Math.random() * 4); b.dir += (Math.random() - 0.5) * 2.5; }
    else this.mudar(b, 'parar', 1.5 + Math.random() * 3);
    // pastar e forragear matam a fome dos que comem planta
    if (b.estado === 'pastar' && I.dieta !== 'carne') b.fome = Math.max(0, b.fome - 0.3);
  }

  fugir(b, de, segundos, alarme = false) {
    b.estado = 'fugir'; b.medo = segundos; b.de = de;
    b.dir = de === 'jog' ? angulo(b.x - this._px, b.z - this._pz) : angulo(b.x - de.x, b.z - de.z);
    // capivara: foge para a água mais perto
    if (b.I.foge_agua) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU, ax = Math.floor(b.x + Math.sin(a) * 7), az = Math.floor(b.z + Math.cos(a) * 7);
        if (AGUA[this.mundo.bloco(ax, Math.floor(b.y) - 1, az)] || AGUA[this.mundo.bloco(ax, Math.floor(b.y), az)]) { b.dir = a; b.paraAgua = true; break; }
      }
    }
    if (!alarme) return;
    // grito de alarme: o bando todo foge junto
    for (const o of this.lista) {
      if (o === b || o.especie !== b.especie || o.estado === 'fugir') continue;
      if (Math.abs(o.x - b.x) + Math.abs(o.z - b.z) < 12) { o.estado = 'fugir'; o.medo = segundos; o.de = de; o.dir = b.dir + (Math.random() - 0.5) * 0.5; }
    }
  }

  // o que fazer a cada quadro com a decisão tomada (velocidade, direção, caçar, morder)
  agir(b, dt, jog) {
    const I = b.I, p = jog.pos;
    b.timer -= dt;
    if (b.calmo > 0) b.calmo -= dt;
    if (b.segue > 0) b.segue -= dt;
    if (b.provocado > 0) b.provocado -= dt;
    if (b.amor > 0) { b.amor -= dt; if (Math.random() < dt * 1.5) this.icone('coracao', b.x, b.y + b.e.alt * b.esc + 0.3, b.z, 1, 0.3); }
    if (b.cria > 0) b.cria -= dt;
    if (b.filhote && b.crescer > 0) { b.crescer -= dt; if (b.crescer <= 0) this.virarAdulto(b); }
    // ferido: sem apanhar por um tempo, vai sarando sozinho
    b.semGolpe += dt;
    if (b.vida < b.vidaMax && b.semGolpe > 15) { b.cura += dt; if (b.cura >= 5) { b.cura = 0; b.vida = Math.min(b.vidaMax, b.vida + 1); } }
    let vel = 0;
    switch (b.estado) {
      case 'fugir':
        b.medo -= dt;
        vel = b.folego > 0 ? I.corrida : b.e.vel * 1.5;
        b.folego -= dt;
        if (b.medo <= 0) { b.estado = 'vagar'; b.timer = 1; b.paraAgua = false; }
        break;
      case 'seguirMae': vel = b.mae ? Math.max(b.e.vel * 1.5, b.mae.vel) : b.e.vel; break;
      case 'irPar': vel = b.e.vel * 1.2; break;
      case 'seguir': {
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
        b.dir = angulo(dx, dz);
        vel = d > 3 ? b.e.vel * (d > 6 ? 2.4 : 1) : 0;
        break;
      }
      case 'curioso': {
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
        b.dir = angulo(dx, dz);
        vel = d > 3.2 ? b.e.vel * 0.8 : 0;
        if (b.timer <= 0) { b.estado = 'vagar'; b.timer = 2; b.calmo = 10; }
        break;
      }
      case 'vagar': vel = b.e.vel; break;
      case 'avisar': {
        // fica parado encarando, rosnando (é a hora de se afastar)
        b.dir = angulo(p.x - b.x, p.z - b.z);
        if (b.timer <= 0) {
          const limite = I.bote || Math.max(I.territorio ? I.territorio * 1.3 : 0, b.defendendo ? I.defende * 1.2 : 0);
          if (b.distJog < limite) { b.estado = 'atacar'; b.timer = I.naoPersegue ? 0.6 : 3; }
          else b.timer = 1.2; // continua avisando enquanto o jogador estiver perto
          if (I.naoPersegue && b.estado !== 'atacar') this.som.bicho(b.e.som, true, b);
        }
        break;
      }
      case 'atacar': {
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
        b.dir = angulo(dx, dz);
        vel = I.naoPersegue ? (d < 2 ? 3 : 0) : I.corrida;
        if (d < 1.1 + b.e.raio * b.esc && Math.abs(p.y - b.y) < 1.8) this.morder(b, jog);
        else if (b.timer <= 0) { b.estado = 'recuar'; b.timer = 3; b.calmo = 8; b.cacandoGente = false; }
        break;
      }
      case 'recuar':
        b.dir = angulo(b.x - p.x, b.z - p.z);
        vel = b.e.vel * 1.4;
        if (b.timer <= 0) { b.estado = 'vagar'; b.timer = 2; }
        break;
      case 'cacar': {
        const a = b.alvo;
        if (!a || a.caindo || !this.lista.includes(a)) { b.estado = 'vagar'; b.alvo = null; b.timer = 1; break; }
        const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
        b.dir = angulo(dx, dz);
        // espreita devagar e dispara no fim (o fôlego acaba rápido nos felinos)
        const perto = d < (I.corrida > 5.3 ? 7 : 12);
        vel = perto && b.folego > 0 ? I.corrida : b.e.vel * 0.7;
        if (perto) b.folego -= dt;
        if (b.folego <= 0) { b.estado = 'descansar'; b.timer = 6; b.alvo = null; break; }
        if (d < b.e.raio + a.e.raio + 0.3) this.pegar(b, a);
        break;
      }
      case 'comer': case 'descansar':
        if (b.timer <= 0) { b.estado = 'dormir'; b.timer = 10; }
        break;
      case 'congelar':
        if (b.timer <= 0) b.estado = 'vagar';
        break;
      default: break; // parar, pastar, dormir
    }
    if (b.estado !== 'fugir' && b.estado !== 'cacar' && b.folego < I.folego) b.folego = Math.min(I.folego, b.folego + dt * 0.5);
    b.vel = vel;
  }

  // mordida/bicada/empurrão no jogador; depois o bicho recua (assim é na natureza: avisa, avança e sai)
  morder(b, jog) {
    const agora = performance.now();
    if (agora - b.mordeu < 1500) return;
    b.mordeu = agora;
    // monstro: empurra, machuca e continua atrás (só existe no jogo clássico)
    if (b.I.monstro) {
      const dx = jog.pos.x - b.x, dz = jog.pos.z - b.z, n = Math.hypot(dx, dz) || 1;
      jog.vel.x += (dx / n) * 5; jog.vel.z += (dz / n) * 5;
      if (!jog.voando) { jog.vel.y = Math.max(jog.vel.y, 4); jog.noChao = false; }
      this.som.bicho(b.e.som, true, b);
      if (this.aoMorder) this.aoMorder(b, b.I.dano || 0);
      return;
    }
    // "Animais podem machucar" desligado: o bicho só avisa e vai embora (sem empurrão nem susto)
    if (!opcoesMundo.selvagensMachucam) { b.estado = 'recuar'; b.timer = 3; b.calmo = 10; b.cacandoGente = false; return; }
    const dx = jog.pos.x - b.x, dz = jog.pos.z - b.z, n = Math.hypot(dx, dz) || 1;
    jog.vel.x += (dx / n) * 6; jog.vel.z += (dz / n) * 6;
    if (!jog.voando) { jog.vel.y = Math.max(jog.vel.y, 5); jog.noChao = false; }
    this.som.bicho(b.e.som, true, b);
    b.estado = 'recuar'; b.timer = 3; b.calmo = 10; b.cacandoGente = false; b.fome = Math.max(0, b.fome - 0.2);
    if (this.aoMorder) this.aoMorder(b, b.I.dano || 0);
  }

  // fim da corrida de caça: na maioria das vezes a presa escapa
  pegar(pred, presa) {
    const I = pred.I;
    let chance = I.sucesso || 0.3;
    for (const o of this.lista) if (o !== pred && o.alvo === presa && o.estado === 'cacar') chance += 0.1; // matilha ajuda
    const pegou = Math.random() < chance;
    if (pegou) {
      // sem nada feio: a presa some numa nuvenzinha e o predador fica satisfeito
      for (let k = 0; k < 3; k++) this.icone('brilho', presa.x + (Math.random() - 0.5), presa.y + 0.3 + Math.random() * 0.5, presa.z + (Math.random() - 0.5), 0.8 + k * 0.15, 0.35);
      const i = this.lista.indexOf(presa);
      if (i >= 0) this.remover(i);
      for (const o of this.lista) if (o.alvo === presa) { o.alvo = null; o.estado = 'comer'; o.timer = 5; o.fome = 0; }
    } else {
      // escapou: dá um pique e o predador desiste por um tempo
      this.fugir(presa, pred, 5, true);
      presa.folego = presa.I.folego;
      for (const o of this.lista) if (o.alvo === presa) { o.alvo = null; o.estado = 'descansar'; o.timer = 8; o.fome = Math.max(0.3, o.fome - 0.2); }
    }
    if (this.aoCacar) this.aoCacar(pred, presa, pegou);
  }

  mover(b, dt) {
    const vel = b.vel;
    b.andando = vel > 0.01;
    if (b.andando) {
      const nx = b.x + Math.sin(b.dir) * vel * dt, nz = b.z + Math.cos(b.dir) * vel * dt;
      const s = this.chao(nx, nz, b.y);
      const altura = s ? s.y - b.y : -99;
      const podeAgua = b.e.nada || b.estado === 'seguir' || b.paraAgua || b.estado === 'fugir' && b.I.foge_agua;
      if (this.cabe(b, nx, nz, s, podeAgua, b.empT > 0 && b.vy !== 0 ? 0.05 : 1.05)) { // voando do empurrão não sobe degrau
        b.x = nx; b.z = nz;
        if (altura > 0.05 && b.vy <= 0 && b.y <= Math.floor(b.y) + 0.01) b.vy = 6;
      } else if (b.estado !== 'seguir' && b.estado !== 'atacar') {
        // bateu: tenta outro caminho (fugindo vira menos, para não voltar na direção do perigo)
        b.dir += (b.estado === 'fugir' ? 0.9 : Math.PI * (0.5 + Math.random())) * (Math.random() < 0.5 ? 1 : -1);
        if (b.estado === 'vagar') b.timer = Math.min(b.timer, 1 + Math.random() * 2);
      }
      if (b.e.pula && b.vy === 0) b.vy = vel > 2 ? 5 : 4;
    }
    // empurrão do golpe (vai perdendo força)
    if (b.empT > 0) b.empT -= dt;
    if (b.empX || b.empZ) {
      const nx = b.x + b.empX * dt, nz = b.z + b.empZ * dt;
      if (this.cabe(b, nx, nz, this.chao(nx, nz, b.y), false, 0.05)) { b.x = nx; b.z = nz; } // empurrão não sobe parede
      const f = Math.max(0, 1 - dt * 5);
      b.empX *= f; b.empZ *= f;
      if (Math.abs(b.empX) + Math.abs(b.empZ) < 0.05) b.empX = b.empZ = 0;
    }
    // gravidade
    const s = this.chao(b.x, b.z, b.y);
    // sem chão conhecido (pedaço ainda carregando ou buraco fundo): fica onde está em vez de cair pelo mundo
    const piso = s ? s.y - (s.agua ? 0.45 : 0) : b.y;
    b.vy -= 20 * dt;
    b.y += b.vy * dt;
    if (b.y <= piso) { b.y = piso; b.vy = 0; }
  }

  // dá para o bicho ficar em (nx, nz)? (degrau de até 1 bloco, sem parede, água só se puder)
  cabe(b, nx, nz, s, podeAgua, degrau = 1.05) {
    if (!s) return false;
    const altura = s.y - b.y;
    const alto = b.e.alt * b.esc > 1;
    return altura <= degrau && altura > -3 && (!s.agua || podeAgua) && !SOLIDO[this.mundo.bloco(Math.floor(nx), Math.floor(s.y), Math.floor(nz))]
      && !SOLIDO[this.mundo.bloco(Math.floor(nx), Math.floor(s.y) + (alto ? 1 : 0), Math.floor(nz))];
  }

  animar(b, dt, tempo) {
    const dorme = b.estado === 'dormir' || b.estado === 'descansar' || b.estado === 'comer' || b.estado === 'repousar';
    b.deita += ((dorme ? 1 : 0) - b.deita) * Math.min(1, dt * 3);
    const corre = b.vel > b.e.vel * 1.6;
    b.fase += dt * (b.andando ? (corre ? 16 : 9) : 0);
    const balanco = b.andando ? Math.sin(b.fase) * (corre ? 0.9 : 0.6) : 0;
    b.pernas.forEach((pe, k) => { pe.rotation.x = (k % 2 === (k < 2 ? 0 : 1) ? 1 : -1) * balanco * (1 - b.deita) + (k < 2 ? -1.3 : 1.3) * b.deita; });
    // cabeça: baixa pastando, alta e firme em alerta, encostada dormindo
    let cab;
    if (b.estado === 'pastar') cab = 0.75 + Math.sin(tempo * 3 + b.fase) * 0.08;
    else if (b.estado === 'avisar' || b.estado === 'congelar') cab = b.estado === 'avisar' && b.I.dieta !== 'erva' ? 0.25 : -0.2;
    else if (dorme) cab = 0.45;
    else if (b.andando) cab = corre ? 0.15 : 0;
    else cab = Math.sin(tempo * 1.3 + b.fase) * 0.15 + 0.1;
    b.cabX += (cab - b.cabX) * Math.min(1, dt * 6);
    b.cabeca.rotation.x = b.cabX;
    // virar para onde vai
    const atual = b.grupo.rotation.y;
    let alvo = b.dir;
    if (b.especie === 'cobra' && b.andando) alvo += Math.sin(b.fase * 0.6) * 0.35; // serpenteia
    const delta = ((alvo - atual + Math.PI * 3) % TAU) - Math.PI;
    b.grupo.rotation.y = atual + delta * Math.min(1, dt * 6);
    // deitado: o corpo desce até quase o chão
    const desce = b.pernas.length ? b.pernas[0].position.y * 0.7 * b.deita * b.esc : 0;
    // avisando: tremidinha de raiva (rosnado, chocalho)
    const treme = b.estado === 'avisar' ? Math.sin(tempo * 40) * 0.03 : 0;
    // Natural 3D: no declive o chão desenhado é mais baixo que o bloco; as patas descem até ele (só o desenho)
    let rente = 0;
    if (this.mundo.suave && b.vy === 0) { const h = this.mundo.alturaVisual(b.x, b.y, b.z); if (h !== null && h < b.y) rente = h - b.y; }
    b.pesY = (b.pesY ?? 0) + (rente - (b.pesY ?? 0)) * Math.min(1, dt * 10);
    b.grupo.position.set(b.x + treme, b.y - desce + b.pesY, b.z);
    // golpe: fica vermelho por meio segundo (como no clássico)
    if (b.golpe > 0) { b.golpe = Math.max(0, b.golpe - dt); if (b.golpe <= 0) pintarFerido(b, false); }
    // zzz de quem dorme perto do jogador
    if (b.estado === 'dormir' && b.distJog < 14) {
      b.zzz = (b.zzz || Math.random() * 3) - dt;
      if (b.zzz <= 0) { b.zzz = 3.5; this.icone('sono', b.x, b.y + b.e.alt * b.esc + 0.3, b.z, 1.6, 0.35); }
    }
  }

  remover(i) {
    const b = this.lista[i];
    this.cena.remove(b.grupo);
    b.grupo.traverse((o) => o.geometry && o.geometry.dispose());
    this.lista.splice(i, 1);
  }

  limpar() { for (let i = this.lista.length - 1; i >= 0; i--) this.remover(i); this.apagarBolas(); }

  // depois de desmaiar: os bichos bravos vão embora
  acalmar() {
    this.apagarBolas();
    for (let i = this.lista.length - 1; i >= 0; i--) {
      const b = this.lista[i];
      if (b.estado === 'avisar' || b.estado === 'atacar' || b.estado === 'recuar' || b.cacandoGente) this.remover(i);
      else if (b.I.selvagem) b.calmo = 20;
    }
  }

  // retorna o bicho atingido pelo raio e a distância
  atingir(o, dir, max) {
    let melhor = null, tm = max;
    for (const b of this.lista) {
      if (!b.grupo.visible) continue;
      if (b.caindo) continue;
      const r = b.e.raio * b.esc + 0.15;
      const min = [b.x - r, b.y, b.z - r], mx = [b.x + r, b.y + b.e.alt * b.esc, b.z + r];
      let t0 = 0, t1 = tm;
      const O = [o.x, o.y, o.z], D = [dir.x, dir.y, dir.z];
      let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(D[a]) < 1e-8) { if (O[a] < min[a] || O[a] > mx[a]) { ok = false; break; } continue; }
        let ta = (min[a] - O[a]) / D[a], tb = (mx[a] - O[a]) / D[a];
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < tm) { tm = t0; melhor = b; }
    }
    return melhor ? { bicho: melhor, t: tm } : null;
  }

  // toque: bicho de fazenda ganha carinho; bicho do mato se assusta com o "barulho" e vai embora
  carinho(b) {
    // segurar o dedo/botão repete o toque a cada 260 ms: sem esse intervalo
    // (e sem exigir o pé no chão) cada toque somava outro pulo e o bicho saía voando
    const agora = performance.now();
    if (b.ultimoCarinho && agora - b.ultimoCarinho < 700) return false;
    b.ultimoCarinho = agora;
    if (b.I.selvagem) { this.espantar(b); return false; }
    this.som.bicho(b.e.som, false, b);
    b.andando = false; b.timer = 2; b.calmo = 30;
    if (b.estado === 'fugir' || b.estado === 'dormir' || b.estado === 'avisar' || b.estado === 'atacar') { b.estado = 'parar'; b.medo = 0; }
    if (b.vy === 0) b.vy = 3.5; // pulinho de alegria só saindo do chão
    if (b.e.segue) b.segue = 90;
    for (let k = 0; k < 4; k++) this.icone('coracao', b.x + (Math.random() - 0.5) * 0.8, b.y + b.e.alt * b.esc + 0.2 + k * 0.25, b.z + (Math.random() - 0.5) * 0.8, 1.2 + k * 0.2);
    return true;
  }

  // tesoura (como no clássico): a ovelha fica sem lã (o corpo afina) até a lã crescer de novo, comendo o capim
  // (aqui: 1 a 2 min depois). Devolve true quando tosou.
  tosar(b) {
    if (b.especie !== 'ovelha' || b.filhote || b.tosada) return false;
    b.tosada = 60 + Math.random() * 60;
    const corpo = b.grupo.children[0];
    if (corpo) corpo.scale.set(0.74, 0.8, 0.86);
    this.som.bicho(b.e.som, false, b);
    return true;
  }
  lanCresce(b, dt) {
    if (!b.tosada) return;
    b.tosada -= dt;
    if (b.tosada > 0) return;
    b.tosada = 0;
    const corpo = b.grupo.children[0];
    if (corpo) corpo.scale.set(1, 1, 1);
  }

  // trigo da mão (no clássico, sementes para a galinha): o adulto descansado fica apaixonado; o filhote cresce um pouco mais rápido (10%).
  // Devolve true quando comeu (aí gasta 1 trigo).
  alimentar(b, item = B.TRIGO) {
    if (!comeEsse(b.especie, item, this.comidaClassica) || b.caindo) return false;
    if (b.filhote) {
      b.crescer -= CRESCER * 0.1;
    } else {
      if (b.amor > 0 || b.cria > 0) return false; // já apaixonado, ou descansando da última cria
      b.amor = AMOR;
    }
    b.calmo = 30; b.medo = 0; b.timer = 2;
    if (b.estado === 'fugir' || b.estado === 'dormir') b.estado = 'parar';
    this.som.bicho(b.e.som, false, b);
    for (let k = 0; k < 5; k++) this.icone('coracao', b.x + (Math.random() - 0.5) * 0.8, b.y + b.e.alt * b.esc + 0.2 + k * 0.22, b.z + (Math.random() - 0.5) * 0.8, 1.3 + k * 0.2, 0.4);
    if (b.filhote && b.crescer <= 0) this.virarAdulto(b);
    return true;
  }

  // dois apaixonados juntos: nasce um filhote entre eles (puxa a cor da mãe) e os pais descansam
  cruzar(a, b) {
    a.amor = 0; b.amor = 0; a.cria = ESPERA_CRIA; b.cria = ESPERA_CRIA;
    a.estado = 'parar'; b.estado = 'parar'; a.timer = 3; b.timer = 3;
    if (this.lista.length >= MAX_COM_CRIAS) return null;
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    const f = this.criar(a.especie, x, Math.max(a.y, b.y), z, { filhote: true, grupo: a.grupoId, mae: a });
    f.crescer = CRESCER;
    this.som.bicho(a.e.som, false, a);
    for (let k = 0; k < 7; k++) this.icone('coracao', x + (Math.random() - 0.5) * 1.2, f.y + 0.8 + k * 0.2, z + (Math.random() - 0.5) * 1.2, 1.5 + k * 0.15, 0.45);
    if (this.aoNascer) this.aoNascer(f);
    return f;
  }

  // o filhote cresceu: troca o modelo pelo de adulto (mesma cor)
  virarAdulto(b) {
    if (!b.filhote) return;
    const mod = montarBicho(b.especie, b.r, false);
    this.cena.remove(b.grupo);
    b.grupo.traverse((o) => o.geometry && o.geometry.dispose());
    Object.assign(b, mod);
    b.filhote = false; b.esc = 1; b.mae = null; b.crescer = 0;
    b.vidaMax = b.I.vida ? Math.max(1, Math.round(b.I.vida)) : 0; b.vida = b.vidaMax;
    b.grupo.position.set(b.x, b.y, b.z);
    this.cena.add(b.grupo);
  }

  // "xô!": o selvagem foge do jogador (como na vida real: fazer barulho e parecer grande afasta)
  espantar(b) {
    this.som.em(b, () => this.som.tom(300, 0.12, { tipo: 'square', vol: 0.15, ate: 520 }));
    this.icone('pata', b.x, b.y + b.e.alt * b.esc + 0.3, b.z, 1, 0.4);
    b.calmo = 25; b.cacandoGente = false; b.alvo = null;
    b.folego = b.I.folego;
    this.fugir(b, 'jog', 6, true);
    // a mãe leva os filhotes junto
    for (const o of this.lista) if (o.mae === b) { o.estado = 'fugir'; o.medo = 6; o.de = 'jog'; }
  }

  // golpe do jogador (segurar o dedo, ou clicar no computador). dano em meios corações (mão 0,5; espada de madeira 2...).
  // Como no clássico: depois de um golpe o bicho fica meio segundo vermelho e não leva outro;
  // é jogado para trás (para longe de quem bateu) e um pouco para cima, mesmo se já estava no ar.
  // critico = golpe caindo de um pulo (vale 1,5x e solta estrelinhas).
  // Devolve 'caiu' quando a vida acaba, true quando acertou, false quando ainda não dá.
  bater(b, dano = 1, { critico = false, empurrao = 1 } = {}) {
    if (b.caindo || !this.lista.includes(b)) return false;
    const agora = performance.now();
    if (agora - b.golpeEm < INVULNERAVEL) return false;
    b.golpeEm = agora; b.semGolpe = 0; b.cura = 0;
    const dx = b.x - this._px, dz = b.z - this._pz, n = Math.hypot(dx, dz) || 1;
    empurrao *= b.I.firme || 1; // o cascudo é pesado: quase não sai do lugar
    b.empX = (dx / n) * EMPURRAO * empurrao; b.empZ = (dz / n) * EMPURRAO * empurrao;
    // como no clássico, o golpe só levanta o bicho que está no chão (no ar não dá para ir jogando ele para cima
    // golpe após golpe até sair de um buraco de 2 blocos)
    if (b.vy === 0) b.vy = EMPURRAO_CIMA * Math.min(1, 0.5 + empurrao * 0.5);
    b.empT = 0.8;
    b.golpe = VERMELHO;
    pintarFerido(b, true);
    const topo = b.y + b.e.alt * b.esc;
    if (critico) for (let k = 0; k < 6; k++) this.icone('estrela', b.x + (Math.random() - 0.5) * 0.9, topo - Math.random() * 0.5, b.z + (Math.random() - 0.5) * 0.9, 0.5, 0.22);
    // o cachorro é de estimação: não se machuca, só chora e sai correndo
    if (!b.vidaMax) { this.som.em(b, () => this.som.tom(900, 0.18, { tipo: 'sine', vol: 0.2, ate: 600 })); b.segue = 0; this.fugir(b, 'jog', 4); return true; }
    b.vida -= dano * (critico ? 1.5 : 1);
    this.som.bicho(b.e.som, true, b);
    if (b.vida <= 0.001) { this.cair(b); return 'caiu'; }
    this.reagir(b);
    return true;
  }

  // apanhou: cada bicho faz o que faria na natureza
  reagir(b) {
    const I = b.I, rev = I.revida || 'foge';
    b.calmo = 0; b.cacandoGente = false; b.segue = 0;
    const mae = I.defende && this.lista.some((o) => o.mae === b);
    const bando = this.lista.filter((o) => o !== b && !o.caindo && !o.filhote && o.especie === b.especie && o.grupoId === b.grupoId && Math.hypot(o.x - b.x, o.z - b.z) < 14);
    let enfrenta = mae || rev === 'sempre' || (rev === 'bando' && bando.length > 0) || (rev === 'bote' && b.distJog < (I.bote || 1.5) + 1);
    if (b.vida <= b.vidaMax * 0.34 && !mae && !I.monstro) enfrenta = false; // ferido demais: foge para salvar a pele (monstro não foge)
    if (b.filhote) enfrenta = false;
    if (!enfrenta) {
      b.folego = I.folego;
      this.fugir(b, 'jog', 6, true);
      for (const o of this.lista) if (o.mae === b) { o.estado = 'fugir'; o.medo = 6; o.de = 'jog'; }
      // filhote apanhou: a mãe vem defender
      if (b.filhote && b.mae && !b.mae.caindo && this.lista.includes(b.mae) && b.mae.I.defende) this.enfrentar(b.mae);
      return;
    }
    this.enfrentar(b);
    if (rev === 'bando') for (const o of bando) this.enfrentar(o); // a matilha (ou a boiada) vem junto
  }

  enfrentar(b) {
    b.estado = 'atacar'; b.alvo = 'jog'; b.medo = 0; b.calmo = 0;
    b.timer = b.I.naoPersegue ? 0.6 : 4; b.provocado = 8; b.mordeu = 0;
    if (this.aoAvisar) this.aoAvisar(b, true);
  }

  // a vida acabou: tomba de lado e some (tombar); o bando foge, os filhotes ficam por conta própria
  cair(b) {
    b.caindo = 1.1; b.estado = 'caido'; b.vel = 0; b.alvo = null; b.empX *= 0.4; b.empZ *= 0.4;
    for (const o of this.lista) {
      if (o.mae === b) { o.mae = null; o.estado = 'fugir'; o.medo = 6; o.de = 'jog'; }
      else if (o !== b && o.especie === b.especie && !o.I.monstro && o.estado !== 'atacar' && Math.hypot(o.x - b.x, o.z - b.z) < 12) this.fugir(o, 'jog', 6);
      if (o.alvo === b) { o.alvo = null; o.estado = 'vagar'; o.timer = 1; }
    }
    b.golpe = 0; pintarFerido(b, true); // fica vermelho até sumir
  }

  // como no clássico: vermelho, tomba de lado em 1 s e some numa fumacinha; o que ele deixa cai no chão nessa hora
  tombar(b, dt, i) {
    b.caindo -= dt;
    b.grupo.rotation.z = Math.min(1, (1.1 - b.caindo) / 0.5) * (Math.PI / 2);
    this.mover(b, dt);
    b.grupo.position.set(b.x, b.y, b.z);
    if (b.caindo > 0) return;
    const alt = b.e.alt * b.esc;
    for (let k = 0; k < 7; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fumaca(), transparent: true, depthWrite: false }));
      const t = 0.25 + Math.random() * 0.2;
      s.position.set(b.x + (Math.random() - 0.5) * 0.8, b.y + 0.15 + Math.random() * alt * 0.6, b.z + (Math.random() - 0.5) * 0.8);
      s.scale.set(t, t, 1);
      this.cena.add(s);
      this.particulas.push({ s, vida: 0.55 + Math.random() * 0.25, v: [(Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2], g: 0, cresce: 0.9 });
    }
    this.remover(i);
    if (this.aoCair) this.aoCair(b);
  }

  // ícone flutuante (coração do carinho, emotes dos jogadores)
  icone(nome, x, y, z, vida = 1.6, escala = 0.45) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaIcone(nome), transparent: true, depthWrite: false }));
    s.position.set(x, y, z);
    s.scale.set(escala, escala, 1);
    this.cena.add(s);
    this.particulas.push({ s, vida });
  }

  // compatibilidade: aceita nome de ícone ou emoji antigo; ignora o que não conhece
  emoji(e, x, y, z, vida, escala) {
    const nome = nomeEmote(e);
    if (nome) this.icone(nome, x, y, z, vida, escala);
  }
}
