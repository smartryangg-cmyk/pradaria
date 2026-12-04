// Poções (como no clássico, com nomes e desenhos nossos), regras puras: sem tela. O jogo sem internet, a sala
// online e os testes do node usam as mesmas.
//
// O caminho:
//   3 vidros em V na bancada = 3 frascos; frasco na mão + tocar na água = frasco com água;
//   o fungo-de-brasa (nasce na areia-cinza do Mundo de Brasa) no suporte de poções faz a poção turva;
//   a poção turva com açúcar, cristal de brasa ou fatia de melancia vira poção de rapidez, força ou cura;
//   pedra-azul deixa a poção mais longa e pó de luzita deixa mais forte (e mais curta).
// O suporte de poções (cristal de brasa em cima de 3 pedregulhos) leva 20 s para fazer, e cada cristal no
// combustível dá para 20 vezes (como no clássico). Ninguém precisa ficar olhando: o estado guarda a hora (t)
// e avancar() faz a conta do tempo que passou, como a fornalha.
// Estado: { e: [id, n] | null (o ingrediente), c: [id, n] | null (cristais), f: [id, id, id] (frascos; 0 = vazio),
//   q (vezes de fogo que sobram), b (1 = fazendo agora), p (progresso, s), t (ms) }

export const SUPORTE = 200, FUNGO_BRASA = 201;
const AREIA_CINZA = 199;
export const ACUCAR = 1011, FATIA_MELANCIA = 1013, PEDRA_AZUL = 1129, CRISTAL_BRASA = 1132, PO_LUZITA = 1133;
export const P = {
  FRASCO: 1134, FRASCO_AGUA: 1135, TURVA: 1136,
  RAPIDEZ: 1137, RAPIDEZ_LONGA: 1138, RAPIDEZ_FORTE: 1139,
  FORCA: 1140, FORCA_LONGA: 1141, FORCA_FORTE: 1142,
  CURA: 1143, CURA_FORTE: 1144,
};
export const PRIMEIRA_POCAO = P.FRASCO, ULTIMA_POCAO = P.CURA_FORTE;

export const TEMPO_POCAO = 20; // segundos para fazer
export const DOSES_CRISTAL = 20; // vezes que um cristal de brasa dá
export const PILHA_SUPORTE = 64;

// ingrediente -> { de qual frasco: para qual }
export const POCAO_FAZ = {
  [FUNGO_BRASA]: { [P.FRASCO_AGUA]: P.TURVA },
  [ACUCAR]: { [P.TURVA]: P.RAPIDEZ },
  [CRISTAL_BRASA]: { [P.TURVA]: P.FORCA },
  [FATIA_MELANCIA]: { [P.TURVA]: P.CURA },
  [PEDRA_AZUL]: { [P.RAPIDEZ]: P.RAPIDEZ_LONGA, [P.FORCA]: P.FORCA_LONGA },
  [PO_LUZITA]: {
    [P.RAPIDEZ]: P.RAPIDEZ_FORTE, [P.RAPIDEZ_LONGA]: P.RAPIDEZ_FORTE,
    [P.FORCA]: P.FORCA_FORTE, [P.FORCA_LONGA]: P.FORCA_FORTE, [P.CURA]: P.CURA_FORTE,
  },
};
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const ingrediente = (id) => tem(POCAO_FAZ, id);
export const combustivel = (id) => id === CRISTAL_BRASA;
// vai num dos 3 lugares de frasco: frasco com água e as poções (o frasco vazio não, como no clássico)
export const ehFrascoCheio = (id) => Number.isInteger(id) && id >= P.FRASCO_AGUA && id <= ULTIMA_POCAO;
export const ehPocao = ehFrascoCheio; // dá para beber (a água e a turva não fazem nada, como no clássico)
export const pilhaPocao = (id) => (ehFrascoCheio(id) ? 1 : 64); // poção não empilha

// o que a poção faz: [efeito, força (nível), segundos]; cura é na hora
export const EFEITO_DE = {
  [P.RAPIDEZ]: ['rapidez', 1, 180], [P.RAPIDEZ_LONGA]: ['rapidez', 1, 480], [P.RAPIDEZ_FORTE]: ['rapidez', 2, 90],
  [P.FORCA]: ['forca', 1, 180], [P.FORCA_LONGA]: ['forca', 1, 480], [P.FORCA_FORTE]: ['forca', 2, 90],
  [P.CURA]: ['cura', 1, 0], [P.CURA_FORTE]: ['cura', 2, 0],
};
export const NOME_EFEITO = { rapidez: 'Rapidez', forca: 'Força', cura: 'Cura' };
export const CURA_POR_NIVEL = 4; // vida (meios corações): 2 corações por nível, como no clássico
export const TEMPO_BEBER = 1.6; // segundos segurando para beber

