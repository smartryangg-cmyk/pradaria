// Portal do Céu Partido no jogo (as regras puras estão em ceu-regras.js).
// - olho-do-céu jogado (usar com ele na mão, sem mirar moldura): voa na direção do santuário escondido mais perto
//   e o aviso diz a distância; em cima do santuário avisa para cavar. Jogar não gasta o olho.
// - olho-do-céu na moldura do santuário: encaixa (gasta 1). Com as 12 molduras cheias o vão 3x3 vira portal.
// - entrar no portal do céu atravessa na hora (como no clássico): do santuário para a ilha do meio do Céu;
//   do portal de volta (no meio da ilha) para a cama ou o começo do mundo.
// - cair no vazio do Céu mata (main.js, pelo jogador.js aoVazio).
// Online a sala confere tudo (sala-worker 'ceu-encaixar', 'ceu-ir'); sem internet o aparelho faz sozinho.
import * as THREE from '../vendor/three.module.min.js';
import {
  MOLDURA, MOLDURA_OLHO, PORTAL_CEU, ITEM_OLHO, CHEGADA, naCeu, santuarioEm, molduras, vaoSantuario, molduraCompleta, apontar,
} from './ceu-regras.js';
import { naBrasa } from './brasa-regras.js';

export function criarPortalCeu(j) {
  // j: { mundo(), jog(), sala(), classico(), sobrev(), mercado, aviso, som, cena, teleportar(x,y,z,yaw,txt), volta() -> [x,y,z], voltou() }
  let indo = false, olho = null;
  const limite = () => j.mundo().limite || null;
  const semente = () => j.mundo().semente;

  // ---------------------------------------------------------------- jogar o olho
  // o olho que voa: um desenho só (sprite), feito uma vez
  function malhaOlho() {
    if (olho) return olho;
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d');
    g.fillStyle = '#c8e4ec'; g.beginPath(); g.ellipse(8, 8, 7, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7a3ad0'; g.beginPath(); g.arc(8, 8, 3.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0c0614'; g.fillRect(7.3, 5, 1.4, 6);
    g.fillStyle = '#f4ecff'; g.fillRect(9, 5.5, 1, 1);
    const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(0.45, 0.45, 0.45); s.visible = false;
    j.cena.add(s);
    olho = { s, t: 0, de: null, dir: null };
    return olho;
  }

  function jogarOlho() {
    const jog = j.jog();
    if (!jog) return false;
    if (!j.classico()) { j.aviso('O olho-do-céu só funciona no mundo clássico', 2200, 'estrela'); return true; }
    if (naCeu(jog.pos.z) || naBrasa(jog.pos.z)) { j.aviso('O olho-do-céu não acha nada aqui. Jogue lá em cima', 2400, 'estrela'); return true; }
    const a = apontar(semente(), jog.pos.x, jog.pos.z, limite());
    if (!a) { j.aviso('O olho-do-céu não acha nenhum santuário', 2200, 'estrela'); return true; }
    const o = malhaOlho();
    o.t = 0; o.de = new THREE.Vector3(jog.pos.x, jog.pos.y + 1.5, jog.pos.z);
    o.dir = a.embaixo ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(a.dx, 0, a.dz);
    o.s.visible = true;
    j.som.tom(660, 0.35, { tipo: 'sine', vol: 0.18, ate: 990 });
    if (a.embaixo) j.aviso('O santuário está bem embaixo de você! Cave para baixo', 3200, 'estrela');
    else j.aviso(`O olho voou para lá: o santuário fica a uns ${Math.max(10, Math.round(a.dist / 10) * 10)} blocos`, 3200, 'estrela');
    return true;
  }
  function animarOlho(dt) {
    if (!olho || !olho.s.visible) return;
    olho.t += dt;
    const t = olho.t, p = olho.de.clone();
    if (olho.dir.y < 0) p.y -= t * 1.6; // descendo: o santuário está embaixo
    else { p.addScaledVector(olho.dir, t * 8); p.y += Math.min(t, 0.8) * 4; }
    olho.s.position.copy(p);
    if (t > 1.6) olho.s.visible = false;
  }

  // ---------------------------------------------------------------- encaixar o olho na moldura
  function encaixar(x, y, z) {
    const m = j.mundo(), sala = j.sala();
    if (!j.classico()) return false;
    const s = santuarioEm(semente(), x, z, limite());
    if (!s || !molduras(s).some((c) => c[0] === x && c[1] === y && c[2] === z)) return false;
    if (m.bloco(x, y, z) !== MOLDURA) { j.aviso('Essa moldura já tem olho', 1600, 'estrela'); return true; }
    if (j.sobrev() && j.mercado.ligado && (j.mercado.qtd(ITEM_OLHO) | 0) < 1) { j.aviso('Acabou o olho-do-céu! Crie mais na bancada', 2000, 'estrela'); return true; }
    j.som.tom(520, 0.25, { tipo: 'sine', vol: 0.2, ate: 780 });
    // online quem grava (e gasta o olho) é a sala: o bloco chega para todos como 'bloco'
    if (sala) { sala.enviar({ t: 'ceu-encaixar', x, y, z }); return true; }
    if (j.sobrev() && j.mercado.ligado && !j.mercado.mexer({ t: 'olho' })) return true;
    m.definir(x, y, z, MOLDURA_OLHO);
    if (molduraCompleta(s, (a, b, c) => m.bloco(a, b, c))) {
      for (const [a, b, c] of vaoSantuario(s)) m.definir(a, b, c, PORTAL_CEU);
      acendeu();
    } else {
      const falta = molduras(s).filter(([a, b, c]) => m.bloco(a, b, c) !== MOLDURA_OLHO).length;
      j.aviso(`Olho encaixado! Faltam ${falta}`, 1800, 'estrela');
    }
    return true;
  }
  function acendeu() {
    j.som.tom(180, 1.4, { tipo: 'sawtooth', vol: 0.2, ate: 720 });
    j.aviso('O portal do céu acendeu! Pule dentro dele', 3000, 'estrela');
  }
  // um bloco chegou da sala: se foi o portal do santuário acendendo perto de mim, avisa
  function blocoDaSala(x, y, z, b) {
    if (b !== PORTAL_CEU || naCeu(z)) return;
    const jog = j.jog();
    if (jog && Math.hypot(jog.pos.x - x, jog.pos.z - z) < 24 && !avisouEm(x, z)) acendeu();
  }
  let ultimoAviso = '';
  function avisouEm(x, z) { const s = santuarioEm(semente(), x, z, limite()), k = s ? s.x + ',' + s.z : ''; if (k === ultimoAviso) return true; ultimoAviso = k; return false; }

  // com o olho na mão: na moldura encaixa; senão joga. true = usou
  function usarOlho(h) {
    if (h && (h.b === MOLDURA || h.b === MOLDURA_OLHO) && encaixar(h.x, h.y, h.z)) return true;
    return jogarOlho();
  }

  // ---------------------------------------------------------------- atravessar
  function quadro(dt) {
    animarOlho(dt);
    const jog = j.jog(), m = j.mundo();
    if (!jog || !m || indo || !j.classico()) return;
    const x = Math.floor(jog.pos.x), y = Math.floor(jog.pos.y + 0.2), z = Math.floor(jog.pos.z);
    const py = m.bloco(x, y, z) === PORTAL_CEU ? y : m.bloco(x, y + 1, z) === PORTAL_CEU ? y + 1 : -1;
    if (py < 0) return;
    atravessar(x, py, z);
  }
  function atravessar(x, y, z) {
    const ida = !naCeu(z), sala = j.sala();
    const para = ida ? [CHEGADA[0] + 0.5, CHEGADA[1], CHEGADA[2] + 0.5] : j.volta();
    j.som.tom(120, 1.4, { tipo: 'sine', vol: 0.25, ate: 880 });
    if (sala) {
      indo = true;
      sala.enviar({ t: 'ceu-ir', x, y, z, volta: ida ? undefined : para.map((v) => Math.round(v * 100) / 100) });
      setTimeout(() => { indo = false; }, 8000); // a sala não respondeu: deixa tentar de novo
      return;
    }
    chegar(para, ida);
  }
  function chegar(p, ida) {
    const jog = j.jog();
    j.teleportar(p[0], p[1], p[2], ida ? 0 : (jog ? jog.yaw : 0), null); // chega olhando para o meio da ilha
    j.aviso(ida ? 'Céu Partido! Cuidado com o vazio: cair lá é o fim. Vença a Mariposa-Rainha para acender o portal de volta' : 'Você voltou do Céu Partido', 4000, ida ? 'estrela' : 'casa');
    if (!ida && j.voltou) j.voltou(); // a primeira volta depois de vencer o chefe mostra os créditos (main.js)
  }
  // resposta da sala ao 'ceu-ir'
  function recebeu(msg) {
    indo = false;
    if (Array.isArray(msg.p)) chegar(msg.p, !!msg.ceu);
  }
  // caiu no vazio sem a vida ligada (criativo): volta para a ilha do meio
  function salvarDoVazio() { chegar([CHEGADA[0] + 0.5, CHEGADA[1], CHEGADA[2] + 0.5], true); }

  return { usarOlho, jogarOlho, encaixar, quadro, recebeu, blocoDaSala, salvarDoVazio };
}
