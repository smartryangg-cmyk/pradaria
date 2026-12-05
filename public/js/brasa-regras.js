// Mundo de Brasa: a dimensão quente do jogo clássico (algoritmo e nomes nossos).
// Não é um mundo separado: é uma faixa bem longe do mesmo mundo (z >= BRASA_Z). Assim os pedaços, as edições,
// a sala e os amigos online funcionam igual, sem nada novo no servidor para guardar. A faixa só existe nos mundos
// do gerador clássico; o caminho até ela é fechado por rocha-mãe (só se chega pelo portal).
// Escala como no clássico: 1 bloco na Brasa = 8 blocos lá em cima.
// Regras puras (sem DOM nem Three.js): rodam no jogo, no worker do terreno, na sala e nos testes do node.
import { criarRuido, hash3, rngSemente } from './ruido.js';

export const BRASA_Z = 40000;          // daqui para frente (em z) é o Mundo de Brasa
export const MEIO_BRASA = BRASA_Z + 6000; // onde cai o z = 0 de lá de cima
export const ESCALA = 8;
export const PAREDE = 32;              // os primeiros blocos da faixa são rocha-mãe (fecha o caminho a pé)
export const NIVEL_LAVA_BRASA = 22;    // mar de lava até esta altura
export const naBrasa = (z) => z >= BRASA_Z;

// blocos (ids iguais aos de blocos.js; o teste confere)
export const PORTAL = 195, PEDRA_BRASA = 196, LUZITA = 197, MINERIO_BRASA = 198, AREIA_CINZA = 199;
export const FUNGO_BRASA = 201; // ingrediente das poções (pocoes-regras.js): nasce em cima da areia-cinza
const ROCHA_MAE = 70, LAVA = 215, OBSIDIANA = 220;
export const ITEM_CRISTAL = 1132; // cristal de brasa (cai do minério de brasa)
export const ITEM_PO_LUZ = 1133;  // pó de luzita (cai da luzita)

// lá em cima -> Brasa e Brasa -> lá em cima (só x e z; y o portal acha)
// A faixa tem fim: depois de FIM_BRASA (em z) e de ±LARG_BRASA (em x) é parede de rocha-mãe. Assim tudo que se
// acha lá embaixo volta para um lugar válido lá em cima (antes de BRASA_Z e dentro do LONGE da sala, 100000).
export const FIM_BRASA = MEIO_BRASA + 4800, LARG_BRASA = 12000;
const prender = (v, a, b) => Math.max(a, Math.min(b, v));
export const paraBrasa = (x, z) => [prender(Math.floor(x / ESCALA), -LARG_BRASA + 8, LARG_BRASA - 8), prender(MEIO_BRASA + Math.floor(z / ESCALA), BRASA_Z + PAREDE + 8, FIM_BRASA - 8)];
export const paraCima = (x, z) => [prender(x * ESCALA, -LARG_BRASA * ESCALA, LARG_BRASA * ESCALA), prender((z - MEIO_BRASA) * ESCALA, -(MEIO_BRASA - BRASA_Z) * ESCALA, BRASA_Z - 1000)];
// fora da parte aberta da faixa (parede de rocha-mãe)
export const paredeBrasa = (x, z) => z < BRASA_Z + PAREDE || z >= FIM_BRASA || x < -LARG_BRASA || x >= LARG_BRASA;