// ---------------------------------------------------------------- suporte de poções
export const suporteNovo = (agora = Date.now()) => ({ e: null, c: null, f: [0, 0, 0], q: 0, b: 0, p: 0, t: agora });
const pilhaOk = (v, teste) => Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && teste(v[0])
  && Number.isInteger(v[1]) && v[1] >= 1 && v[1] <= PILHA_SUPORTE;
// o que veio guardado (ou da rede) volta sempre certo
export function normalizarSuporte(o, agora = Date.now()) {
  const s = suporteNovo(agora);
  if (!o || typeof o !== 'object') return s;
  if (pilhaOk(o.e, ingrediente)) s.e = [o.e[0], o.e[1]];
  if (pilhaOk(o.c, combustivel)) s.c = [o.c[0], o.c[1]];
  if (Array.isArray(o.f)) for (let i = 0; i < 3; i++) s.f[i] = ehFrascoCheio(o.f[i]) ? o.f[i] : 0;
  s.q = Number.isInteger(o.q) ? Math.max(0, Math.min(DOSES_CRISTAL, o.q)) : 0;
  s.p = Number.isFinite(o.p) ? Math.max(0, Math.min(TEMPO_POCAO, o.p)) : 0;
  s.b = o.b ? 1 : 0;
  if (!s.b) s.p = 0;
  s.t = Number.isFinite(o.t) ? Math.min(o.t, agora) : agora;
  return s;
}

// o ingrediente serve para algum frasco que está ali?
export function podeFazer(s) {
  if (!s.e) return false;
  const faz = POCAO_FAZ[s.e[0]];
  return s.f.some((id) => id && tem(faz, id));
}
// faz a conta do tempo que passou até `agora`. Devolve quantas vezes ficou pronto.
export function avancar(s, agora = Date.now()) {
  let dt = Math.max(0, Math.min(3 * 86400, (agora - s.t) / 1000));
  s.t = agora;
  let feitas = 0;
  for (;;) {
    if (!podeFazer(s)) { s.b = 0; s.p = 0; break; }
    if (!s.b) {
      // começa: gasta uma vez do fogo (acabou: queima um cristal, que dá 20)
      if (s.q <= 0) {
        if (!s.c) break;
        s.q = DOSES_CRISTAL; s.c[1]--; if (!s.c[1]) s.c = null;
      }
      s.q--; s.b = 1; s.p = 0;
    }
    if (dt <= 1e-9) break;
    const passo = Math.min(dt, TEMPO_POCAO - s.p);
    s.p += passo; dt -= passo;
    if (s.p < TEMPO_POCAO - 1e-9) break;
    const faz = POCAO_FAZ[s.e[0]];
    s.f = s.f.map((id) => (id && tem(faz, id) ? faz[id] : id));
    s.e[1]--; if (!s.e[1]) s.e = null;
    s.b = 0; s.p = 0; feitas++;
  }
  return feitas;
}
export const fazendo = (s) => !!s.b;

