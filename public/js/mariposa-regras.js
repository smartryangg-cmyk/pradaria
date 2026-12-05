// Mariposa-Rainha: o chefe do fim do jogo clássico, no Céu Partido (nome e desenho nossos).
// Uma mariposa gigante voa em volta da ilha do meio. Os cristais-do-céu em cima dos pilares curam ela
// enquanto existirem; quem quer vencer sobe nos pilares e quebra os cristais. De tempos em tempos ela
// mergulha, fica baixinha soltando um pó que machuca e é aí que dá para bater nela. Vencida, acende o
// portal de volta (no meio da ilha) e dá bastante experiência.
// Regras puras (sem DOM nem Three.js): rodam no jogo, na sala e nos testes do node.
// O voo é uma conta do relógio (t em segundos): todo mundo no mesmo mundo vê a Mariposa no mesmo lugar,
// e a sala sabe onde ela está para conferir os golpes.
import { hash3 } from './ruido.js';
import { MEIO_CEU, TOPO_ILHA, R_ILHA, CRISTAL, PORTAL_CEU, celulasVolta, cristais, naCeu } from './ceu-regras.js';

export const VIDA_MAX = 120;        // em meios corações, como os bichos (a espada de diamante tira 3,5)
export const CURA = 1;              // vida por segundo enquanto sobrar algum cristal
export { XP_CHEFE } from './xp-regras.js'; // experiência de quem estava no Céu quando ela caiu
export const MAX_GOLPE = 9;         // o golpe mais forte que dá (espada de diamante afiada, caindo de um pulo)
export const ALCANCE_GOLPE = 10;    // a sala aceita golpe de quem está até aqui dela (a posição chega atrasada)
export const R_CORPO = 2.6;         // o tamanho do corpo para a mira

// ---------------------------------------------------------------- o voo
export const CICLO = 18;            // segundos de uma volta inteira: voa em roda, mergulha, fica baixa, sobe
const RODA = 7, DESCE = 3.5, BAIXA = 4, SOBE = CICLO - RODA - DESCE - BAIXA;
const R_RODA = 30, ALTO = TOPO_ILHA + 26, BAIXO = TOPO_ILHA + 2.6;
const VEL = (Math.PI * 2) / 40;     // a roda leva 40 s para dar a volta na ilha
// em roda, em volta do meio da ilha (sobe e desce um pouco)
function roda(t) {
  const a = t * VEL;
  return [Math.cos(a) * R_RODA, ALTO + Math.sin(t * 0.7) * 3, MEIO_CEU + Math.sin(a) * R_RODA];
}
// para onde ela mergulha nesta volta n: um lugar sorteado em cima da ilha (o mesmo para todos)
export function alvoDoMergulho(semente, n) {
  const a = hash3(n, 71, 3, semente + 701) * Math.PI * 2, r = 6 + hash3(n, 73, 5, semente + 709) * 24;
  return [Math.cos(a) * r, BAIXO, MEIO_CEU + Math.sin(a) * r];
}
const suave = (u) => u * u * (3 - 2 * u);
const mistura = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
// onde ela está no tempo t: { p: [x, y, z], fase: 'roda' | 'desce' | 'baixa' | 'sobe', n: volta, alvo }
// alvo: quem quiser pode trocar o lugar do mergulho (sem internet o jogo mergulha em cima do jogador)
export function voo(semente, t, alvo = null) {
  const n = Math.floor(t / CICLO), c = t - n * CICLO, t0 = n * CICLO;
  const al = alvo || alvoDoMergulho(semente, n);
  const baixo = (s) => [al[0] + Math.sin(s * 1.3) * 1.2, BAIXO + Math.sin(s * 2.1) * 0.4, al[2] + Math.cos(s * 1.1) * 1.2];
  if (c < RODA) return { p: roda(t), fase: 'roda', n, alvo: al };
  if (c < RODA + DESCE) return { p: mistura(roda(t0 + RODA), baixo(t0 + RODA + DESCE), suave((c - RODA) / DESCE)), fase: 'desce', n, alvo: al };
  if (c < RODA + DESCE + BAIXA) return { p: baixo(t), fase: 'baixa', n, alvo: al };
  return { p: mistura(baixo(t0 + RODA + DESCE + BAIXA), roda(t0 + CICLO), suave((c - RODA - DESCE - BAIXA) / SOBE)), fase: 'sobe', n, alvo: al };
}
// o pó: quando ela está baixa, machuca quem está embaixo dela (perto em volta e até uns blocos para baixo)
export const R_PO = 3.5, DANO_PO = 3, ESPERA_PO = 1; // 1 coração e meio por segundo (no Normal)
export function noPo(pm, pj) {
  return Math.hypot(pj[0] - pm[0], pj[2] - pm[2]) < R_PO && pj[1] > pm[1] - 4 && pj[1] < pm[1] + 1.5;
}