// ---------------------------------------------------------------- portal
// Moldura de obsidiana em pé (como no clássico): vão retangular de 2x3 até 21x21 (largura 2..21, altura 3..21),
// no eixo x ou no z. Os cantos não precisam ter obsidiana. Acende com o isqueiro dentro do vão.
// LARG e ALTURA_VAO são o tamanho do portal de chegada (molduraNova) e o menor vão que acende.
export const LARG = 2, ALTURA_VAO = 3;
export const LARG_MAX = 21, ALTURA_MAX_VAO = 21;
// procura um vão de portal que contém (x,y,z); devolve { eixo, x0, y0, z0, larg, alt, celulas: [[x,y,z]...] } ou null.
// bloco(x,y,z) -> id; vazio(id) -> true se o vão pode ser aceso ali (ar, fogo...).
// Como no clássico: desce até o chão de obsidiana, anda para os lados até as paredes, sobe até o teto. O trabalho é
// limitado (no máximo 21 para cada lado e 21x21 células), então serve para a sala e para o tablet.
export function acharVao(bloco, x, y, z, vazio = (b) => b === 0) {
  for (const eixo of ['x', 'z']) {
    const v = vaoNoEixo(bloco, eixo, x, y, z, vazio);
    if (v) return v;
  }
  return null;
}
function vaoNoEixo(bloco, eixo, x, y, z, vazio) {
  // l = posição ao longo do eixo (x ou z), h = altura
  const pega = (l, h) => (eixo === 'x' ? bloco(l, h, z) : bloco(x, h, l));
  const l = eixo === 'x' ? x : z;
  if (!vazio(pega(l, y))) return null;
  // chão: desce enquanto é vão
  let y0 = y, n = 0;
  while (vazio(pega(l, y0 - 1))) { y0--; if (++n >= ALTURA_MAX_VAO) return null; }
  if (pega(l, y0 - 1) !== OBSIDIANA) return null;
  // paredes: anda para os dois lados na fileira de baixo (cada célula com obsidiana embaixo)
  let a = l, b = l;
  while (vazio(pega(a - 1, y0))) { a--; if (b - a + 1 > LARG_MAX || pega(a, y0 - 1) !== OBSIDIANA) return null; }
  while (vazio(pega(b + 1, y0))) { b++; if (b - a + 1 > LARG_MAX || pega(b, y0 - 1) !== OBSIDIANA) return null; }
  const larg = b - a + 1;
  if (larg < LARG || pega(a - 1, y0) !== OBSIDIANA || pega(b + 1, y0) !== OBSIDIANA) return null;
  // sobe fileira por fileira até o teto (uma fileira toda de obsidiana)
  let alt = 0;
  for (;;) {
    const hy = y0 + alt;
    let teto = true;
    for (let k = a; k <= b && teto; k++) if (pega(k, hy) !== OBSIDIANA) teto = false;
    if (teto) break;
    if (alt === ALTURA_MAX_VAO) return null;
    for (let k = a; k <= b; k++) if (!vazio(pega(k, hy))) return null;
    if (pega(a - 1, hy) !== OBSIDIANA || pega(b + 1, hy) !== OBSIDIANA) return null;
    alt++;
  }
  if (alt < ALTURA_VAO) return null;
  const celulas = [];
  for (let h = 0; h < alt; h++) for (let k = a; k <= b; k++) celulas.push(eixo === 'x' ? [k, y0 + h, z] : [x, y0 + h, k]);
  return { eixo, x0: eixo === 'x' ? a : x, y0, z0: eixo === 'x' ? z : a, larg, alt, celulas };
}
// confere a moldura de um vão larg x alt com o canto de baixo em (x0,y0,z0)
export function vaoEm(bloco, eixo, x0, y0, z0, vazio = (b) => b === 0, larg = LARG, alt = ALTURA_VAO) {
  const v = vaoNoEixo(bloco, eixo, x0, y0, z0, vazio);
  return v && v.x0 === x0 && v.y0 === y0 && v.z0 === z0 && v.larg === larg && v.alt === alt ? v : null;
}
// os blocos de uma moldura nova (portal de chegada): obsidiana em volta + portal no vão + chão firme dos dois lados
export function molduraNova(eixo, x0, y0, z0) {
  const p = (l, h, f = 0) => (eixo === 'x' ? [x0 + l, y0 + h, z0 + f] : [x0 + f, y0 + h, z0 + l]);
  const out = [];
  for (let l = -1; l <= LARG; l++) for (let h = -1; h <= ALTURA_VAO; h++) {
    const borda = l === -1 || l === LARG || h === -1 || h === ALTURA_VAO;
    out.push([...p(l, h), borda ? OBSIDIANA : PORTAL]);
  }
  // degrau dos dois lados (quem sai do portal não cai na lava) e ar para passar
  for (const f of [-1, 1]) for (let l = 0; l < LARG; l++) {
    out.push([...p(l, -1, f), OBSIDIANA]);
    for (let h = 0; h < ALTURA_VAO; h++) out.push([...p(l, h, f), 0]);
  }
  return out;
}
// onde pôr o portal de chegada: perto de (x,z), num lugar com ar para a moldura e chão embaixo.
// bloco(x,y,z) -> id. Na Brasa procura entre o mar de lava e o teto; lá em cima, perto do chão.
export function lugarDeChegada(bloco, x, z, brasa, alt) {
  const livre = (b) => b === 0;
  const yMin = brasa ? NIVEL_LAVA_BRASA + 2 : 4, yMax = brasa ? alt - 8 : alt - 6;
  for (let r = 0; r <= 12; r += 2) {
    for (let dx = -r; dx <= r; dx += 2) for (let dz = -r; dz <= r; dz += 2) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const cx = x + dx, cz = z + dz;
      for (let y = yMax; y >= yMin; y--) {
        if (!SOLIDO_SIMPLES(bloco(cx, y - 1, cz))) continue;
        let ok = true;
        for (let h = 0; h < ALTURA_VAO + 2 && ok; h++) for (let l = -1; l <= LARG && ok; l++) if (!livre(bloco(cx + l, y + h, cz))) ok = false;
        if (ok) return [cx, y, cz];
      }
    }
  }
  return null; // nenhum lugar bom: o portal é posto no ar com degrau (molduraNova já faz o chão)
}
// chão firme para a moldura de chegada: nada de ar, água (5, 23-30), lava (215-219) ou portal
const SOLIDO_SIMPLES = (b) => b !== 0 && b !== 5 && b !== PORTAL && !(b >= 215 && b <= 219) && !(b >= 23 && b <= 30);

