// Mariposa-Rainha no jogo: o desenho, o voo, o raio de cura dos cristais, o pó, a barra de vida e a vitória.
// As regras (vida, cura, voo, golpe) estão em mariposa-regras.js.
// - Só aparece no Céu Partido de um mundo clássico, até ser vencida (o estado fica guardado por mundo:
//   sem internet no aparelho; online na sala, o mesmo chefe para todos).
// - Bater: mirar nela (segurar/clicar, ou tocar) com a mão ou uma arma, como num bicho. Ela só fica ao alcance
//   quando mergulha e fica baixa soltando o pó; o pó machuca quem está embaixo dela.
// - Os cristais em cima dos pilares curam ela (um raio de luz do cristal mais perto até ela): suba e quebre.
// - Vencida: muita experiência, o portal de volta acende no meio da ilha e um ovo (o troféu) fica na borda.
// Desenho leve: umas poucas peças de modelos.js (corpo, asas que batem e olhos que brilham).
import * as THREE from '../vendor/three.module.min.js';
import { caixa, bola, juntar, matModelo, contornar } from './modelos.js';
import { CX, CZ } from './mundo.js';
import {
  VIDA_MAX, R_CORPO, CICLO, voo, noPo, DANO_PO, ESPERA_PO, cristaisVivos, cristalMaisPerto, estadoNovo, normalizarEstado,
  vidaAgora, fixar, golpear, portalDaVitoria, OVO, XP_CHEFE,
} from './mariposa-regras.js';
import { naCeu, CRISTAL, MEIO_CEU, R_ILHA } from './ceu-regras.js';

