// Céu Partido: a dimensão do fim do jogo clássico (algoritmo, nomes e desenho nossos).
// Como o Mundo de Brasa (brasa-regras.js), não é um mundo separado: é uma faixa bem longe do mesmo mundo
// (z < CEU_Z), do outro lado da Brasa. Ilhas de pedra-clara flutuando no vazio; cair no vazio mata.
// Na ilha do meio ficam os pilares escuros (obsidiana) com um cristal-do-céu no topo: eles curam a
// Mariposa-Rainha (o chefe, que vem em outro passo) e o portal de volta.
// Como se chega: num santuário escondido debaixo da terra lá em cima (um por região, raro e sempre no mesmo
// lugar para a mesma semente) há 12 molduras em volta de um vão 3x3. Cada moldura recebe um olho-do-céu;
// com as 12 cheias o vão vira portal e leva para a ilha do meio.
// Regras puras (sem DOM nem Three.js): rodam no jogo, no worker do terreno, na sala e nos testes do node.
import { criarRuido, hash3 } from './ruido.js';
import { BRASA_Z } from './brasa-regras.js';

export const CEU_Z = -52000;              // daqui para trás (em z) é o Céu Partido
export const PAREDE_CEU = 32;             // os primeiros blocos da faixa são rocha-mãe (fecha o caminho a pé)
export const MEIO_CEU = CEU_Z - 4000;     // z do meio da ilha grande (x = 0)
export const naCeu = (z) => z < CEU_Z;
export const paredeCeu = (z) => z < CEU_Z && z >= CEU_Z - PAREDE_CEU;

// blocos (ids iguais aos de blocos.js; o teste confere)
export const MOLDURA = 206, MOLDURA_OLHO = 207, PORTAL_CEU = 208, PEDRA_CLARA = 209, CRISTAL = 210;
const ROCHA_MAE = 70, OBSIDIANA = 220, TIJOLO_PEDRA = 246, LAMPIAO = 21;
export const ITEM_OLHO = 1150; // olho-do-céu: pó de luzita + cristal de brasa (receitas.js)

// ---------------------------------------------------------------- a ilha do meio
export const TOPO_ILHA = 56;   // altura do chão da ilha grande
export const R_ILHA = 64;      // raio da ilha grande
export const R_PILARES = 42;   // os pilares ficam numa roda em volta do meio
export const N_PILARES = 8;
// o portal de volta (3x3 no meio da ilha, numa bacia de rocha-mãe). Por enquanto nasce aceso; quando a
// Mariposa-Rainha existir, troque para false: a bacia nasce vazia e quem vence o chefe acende o portal
// pondo PORTAL_CEU nas celulasVolta() (a sala aceita esse portal pelas edições, como o do santuário).
export const VOLTA_ACESA = true;
export const celulasVolta = () => { const l = []; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) l.push([dx, TOPO_ILHA, MEIO_CEU + dz]); return l; };
// onde quem chega pelo portal aparece (em cima da ilha, longe dos pilares e do portal de volta)
export const CHEGADA = [0, TOPO_ILHA + 1, MEIO_CEU + 24];

// os pilares: [x, z, raio, altura do topo] (o cristal fica em cima do topo, no meio)
const cachePil = new Map();
export function pilares(semente) {
  let l = cachePil.get(semente);
  if (l) return l;
  l = [];
  const giro = hash3(1, 2, 3, semente + 601) * Math.PI * 2;
  for (let i = 0; i < N_PILARES; i++) {
    const a = giro + (i / N_PILARES) * Math.PI * 2;
    const r = 2 + (hash3(i, 5, 7, semente + 607) < 0.4 ? 1 : 0);
    const topo = TOPO_ILHA + 16 + Math.floor(hash3(i, 11, 13, semente + 613) * 19); // 72..90 (ALT 96)
    l.push([Math.round(Math.cos(a) * R_PILARES), MEIO_CEU + Math.round(Math.sin(a) * R_PILARES), r, topo]);
  }
  if (cachePil.size > 8) cachePil.clear();
  cachePil.set(semente, l);
  return l;
}
// onde ficam os cristais (um em cima de cada pilar)
export const cristais = (semente) => pilares(semente).map(([x, z, , t]) => [x, t + 1, z]);