// ---------------------------------------------------------------- terreno
const CX = 16, CZ = 16;
const idx = (x, y, z) => x + z * CX + y * CX * CZ;

export function criarBrasa(semente, ALT) {
  const r1 = criarRuido(semente + 401), r2 = criarRuido(semente + 409), r3 = criarRuido(semente + 419), rc = criarRuido(semente + 431);
  const TETO = ALT - 3; // rocha-mãe do teto: 2 camadas em cima
  // terreno de um pedaço (cx, cz) da faixa da Brasa
  function terreno(cx, cz) {
    const d = new Uint8Array(CX * CZ * ALT);
    const ox = cx * CX, oz = cz * CZ;
    const alturas = new Int16Array(CX * CZ), biomas = new Uint8Array(CX * CZ);
    // densidade numa grade grossa (a cada 4 blocos) e interpolada: barato no tablet
    const GY = Math.ceil(ALT / 4) + 1;
    const N = new Float32Array(5 * 5 * GY);
    for (let gy = 0; gy < GY; gy++) for (let gz = 0; gz < 5; gz++) for (let gx = 0; gx < 5; gx++) {
      const wx = ox + gx * 4, wy = gy * 4, wz = oz + gz * 4;
      N[gx + gz * 5 + gy * 25] = r1.ruido3(wx / 46, wy / 24, wz / 46) * 0.75 + r2.ruido3(wx / 17, wy / 11, wz / 17) * 0.25;
    }
    const interp = (x, y, z) => {
      const gx = x >> 2, gy = y >> 2, gz = z >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, fz = (z & 3) / 4, k = gx + gz * 5 + gy * 25;
      const a = N[k] + (N[k + 1] - N[k]) * fx, b = N[k + 5] + (N[k + 6] - N[k + 5]) * fx;
      const c = N[k + 25] + (N[k + 26] - N[k + 25]) * fx, e = N[k + 30] + (N[k + 31] - N[k + 30]) * fx;
      const ab = a + (b - a) * fz, ce = c + (e - c) * fz;
      return ab + (ce - ab) * fy;
    };
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      const wx = ox + x, wz = oz + z;
      d[idx(x, 0, z)] = ROCHA_MAE;
      for (let y = TETO; y < ALT; y++) d[idx(x, y, z)] = ROCHA_MAE;
      if (paredeBrasa(wx, wz)) { for (let y = 1; y < TETO; y++) d[idx(x, y, z)] = ROCHA_MAE; alturas[x + z * CX] = TETO - 1; continue; }
      let topo = 0;
      for (let y = 1; y < TETO; y++) {
        // grandes salões: aberto onde a densidade é baixa; fecha perto do chão e do teto
        // perfil: fechado no fundo e no teto, salões grandes no meio; logo acima do mar de lava fica mais aberto
        const bordaBaixo = Math.max(0, (12 - y) / 12), bordaCima = Math.max(0, (y - (TETO - 12)) / 12);
        const meio = y > NIVEL_LAVA_BRASA - 6 && y < NIVEL_LAVA_BRASA + 30 ? -0.12 : 0;
        const dens = interp(x, y, z) + bordaBaixo * 1.1 + bordaCima * 1.1 + meio;
        let b = dens > 0 ? PEDRA_BRASA : 0;
        if (y === 1 && hash3(wx, y, wz, semente) < 0.5) b = ROCHA_MAE;
        if (!b && y <= NIVEL_LAVA_BRASA) b = LAVA;
        d[idx(x, y, z)] = b;
        if (b === PEDRA_BRASA && y < TETO - 6) topo = y;
      }
      alturas[x + z * CX] = TETO - 1; // para a sobra de cima (mundo.js): a Brasa toda é "debaixo da terra"
      void topo;
    }
    // em cima das bordas: areia-cinza no chão, luzita no teto, minério de brasa na pedra
    for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
      const wx = ox + x, wz = oz + z;
      if (paredeBrasa(wx, wz)) continue;
      const mancha = rc.ruido2(wx / 22, wz / 22) > 0.05;
      for (let y = 2; y < TETO - 1; y++) {
        const i = idx(x, y, z), b = d[i];
        if (b !== PEDRA_BRASA) continue;
        const cima = d[idx(x, y + 1, z)], baixo = d[idx(x, y - 1, z)];
        if (mancha && cima === 0 && y > NIVEL_LAVA_BRASA && y < NIVEL_LAVA_BRASA + 16) {
          d[i] = AREIA_CINZA;
          if (fungoNasce(wx, y + 1, wz, semente)) d[idx(x, y + 1, z)] = FUNGO_BRASA; // tufos de fungo-de-brasa
          continue;
        }
        const h = hash3(wx, y, wz, semente + 7);
        if (baixo === 0 && y > NIVEL_LAVA_BRASA + 12 && h < 0.35 && r3.ruido3(wx / 9, y / 9, wz / 9) > 0.35) { d[i] = LUZITA; continue; }
        if (h > 0.985) d[i] = MINERIO_BRASA;
      }
    }
    porRuina(semente, d, ox, oz);
    return { dados: d, alturas, biomas };
  }
  return { terreno, teto: TETO };
}