export function criarMariposa(j) {
  // j: { mundo(), jog(), sala(), classico(), cena, som, aviso, ferir(n), dificuldade(), mercado, chave() }
  let est = estadoNovo();        // vida, quando, vencida
  let carregado = '';            // a chave do mundo cujo estado está em est
  let offset = 0;                // online: relógio da sala menos o meu (ms)
  let pediu = 0;                 // online: já pediu o estado da sala desde que chegou no Céu
  let vivos = -1, contarEm = 0;   // cristais que sobraram (conta a cada meio segundo)
  let desenho = null, ovo = null, raio = null, po = null;
  let poEm = 0, avisouChegada = false, morrendo = -1, tMorte = 0, alvos = new Map(), bateuEm = -9;
  let barra = null;

  const agoraMs = () => Date.now() + (j.sala() ? offset : 0);
  const relogio = () => agoraMs() / 1000;
  const semente = () => j.mundo().semente;
  const ativo = () => { const jog = j.jog(), m = j.mundo(); return !!(jog && m && m.gen && j.classico() && naCeu(jog.pos.z)); };

  // ---------------------------------------------------------------- guardar (sem internet)
  function carregar() {
    const k = j.chave();
    if (k === carregado) return;
    carregado = k; est = estadoNovo(); offset = 0; pediu = 0; morrendo = -1; vivos = -1; alvos.clear(); avisouChegada = false;
    if (j.sala()) return; // online quem sabe é a sala ('mariposa-ver')
    try { est = normalizarEstado(JSON.parse(localStorage.getItem(k) || 'null')); } catch {}
  }
  function salvar() {
    if (j.sala()) return;
    try { localStorage.setItem(carregado, JSON.stringify(est)); } catch {}
  }

  // ---------------------------------------------------------------- os cristais
  // o bloco em (x, y, z) sem gerar pedaço novo: pedaço carregado, senão o que alguém mudou, senão o cristal do terreno
  function pega(x, y, z) {
    const m = j.mundo(), cx = Math.floor(x / CX), cz = Math.floor(z / CZ);
    const i = (x - cx * CX) + (z - cz * CZ) * CX + y * CX * CZ;
    const c = m.pegarChunk(cx, cz, false);
    if (c) return c.dados[i];
    const ed = m.edicoes.get(cx + ',' + cz);
    return ed && ed.has(i) ? ed.get(i) : CRISTAL;
  }
  function contar() {
    const l = cristaisVivos(semente(), pega);
    if (l.length !== vivos) {
      if (vivos >= 0) fixar(est, agoraMs(), vivos); // a cura até aqui conta com os cristais de antes
      if (vivos >= 0 && l.length < vivos && !est.vencida) {
        j.som.tom(1200, 0.5, { tipo: 'triangle', vol: 0.22, ate: 300 });
        j.aviso(l.length ? `Cristal quebrado! Sobraram ${l.length}` : 'Todos os cristais quebrados! Agora ela não se cura mais', 2600, 'estrela');
      }
      vivos = l.length; salvar();
    }
    return l;
  }

  // ---------------------------------------------------------------- o desenho
  function montar() {
    if (desenho) return desenho;
    const g = new THREE.Group();
    const malha = (geo) => { const m = new THREE.Mesh(geo, matModelo); return contornar(m); };
    // corpo: tórax peludo, barriga listrada e cabeça (frente = +z)
    const CORPO = 0x6e5694, LISTRA = 0xa98bd0, PELO = 0xeee2ff;
    const corpo = malha(juntar([
      bola(0.95, CORPO, 0, 0, 0.4, 1, 0.95, 1.2),
      bola(0.8, PELO, 0, 0.15, 0.9, 1.05, 0.8, 0.7),
      bola(0.75, CORPO, 0, -0.1, -1.1, 0.9, 0.85, 1.6),
      caixa(1.25, 0.25, 0.3, LISTRA, 0, 0, -0.8, 0), caixa(1.1, 0.22, 0.28, LISTRA, 0, -0.05, -1.5, 0),
      bola(0.6, CORPO, 0, 0.05, 1.75),
      caixa(0.08, 0.08, 1.3, PELO, 0.3, 0.75, 2.4, 0), caixa(0.08, 0.08, 1.3, PELO, -0.3, 0.75, 2.4, 0),
      caixa(0.5, 0.06, 0.3, PELO, 0.38, 1.0, 3.0, 0), caixa(0.5, 0.06, 0.3, PELO, -0.38, 1.0, 3.0, 0),
    ]));
    g.add(corpo);
    // olhos que brilham (não recebem luz: acesos mesmo de noite)
    const matOlho = new THREE.MeshBasicMaterial({ color: 0xffd84a });
    for (const s of [1, -1]) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), matOlho); o.position.set(s * 0.42, 0.18, 2.1); g.add(o); }
    // asas: um pivô em cada lado do corpo, batendo (a de cima maior, a de baixo menor; manchas escuras e um "olho")
    const ASA = 0xdccdf5, BORDA = 0x8a70b0, MANCHA = 0x4d3a68, OLHO = 0xf0d070;
    const asa = (s) => {
      const p = new THREE.Group();
      p.add(malha(juntar([
        caixa(4.6, 0.08, 2.6, ASA, s * 2.5, 0, 0.9, 0), caixa(4.2, 0.1, 0.35, BORDA, s * 2.7, 0.02, 2.2, 0),
        caixa(3.0, 0.08, 2.2, ASA, s * 1.8, 0, -1.4, 0), caixa(2.6, 0.1, 0.3, BORDA, s * 1.9, 0.02, -2.5, 0),
        caixa(0.9, 0.12, 0.9, MANCHA, s * 3.0, 0.03, 0.9, 0), caixa(0.45, 0.14, 0.45, OLHO, s * 3.0, 0.04, 0.9, 0),
        caixa(0.6, 0.12, 0.6, MANCHA, s * 1.7, 0.03, -1.4, 0),
      ])));
      p.position.set(s * 0.6, 0.35, 0.2);
      g.add(p);
      return p;
    };
    const asaE = asa(1), asaD = asa(-1);
    g.visible = false;
    j.cena.add(g);
    // o raio de luz do cristal até ela (um cilindro fino que brilha, esticado entre os dois)
    const geoR = new THREE.CylinderGeometry(0.09, 0.09, 1, 6, 1, true); geoR.translate(0, 0.5, 0);
    raio = new THREE.Mesh(geoR, new THREE.MeshBasicMaterial({ color: 0xf1ddff, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    raio.visible = false; raio.frustumCulled = false;
    j.cena.add(raio);
    // o pó (uns poucos pontos caindo embaixo dela)
    const N = 36, pos = new Float32Array(N * 3), fase = new Float32Array(N);
    for (let i = 0; i < N; i++) fase[i] = Math.random();
    const geoP = new THREE.BufferGeometry(); geoP.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    po = new THREE.Points(geoP, new THREE.PointsMaterial({ color: 0xe8d9a8, size: 0.3, transparent: true, opacity: 0.85, depthWrite: false }));
    po.visible = false; po.frustumCulled = false; po.userData.fase = fase;
    j.cena.add(po);
    desenho = { g, asaE, asaD, bate: 0, ultimo: null };
    return desenho;
  }
  // o ovo da Mariposa-Rainha: o troféu de quem venceu, na borda da bacia do portal de volta
  function montarOvo() {
    if (ovo) return ovo;
    ovo = contornar(new THREE.Mesh(juntar([
      bola(0.42, 0xeee2ff, 0, 0.55, 0, 1, 1.35, 1),
      caixa(0.22, 0.2, 0.06, 0x8a6fae, 0.12, 0.7, 0.38, 0), caixa(0.16, 0.16, 0.06, 0x8a6fae, -0.18, 0.4, 0.38, 0),
    ]), matModelo));
    ovo.position.set(OVO[0], OVO[1], OVO[2]);
    ovo.visible = false;
    j.cena.add(ovo);
    return ovo;
  }

  // ---------------------------------------------------------------- a barra de vida no alto da tela
  function mostrarBarra(v) {
    if (!barra) barra = document.querySelector('#chefe');
    if (!barra) return;
    const ver = v !== null;
    if (barra.hidden === ver) { barra.hidden = !ver; document.body.classList.toggle('com-chefe', ver); }
    if (ver) barra.querySelector('i').style.width = Math.max(0, Math.min(100, (v / VIDA_MAX) * 100)).toFixed(1) + '%';
  }

  // ---------------------------------------------------------------- todo quadro
  function quadro(dt) {
    if (!ativo()) { esconder(); return; }
    carregar();
    const jog = j.jog(), sala = j.sala(), agora = agoraMs();
    if (sala && !pediu) { pediu = 1; sala.enviar({ t: 'mariposa-ver' }); }
    if (agora - contarEm > 500 || contarEm > agora) { contarEm = agora; contar(); }
    montarOvo().visible = est.vencida && morrendo < 0;
    if (est.vencida && morrendo < 0) { esconder(true); return; }
    const d = montar();
    // sem internet ela mergulha em cima de quem está na ilha; online o lugar é sorteado (o mesmo para todos)
    const t = morrendo >= 0 ? tMorte : relogio();
    let alvo = null;
    if (!sala) {
      // o lugar do mergulho fica decidido quando ela começa a descer (onde a pessoa estava naquela hora)
      const n = Math.floor(t / CICLO), v0 = voo(semente(), t);
      if (!alvos.has(n) && v0.fase !== 'roda') {
        alvos.clear();
        alvos.set(n, Math.hypot(jog.pos.x, jog.pos.z - MEIO_CEU) < R_ILHA - 4 ? [jog.pos.x, v0.alvo[1], jog.pos.z] : null);
      }
      alvo = alvos.get(n) || null;
    }
    const v = voo(semente(), t, alvo);
    let p = v.p;
    // caindo: sobe rodando e some
    if (morrendo >= 0) {
      morrendo += dt;
      const u = Math.min(1, morrendo / 3);
      d.g.rotation.y += dt * 6;
      d.g.position.y += dt * 4;
      d.g.scale.setScalar(Math.max(0.05, 1 - u));
      if (u >= 1) { morrendo = -1; d.g.visible = false; }
      po.visible = raio.visible = false;
      mostrarBarra(null);
      return;
    }
    if (!avisouChegada) { avisouChegada = true; j.aviso('A Mariposa-Rainha guarda o Céu! Os cristais em cima dos pilares curam ela: suba e quebre', 5000, 'estrela'); }
    d.g.visible = true;
    // vira para onde está indo
    if (d.ultimo) {
      const dx = p[0] - d.ultimo[0], dz = p[2] - d.ultimo[2];
      if (dx * dx + dz * dz > 1e-5) {
        const alvoY = Math.atan2(dx, dz);
        let dif = alvoY - d.g.rotation.y; dif = Math.atan2(Math.sin(dif), Math.cos(dif));
        d.g.rotation.y += dif * Math.min(1, dt * 4);
      }
    }
    d.ultimo = p;
    d.g.position.set(p[0], p[1], p[2]);
    d.g.rotation.x = v.fase === 'desce' ? 0.35 : v.fase === 'sobe' ? -0.25 : 0; // mergulhando, inclina
    // asas: batem devagar voando em roda, rápido quando está baixa
    d.bate += dt * (v.fase === 'baixa' ? 9 : v.fase === 'desce' ? 3 : 5);
    const ang = Math.sin(d.bate) * (v.fase === 'desce' ? 0.25 : 0.7);
    d.asaE.rotation.z = ang; d.asaD.rotation.z = -ang;
    const vid = vidaAgora(est, agora, vivos);
    // levou golpe: dá um pulinho
    const pulo = agora / 1000 - bateuEm < 0.2 ? 1.08 : 1;
    d.g.scale.setScalar(pulo);
    // raio de cura do cristal mais perto (só quando ela não está cheia ou tem cristal)
    const lista = vivos ? cristaisVivos(semente(), pega) : [];
    const c = cristalMaisPerto(lista, p);
    if (c && vid < VIDA_MAX) {
      const a = new THREE.Vector3(c[0] + 0.5, c[1] + 0.6, c[2] + 0.5), b = new THREE.Vector3(p[0], p[1], p[2]);
      const dir = b.clone().sub(a), l = dir.length();
      raio.position.copy(a); raio.scale.set(1, l, 1);
      raio.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      raio.material.opacity = 0.55 + Math.sin(agora / 90) * 0.2;
      raio.visible = true;
    } else raio.visible = false;
    // o pó: só quando está baixa
    po.visible = v.fase === 'baixa';
    if (po.visible) {
      const arr = po.geometry.attributes.position.array, f = po.userData.fase;
      for (let i = 0; i < f.length; i++) {
        f[i] = (f[i] + dt * 0.6) % 1;
        const a = i * 2.39996, r = 0.6 + ((i * 0.37) % 1) * 3;
        arr[i * 3] = p[0] + Math.cos(a + f[i]) * r; arr[i * 3 + 1] = p[1] - 0.3 - f[i] * 4; arr[i * 3 + 2] = p[2] + Math.sin(a + f[i]) * r;
      }
      po.geometry.attributes.position.needsUpdate = true;
      // machuca quem está embaixo
      poEm -= dt;
      if (poEm <= 0 && noPo(p, [jog.pos.x, jog.pos.y, jog.pos.z])) {
        poEm = ESPERA_PO;
        const df = j.dificuldade();
        j.ferir(Math.max(1, Math.round(DANO_PO * (df === 'facil' ? 0.5 : df === 'dificil' ? 1.5 : 1))));
      }
    }
    mostrarBarra(vid);
  }
  function esconder(manterOvo = false) {
    if (desenho && morrendo < 0) desenho.g.visible = false;
    if (raio) raio.visible = false;
    if (po) po.visible = false;
    if (ovo && !manterOvo) ovo.visible = false;
    mostrarBarra(null);
    if (!manterOvo && !ativo()) { pediu = 0; avisouChegada = false; }
  }

  // ---------------------------------------------------------------- a mira e o golpe
  // o raio da mira (o, dir) pega nela? (uma bola em volta do corpo) -> { t } ou null
  const tmp = new THREE.Vector3();
  function atingir(o, dir, max) {
    if (!desenho || !desenho.g.visible || est.vencida || morrendo >= 0) return null;
    tmp.copy(desenho.g.position).sub(o);
    const t = tmp.dot(dir);
    if (t < 0 || t > max + R_CORPO) return null;
    const d2 = tmp.lengthSq() - t * t;
    return d2 <= R_CORPO * R_CORPO ? { t: Math.max(0, t - R_CORPO * 0.5) } : null;
  }
  function bater(dano) {
    if (est.vencida || !(dano > 0)) return false;
    bateuEm = agoraMs() / 1000;
    j.som.tom(240, 0.18, { tipo: 'square', vol: 0.22, ate: 140 });
    const sala = j.sala();
    if (sala) { sala.enviar({ t: 'mariposa-golpe', d: Math.round(dano * 100) / 100 }); return true; }
    if (golpear(est, dano, agoraMs(), vivos)) vencer(true);
    salvar();
    return true;
  }
  // ela caiu (aqui no aparelho, ou a sala avisou). euFiz: sem internet, este aparelho acende o portal e dá a experiência
  function vencer(euFiz) {
    est.vencida = true; est.v = 0;
    const d = montar();
    morrendo = 0; tMorte = relogio(); d.g.visible = true;
    j.som.tom(300, 2.2, { tipo: 'sawtooth', vol: 0.25, ate: 60 });
    setTimeout(() => j.som.tom(440, 1.6, { tipo: 'sine', vol: 0.22, ate: 880 }), 1400);
    if (euFiz) {
      const m = j.mundo();
      for (const [x, y, z, b] of portalDaVitoria()) m.definir(x, y, z, b);
      if (j.mercado.ligado && j.mercado.op.fome) j.mercado.enviar({ t: 'chefe' }, true);
    }
    const xp = j.mercado.ligado && j.mercado.op.fome ? ` +${XP_CHEFE} de experiência.` : '';
    j.aviso(`A Mariposa-Rainha caiu!${xp} O portal de volta acendeu no meio da ilha`, 6000, 'estrela');
    salvar();
  }
  // a sala mandou o estado ({ v, cristais, vencida, agora })
  function recebeu(msg) {
    carregar();
    if (Number.isFinite(msg.agora)) offset = msg.agora - Date.now();
    const antes = est.vencida;
    est = normalizarEstado({ v: msg.v, em: agoraMs(), vencida: msg.vencida === true });
    if (msg.vencida && !antes && ativo() && pediu) {
      // caiu agora (eu estava vendo): a animação e o aviso
      if (desenho && desenho.g.visible) vencer(false);
    }
  }
  // para os testes e a tela: vida agora (null = sem chefe aqui)
  function vida() { return est.vencida ? 0 : vidaAgora(est, agoraMs(), vivos); }

  return { quadro, atingir, bater, recebeu, vida, vencida: () => { carregar(); return est.vencida; }, get cristais() { return vivos; }, get raioVisivel() { return !!(raio && raio.visible); }, get ovoVisivel() { return !!(ovo && ovo.visible); }, get visivel() { return !!(desenho && desenho.g.visible); }, get estado() { return est; }, posicao: () => (desenho ? desenho.g.position.clone() : null) };
}