// ---------------------------------------------------------------- ilhas pequenas em volta
const CEL = 80;              // uma ilha pequena (ou nenhuma) a cada 80x80 blocos
const R_MIN_FORA = 150, R_MAX_FORA = 900; // entre a ilha do meio e as de fora fica um vão de vazio
function ilhaDaCelula(semente, i, j) {
  if (hash3(i, 17, j, semente + 619) > 0.45) return null;
  const x = i * CEL + CEL / 2 + Math.floor((hash3(i, 19, j, semente + 631) - 0.5) * 50);
  const z = MEIO_CEU + j * CEL + CEL / 2 + Math.floor((hash3(i, 23, j, semente + 641) - 0.5) * 50);
  const d = Math.hypot(x, z - MEIO_CEU);
  if (d < R_MIN_FORA || d > R_MAX_FORA) return null;
  return { x, z, r: 7 + Math.floor(hash3(i, 29, j, semente + 643) * 12), topo: 44 + Math.floor(hash3(i, 31, j, semente + 647) * 22) };
}

// ---------------------------------------------------------------- coluna do Céu
// o que o terreno pôs numa coluna (x, z): lista de [yDe, yAte, bloco] (inclusivo), de baixo para cima.
// Fica tudo aqui para o worker do terreno e a sala (que confere o "estava ali") darem sempre a mesma coisa.
const cacheRuido = new Map();
function ruidoDe(semente) {
  let r = cacheRuido.get(semente);
  if (!r) { r = criarRuido(semente + 653); if (cacheRuido.size > 8) cacheRuido.clear(); cacheRuido.set(semente, r); }
  return r;
}
export function colunaCeu(semente, x, z, ALT = 96) {
  if (!naCeu(z)) return [];
  if (paredeCeu(z)) return [[0, ALT - 1, ROCHA_MAE]];
  const out = [];
  const rn = ruidoDe(semente);
  // ilha do meio: chão quase plano em cima, por baixo afina como uma pedra pendurada
  const dx = x, dz = z - MEIO_CEU, d = Math.hypot(dx, dz);
  if (d < R_ILHA + 10) {
    const R = R_ILHA + rn.ruido2(Math.atan2(dz, dx) * 2, 3.7) * 8;
    if (d < R) {
      const borda = Math.max(0, (d - 36) / (R - 36));
      const topo = TOPO_ILHA + (borda > 0 ? Math.round(rn.ruido2(x / 14, z / 14) * 2 * borda) : 0);
      const fundo = topo - Math.floor(3 + 34 * Math.sqrt(Math.max(0, 1 - (d / R) ** 2)) + rn.ruido2(x / 9 + 40, z / 9) * 3);
      out.push([Math.max(1, fundo), topo, PEDRA_CLARA]);
      // a bacia do portal de volta (5x5 de rocha-mãe, o meio 3x3 é o portal)
      if (Math.abs(dx) <= 2 && Math.abs(dz) <= 2) {
        out[out.length - 1][1] = TOPO_ILHA - 2;
        out.push([TOPO_ILHA - 1, TOPO_ILHA - 1, ROCHA_MAE]);
        const meio = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
        out.push([TOPO_ILHA, TOPO_ILHA, meio ? (VOLTA_ACESA ? PORTAL_CEU : 0) : ROCHA_MAE]);
        if (!meio) out.push([TOPO_ILHA + 1, TOPO_ILHA + 1, ROCHA_MAE]);
        return out.filter((s) => s[2]);
      }
      // os pilares escuros com o cristal no topo
      for (const [px, pz, pr, pt] of pilares(semente)) {
        const q = (x - px) ** 2 + (z - pz) ** 2;
        if (q > pr * pr + 1) continue;
        out.push([topo + 1, Math.min(pt, ALT - 3), OBSIDIANA]);
        if (x === px && z === pz) out.push([Math.min(pt, ALT - 3) + 1, Math.min(pt, ALT - 3) + 1, CRISTAL]);
        break;
      }
      return out;
    }
  }
  // ilhas pequenas (procura na célula e nas vizinhas: a ilha pode passar da borda da célula)
  const ci = Math.floor(x / CEL), cj = Math.floor((z - MEIO_CEU) / CEL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const il = ilhaDaCelula(semente, ci + a, cj + b);
    if (!il) continue;
    const q = Math.hypot(x - il.x, z - il.z);
    const R = il.r + rn.ruido2(x / 7 + il.x, z / 7) * 2;
    if (q >= R) continue;
    const topo = il.topo + (q > R * 0.6 ? -1 : 0);
    const fundo = topo - Math.floor(2 + il.r * 0.9 * Math.sqrt(Math.max(0, 1 - (q / R) ** 2)));
    out.push([Math.max(1, fundo), topo, PEDRA_CLARA]);
    return out;
  }
  return out;
}
// o bloco que o terreno pôs em (x, y, z) do Céu (0 = vazio)
export function blocoCeu(semente, x, y, z, ALT = 96) {
  for (const [a, b, id] of colunaCeu(semente, x, z, ALT)) if (y >= a && y <= b) return id;
  return 0;
}