// a sala confere o "estava ali" do minério da Brasa como faz com os de cima: só onde o terreno pôs (determinístico)
export function minerioBrasaPossivel(semente, x, y, z, bloco) {
  if (bloco !== MINERIO_BRASA || !naBrasa(z) || paredeBrasa(x, z)) return false;
  return hash3(x, y, z, semente + 7) > 0.985;
}

// fungo-de-brasa: tufos em cima de parte da areia-cinza (sorteio fixo pela posição: a sala confere igual)
export const fungoNasce = (x, y, z, semente) => hash3(x, y, z, semente + 13) < 0.07;
export function fungoPossivel(semente, x, y, z, bloco) {
  return bloco === FUNGO_BRASA && naBrasa(z) && !paredeBrasa(x, z) && y > NIVEL_LAVA_BRASA + 1 && y <= NIVEL_LAVA_BRASA + 16 && fungoNasce(x, y, z, semente);
}

// tempo que fica dentro do portal até atravessar (s); no criativo seria na hora, aqui é como no clássico
export const ESPERA_PORTAL = 4;
// do outro lado, usa um portal que já existe até esta distância do ponto certo (como no clássico)
export const RAIO_BUSCA_BRASA = 16, RAIO_BUSCA_CIMA = 128;

// ---------------------------------------------------------------- ruínas
// Ruínas de brasa (a "fortaleza" da Brasa, desenho nosso): um salão no meio, de 2 a 4 corredores com janelas de
// grade e uma sala no fim de cada um, tudo de tijolo de brasa. Baús com tesouro no salão e em algumas salas.
// Nada fica guardado: o lugar e o desenho saem só da semente (o mesmo em todos os aparelhos e na sala), e a
// sala confere o "estava ali" dos tijolos e do baú com estas mesmas contas (ruinaPossivel).
// O mundo é dividido em quadrados de CEL_RUINA; em alguns (CHANCE_RUINA) há uma ruína, inteira dentro dele.
export const TIJOLO_BRASA = 202, TIJOLO_RACHADO = 203, GRADE_BRASA = 204, TIJOLO_ENTALHADO = 205;
export const BAU_RUINA = 223; // o baú (bau-regras.js BAU)
export const CEL_RUINA = 160, CHANCE_RUINA = 0.3;
const PILAR_FUNDO = NIVEL_LAVA_BRASA - 4; // os pilares descem até dentro do mar de lava
const S_RUINA = 501;
const dentro = (c, x, y, z) => x >= c[0] && x <= c[1] && y >= c[2] && y <= c[3] && z >= c[4] && z <= c[5];
const tijoloEm = (semente, x, y, z) => (hash3(x, y, z, semente + 503) < 0.2 ? TIJOLO_RACHADO : TIJOLO_BRASA);