// ---------------------------------------------------------------- os cristais e a vida
// os cristais que ainda estão lá. pega(x, y, z) -> bloco
export const cristaisVivos = (semente, pega) => cristais(semente).filter(([x, y, z]) => pega(x, y, z) === CRISTAL);
// o cristal mais perto dela (o raio de luz sai dele)
export function cristalMaisPerto(vivos, p) {
  let m = null, dm = Infinity;
  for (const c of vivos) { const d = Math.hypot(c[0] + 0.5 - p[0], c[1] + 0.5 - p[1], c[2] + 0.5 - p[2]); if (d < dm) { dm = d; m = c; } }
  return m;
}
// o estado guardado (por mundo): { v: vida, em: quando (ms) a vida era v, vencida }
export const estadoNovo = () => ({ v: VIDA_MAX, em: 0, vencida: false });
export function normalizarEstado(e) {
  const n = estadoNovo();
  if (!e || typeof e !== 'object') return n;
  n.vencida = e.vencida === true;
  n.v = n.vencida ? 0 : Number.isFinite(e.v) ? Math.max(1, Math.min(VIDA_MAX, e.v)) : VIDA_MAX;
  n.em = Number.isFinite(e.em) ? e.em : 0;
  return n;
}
// a vida agora (com o que os cristais curaram desde "em"). vivos = quantos cristais sobraram
export function vidaAgora(e, agora, vivos) {
  if (e.vencida) return 0;
  if (!(vivos > 0)) return e.v;
  return Math.min(VIDA_MAX, e.v + Math.max(0, (agora - e.em) / 1000) * CURA);
}
// fixa a cura até agora (chamar antes de um cristal quebrar: daí para frente a conta muda)
export function fixar(e, agora, vivos) { e.v = vidaAgora(e, agora, vivos); e.em = agora; return e; }
// um golpe: devolve true se ela caiu
export function golpear(e, dano, agora, vivos) {
  if (e.vencida || !(dano > 0)) return false;
  fixar(e, agora, vivos);
  e.v = Math.max(0, e.v - Math.min(MAX_GOLPE, dano));
  if (e.v <= 0) { e.vencida = true; e.v = 0; return true; }
  return false;
}
// a sala aceita o golpe? p = onde o jogador está, t = relógio da sala (s)
export function golpeValido(semente, p, t) {
  if (!Array.isArray(p) || !naCeu(p[2]) || Math.hypot(p[0], p[2] - MEIO_CEU) > R_ILHA + 30) return false;
  const v = voo(semente, t), q = v.p;
  return Math.hypot(p[0] - q[0], p[1] + 1 - q[1], p[2] - q[2]) <= ALCANCE_GOLPE;
}
// quem ganha a experiência quando ela cai: quem está no Céu, perto da ilha do meio
export const pertoDaLuta = (p) => Array.isArray(p) && naCeu(p[2]) && Math.hypot(p[0], p[2] - MEIO_CEU) < R_ILHA + 80;
// vencida: o portal de volta acende (as 9 casas do meio da bacia viram portal)
export const portalDaVitoria = () => celulasVolta().map(([x, y, z]) => [x, y, z, PORTAL_CEU]);
// o ovo (o troféu) fica em cima da borda da bacia, do lado de lá do portal
export const OVO = [0.5, TOPO_ILHA + 2, MEIO_CEU - 1.5];