// ---------------------------------------------------------------- terreno do Céu (um pedaço 16x16)
const CX = 16, CZ = 16;
const idx = (x, y, z) => x + z * CX + y * CX * CZ;
export function terrenoCeu(semente, cx, cz, ALT) {
  const d = new Uint8Array(CX * CZ * ALT);
  const alturas = new Int16Array(CX * CZ), biomas = new Uint8Array(CX * CZ);
  for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
    let topo = 0;
    for (const [a, b, id] of colunaCeu(semente, cx * CX + x, cz * CZ + z, ALT)) {
      for (let y = a; y <= b && y < ALT; y++) d[idx(x, y, z)] = id;
      if (id !== PORTAL_CEU) topo = Math.max(topo, Math.min(b, ALT - 1));
    }
    alturas[x + z * CX] = topo;
  }
  return { dados: d, alturas, biomas };
}

// ---------------------------------------------------------------- o santuário escondido
// Um por região de REG x REG blocos, debaixo da terra (piso em Y_SANT), num lugar sorteado pela semente.
// No mundo-ilha (pequeno/médio) é um só, perto do meio. Nada de santuário nas faixas da Brasa e do Céu.
export const REG = 512, Y_SANT = 10, MEIA = 6, ALTURA_SANT = 7;
export function santuarioDaRegiao(semente, rx, rz, limite = null) {
  if (limite) {
    if (rx !== 0 || rz !== 0) return null;
    const L = Math.floor(limite * 0.45);
    return { x: Math.floor((hash3(3, 1, 4, semente + 661) * 2 - 1) * L), z: Math.floor((hash3(1, 5, 9, semente + 673) * 2 - 1) * L), y: Y_SANT };
  }
  const x = rx * REG + 64 + Math.floor(hash3(rx, 37, rz, semente + 661) * (REG - 128));
  const z = rz * REG + 64 + Math.floor(hash3(rx, 41, rz, semente + 673) * (REG - 128));
  if (z + 64 >= BRASA_Z - REG || z - 64 <= CEU_Z + REG) return null;
  return { x, z, y: Y_SANT };
}
const regiaoDe = (v, limite) => (limite ? 0 : Math.floor(v / REG));
// o santuário que fica nesta coluna (ou null)
export function santuarioEm(semente, x, z, limite = null) {
  const s = santuarioDaRegiao(semente, regiaoDe(x, limite), regiaoDe(z, limite), limite);
  return s && Math.abs(x - s.x) <= MEIA && Math.abs(z - s.z) <= MEIA ? s : null;
}
// o santuário mais perto de (x, z) (o olho-do-céu aponta para ele)
export function santuarioPerto(semente, x, z, limite = null) {
  if (limite) return santuarioDaRegiao(semente, 0, 0, limite);
  const rx = Math.floor(x / REG), rz = Math.floor(z / REG);
  let melhor = null, dm = Infinity;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    const s = santuarioDaRegiao(semente, rx + a, rz + b, null);
    if (!s) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < dm) { dm = d; melhor = s; }
  }
  return melhor;
}
// as 12 molduras (em volta do vão 3x3, sem os cantos), no nível do piso + 1
export function molduras(s) {
  const l = [];
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== 2 || (Math.abs(dx) === 2 && Math.abs(dz) === 2)) continue;
    l.push([s.x + dx, s.y + 1, s.z + dz]);
  }
  return l;
}
// o vão 3x3 que vira portal
export function vaoSantuario(s) { const l = []; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) l.push([s.x + dx, s.y + 1, s.z + dz]); return l; }
// moldura que já nasce com o olho (como no clássico, uma ou outra)
export const nasceComOlho = (semente, x, y, z) => hash3(x, y, z, semente + 911) < 0.1;
// o bloco que o santuário põe em (x, y, z), ou -1 (fora do santuário)
export function blocoSantuario(semente, x, y, z, limite = null) {
  const s = santuarioEm(semente, x, z, limite);
  if (!s || y < s.y || y > s.y + ALTURA_SANT) return -1;
  const dx = x - s.x, dz = z - s.z, h = y - s.y;
  if (Math.abs(dx) === MEIA || Math.abs(dz) === MEIA || h === 0) return TIJOLO_PEDRA;
  if (h === ALTURA_SANT) return Math.abs(dx) === 4 && Math.abs(dz) === 4 ? LAMPIAO : TIJOLO_PEDRA;
  if (h === 1) {
    const m = Math.max(Math.abs(dx), Math.abs(dz));
    if (m === 2 && !(Math.abs(dx) === 2 && Math.abs(dz) === 2)) return nasceComOlho(semente, x, y, z) ? MOLDURA_OLHO : MOLDURA;
  }
  return 0;
}
// escava o santuário num pedaço já gerado (gerador.js chama depois das cavernas e dos minérios)
export function carimbarSantuario(semente, d, cx, cz, ALT, limite = null) {
  const ox = cx * CX, oz = cz * CZ;
  const s = santuarioDaRegiao(semente, regiaoDe(ox, limite), regiaoDe(oz, limite), limite);
  if (!s || s.x + MEIA < ox || s.x - MEIA >= ox + CX || s.z + MEIA < oz || s.z - MEIA >= oz + CZ) return false;
  for (let z = 0; z < CZ; z++) for (let x = 0; x < CX; x++) {
    const wx = ox + x, wz = oz + z;
    if (Math.abs(wx - s.x) > MEIA || Math.abs(wz - s.z) > MEIA) continue;
    for (let y = s.y; y <= s.y + ALTURA_SANT && y < ALT; y++) d[idx(x, y, z)] = blocoSantuario(semente, wx, y, wz, limite);
  }
  return true;
}
// as 12 molduras têm olho? pega(x, y, z) -> bloco
export const molduraCompleta = (s, pega) => molduras(s).every(([x, y, z]) => pega(x, y, z) === MOLDURA_OLHO);

// para onde o olho-do-céu jogado aponta: { dx, dz, dist, embaixo } (embaixo = já está em cima do santuário)
export function apontar(semente, x, z, limite = null) {
  const s = santuarioPerto(semente, x, z, limite);
  if (!s) return null;
  const dx = s.x + 0.5 - x, dz = s.z + 0.5 - z, dist = Math.hypot(dx, dz);
  return { dx: dist ? dx / dist : 0, dz: dist ? dz / dist : 0, dist, embaixo: dist < 8, s };
}
// a viagem: ficar dentro do portal do céu atravessa na hora (como no clássico)
export const PERTO_PORTAL = 4;