// a ruína do quadrado (cx, cz), ou null. Guarda as últimas (o terreno pede o mesmo quadrado muitas vezes)
const ruinasFeitas = new Map();
export function ruinaDoQuadrado(semente, cx, cz) {
  const k = semente + ':' + cx + ':' + cz;
  if (ruinasFeitas.has(k)) return ruinasFeitas.get(k);
  const r = montarRuina(semente, cx, cz);
  if (ruinasFeitas.size > 256) ruinasFeitas.clear();
  ruinasFeitas.set(k, r);
  return r;
}
export const ruinaEm = (semente, x, z) => ruinaDoQuadrado(semente, Math.floor(x / CEL_RUINA), Math.floor(z / CEL_RUINA));

function montarRuina(semente, cx, cz) {
  const s = semente + S_RUINA;
  // o quadrado do meio da Brasa sempre tem ruína, mais perto do meio: assim até o mundo pequeno (ilha de 256) tem uma
  const garantida = cx === 0 && cz === Math.floor(MEIO_BRASA / CEL_RUINA);
  if (!garantida && hash3(cx, 0, cz, s) >= CHANCE_RUINA) return null;
  // centro do salão: longe da borda do quadrado (o braço mais comprido vai até 38 do centro)
  const faixa = garantida ? 40 : 70;
  let X = cx * CEL_RUINA + 45 + Math.floor(hash3(cx, 1, cz, s) * faixa);
  // longe da faixa do meio (x perto de 0): é onde chega o portal de quem entra perto do começo do mundo,
  // e a ruína (os braços vão até 38 do centro) não pode ser escavada em cima dele
  if (Math.abs(X) < 58) X = X < 0 ? -58 : 58;
  const Z = cz * CEL_RUINA + 45 + Math.floor(hash3(cx, 2, cz, s) * faixa);
  const Y = NIVEL_LAVA_BRASA + 3 + Math.floor(hash3(cx, 3, cz, s) * 12); // o chão (acima do mar de lava)
  // partes: e = caixa de fora (parede, chão e teto), i = o vão de dentro (ar); jan = corredor com janelas
  const partes = [], especial = new Map(), pilares = [];
  const marca = (x, y, z, b) => especial.set(x + ',' + y + ',' + z, b);
  partes.push({ e: [X - 5, X + 5, Y, Y + 6, Z - 5, Z + 5], i: [X - 4, X + 4, Y + 1, Y + 5, Z - 4, Z + 4] });
  marca(X, Y + 1, Z, BAU_RUINA); // o baú do salão
  for (const [a, b] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) for (let y = Y + 1; y <= Y + 5; y++) marca(X + a, y, Z + b, TIJOLO_ENTALHADO); // colunas acesas
  for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) pilares.push([X + a, Z + b]);
  // braços: cada direção tem 70% de chance; no mínimo 2
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const tem = DIR.map((_, k) => hash3(cx, 10 + k, cz, s) < 0.7);
  for (let k = 0, n = tem.filter(Boolean).length; k < 4 && n < 2; k++) if (!tem[k]) { tem[k] = true; n++; }
  DIR.forEach(([dx, dz], k) => {
    if (!tem[k]) return;
    const L = 12 + Math.floor(hash3(cx, 20 + k, cz, s) * 16);
    // caixa ao longo do braço: a = distância do centro (a0..a1), w = de lado (w0..w1)
    const caixa = (a0, a1, w0, w1, y0, y1) => {
      const p = [X + dx * a0, X + dx * a1], q = [Z + dz * a0, Z + dz * a1];
      return dx ? [Math.min(...p), Math.max(...p), y0, y1, Z + w0, Z + w1] : [X + w0, X + w1, y0, y1, Math.min(...q), Math.max(...q)];
    };
    const ponto = (a, w) => (dx ? [X + dx * a, Z + w] : [X + w, Z + dz * a]);
    partes.push({ e: caixa(5, 5 + L, -2, 2, Y, Y + 4), i: caixa(5, 5 + L, -1, 1, Y + 1, Y + 3), jan: { dx, dz, L } });
    const c = 5 + L + 3; // centro da sala do fim
    partes.push({ e: caixa(c - 3, c + 3, -3, 3, Y, Y + 5), i: caixa(c - 2, c + 2, -2, 2, Y + 1, Y + 4) });
    partes.push({ e: null, i: caixa(c + 3, c + 3, 0, 0, Y + 1, Y + 2) }); // a porta para fora
    const [bx, bz] = ponto(c, 0);
    if (hash3(cx, 30 + k, cz, s) < 0.6) marca(bx, Y + 1, bz, BAU_RUINA);
    marca(bx, Y + 4, bz, TIJOLO_ENTALHADO); // luz no teto da sala
    for (const [a, w] of [[c - 3, -3], [c - 3, 3], [c + 3, -3], [c + 3, 3], [5 + (L >> 1), -2], [5 + (L >> 1), 2]]) pilares.push(ponto(a, w));
  });
  const bb = [Infinity, -Infinity, Y, Y + 6, Infinity, -Infinity];
  for (const p of partes) for (const c of [p.e, p.i]) if (c) { bb[0] = Math.min(bb[0], c[0]); bb[1] = Math.max(bb[1], c[1]); bb[4] = Math.min(bb[4], c[4]); bb[5] = Math.max(bb[5], c[5]); }
  // nunca encosta na parede de rocha-mãe (nem fora da faixa da Brasa)
  for (const x of [bb[0], bb[1]]) for (const z of [bb[4], bb[5]]) if (!naBrasa(z) || paredeBrasa(x, z)) return null;
  return { semente, X, Y, Z, bb, partes, especial, pilares, baus: [...especial].filter(([, b]) => b === BAU_RUINA).map(([k]) => k.split(',').map(Number)) };
}