// lugares: 'e' ingrediente, 'c' combustível, 'f0' 'f1' 'f2' frascos
export const LUGARES = ['e', 'c', 'f0', 'f1', 'f2'];
const frasco = (k) => (k === 'f0' ? 0 : k === 'f1' ? 1 : k === 'f2' ? 2 : -1);
// quantos cabem ali
export function caberNoSuporte(s, k, id, n) {
  if (!Number.isInteger(n) || n < 1) return 0;
  const i = frasco(k);
  if (i >= 0) return ehFrascoCheio(id) && !s.f[i] ? 1 : 0;
  if (k !== 'e' && k !== 'c') return 0;
  if (k === 'e' ? !ingrediente(id) : !combustivel(id)) return 0;
  if (s[k] && s[k][0] !== id) return 0;
  return Math.max(0, Math.min(n, PILHA_SUPORTE - (s[k] ? s[k][1] : 0)));
}
export function porNoSuporte(s, k, id, n) {
  const q = caberNoSuporte(s, k, id, n);
  if (q <= 0) return 0;
  const i = frasco(k);
  if (i >= 0) s.f[i] = id;
  else s[k] = s[k] ? [id, s[k][1] + q] : [id, q];
  if (s.b && !podeFazer(s)) { s.b = 0; s.p = 0; }
  return q;
}
// tirar: devolve [id, n] tirados (até `n`). Tirou o ingrediente ou o frasco no meio: começa de novo (o fogo já foi)
export function tirarDoSuporte(s, k, n = PILHA_SUPORTE) {
  const i = frasco(k);
  let r = null;
  if (i >= 0) { if (!s.f[i]) return null; r = [s.f[i], 1]; s.f[i] = 0; }
  else {
    if ((k !== 'e' && k !== 'c') || !s[k]) return null;
    const q = Math.max(0, Math.min(n, s[k][1]));
    if (!q) return null;
    r = [s[k][0], q];
    s[k][1] -= q; if (!s[k][1]) s[k] = null;
  }
  if (s.b && !podeFazer(s)) { s.b = 0; s.p = 0; }
  return r;
}
// para onde vai uma pilha da mochila com mover rápido (como no clássico: cristal vai para o fogo primeiro)
export function lugarPara(s, id) {
  if (combustivel(id) && caberNoSuporte(s, 'c', id, 1)) return 'c';
  if (ingrediente(id) && caberNoSuporte(s, 'e', id, 1)) return 'e';
  if (ehFrascoCheio(id)) for (const k of ['f0', 'f1', 'f2']) if (caberNoSuporte(s, k, id, 1)) return k;
  return null;
}
// tudo o que tem dentro (quebrou o suporte: cai no chão)
export const conteudoSuporte = (s) => [s.e, s.c, ...s.f.filter(Boolean).map((id) => [id, 1])].filter(Boolean);
// como vai para a rede: com a idade em vez da hora (cada aparelho tem o seu relógio)
export const suportePublico = (s, agora = Date.now()) => ({ e: s.e, c: s.c, f: s.f, q: s.q, b: s.b, p: Math.round(s.p * 100) / 100, idade: Math.max(0, agora - s.t) });
export const suporteDaRede = (o, agora = Date.now()) => normalizarSuporte({ ...o, t: agora - (Number(o && o.idade) || 0) }, agora);

// ---------------------------------------------------------------- fungo-de-brasa
// nasce em cima da areia-cinza (brasa-regras.js); só fica em pé em cima dela, como no clássico
export const chaoDoFungo = (b) => b === AREIA_CINZA;

// ---------------------------------------------------------------- efeitos (no aparelho de quem bebeu)
// efs = { rapidez: [nível, segundos que faltam], forca: [...] }
export function normalizarEfeitos(o) {
  const e = {};
  if (!o || typeof o !== 'object') return e;
  for (const k of ['rapidez', 'forca']) {
    const v = o[k];
    if (Array.isArray(v) && Number.isInteger(v[0]) && v[0] >= 1 && v[0] <= 2 && Number.isFinite(v[1]) && v[1] > 0) e[k] = [v[0], Math.min(480, v[1])];
  }
  return e;
}
// bebeu: devolve { cura: vida que volta } (0 se nada); o efeito novo só troca o que tem se for mais forte,
// ou igual e mais longo (como no clássico)
export function beber(efs, id) {
  const d = EFEITO_DE[id];
  if (!d) return { cura: 0 };
  const [k, n, seg] = d;
  if (k === 'cura') return { cura: CURA_POR_NIVEL * n };
  const ja = efs[k];
  if (!ja || n > ja[0] || (n === ja[0] && seg > ja[1])) efs[k] = [n, seg];
  return { cura: 0, efeito: k };
}
// passa o tempo; devolve os efeitos que acabaram agora
export function tiqueEfeitos(efs, dt) {
  const acabou = [];
  for (const k of Object.keys(efs)) {
    efs[k][1] -= dt;
    if (efs[k][1] <= 0) { delete efs[k]; acabou.push(k); }
  }
  return acabou;
}
// rapidez: +20% por nível; força: +3 de dano por nível (como no clássico)
export const fatorRapidez = (efs) => 1 + 0.2 * (efs.rapidez ? efs.rapidez[0] : 0);
export const bonusForca = (efs) => 3 * (efs.forca ? efs.forca[0] : 0);
