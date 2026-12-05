// Portal do Mundo de Brasa no jogo (as regras puras estão em brasa-regras.js).
// - acender: isqueiro dentro de uma moldura de obsidiana (vão de 2x3 até 21x21) enche o vão de portal
// - atravessar: ficar ESPERA_PORTAL segundos dentro do portal leva para o outro lado (Brasa <-> lá em cima);
//   do outro lado usa o portal que já existe perto, ou faz um novo (moldura + degrau)
// - a moldura quebrada apaga o portal
// Online a sala confere tudo (sala-worker 'portal-acender', 'portal-ir', 'portal-criar'); sem internet o
// aparelho faz sozinho.
import {
  PORTAL, acharVao, vaoEm, molduraNova, lugarDeChegada, paraBrasa, paraCima, naBrasa, ESPERA_PORTAL, LARG, ALTURA_VAO,
  RAIO_BUSCA_BRASA, RAIO_BUSCA_CIMA, LARG_MAX, ALTURA_MAX_VAO,
} from './brasa-regras.js';
import { ALT, CX, CZ } from './mundo.js';
import { naCeu } from './ceu-regras.js';

const FOGO = 222;

export function criarPortal(j) {
  // j: { mundo(), jog(), sala(), classico(), aviso, som, teleportar(x,y,z,yaw) }
  let dentro = 0, esperandoSair = false, indo = false;

  const bloco = (x, y, z) => j.mundo().bloco(x, y, z);
  const vazio = (b) => b === 0 || b === FOGO;

  // isqueiro em (x,y,z): se for o vão de uma moldura, acende o portal. true = virou portal (não acende fogo)
  function acender(x, y, z) {
    if (!j.classico()) return false;
    if (naCeu(z)) return false; // o portal da Brasa não acende no Céu Partido (como no clássico)
    const v = acharVao(bloco, x, y, z, vazio);
    if (!v) return false;
    const m = j.mundo(), sala = j.sala();
    for (const c of v.celulas) m.definir(c[0], c[1], c[2], PORTAL, !!sala); // online a sala manda para os outros
    if (sala) sala.enviar({ t: 'portal-acender', x, y, z });
    j.som.tom(220, 0.6, { tipo: 'sawtooth', vol: 0.18, ate: 520 });
    j.aviso('O portal acendeu! Fique dentro dele para atravessar', 2600, 'estrela');
    return true;
  }

  // alguma moldura quebrou perto de (x,y,z): apaga os portais que ficaram sem moldura
  function conferirMoldura(x, y, z) {
    const m = j.mundo();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) !== 1) continue;
      const px = x + dx, py = y + dy, pz = z + dz;
      if (m.bloco(px, py, pz) !== PORTAL) continue;
      if (vaoValido(px, py, pz)) continue;
      apagarDesde(px, py, pz);
    }
  }
  // o portal em (x,y,z) ainda tem a moldura inteira? (o vão cheio de portal)
  function vaoValido(x, y, z) { return !!acharVao(bloco, x, y, z, (b) => b === PORTAL); }
  function apagarDesde(x, y, z) {
    const m = j.mundo(), fila = [[x, y, z]], visto = new Set();
    while (fila.length && visto.size < LARG_MAX * ALTURA_MAX_VAO) {
      const [a, b, c] = fila.pop(), k = a + ',' + b + ',' + c;
      if (visto.has(k) || m.bloco(a, b, c) !== PORTAL) continue;
      visto.add(k);
      m.definir(a, b, c, 0); // sem "j": a sala aceita o portal apagando (blocos-rede.js)
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) fila.push([a + dx, b + dy, c + dz]);
    }
  }

  // a cada quadro: dentro do portal conta o tempo; ao completar, atravessa
  function quadro(dt) {
    const jog = j.jog(), m = j.mundo();
    if (!jog || !m || indo) return 0;
    const x = Math.floor(jog.pos.x), y = Math.floor(jog.pos.y + 0.2), z = Math.floor(jog.pos.z);
    const no = m.bloco(x, y, z) === PORTAL || m.bloco(x, y + 1, z) === PORTAL;
    if (!no) { dentro = 0; esperandoSair = false; return 0; }
    if (esperandoSair) return 0; // acabou de chegar: precisa sair do portal antes de voltar
    dentro += dt;
    if (dentro >= ESPERA_PORTAL) { dentro = 0; atravessar(x, m.bloco(x, y, z) === PORTAL ? y : y + 1, z); }
    return Math.min(1, dentro / ESPERA_PORTAL);
  }

  // portal mais perto de (x,z) que já existe (edições do mundo: portal só nasce aceso ou feito pela viagem)
  function acharPortal(m, x, z, raio) {
    let melhor = null, dm = Infinity;
    const c0x = Math.floor((x - raio) / CX), c1x = Math.floor((x + raio) / CX), c0z = Math.floor((z - raio) / CZ), c1z = Math.floor((z + raio) / CZ);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      const ed = m.edicoes.get(cx + ',' + cz);
      if (!ed) continue;
      for (const [i, b] of ed) {
        if (b !== PORTAL) continue;
        const px = cx * CX + (i % CX), py = Math.floor(i / (CX * CZ)), pz = cz * CZ + (Math.floor(i / CX) % CZ);
        if (m.bloco(px, py - 1, pz) === PORTAL) continue; // a célula de baixo do vão
        const d = Math.hypot(px - x, pz - z);
        if (d <= raio && d < dm) { dm = d; melhor = [px, py, pz]; }
      }
    }
    return melhor;
  }

  function chegarEm(p) {
    const jog = j.jog();
    esperandoSair = true;
    j.teleportar(p[0] + 0.5, p[1], p[2] + 0.5, jog ? jog.yaw : 0);
  }

  // faz o portal de chegada perto de (tx,tz) e devolve a célula de baixo do vão
  function fazerChegada(tx, tz, brasa) {
    const m = j.mundo();
    const l = lugarDeChegada(bloco, tx, tz, brasa, ALT);
    const [x0, y0, z0] = l || [tx, brasa ? 40 : Math.max(m.chao(tx, tz) + 1, 8), tz];
    const blocos = molduraNova('x', x0, y0, z0);
    for (const [x, y, z, b] of blocos) m.definir(x, y, z, b, true); // daRede: quem grava (e conta para os outros) é a sala
    return { celula: [x0, y0, z0], eixo: 'x', x0, y0, z0, blocos };
  }

  function atravessar(x, y, z) {
    const m = j.mundo(), sala = j.sala();
    const brasa = !naBrasa(z); // vai para a Brasa se está em cima
    const [tx, tz] = brasa ? paraBrasa(x, z) : paraCima(x, z);
    j.som.tom(140, 1.2, { tipo: 'sine', vol: 0.25, ate: 620 });
    if (sala) {
      indo = true;
      sala.enviar({ t: 'portal-ir', x, y, z });
      setTimeout(() => { indo = false; }, 8000); // a sala não respondeu: deixa tentar de novo
      return;
    }
    const achou = acharPortal(m, tx, tz, brasa ? RAIO_BUSCA_BRASA : RAIO_BUSCA_CIMA);
    if (achou) { chegarEm(achou); avisoChegada(brasa); return; }
    // sem internet: o aparelho grava as edições (definir sem daRede)
    const l = lugarDeChegada(bloco, tx, tz, brasa, ALT);
    const [x0, y0, z0] = l || [tx, brasa ? 40 : Math.max(m.chao(tx, tz) + 1, 8), tz];
    for (const [bx, by, bz, b] of molduraNova('x', x0, y0, z0)) m.definir(bx, by, bz, b);
    chegarEm([x0, y0, z0]);
    avisoChegada(brasa);
  }
  function avisoChegada(brasa) {
    j.aviso(brasa ? 'Mundo de Brasa! Cuidado com a lava. O portal leva de volta' : 'Você voltou do Mundo de Brasa', 3200, brasa ? 'explosao' : 'casa');
  }

  // resposta da sala ao 'portal-ir'
  function recebeu(msg) {
    indo = false;
    if (msg.p) { chegarEm(msg.p); avisoChegada(!!msg.brasa); return; }
    if (!msg.alvo) { j.aviso(msg.msg || 'O portal não funcionou aqui', 2200, 'explosao'); return; }
    const [tx, tz] = msg.alvo;
    const f = fazerChegada(tx, tz, !!msg.brasa);
    j.sala().enviar({ t: 'portal-criar', eixo: f.eixo, x0: f.x0, y0: f.y0, z0: f.z0 });
    chegarEm(f.celula);
    avisoChegada(!!msg.brasa);
  }

  return { acender, conferirMoldura, quadro, recebeu, get dentro() { return dentro; }, vaoValido };
}
export { vaoEm, LARG, ALTURA_VAO };