// o bloco da ruína em (x,y,z): -1 = não é da ruína (fica o terreno), 0 = ar de dentro, senão o bloco
export function blocoRuina(R, x, y, z) {
  if (!R || !dentro(R.bb, x, y, z)) return -1;
  for (const p of R.partes) if (dentro(p.i, x, y, z)) return R.especial.get(x + ',' + y + ',' + z) ?? 0;
  for (const p of R.partes) {
    if (!p.e || !dentro(p.e, x, y, z)) continue;
    const j = p.jan;
    if (j && y === R.Y + 2) { // janela de grade nas paredes do corredor, a cada 4
      const a = j.dx ? (x - R.X) * j.dx : (z - R.Z) * j.dz, w = j.dx ? z - R.Z : x - R.X;
      if (Math.abs(w) === 2 && a > 5 && a < 5 + j.L && a % 4 === 0) return GRADE_BRASA;
    }
    return tijoloEm(R.semente, x, y, z);
  }
  return -1;
}
const ehPilar = (R, x, z) => R.pilares.some((p) => p[0] === x && p[1] === z);

// põe a ruína do quadrado nos dados de um pedaço (16x16) do terreno
function porRuina(semente, d, ox, oz) {
  const R = ruinaEm(semente, ox, oz);
  if (!R || R.bb[1] < ox || R.bb[0] > ox + CX - 1 || R.bb[5] < oz || R.bb[4] > oz + CZ - 1) return;
  const x0 = Math.max(ox, R.bb[0]), x1 = Math.min(ox + CX - 1, R.bb[1]), z0 = Math.max(oz, R.bb[4]), z1 = Math.min(oz + CZ - 1, R.bb[5]);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    for (let y = R.bb[2]; y <= R.bb[3]; y++) {
      const b = blocoRuina(R, x, y, z);
      if (b >= 0) d[idx(x - ox, y, z - oz)] = b;
    }
    // pilares: descem do chão até achar pedra (no ar e na lava)
    if (ehPilar(R, x, z)) for (let y = R.Y - 1; y >= PILAR_FUNDO; y--) {
      const i = idx(x - ox, y, z - oz), b = d[i];
      if (b !== 0 && !(b >= 215 && b <= 219)) break;
      d[i] = tijoloEm(semente, x, y, z);
    }
  }
}

// a sala confere o "estava ali" dos blocos da ruína (tijolos, grade, enfeite, baú): só onde o terreno pôs
export function ruinaPossivel(semente, x, y, z, b) {
  if (!naBrasa(z) || paredeBrasa(x, z)) return false;
  const R = ruinaEm(semente, x, z);
  if (!R) return false;
  if (blocoRuina(R, x, y, z) === b) return true;
  return (b === TIJOLO_BRASA || b === TIJOLO_RACHADO) && y < R.Y && y >= PILAR_FUNDO && ehPilar(R, x, z) && tijoloEm(semente, x, y, z) === b;
}
export const bauDaRuina = (semente, x, y, z) => ruinaPossivel(semente, x, y, z, BAU_RUINA);

// o tesouro de um baú da ruína (27 espaços, como bau-regras.js): sempre o mesmo para a mesma semente e lugar.
// Só coisas que já existem: barras de ferro e ouro, diamante às vezes, cristal de brasa, obsidiana, pó de luzita, carvão
const TESOURO = [[1101, 0.6, 1, 5], [1102, 0.5, 1, 4], [1103, 0.2, 1, 2], [ITEM_CRISTAL, 0.6, 2, 6], [OBSIDIANA, 0.35, 1, 4], [ITEM_PO_LUZ, 0.4, 2, 6], [1100, 0.3, 2, 8]];
export function tesouroBau(semente, x, y, z) {
  const r = rngSemente(Math.floor(hash3(x, y, z, semente + 509) * 4294967296));
  const b = Array(27).fill(null);
  const por = (id, n) => { let k = Math.floor(r() * 27); while (b[k]) k = (k + 1) % 27; b[k] = [id, n, 0, 0]; };
  for (const [id, chance, a, c] of TESOURO) if (r() < chance) por(id, a + Math.floor(r() * (c - a + 1)));
  if (!b.some(Boolean)) por(1101, 2); // nunca vazio
  return b;
}
