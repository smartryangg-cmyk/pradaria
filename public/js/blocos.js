// Definição dos blocos e geração procedural do atlas de texturas (arte original, feita em código).
import * as THREE from '../vendor/three.module.min.js';
import { rngSemente } from './ruido.js';
import { DEFS_ERAS, PINTORES, BE } from './blocos-eras.js';
import { pintarAtlas, reduzir, TILES_PINTADOS } from './texturas.js';
import { M, DEFS_MEC, PINTORES_MEC } from './blocos-mecanismos.js';
import { MV, DEFS_MOVEIS, PINTORES_MOVEIS } from './moveis.js';
export { M };
import { DEFS_FORMAS, INVENTARIO_FORMAS } from './formas-defs.js';
import { ESCADA_MAO, TOCHA } from './escada-mao.js';
import { FOGO, ISQUEIRO } from './fogo-regras.js';
import { desenharIcone } from './icones.js';
import { LAVA, LAVA_CORRENTE, LAVA_CAINDO, OBSIDIANA } from './lava-regras.js';
import { REPETIDOR, PISTAO, CABECA } from './pistao-regras.js';
export { INVENTARIO_FORMAS };

export const AR = 0;
export const B = {
  GRAMA: 1, TERRA: 2, PEDRA: 3, AREIA: 4, AGUA: 5, TRONCO: 6, FOLHAS: 7, TABUAS: 8, VIDRO: 9,
  TIJOLO: 10, FLOR_VERMELHA: 11, FLOR_AMARELA: 12, CAPIM: 13, LA_BRANCA: 14, LA_VERMELHA: 15,
  LA_AZUL: 16, LA_AMARELA: 17, LA_VERDE: 18, LA_ROSA: 19, PEDRISCO: 20, LAMPIAO: 21, FLOR_AZUL: 22,
  // 23..30 são as águas correntes (veja abaixo)
  TERRA_ARADA: 31, TRIGO: 32, FENO: 33, BANCADA: 34,
  // mundo clássico (biomas, cavernas e minérios): 60..79, tiles 28..40
  // (neve, grama com neve, gelo e arenito são os blocos das eras: BE.BLOCO_NEVE, BE.NEVE, BE.GELO, BE.ARENITO)
  CACTO: 63, CASCALHO: 65,
  CARVAO: 66, FERRO: 67, OURO: 68, DIAMANTE: 69, ROCHA_MAE: 70,
  TRONCO_PINHEIRO: 71, FOLHAS_PINHEIRO: 72, TRONCO_BETULA: 73, FOLHAS_SELVA: 74, ARBUSTO_SECO: 75,
  // trigo plantado crescendo (plantacoes.js): broto -> verde -> Trigo maduro
  TRIGO_BROTO: 76, TRIGO_VERDE: 77,
  // muda que vira árvore (arvores-regras.js): cai das folhas
  MUDA: 78, MUDA_PINHEIRO: 79,
  // lã nas 16 cores do clássico (as 6 primeiras são 14..19): 232..241, tiles 214..223
  LA_LARANJA: 232, LA_MAGENTA: 233, LA_AZUL_CLARO: 234, LA_LIMAO: 235, LA_CINZA: 236, LA_CINZA_CLARO: 237, LA_CIANO: 238, LA_ROXA: 239, LA_MARROM: 240, LA_PRETA: 241,
  // natureza do clássico: abóbora e cogumelos (nascem no mundo novo; gerador.js), tiles 224..227
  ABOBORA: 242, COGUMELO_MARROM: 243, COGUMELO_VERMELHO: 244, TEIA_BLOCO: 245,
  // tijolo de pedra (4 pedras) e melancia (nasce na selva, dá fatias), tiles 229..231
  TIJOLO_PEDRA: 246, MELANCIA: 247,
};

// tiles: [cima, baixo, lados]
export const BLOCOS = [];
function def(id, nome, tiles, o = {}) {
  BLOCOS[id] = {
    id, nome, tiles: Array.isArray(tiles) ? tiles : [tiles, tiles, tiles],
    solido: o.solido ?? true, opaco: o.opaco ?? true, planta: !!o.planta, agua: !!o.agua,
    forma: o.forma || null, chao: o.chao === undefined ? null : !!o.chao, brilho: o.brilho || 0, icone: o.icone ?? null,
    translucido: !!o.translucido, // meio transparente (vidro colorido): mundo.js desenha com graf.matTranslucido
  };
}
def(AR, 'Ar', 0, { solido: false, opaco: false });
def(B.GRAMA, 'Grama', [0, 2, 1]);
def(B.TERRA, 'Terra', 2);
def(B.PEDRA, 'Pedra', 3);
def(B.AREIA, 'Areia', 4);
def(B.AGUA, 'Água', 5, { solido: false, opaco: false, agua: true });
def(B.TRONCO, 'Tronco', [6, 6, 7]);
def(B.FOLHAS, 'Folhas', 8);
def(B.TABUAS, 'Tábuas', 9);
def(B.VIDRO, 'Vidro', 10, { opaco: false });
def(B.TIJOLO, 'Tijolo', 11);
def(B.FLOR_VERMELHA, 'Flor vermelha', 12, { solido: false, opaco: false, planta: true });
def(B.FLOR_AMARELA, 'Flor amarela', 13, { solido: false, opaco: false, planta: true });
def(B.CAPIM, 'Capim', 14, { solido: false, opaco: false, planta: true });
def(B.LA_BRANCA, 'Lã branca', 15);
def(B.LA_VERMELHA, 'Lã vermelha', 16);
def(B.LA_AZUL, 'Lã azul', 17);
def(B.LA_AMARELA, 'Lã amarela', 18);
def(B.LA_VERDE, 'Lã verde', 19);
def(B.LA_ROSA, 'Lã rosa', 20);
def(B.LA_LARANJA, 'Lã laranja', 214);
def(B.LA_MAGENTA, 'Lã magenta', 215);
def(B.LA_AZUL_CLARO, 'Lã azul-clara', 216);
def(B.LA_LIMAO, 'Lã verde-limão', 217);
def(B.LA_CINZA, 'Lã cinza', 218);
def(B.LA_CINZA_CLARO, 'Lã cinza-clara', 219);
def(B.LA_CIANO, 'Lã ciano', 220);
def(B.LA_ROXA, 'Lã roxa', 221);
def(B.LA_MARROM, 'Lã marrom', 222);
def(B.LA_PRETA, 'Lã preta', 223);
def(B.ABOBORA, 'Abóbora', [224, 224, 225]);
def(B.COGUMELO_MARROM, 'Cogumelo marrom', 226, { solido: false, opaco: false, planta: true });
def(B.COGUMELO_VERMELHO, 'Cogumelo vermelho', 227, { solido: false, opaco: false, planta: true });
def(B.TEIA_BLOCO, 'Teia', 228, { solido: false, opaco: false, planta: true, chao: false }); // prende quem passa (jogador.js); com espada sai fio; fica no ar (pendurada no teto)
def(B.TIJOLO_PEDRA, 'Tijolo de pedra', 229);
def(B.MELANCIA, 'Melancia', [230, 230, 231]);
// vidro colorido nas 16 cores do clássico (meio transparente: mundo.js desenha com graf.matTranslucido)
// blocos 35..46 e 248..251, tiles 234..249, na ordem das lãs (VIDRO_COLORIDO[i] tem a cor de LAS[i])
export const VIDRO_COLORIDO = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 248, 249, 250, 251];
export const LAS = [14, 15, 16, 17, 18, 19, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241];
const NOMES_VIDRO = ['branco', 'vermelho', 'azul', 'amarelo', 'verde', 'rosa', 'laranja', 'magenta', 'azul-claro', 'verde-limão', 'cinza', 'cinza-claro', 'ciano', 'roxo', 'marrom', 'preto'];
VIDRO_COLORIDO.forEach((id, i) => def(id, 'Vidro ' + NOMES_VIDRO[i], 234 + i, { opaco: false, translucido: true }));
def(B.PEDRISCO, 'Pedrisco', 21);
def(B.LAMPIAO, 'Lampião', 22);
def(B.FLOR_AZUL, 'Flor azul', 23, { solido: false, opaco: false, planta: true });
def(B.TERRA_ARADA, 'Terra de plantar', 24);
def(B.TRIGO, 'Trigo', 25, { solido: false, opaco: false, planta: true });
def(B.FENO, 'Feno', [26, 26, 27]);
def(B.CACTO, 'Cacto', [29, 29, 28]);
def(B.CASCALHO, 'Cascalho', 30);
def(B.CARVAO, 'Minério de carvão', 31);
def(B.FERRO, 'Minério de ferro', 32);
def(B.OURO, 'Minério de ouro', 33);
def(B.DIAMANTE, 'Minério de diamante', 34);
def(B.ROCHA_MAE, 'Rocha-mãe', 35);
def(B.TRONCO_PINHEIRO, 'Tronco de pinheiro', [6, 6, 36]);
def(B.FOLHAS_PINHEIRO, 'Folhas de pinheiro', 37);
def(B.TRONCO_BETULA, 'Tronco de bétula', [6, 6, 38]);
def(B.FOLHAS_SELVA, 'Folhas da selva', 39);
def(B.ARBUSTO_SECO, 'Arbusto seco', 40, { solido: false, opaco: false, planta: true });
def(B.TRIGO_BROTO, 'Trigo plantado', 140, { solido: false, opaco: false, planta: true });
def(B.TRIGO_VERDE, 'Trigo crescendo', 141, { solido: false, opaco: false, planta: true });
def(B.MUDA, 'Muda de árvore', 143, { solido: false, opaco: false, planta: true });
def(B.MUDA_PINHEIRO, 'Muda de pinheiro', 144, { solido: false, opaco: false, planta: true });
def(B.BANCADA, 'Bancada', [128, 9, 129]);
// jogo clássico: fornalha (fornalha-regras.js) e blocos de metal (blocos 188..210, tiles 168..191)
export const FORNALHA = 188, BLOCO_FERRO = 190, BLOCO_OURO = 191, BLOCO_DIAMANTE = 192;
def(FORNALHA, 'Fornalha', [169, 169, 168]);
def(BLOCO_FERRO, 'Bloco de ferro', 170);
def(BLOCO_OURO, 'Bloco de ouro', 171);
def(BLOCO_DIAMANTE, 'Bloco de diamante', 172);
// encantar (encantos-regras.js): minério de pedra-azul e a mesa de encantar (topo, lado, baixo de obsidiana)
export const MINERIO_AZUL = 193, MESA_ENCANTAR = 194;
def(MINERIO_AZUL, 'Minério de pedra-azul', 202);
def(MESA_ENCANTAR, 'Mesa de encantar', [203, 151, 204]);
// Mundo de Brasa (brasa-regras.js): portal, pedra-de-brasa, luzita (brilha), minério de brasa, areia-cinza
export const PORTAL_BRASA = 195, PEDRA_BRASA = 196, LUZITA = 197, MINERIO_BRASA = 198, AREIA_CINZA = 199;
def(PORTAL_BRASA, 'Portal', 210, { solido: false, opaco: false, brilho: 1 });
def(PEDRA_BRASA, 'Pedra-de-brasa', 209);
def(LUZITA, 'Luzita', 211, { brilho: 1 });
def(MINERIO_BRASA, 'Minério de brasa', 212);
def(AREIA_CINZA, 'Areia-cinza', 213);
// poções (pocoes-regras.js): suporte de poções (topo, lado, baixo) e o fungo-de-brasa (nasce na areia-cinza)
export const SUPORTE_POCOES = 200, FUNGO_BRASA = 201;
def(SUPORTE_POCOES, 'Suporte de poções', [113, 114, 115]);
def(FUNGO_BRASA, 'Fungo-de-brasa', 116, { solido: false, opaco: false, planta: true });
// ruínas de brasa (brasa-regras.js): tijolo de brasa, rachado, grade (deixa ver através) e o entalhado (brilha)
export const TIJOLO_BRASA = 202, TIJOLO_RACHADO = 203, GRADE_BRASA = 204, TIJOLO_ENTALHADO = 205;
def(TIJOLO_BRASA, 'Tijolo de brasa', 250);
def(TIJOLO_RACHADO, 'Tijolo de brasa rachado', 251);
def(GRADE_BRASA, 'Grade de brasa', 252, { opaco: false });
def(TIJOLO_ENTALHADO, 'Tijolo entalhado de brasa', 161, { brilho: 0.6 });
// Céu Partido (ceu-regras.js): moldura do santuário (vazia e com olho), portal do céu, pedra-clara e cristal-do-céu.
// Tiles 166, 167, 254, 255. A moldura tem o lado de pedra-clara e o encaixe em cima; o cristal é feito do mesmo
// céu estrelado do portal (brilha)
export const MOLDURA_CEU = 206, MOLDURA_OLHO = 207, PORTAL_CEU = 208, PEDRA_CLARA = 209, CRISTAL_CEU = 210;
def(MOLDURA_CEU, 'Moldura do céu', [167, 166, 166]);
def(MOLDURA_OLHO, 'Moldura do céu com olho', [254, 166, 166], { brilho: 0.4 });
def(PORTAL_CEU, 'Portal do céu', 255, { solido: false, opaco: false, brilho: 1 });
def(PEDRA_CLARA, 'Pedra-clara', 166);
def(CRISTAL_CEU, 'Cristal-do-céu', 255, { brilho: 1 });

// ---------- itens (não são blocos: não vão para o mundo) ----------
// Números a partir de 1000, longe de todos os blocos (0..255). Receitas e força das ferramentas: receitas.js.
export const ITEM = {
  GRAVETO: 1000,
  PICARETA_MADEIRA: 1001, PICARETA_PEDRA: 1002,
  MACHADO_MADEIRA: 1003, MACHADO_PEDRA: 1004,
  PA_MADEIRA: 1005, PA_PEDRA: 1006,
  CARNE: 1007, COURO: 1008, // caem dos bichos (animais.js -> economia.js CAI_BICHO)
  ISQUEIRO, // 1010: acende fogo (fogo-regras.js)
  ACUCAR: 1011, BOLO: 1012, // cana-regras.js
  FATIA_MELANCIA: 1013, // cai da melancia (receitas.js); 9 fatias fazem a melancia de volta
  BOLA_NEVE: 1014, // cai do bloco de neve quebrado com pá; 4 bolas fazem o bloco de volta
  TESOURA: 1015, // tosa a ovelha (1 a 3 lãs) e corta folhas, lã e teia rápido (receitas.js, quebra-regras.js)
  SEMENTES: 1018, // jogo clássico: caem do capim e do trigo; plantadas na Terra de plantar viram trigo crescendo
  BOLA_ARGILA: 1024, // jogo clássico: cai do barro (argila do fundo da água); 4 bolas fazem o barro de volta
  PEDERNEIRA: 1016, // jogo clássico: o cascalho solta 1 vez em 10 (receitas.js); com a barra de ferro faz o isqueiro
  MACA: 1017, // cai das folhas de árvore no jogo clássico (receitas.js); é comida (fome-regras.js)
  BALDE: 1009, // balde vazio: pega a água parada (fonte). Cheio, é a Água na mão; colocar a água devolve o balde
  // jogo clássico (receitas.js IDS): minérios, fornalha, ferramentas de ferro e diamante
  CARVAO: 1100, BARRA_FERRO: 1101, BARRA_OURO: 1102, DIAMANTE: 1103, CARNE_ASSADA: 1104,
  PICARETA_FERRO: 1105, MACHADO_FERRO: 1106, PA_FERRO: 1107, PICARETA_DIAMANTE: 1108, MACHADO_DIAMANTE: 1109, PA_DIAMANTE: 1110,
  // monstros da noite (monstros-regras.js)
  TEIA: 1111, CARNE_ESTRAGADA: 1112, ESPADA_MADEIRA: 1113, ESPADA_PEDRA: 1114, ESPADA_FERRO: 1115, ESPADA_DIAMANTE: 1116,
  // ferramentas e espada de ouro (jogo clássico, receitas.js)
  PICARETA_OURO: 1019, MACHADO_OURO: 1020, PA_OURO: 1021, ESPADA_OURO: 1022,
  // armadura (armadura-regras.js)
  CAPACETE_COURO: 1117, PEITORAL_COURO: 1118, CALCA_COURO: 1119, BOTAS_COURO: 1120,
  CAPACETE_FERRO: 1121, PEITORAL_FERRO: 1122, CALCA_FERRO: 1123, BOTAS_FERRO: 1124,
  CAPACETE_DIAMANTE: 1125, PEITORAL_DIAMANTE: 1126, CALCA_DIAMANTE: 1127, BOTAS_DIAMANTE: 1128,
  // encantar (encantos-regras.js)
  PEDRA_AZUL: 1129, PAPEL: 1130, LIVRO: 1131, CRISTAL_BRASA: 1132, PO_LUZITA: 1133,
  // monstros do Mundo de Brasa (monstros-regras.js)
  VARA_BRASA: 1145,
  // poções (pocoes-regras.js P): frasco, frasco com água, poção turva e as poções
  FRASCO: 1134, FRASCO_AGUA: 1135, POCAO_TURVA: 1136, POCAO_RAPIDEZ: 1137, POCAO_RAPIDEZ_LONGA: 1138, POCAO_RAPIDEZ_FORTE: 1139,
  POCAO_FORCA: 1140, POCAO_FORCA_LONGA: 1141, POCAO_FORCA_FORTE: 1142, POCAO_CURA: 1143, POCAO_CURA_FORTE: 1144,
  OLHO_CEU: 1150, // Céu Partido (ceu-regras.js): encaixa na moldura do santuário; jogado, aponta para ele
};
export const ITENS = {
  [ITEM.GRAVETO]: { nome: 'Graveto', tile: 130 },
  [ITEM.PICARETA_MADEIRA]: { nome: 'Picareta de madeira', tile: 131 },
  [ITEM.PICARETA_PEDRA]: { nome: 'Picareta de pedra', tile: 132 },
  [ITEM.MACHADO_MADEIRA]: { nome: 'Machado de madeira', tile: 133 },
  [ITEM.MACHADO_PEDRA]: { nome: 'Machado de pedra', tile: 134 },
  [ITEM.PA_MADEIRA]: { nome: 'Pá de madeira', tile: 135 },
  [ITEM.PA_PEDRA]: { nome: 'Pá de pedra', tile: 136 },
  [ITEM.CARNE]: { nome: 'Carne', tile: 137 },
  [ITEM.COURO]: { nome: 'Couro', tile: 138 },
  [ITEM.BALDE]: { nome: 'Balde', tile: 142 },
  [ISQUEIRO]: { nome: 'Isqueiro', tile: 153 },
  [1011]: { nome: 'Açúcar', tile: 157 },
  [1012]: { nome: 'Bolo', tile: 158 },
  [1013]: { nome: 'Fatia de melancia', tile: 232 },
  [1014]: { nome: 'Bola de neve', tile: 233 },
  [1015]: { nome: 'Tesoura', tile: 146 },
  [1018]: { nome: 'Sementes', tile: 147 },
  // sem tile livre no atlas: no chão aparece com a textura do barro (material 145, tile 84); na mochila, a bolinha da bola de neve
  // pintada da cor do barro (iconeBloco)
  [1024]: { nome: 'Bola de argila', tile: 84, material: 145, bola: { tile: 233, cor: '#b07850' } },
  // pederneira: no 3D (caída no chão) usa o tile do cascalho; na mochila tem desenho próprio (lasca escura), sem tile novo
  [1016]: { nome: 'Pederneira', tile: 30, desenho: desenharPederneira },
  // maçã: o ícone da mochila é desenhado (icones.js 'maca'); o atlas não tem tile livre, então no chão ela
  // aparece com o tile vermelho da fatia de melancia (232) até ganhar um tile próprio
  [1017]: { nome: 'Maçã', tile: 232, desenho: 'maca' },
  [ITEM.CARVAO]: { nome: 'Carvão', tile: 173 },
  [ITEM.BARRA_FERRO]: { nome: 'Barra de ferro', tile: 174 },
  [ITEM.BARRA_OURO]: { nome: 'Barra de ouro', tile: 175 },
  [ITEM.DIAMANTE]: { nome: 'Diamante', tile: 176 },
  [ITEM.CARNE_ASSADA]: { nome: 'Carne assada', tile: 177 },
  [ITEM.PICARETA_FERRO]: { nome: 'Picareta de ferro', tile: 178 },
  [ITEM.MACHADO_FERRO]: { nome: 'Machado de ferro', tile: 179 },
  [ITEM.PA_FERRO]: { nome: 'Pá de ferro', tile: 180 },
  [ITEM.PICARETA_DIAMANTE]: { nome: 'Picareta de diamante', tile: 181 },
  [ITEM.MACHADO_DIAMANTE]: { nome: 'Machado de diamante', tile: 182 },
  [ITEM.PA_DIAMANTE]: { nome: 'Pá de diamante', tile: 183 },
  [ITEM.TEIA]: { nome: 'Fio de teia', tile: 188 },
  [ITEM.CARNE_ESTRAGADA]: { nome: 'Carne estragada', tile: 189 },
  [ITEM.ESPADA_MADEIRA]: { nome: 'Espada de madeira', tile: 184 },
  [ITEM.ESPADA_PEDRA]: { nome: 'Espada de pedra', tile: 185 },
  [ITEM.ESPADA_FERRO]: { nome: 'Espada de ferro', tile: 186 },
  [ITEM.ESPADA_DIAMANTE]: { nome: 'Espada de diamante', tile: 187 },
  // ouro: o mesmo desenho das de ferro, com o metal pintado de ouro na hora (tinta; o atlas não tem tile livre)
  [ITEM.PICARETA_OURO]: { nome: 'Picareta de ouro', tile: 178, tinta: 'ouro' },
  [ITEM.MACHADO_OURO]: { nome: 'Machado de ouro', tile: 179, tinta: 'ouro' },
  [ITEM.PA_OURO]: { nome: 'Pá de ouro', tile: 180, tinta: 'ouro' },
  [ITEM.ESPADA_OURO]: { nome: 'Espada de ouro', tile: 186, tinta: 'ouro' },
  [ITEM.CAPACETE_COURO]: { nome: 'Capacete de couro', tile: 190 },
  [ITEM.PEITORAL_COURO]: { nome: 'Peitoral de couro', tile: 191 },
  [ITEM.CALCA_COURO]: { nome: 'Calça de couro', tile: 192 },
  [ITEM.BOTAS_COURO]: { nome: 'Botas de couro', tile: 193 },
  [ITEM.CAPACETE_FERRO]: { nome: 'Capacete de ferro', tile: 194 },
  [ITEM.PEITORAL_FERRO]: { nome: 'Peitoral de ferro', tile: 195 },
  [ITEM.CALCA_FERRO]: { nome: 'Calça de ferro', tile: 196 },
  [ITEM.BOTAS_FERRO]: { nome: 'Botas de ferro', tile: 197 },
  [ITEM.CAPACETE_DIAMANTE]: { nome: 'Capacete de diamante', tile: 198 },
  [ITEM.PEITORAL_DIAMANTE]: { nome: 'Peitoral de diamante', tile: 199 },
  [ITEM.CALCA_DIAMANTE]: { nome: 'Calça de diamante', tile: 200 },
  [ITEM.BOTAS_DIAMANTE]: { nome: 'Botas de diamante', tile: 201 },
  [ITEM.PEDRA_AZUL]: { nome: 'Pedra-azul', tile: 206 },
  [ITEM.CRISTAL_BRASA]: { nome: 'Cristal de brasa', tile: 205 },
  [ITEM.PO_LUZITA]: { nome: 'Pó de luzita', tile: 253 },
  [ITEM.VARA_BRASA]: { nome: 'Vara de brasa', tile: 145 },
  [ITEM.PAPEL]: { nome: 'Papel', tile: 207 },
  [ITEM.LIVRO]: { nome: 'Livro', tile: 208 },
  [ITEM.FRASCO]: { nome: 'Frasco de vidro', tile: 117 },
  [ITEM.FRASCO_AGUA]: { nome: 'Frasco com água', tile: 118 },
  [ITEM.POCAO_TURVA]: { nome: 'Poção turva', tile: 119 },
  [ITEM.POCAO_RAPIDEZ]: { nome: 'Poção de rapidez', tile: 121 },
  [ITEM.POCAO_RAPIDEZ_LONGA]: { nome: 'Poção de rapidez longa', tile: 122 },
  [ITEM.POCAO_RAPIDEZ_FORTE]: { nome: 'Poção de rapidez II', tile: 123 },
  [ITEM.POCAO_FORCA]: { nome: 'Poção de força', tile: 124 },
  [ITEM.POCAO_FORCA_LONGA]: { nome: 'Poção de força longa', tile: 125 },
  [ITEM.POCAO_FORCA_FORTE]: { nome: 'Poção de força II', tile: 126 },
  [ITEM.POCAO_CURA]: { nome: 'Poção de cura', tile: 127 },
  [ITEM.POCAO_CURA_FORTE]: { nome: 'Poção de cura II', tile: 139 },
  [ITEM.OLHO_CEU]: { nome: 'Olho-do-céu', tile: 254 },
};
// tintas: repintam o metal cinza de um tile de ferro (o cabo de madeira fica como está).
// escuro/claro: as cores do ouro para a sombra e o brilho do ferro (as da barra de ouro);
// mult: a mesma ideia para o 3D (itens no chão), que só pode multiplicar a cor do atlas
export const TINTAS = {
  ouro: { escuro: [168, 121, 15], claro: [255, 214, 70], mult: [1, 0.82, 0.3] },
};
// cor nova de um pixel [r,g,b] com a tinta (só o que é cinza muda)
export function tingir(r, g, b, t) {
  if (Math.max(r, g, b) - Math.min(r, g, b) > 30) return null; // colorido: cabo, guarda
  const k = Math.max(0, Math.min(1.15, (0.3 * r + 0.59 * g + 0.11 * b - 147) / 79)); // 147 sombra, 226 brilho do ferro
  return t.escuro.map((e, i) => Math.max(0, Math.min(255, Math.round(e + (t.claro[i] - e) * k))));
}
export const ehItem = (id) => id >= 1000;
// nome de qualquer coisa que cabe na mão (bloco ou item)
export const nomeDe = (id) => (ehItem(id) ? ITENS[id] && ITENS[id].nome : BLOCOS[id] && BLOCOS[id].nome) || '?';

// Água corrente: nasce das fontes (o bloco Água) e não é salva nem enviada pela rede;
// cada aparelho recalcula sozinho a partir das fontes. Nível 1 = perto da fonte, 7 = a pontinha.
export const AGUA_CORRENTE = [];
for (let n = 1; n <= 7; n++) {
  AGUA_CORRENTE[n] = 22 + n; // 23..29
  def(AGUA_CORRENTE[n], 'Água corrente', 5, { solido: false, opaco: false, agua: true });
}
export const AGUA_CAINDO = 30; // cachoeira: água que desce
def(AGUA_CAINDO, 'Cachoeira', 5, { solido: false, opaco: false, agua: true });

// ---------- engenharia: energia e máquinas ----------
// Números a partir de 100 (longe dos blocos comuns). Os estados "_LIGADO" das máquinas não são
// salvos nem enviados pela rede: cada aparelho recalcula a energia sozinho (veja energia.js).
// Só a alavanca, o botão e a placa de pressão guardam o estado (são o que o jogador mexe).
export const E = {
  FIO: 100, FIO_LIGADO: 101,
  ALAVANCA: 102, ALAVANCA_LIGADA: 103,
  BOTAO: 104, BOTAO_LIGADO: 105,
  PLACA: 106, PLACA_LIGADA: 107,
  LAMPADA: 108, LAMPADA_LIGADA: 109,
  PORTAO: 110, PORTAO_ABERTO: 111,
  VENTILADOR: 112, VENTILADOR_LIGADO: 113,
  SINO: 114, SINO_LIGADO: 115,
  CONFETE: 116, CONFETE_LIGADO: 117,
  SENSOR: 118, SENSOR_LIGADO: 119,
  PISCA: 120, PISCA_LIGADO: 121,
  TRAMPOLIM: 122,
  ESTEIRA: 123, // 123..126: andando para +x, +z, -x, -z
};
export const ESTEIRA_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const MAX_ID = 126;
const T = { FIO: 48, FIO_LIG: 49, BOTAO: 50, LAMP: 51, LAMP_LIG: 52, PORTAO: 53, PORTAO_ABERTO: 54, METAL: 55, VENT: 56, TRAMP: 57, ESTEIRA: 58, SINO: 59, CONFETE: 60, SENSOR: 61, PISCA: 62, ALAVANCA: 63 };
const fino = { solido: false, opaco: false, chao: true };
def(E.FIO, 'Fio', T.FIO, { ...fino, forma: 'fio' });
def(E.FIO_LIGADO, 'Fio', T.FIO_LIG, { ...fino, forma: 'fio', brilho: 1 });
def(E.ALAVANCA, 'Alavanca', [T.FIO, 21, 9], { ...fino, forma: 'alavanca', icone: T.ALAVANCA });
def(E.ALAVANCA_LIGADA, 'Alavanca', [T.FIO_LIG, 21, 9], { ...fino, forma: 'alavanca', icone: T.ALAVANCA });
def(E.BOTAO, 'Botão', T.BOTAO, { ...fino, forma: 'botao', icone: T.BOTAO });
def(E.BOTAO_LIGADO, 'Botão', T.BOTAO, { ...fino, forma: 'botao', icone: T.BOTAO, brilho: 0.6 });
def(E.PLACA, 'Placa de pisar', 21, { ...fino, forma: 'placa' });
def(E.PLACA_LIGADA, 'Placa de pisar', 21, { ...fino, forma: 'placa', brilho: 0.3 });
def(E.LAMPADA, 'Lâmpada', T.LAMP);
def(E.LAMPADA_LIGADA, 'Lâmpada', T.LAMP_LIG, { brilho: 1 });
def(E.PORTAO, 'Portão', T.PORTAO, { opaco: false });
def(E.PORTAO_ABERTO, 'Portão', T.PORTAO_ABERTO, { solido: false, opaco: false });
def(E.VENTILADOR, 'Ventilador', [T.VENT, T.METAL, T.METAL]);
def(E.VENTILADOR_LIGADO, 'Ventilador', [T.VENT, T.METAL, T.METAL], { brilho: 0.35 });
def(E.SINO, 'Sino', [T.METAL, T.METAL, T.SINO]);
def(E.SINO_LIGADO, 'Sino', [T.METAL, T.METAL, T.SINO], { brilho: 0.4 });
def(E.CONFETE, 'Canhão de confete', [T.CONFETE, T.METAL, T.METAL]);
def(E.CONFETE_LIGADO, 'Canhão de confete', [T.CONFETE, T.METAL, T.METAL], { brilho: 0.4 });
def(E.SENSOR, 'Sensor de noite', [T.SENSOR, T.METAL, T.METAL]);
def(E.SENSOR_LIGADO, 'Sensor de noite', [T.SENSOR, T.METAL, T.METAL], { brilho: 0.5 });
def(E.PISCA, 'Pisca-pisca', T.PISCA);
def(E.PISCA_LIGADO, 'Pisca-pisca', T.PISCA, { brilho: 0.8 });
def(E.TRAMPOLIM, 'Trampolim', [T.TRAMP, T.METAL, T.METAL]);
for (let d = 0; d < 4; d++) def(E.ESTEIRA + d, 'Esteira', [T.ESTEIRA, T.METAL, T.METAL], { forma: 'esteira' });
// repetidor e pistão (pistao-regras.js): o jeito (para onde estão virados, o atraso) fica no meta de mundo.js
// tiles: 148 topo do repetidor, 149 lado do pistão, 160 cara do pistão e da cabeça (texturas.js)
def(REPETIDOR, 'Repetidor', [148, 3, 3], { ...fino, forma: 'repetidor', icone: 148 });
def(PISTAO, 'Pistão', [160, 21, 149], { opaco: false, forma: 'pistao' });
def(CABECA, 'Cabeça do pistão', [160, 9, 149], { opaco: false, forma: 'cabeca' }); // não vai para a mochila: sai e entra com o pistão


// mecanismos das construções (portas, catavento, mó, forno...): IDs 47..59, veja blocos-mecanismos.js
for (const [id, nome, tiles, o] of DEFS_MEC) def(id, nome, tiles, o);
// formas que não são cubos (80..99): veja formas-defs.js e formas.js
for (const [id, nome, tiles, o] of DEFS_FORMAS) def(id, nome, tiles, o);
// móveis das casas (cama, cadeira, mesa, balcão, estantes): IDs 176..187, veja moveis.js
for (const [id, nome, tiles, o] of DEFS_MOVEIS) def(id, nome, tiles, o);
// lava (lava-regras.js): fonte, corrente (3 níveis) e caindo; não é sólida, brilha; obsidiana dura
def(LAVA, 'Lava', 150, { solido: false, opaco: false, brilho: 1 });
for (let n = 1; n <= 3; n++) def(LAVA_CORRENTE[n], 'Lava', 150, { solido: false, opaco: false, brilho: 1 });
def(LAVA_CAINDO, 'Lava', 150, { solido: false, opaco: false, brilho: 1 });
def(OBSIDIANA, 'Obsidiana', 151);
def(FOGO, 'Fogo', 152, { solido: false, opaco: false, planta: true, brilho: 1 }); // fogo-regras.js (não vai para a mochila)
def(TOCHA, 'Tocha', [150, 9, 9], { solido: false, opaco: false, forma: 'tocha', chao: true, brilho: 0.6 });
def(223, 'Baú', [154, 154, 155]);
def(224, 'Cana-de-açúcar', 156, { solido: false, opaco: false, planta: true }); // cana-regras.js
// bolo colocado, de 7 fatias (225) a 1 fatia (231): bolo-regras.js
for (let b = 225; b <= 231; b++) def(b, 'Bolo', [159, 158, 158], { solido: true, opaco: false, forma: 'bolo', chao: true }); // bau-regras.js: guarda 27 pilhas
// escada de mão (escada-mao.js): 4 giros, de madeira, presa na parede
for (let d = 0; d < 4; d++) def(ESCADA_MAO + d, 'Escada de mão', 9, { solido: false, opaco: false, forma: 'escadamao' });

// blocos das eras (mundo Linha do Tempo): IDs 128..175, veja blocos-eras.js
for (const [id, nome, tiles, o] of DEFS_ERAS) def(id, nome, tiles, o);

// tabelas rápidas para o gerador de malha
export const SOLIDO = new Uint8Array(256);
export const OPACO = new Uint8Array(256);
export const PLANTA = new Uint8Array(256);
export const AGUA = new Uint8Array(256); // qualquer água (fonte, corrente ou caindo)
export const FOLHAGEM = new Uint8Array(256); // folhas que balançam com o vento
FOLHAGEM[B.FOLHAS] = FOLHAGEM[B.FOLHAS_PINHEIRO] = FOLHAGEM[B.FOLHAS_SELVA] = 1;
// nível do líquido: 0 = fonte, 1..7 = corrente, 8 = caindo
export const NIVEL = new Uint8Array(256);
export const BRILHO = new Float32Array(256); // quanto o bloco brilha sozinho (0..1)
export const PRECISA_CHAO = new Uint8Array(256); // some se tirar o bloco de baixo
for (const b of BLOCOS) {
  if (!b) continue;
  SOLIDO[b.id] = b.solido ? 1 : 0; OPACO[b.id] = b.opaco ? 1 : 0; PLANTA[b.id] = b.planta ? 1 : 0; AGUA[b.id] = b.agua ? 1 : 0;
  BRILHO[b.id] = b.brilho; PRECISA_CHAO[b.id] = (b.planta && b.chao !== false) || b.chao ? 1 : 0;
}
BRILHO[B.LAMPIAO] = 1;
for (let n = 1; n <= 7; n++) NIVEL[AGUA_CORRENTE[n]] = n;
NIVEL[AGUA_CAINDO] = 8;

// Ordem dos blocos no inventário (modo criativo)
export const INVENTARIO = [
  B.GRAMA, B.TERRA, B.PEDRA, B.PEDRISCO, B.TIJOLO_PEDRA, B.AREIA, B.TRONCO, B.TABUAS, B.FOLHAS, B.VIDRO, B.TIJOLO,
  B.LAMPIAO, TOCHA, ESCADA_MAO, B.FENO, B.BANCADA, B.TERRA_ARADA, B.LA_BRANCA, B.LA_VERMELHA, B.LA_AZUL, B.LA_AMARELA, B.LA_VERDE, B.LA_ROSA,
  B.LA_LARANJA, B.LA_MAGENTA, B.LA_AZUL_CLARO, B.LA_LIMAO, B.LA_CINZA, B.LA_CINZA_CLARO, B.LA_CIANO, B.LA_ROXA, B.LA_MARROM, B.LA_PRETA,
  ...VIDRO_COLORIDO,
  B.FLOR_VERMELHA, B.FLOR_AMARELA, B.FLOR_AZUL, B.COGUMELO_MARROM, B.COGUMELO_VERMELHO, B.ABOBORA, B.MELANCIA, B.TEIA_BLOCO, B.CAPIM, B.TRIGO, B.MUDA, B.MUDA_PINHEIRO, B.AGUA, LAVA, OBSIDIANA,
  BE.BLOCO_NEVE, BE.GELO, BE.ARENITO, BE.ARENITO_ENTALHADO,
  B.CACTO, B.CASCALHO, B.CARVAO, B.FERRO, B.OURO, B.DIAMANTE, PEDRA_BRASA, AREIA_CINZA, LUZITA, MINERIO_BRASA, PEDRA_CLARA, TIJOLO_BRASA, TIJOLO_RACHADO, GRADE_BRASA, TIJOLO_ENTALHADO,
  B.TRONCO_PINHEIRO, B.FOLHAS_PINHEIRO, B.TRONCO_BETULA, B.FOLHAS_SELVA, B.ARBUSTO_SECO,
  M.PORTA, 84, 85, 90, 95, M.FORNO, M.FARINHA, M.PAO,
  MV.CAMA, MV.CADEIRA, MV.MESA, MV.BALCAO, MV.ESTANTE, MV.ESTANTE_PAO,
];
// blocos que não existem no clássico: só com o mod "Blocos extras" (moinho, forno de pão, farinha, móveis da vila)
export const BLOCOS_EXTRAS = new Set([49, 50, 51, 52, 53, 54, 55, 56, 57, 59, 180, 181, 182, 183, 184, 185, 187]);
// aba "Engenharia" do inventário
export const INVENTARIO_MAQUINAS = [
  E.ALAVANCA, E.BOTAO, E.PLACA, E.SENSOR, E.PISCA, E.FIO,
  E.LAMPADA, E.PORTAO, E.VENTILADOR, E.SINO, E.CONFETE, E.TRAMPOLIM, E.ESTEIRA,
  M.CATAVENTO, M.CABO, M.MO, M.SARILHO, REPETIDOR, PISTAO,
];

export const TILE = 16;
export const COLS = 8;
export const LINHAS = 32; // tiles 64..127: eras (blocos-eras.js); 128..: bancada e itens (pintarCriacao)

function hex(c) { return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; }

const var_ = (c, r, amt) => { const k = 1 + (r() - 0.5) * amt; return [c[0] * k, c[1] * k, c[2] * k, 255]; };

// ---------- texturas ----------
// A arte de todos os tiles está em texturas.js (pintada em "unidades de 16", com relevo).
// Resoluções: 16px (Leve, ícones, partículas, mapa), 32px (Bonita) e 64px (Linda/Ultra).
// As UVs são as mesmas em todas; trocar a resolução é só trocar a imagem da textura.

// Caminho antigo e compatível: quem quiser um tile simples de 16px pinta com pintarTile(img, idx, fn)
// dentro de pintarLegado. Esses tiles valem onde texturas.js não pinta nada e são ampliados (pixelado).
const tilesLegado = new Set();
function pintarTile(img, idx, fn) {
  tilesLegado.add(idx);
  const ox = (idx % COLS) * TILE, oy = Math.floor(idx / COLS) * TILE;
  const W = COLS * TILE;
  const r = rngSemente(idx * 7919 + 13);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const c = fn(x, y, r); // [r,g,b,a]
    const i = ((oy + y) * W + ox + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = c[3] ?? 255;
  }
}
// tiles de 16px "à moda antiga": valem só onde texturas.js não pinta (ex.: itens 130..138)
function pintarLegado(img) {
  for (const t in PINTORES) pintarTile(img, +t, PINTORES[t]); // eras (texturas.js pinta por cima)
  pintarCriacao(img);
  for (const [t, fn] of Object.entries(PINTORES_MEC)) pintarTile(img, +t, fn);
  for (const [t, fn] of Object.entries(PINTORES_MOVEIS)) pintarTile(img, +t, fn);
}
let legado = null;
function aplicarLegado(dados, T) {
  if (!legado) { legado = { data: new Uint8ClampedArray(COLS * TILE * LINHAS * TILE * 4) }; tilesLegado.clear(); pintarLegado(legado); }
  const W = COLS * T, S = T / TILE, pintados = new Set(TILES_PINTADOS);
  for (const idx of tilesLegado) {
    if (pintados.has(idx)) continue;
    const ox = (idx % COLS) * T, oy = Math.floor(idx / COLS) * T;
    const lx = (idx % COLS) * TILE, ly = Math.floor(idx / COLS) * TILE;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = ((oy + y) * W + ox + x) * 4, j = ((ly + Math.floor(y / S)) * COLS * TILE + lx + Math.floor(x / S)) * 4;
      for (let k = 0; k < 4; k++) dados[i + k] = legado.data[j + k];
    }
  }
  return dados;
}
function canvasDe(dados, T) {
  const cv = document.createElement('canvas');
  cv.width = COLS * T; cv.height = LINHAS * T;
  // o 16px é lido muitas vezes (partículas, ícones, mapa)
  const ctx = cv.getContext('2d', T === TILE ? { willReadFrequently: true } : undefined);
  const img = ctx.createImageData(cv.width, cv.height);
  img.data.set(aplicarLegado(dados, T));
  ctx.putImageData(img, 0, 0);
  return cv;
}

// pinta o atlas de T px em workers (divide os tiles entre eles); sem worker, pinta aqui mesmo
function pintarEmWorkers(T) {
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  let ws;
  try { ws = Array.from({ length: n }, () => new Worker(new URL('./texturas-worker.js', import.meta.url), { type: 'module' })); }
  catch { return Promise.resolve(pintarAtlas(T)); }
  // reparte por custo parecido: alterna os tiles entre os workers
  const listas = ws.map(() => []);
  TILES_PINTADOS.forEach((idx, k) => listas[k % n].push(idx));
  const W = COLS * T, total = new Uint8ClampedArray(W * LINHAS * T * 4);
  return Promise.all(ws.map((w, k) => new Promise((ok, falha) => {
    w.onmessage = (e) => {
      const { lista, dados } = e.data;
      for (const idx of lista) {
        const ox = (idx % COLS) * T, oy = Math.floor(idx / COLS) * T;
        for (let y = 0; y < T; y++) { const i = ((oy + y) * W + ox) * 4; total.set(dados.subarray(i, i + T * 4), i); }
      }
      w.terminate(); ok();
    };
    w.onerror = (e) => { w.terminate(); falha(e); };
    w.postMessage({ id: k, T, lista: listas[k] });
  }))).then(() => total, () => pintarAtlas(T));
}

// Atlas: começa em 16px (feito do 32px reduzido). tex.userData.definirResolucao(16|32|64) troca a imagem;
// 32 e 64 são gerados na primeira vez que forem pedidos (64 em workers, sem travar o jogo).
export function criarAtlas() {
  const t0 = performance.now();
  const d32 = pintarAtlas(32);
  const cv16 = canvasDe(reduzir(d32, 32), TILE);
  const canvases = { 16: cv16 };
  let d32guardado = d32, pedido64 = null;
  const tempos = { 16: performance.now() - t0 };
  const tex = new THREE.CanvasTexture(cv16);
  tex.magFilter = THREE.NearestFilter;
  // mipmaps "pixelados": tira a cintilação ao longe sem borrar de perto
  tex.minFilter = THREE.NearestMipmapNearestFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.resolucao = 16;
  tex.userData.tempos = tempos; // ms de geração por resolução (medição)
  let alvo = 16;
  const usar = (res) => {
    if (alvo !== res || !canvases[res] || tex.userData.resolucao === res) return;
    tex.dispose(); // o tamanho muda: a GPU precisa de uma textura nova (a antiga tem tamanho fixo)
    tex.image = canvases[res];
    tex.userData.resolucao = res;
    tex.needsUpdate = true;
  };
  tex.userData.definirResolucao = (res) => {
    res = res >= 64 ? 64 : res >= 32 ? 32 : 16;
    alvo = res;
    if (res === 32 && !canvases[32]) {
      const t1 = performance.now();
      canvases[32] = canvasDe(d32guardado || pintarAtlas(32), 32);
      d32guardado = null;
      tempos[32] = performance.now() - t1;
    }
    if (res === 64 && !canvases[64] && !pedido64) {
      const t1 = performance.now();
      pedido64 = pintarEmWorkers(64).then((d) => { canvases[64] = canvasDe(d, 64); tempos[64] = performance.now() - t1; usar(alvo); });
    }
    usar(res);
  };
  tex.userData.definirHD = (hd) => tex.userData.definirResolucao(hd ? 32 : 16); // nome antigo
  return { tex, canvas: cv16 };
}

// bancada (128 topo, 129 lado) e itens (130..138): graveto, ferramentas, carne e couro
function pintarCriacao(img) {
  const mad = hex(0xc89a5a), madEsc = hex(0x7a5634), cabo = hex(0x9a7040), caboEsc = hex(0x5a3d22);
  // 128 bancada topo: tampo de tábuas com grade de trabalho no meio
  pintarTile(img, 128, (x, y, r) => {
    const borda = x === 0 || y === 0 || x === 15 || y === 15;
    if (borda) return var_(madEsc, r, 0.1);
    const grade = x > 3 && x < 12 && y > 3 && y < 12;
    if (grade) return var_((x - 4) % 3 === 2 || (y - 4) % 3 === 2 ? madEsc : hex(0xb08955), r, 0.08);
    return var_(y % 4 === 3 ? hex(0x9a7040) : mad, r, 0.1);
  });
  // 129 bancada lado: pernas, gaveta e ferramentas penduradas
  pintarTile(img, 129, (x, y, r) => {
    if (y < 3) return var_(y === 2 ? madEsc : mad, r, 0.1);
    if (x < 2 || x > 13) return var_(madEsc, r, 0.1);
    if (y > 4 && y < 8 && x > 3 && x < 12) return var_(y === 6 && x > 6 && x < 9 ? hex(0xe6c056) : hex(0xa77a45), r, 0.08);
    if (x === 5 && y > 8 && y < 14) return var_(cabo, r, 0.1);
    if (y === 9 && x > 3 && x < 7) return var_(hex(0x8c8f96), r, 0.08);
    if (x === 10 && y > 9 && y < 14) return var_(cabo, r, 0.1);
    if (y > 8 && y < 11 && x > 9 && x < 13) return var_(hex(0x8c8f96), r, 0.08);
    return var_(y % 4 === 1 ? hex(0x8a6236) : hex(0xa77a45), r, 0.12);
  });
  // cabo diagonal (de baixo-esquerda até o meio) comum a todas as ferramentas
  const caboEm = (x, y) => (x + y === 15 || x + y === 16) && x >= 2 && x <= 10;
  const ferramenta = (cabeca) => (x, y, r) => {
    const c = cabeca(x, y);
    if (c) return var_(c, r, 0.08);
    if (caboEm(x, y)) return var_(x + y === 16 ? caboEsc : cabo, r, 0.08);
    return [0, 0, 0, 0];
  };
  const pedraC = hex(0x8c8f96), pedraE = hex(0x5f6166);
  // 130 graveto
  pintarTile(img, 130, (x, y, r) => {
    if (x + y === 15 && x >= 3 && x <= 12) return var_(cabo, r, 0.08);
    if (x + y === 16 && x >= 3 && x <= 12) return var_(caboEsc, r, 0.08);
    return [0, 0, 0, 0];
  });
  // 150 lava: laranja quente com manchas escuras de crosta e pontos amarelos
  pintarTile(img, 150, (x, y, r) => {
    const o = Math.sin(x * 0.9 + y * 0.35) + Math.sin(y * 1.1 - x * 0.5) * 0.8;
    if (o > 1.2) return var_(hex(0xffe066), r, 0.08);
    if (o < -1.1) return var_(hex(0x9a2a10), r, 0.1);
    return var_(o > 0.3 ? hex(0xff9a1f) : hex(0xe8561a), r, 0.1);
  });
  // 151 obsidiana: quase preta, roxa, com riscos brilhantes
  pintarTile(img, 151, (x, y, r) => {
    if ((x * 3 + y * 5) % 17 === 0 || (x * 7 + y * 2) % 23 === 0) return var_(hex(0x6b4fa0), r, 0.1);
    return var_(((x >> 2) + (y >> 2)) % 3 ? hex(0x1c1430) : hex(0x2a1d45), r, 0.12);
  });
  // 152 fogo: chamas amarelas e laranjas subindo, fundo transparente (desenhado em cruz como as plantas)
  pintarTile(img, 152, (x, y, r) => {
    const larg = 7.5 - Math.abs(Math.sin(x * 1.3) * 2.5) - (15 - y) * 0.05;
    const topo = 3 + Math.abs(Math.sin(x * 0.9 + 1) * 5) + (Math.abs(x - 7.5) > 5 ? 3 : 0);
    if (y < topo || Math.abs(x - 7.5) > larg) return [0, 0, 0, 0];
    const meio = Math.abs(x - 7.5) < 3 && y > topo + 3;
    return var_(meio ? hex(0xffe066) : y > 11 ? hex(0xe8561a) : hex(0xff9a1f), r, 0.08);
  });
  // 153 isqueiro: corpo de ferro com pedra e faísca
  pintarTile(img, 153, (x, y, r) => {
    if (x >= 4 && x <= 11 && y >= 6 && y <= 14) return var_(x < 6 ? hex(0x5d6670) : hex(0x8a949e), r, 0.06);
    if (x >= 6 && x <= 9 && y >= 3 && y <= 5) return var_(hex(0x3a3a3a), r, 0.05);
    if ((x === 11 && y === 2) || (x === 12 && y === 3) || (x === 13 && y === 1)) return [255, 210, 80, 255];
    return [0, 0, 0, 0];
  });
  // 154 baú (tampa e fundo): tábuas com borda escura
  pintarTile(img, 154, (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return var_(madEsc, r, 0.05);
    return var_(y % 5 === 2 ? madEsc : mad, r, 0.1);
  });
  // 155 baú (lados): tábuas, faixa da tampa e o fecho de ferro no meio
  pintarTile(img, 155, (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15 || y === 5) return var_(madEsc, r, 0.05);
    if (x >= 6 && x <= 9 && y >= 4 && y <= 8) return var_(x === 6 || x === 9 || y === 8 ? hex(0x4b4f55) : hex(0xb8bec6), r, 0.05);
    return var_(y % 5 === 2 ? madEsc : mad, r, 0.1);
  });
  // 156 cana-de-açúcar: talos verdes com nós claros, fundo transparente (em cruz, como as plantas)
  pintarTile(img, 156, (x, y, r) => {
    const talo = [2, 7, 12].find((c) => x >= c && x <= c + 1);
    if (talo === undefined) return (x === 4 || x === 9 || x === 14) && y % 6 === 3 ? var_(hex(0x6fae3a), r, 0.1) : [0, 0, 0, 0];
    if ((y + talo) % 5 === 0) return var_(hex(0xc9e08a), r, 0.06);
    return var_(x === talo ? hex(0x7cc04a) : hex(0x5a9a34), r, 0.08);
  });
  // 157 açúcar: montinho branco
  pintarTile(img, 157, (x, y, r) => {
    const d = Math.hypot((x - 7.5) / 6, (y - 11) / 4);
    if (y > 13 || d > 1 || y < 6) return [0, 0, 0, 0];
    return var_((x * 7 + y * 3) % 5 ? hex(0xf4f4f0) : hex(0xd8dbe0), r, 0.04);
  });
  // 232 fatia de melancia: meia-lua vermelha com casca verde e sementes escuras
  pintarTile(img, 232, (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 4);
    if (y < 4 || d > 9.5) return [0, 0, 0, 0];
    if (d > 8.3) return var_(hex(0x2f6b22), r, 0.06); // casca
    if (d > 7.4) return var_(hex(0xd8e8a8), r, 0.05); // parte branca
    if (y === 4) return var_(hex(0xf0605a), r, 0.04);
    if ((x * 5 + y * 3) % 13 === 0 && d < 6.5) return var_(hex(0x2a1a14), r, 0.04); // semente
    return var_(hex(0xe03a3a), r, 0.07);
  });
  // 233 bola de neve: bolinha branca com sombra azulada embaixo
  pintarTile(img, 233, (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 8);
    if (d > 5.2) return [0, 0, 0, 0];
    if (d > 4.4) return var_(hex(0xa9bccd), r, 0.04);
    return var_(x - y > 2 ? hex(0xd5e1ec) : x + y < 11 ? hex(0xffffff) : hex(0xf0f5fa), r, 0.03);
  });
  // 147 sementes (o 254 ficou com o olho-do-céu): punhado de grãos ovais, verde-amarelados, com ponta mais escura
  pintarTile(img, 147, (x, y, r) => {
    for (const [cx, cy, inc] of [[5, 6, 1], [10, 5, -1], [7.5, 10, 1], [3.5, 11.5, -1], [12, 10.5, 1], [9.5, 13.5, -1]]) {
      const dx = x - cx, dy = y - cy, u = (dx + inc * dy * 0.6) / 1.4, v = (dy - inc * dx * 0.3) / 2.1;
      const d = u * u + v * v;
      if (d > 1) continue;
      if (v > 0.55) return var_(hex(0x6e6a2a), r, 0.06); // pontinha
      return var_(d < 0.3 && u < 0 ? hex(0xd8d88a) : hex(0x9fa64a), r, 0.06);
    }
    return [0, 0, 0, 0];
  });
  // 158 bolo: massa com cobertura branca e pontinhos vermelhos
  pintarTile(img, 158, (x, y, r) => {
    if (x < 2 || x > 13 || y < 5 || y > 13) return [0, 0, 0, 0];
    if (y <= 7) return (x * 5 + y) % 7 === 0 ? var_(hex(0xd9363e), r, 0.05) : var_(hex(0xfbf6ec), r, 0.04);
    if (y === 8) return var_(x % 3 ? hex(0xfbf6ec) : hex(0xb07a48), r, 0.05);
    return var_(hex(0xb07a48), r, 0.1);
  });
  // 159 cobertura do bolo (em cima do bolo colocado): branca com pontinhos vermelhos
  pintarTile(img, 159, (x, y, r) => ((x * 7 + y * 5) % 11 === 0 ? var_(hex(0xd9363e), r, 0.05) : var_(hex(0xfbf6ec), r, 0.04)));
  // 142 balde: de tábuas, com aros escuros e alça
  pintarTile(img, 142, (x, y, r) => {
    const alca = Math.hypot(x - 7.5, y - 6.5);
    if (y <= 6 && alca > 5.2 && alca < 6.3) return var_(caboEsc, r, 0.06);
    // um pouco mais largo em cima
    if (y >= 6 && y <= 14 && Math.abs(x - 7.5) <= 5.5 - (y - 6) * 0.2) {
      if (y === 6) return var_(madEsc, r, 0.05);
      if (y === 8 || y === 13) return var_(hex(0x4b4f55), r, 0.05);
      return var_(x % 3 === 0 ? madEsc : mad, r, 0.1);
    }
    return [0, 0, 0, 0];
  });
  // picareta: arco no alto
  const picareta = (c, e) => (x, y) => {
    const d = Math.hypot(x - 4, y - 11.5);
    if (d > 9.6 && d < 11.8 && x >= 3 && y <= 9) return d > 11 ? e : c;
    return null;
  };
  pintarTile(img, 131, ferramenta(picareta(mad, madEsc)));
  pintarTile(img, 132, ferramenta(picareta(pedraC, pedraE)));
  // machado: lâmina larga no alto, de um lado do cabo
  const machado = (c, e) => (x, y) => {
    if (x >= 7 && x <= 13 && y >= 1 && y <= 7 && (x - 7) + (7 - y) >= 2 && x + y >= 9 && x + y <= 18) return x === 13 || y === 1 ? e : c;
    return null;
  };
  pintarTile(img, 133, ferramenta(machado(mad, madEsc)));
  pintarTile(img, 134, ferramenta(machado(pedraC, pedraE)));
  // pá: lâmina arredondada na ponta
  const pa = (c, e) => (x, y) => {
    const d = Math.hypot(x - 11.5, y - 4.5);
    if (d < 3.4) return d > 2.6 ? e : c;
    return null;
  };
  pintarTile(img, 135, ferramenta(pa(mad, madEsc)));
  pintarTile(img, 136, ferramenta(pa(pedraC, pedraE)));
  // ferro (cinza claro, brilho) e diamante (azul-piscina)
  const ferroC = hex(0xdfe3e8), ferroE = hex(0x8d949c), diaC = hex(0x5fe0d6), diaE = hex(0x1f8f8a);
  pintarTile(img, 178, ferramenta(picareta(ferroC, ferroE)));
  // 146 tesoura (era o 250, que ficou com o tijolo de brasa das ruínas): duas lâminas de ferro em X e dois cabos redondos vermelhos
  pintarTile(img, 146, (x, y, r) => {
    const lamina = (y <= 9 && (Math.abs(x - (4 + y * 0.75)) < 1.1 || Math.abs(x - (11 - y * 0.75)) < 1.1)) && y >= 1;
    if (lamina) return var_(x + y < 12 ? ferroC : ferroE, r, 0.06);
    if (Math.hypot(x - 7.5, y - 8.5) < 1.2) return var_(hex(0x4b4f55), r, 0.04); // o pino
    for (const cx of [4.5, 10.5]) { const d = Math.hypot(x - cx, y - 12.5); if (d > 1.3 && d < 2.9) return var_(hex(0xc8323a), r, 0.06); }
    return [0, 0, 0, 0];
  });
  pintarTile(img, 179, ferramenta(machado(ferroC, ferroE)));
  pintarTile(img, 180, ferramenta(pa(ferroC, ferroE)));
  pintarTile(img, 181, ferramenta(picareta(diaC, diaE)));
  pintarTile(img, 182, ferramenta(machado(diaC, diaE)));
  pintarTile(img, 183, ferramenta(pa(diaC, diaE)));
  // 173 carvão: pedra preta com facetas
  pintarTile(img, 173, (x, y, r) => {
    const d = Math.abs(x - 7.5) + Math.abs(y - 8) * 1.1;
    if (d > 6.5) return [0, 0, 0, 0];
    if (d > 5.6) return var_(hex(0x16161a), r, 0.05);
    return var_((x + y * 2) % 7 === 0 ? hex(0x5a5a66) : (x > y ? hex(0x2a2a30) : hex(0x3a3a42)), r, 0.12);
  });
  // barras (lingotes): trapézio com topo claro
  const barra = (c, cl, e) => (x, y, r) => {
    if (y < 5 || y > 11) return [0, 0, 0, 0];
    const meia = 4 + (y - 5) * 0.55;
    if (Math.abs(x - 7.5) > meia) return [0, 0, 0, 0];
    if (y === 11 || Math.abs(x - 7.5) > meia - 1) return var_(e, r, 0.05);
    return var_(y < 7 ? cl : c, r, 0.06);
  };
  pintarTile(img, 174, barra(hex(0xc9ced4), hex(0xf2f4f6), hex(0x7d848c)));
  pintarTile(img, 175, barra(hex(0xf2c335), hex(0xfff2a0), hex(0xa8790f)));
  // 176 diamante: gema lapidada
  pintarTile(img, 176, (x, y, r) => {
    const topo = y >= 3 && y <= 6 && Math.abs(x - 7.5) <= 3 + (y - 3);
    const baixo = y > 6 && y <= 13 && Math.abs(x - 7.5) <= 6 - (y - 7);
    if (!topo && !baixo) return [0, 0, 0, 0];
    if (topo) return var_(x < 7 ? hex(0xb8fff8) : hex(0x7beee4), r, 0.05);
    return var_((x + y) % 4 === 0 ? hex(0xd8fffb) : x < 8 ? hex(0x4cd6cc) : hex(0x2aa9a1), r, 0.06);
  });
  // espadas: lâmina na diagonal, guarda atravessada e o cabo curto (184 madeira, 185 pedra, 186 ferro, 187 diamante)
  const espada = (c, e) => (x, y, r) => {
    if (x - y >= -6 && x - y <= -5 && x >= 2 && x <= 7) return var_(caboEsc, r, 0.06); // guarda
    if ((x + y === 15 || x + y === 16) && x >= 1 && x <= 3) return var_(x + y === 16 ? caboEsc : cabo, r, 0.08); // cabo
    if (x + y >= 14 && x + y <= 16 && x >= 5 && x <= 13 && !(x === 13 && x + y !== 15)) return var_(x + y === 15 ? c : e, r, 0.06); // lâmina
    return [0, 0, 0, 0];
  };
  pintarTile(img, 184, espada(mad, madEsc));
  pintarTile(img, 185, espada(pedraC, pedraE));
  pintarTile(img, 186, espada(ferroC, ferroE));
  pintarTile(img, 187, espada(diaC, diaE));
  // armadura: capacete, peitoral, calça e botas (190..193 couro, 194..197 ferro, 198..201 diamante)
  const PECAS = [
    ['................', '................', '................', '.....######.....', '...##llllll##...', '..#lloooooooo#..', '..#looooooooo#..', '..#oooooooooo#..', '..#ooo####ooo#..', '..#oo#....#oo#..', '..#oo#....#oo#..', '..####....####..', '................', '................', '................', '................'],
    ['................', '..###......###..', '.#lo#......#oo#.', '.#loo######ooo#.', '.#looooooooooo#.', '.###looooooo###.', '...#looooooo#...', '...#looooooo#...', '...#oooooooo#...', '...#oooooooo#...', '...#oooooooo#...', '...#oooooooo#...', '...##########...', '................', '................', '................'],
    ['................', '................', '...##########...', '...#llllllll#...', '...#looooooo#...', '...#looooooo#...', '...#looo#ooo#...', '...#loo#.#oo#...', '...#loo#.#oo#...', '...#loo#.#oo#...', '...#loo#.#oo#...', '...#ooo#.#oo#...', '...#####.####...', '................', '................', '................'],
    ['................', '................', '................', '................', '................', '................', '..####...####...', '..#lo#...#lo#...', '..#lo#...#lo#...', '..#oo#...#oo#...', '..#oo#...#oo#...', '.#ooo#..#ooo#...', '.#oooo#.#oooo#..', '.######.######..', '................', '................'],
  ];
  const peca = (m, c, cl, e) => (x, y, r) => {
    const k = m[y][x];
    return k === '.' ? [0, 0, 0, 0] : var_(k === '#' ? e : k === 'l' ? cl : c, r, 0.07);
  };
  [[hex(0xa0652f), hex(0xc98a4e), hex(0x5e3519)], [hex(0xc9ced4), hex(0xf2f4f6), hex(0x6d747c)], [hex(0x4cd6cc), hex(0xb8fff8), hex(0x1f8f8a)]]
    .forEach(([c, cl, e], j) => PECAS.forEach((m, k) => pintarTile(img, 190 + j * 4 + k, peca(m, c, cl, e))));
  // 188 fio de teia: novelo branco-acinzentado com fios soltos
  pintarTile(img, 188, (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 8);
    if (d < 4.6) return var_((x * 3 + y * 2) % 5 === 0 ? hex(0xb9bcc2) : hex(0xeef0f3), r, 0.05);
    if ((x - y === 5 && x > 10 && x < 15) || (x + y === 6 && x < 4)) return var_(hex(0xd6d9de), r, 0.04);
    return [0, 0, 0, 0];
  });
  // 189 carne estragada: a carne esverdeada com manchas
  pintarTile(img, 189, (x, y, r) => {
    const d = Math.hypot((x - 7.5) * 0.85, y - 8);
    if (d > 5.6) return [0, 0, 0, 0];
    if (d > 4.8) return var_(hex(0x3f4a22), r, 0.05);
    return var_((x * 7 + y * 3) % 6 === 0 ? hex(0x6b7d2e) : hex(0x9a8a4a), r, 0.1);
  });
  // 177 carne assada: a coxa, dourada
  pintarTile(img, 177, (x, y, r) => {
    const dx = x - 6, dy = y - 6, d = Math.hypot(dx, dy);
    if (d < 5.4) return var_(d > 4.5 ? hex(0x5e3216) : (dx + dy < -3 ? hex(0xd9954a) : hex(0xa9622a)), r, 0.06);
    const osso = x - y === 0 && x >= 10 && x <= 13;
    const ponta = Math.hypot(x - 13.2, y - 13.2) < 1.6;
    if (osso || ponta) return var_(hex(0xf3ead8), r, 0.04);
    if (x - y === 1 && x >= 11 && x <= 14 || x - y === -1 && x >= 10 && x <= 13) return var_(hex(0xcfc3a8), r, 0.04);
    return [0, 0, 0, 0];
  });
  // 168 fornalha (lado): pedra com a boca escura e grelha; 169 topo de pedra lisa
  const pedraFor = (x, y, r) => var_(((x >> 2) + (y >> 2) * 3) % 5 === 0 ? hex(0x6e7178) : (x % 8 === 0 || y % 5 === 0) ? hex(0x5c5f66) : hex(0x84878e), r, 0.1);
  pintarTile(img, 168, (x, y, r) => {
    if (x >= 4 && x <= 11 && y >= 8 && y <= 13) {
      if (y === 8 || x === 4 || x === 11) return var_(hex(0x3c3e44), r, 0.05);
      return var_(y >= 11 ? hex(0xff8a2a) : hex(0x1a1a1e), r, 0.12); // brasa no fundo da boca
    }
    if (x >= 4 && x <= 11 && y === 5) return var_(hex(0x3c3e44), r, 0.05);
    return pedraFor(x, y, r);
  });
  pintarTile(img, 169, (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15 ? var_(hex(0x5c5f66), r, 0.05) : pedraFor(x, y, r)));
  // blocos de metal: placa com borda e rebite
  const placa = (c, cl, e) => (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return var_(e, r, 0.05);
    if ((x === 2 || x === 13) && (y === 2 || y === 13)) return var_(cl, r, 0.03);
    return var_(x + y < 12 ? cl : c, r, 0.07);
  };
  pintarTile(img, 170, placa(hex(0xc9ced4), hex(0xeef1f4), hex(0x7d848c)));
  pintarTile(img, 171, placa(hex(0xf0bd2a), hex(0xffe67a), hex(0xa8790f)));
  pintarTile(img, 172, placa(hex(0x4cd6cc), hex(0xb8fff8), hex(0x1f8f8a)));
  // encantar: 203 topo da mesa (pano vermelho com livro aberto), 204 lado (obsidiana com faixa e brilho azul)
  pintarTile(img, 203, (x, y, r) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return var_(hex(0x2a1a3a), r, 0.05);
    const livro = x >= 4 && x <= 11 && y >= 5 && y <= 10;
    if (livro) {
      if (x === 7 || x === 8) return var_(hex(0x7a5230), r, 0.04); // lombada
      return var_(y % 2 === 0 && x !== 4 && x !== 11 ? hex(0xb9ad94) : hex(0xf1e9d4), r, 0.03);
    }
    if (x === 1 || y === 1 || x === 14 || y === 14) return var_(hex(0xd8b84a), r, 0.05); // borda dourada
    return var_((x + y) % 5 === 0 ? hex(0x8c1e28) : hex(0xb02a34), r, 0.08);
  });
  pintarTile(img, 204, (x, y, r) => {
    if (y <= 3) {
      if (y === 3) return var_(hex(0xd8b84a), r, 0.05);
      return var_((x + y) % 5 === 0 ? hex(0x8c1e28) : hex(0xb02a34), r, 0.08);
    }
    if ((x === 4 || x === 11) && y >= 7 && y <= 12) return var_(hex(0x5fa8ff), r, 0.1); // runas azuis
    if (y === 9 && x >= 6 && x <= 9) return var_(hex(0x5fa8ff), r, 0.1);
    return var_(((x * 5 + y * 3) % 7 === 0) ? hex(0x3a2550) : hex(0x1a1222), r, 0.12);
  });
  // 206 pedra-azul: pedrinha azul lapidada
  pintarTile(img, 206, (x, y, r) => {
    const d = Math.abs(x - 7.5) * 1.1 + Math.abs(y - 8);
    if (d > 6.2) return [0, 0, 0, 0];
    if (d > 5.3) return var_(hex(0x14306e), r, 0.05);
    return var_((x + y) % 5 === 0 ? hex(0x9cc0ff) : x < y ? hex(0x2a55c0) : hex(0x3d6ee0), r, 0.08);
  });
  // 205 cristal de brasa: lasca branca comprida, com brilho
  pintarTile(img, 205, (x, y, r) => {
    const a = x - 7.5, b = y - 7.5, u = (a + b) * 0.7071, v = (a - b) * 0.7071;
    if (Math.abs(u) > 6.2 || Math.abs(v) > 2.2 - Math.abs(u) * 0.18) return [0, 0, 0, 0];
    if (Math.abs(v) > 1.5 - Math.abs(u) * 0.12) return var_(hex(0x9a8e84), r, 0.04);
    return var_(v < 0 ? hex(0xfffaf2) : hex(0xe2d8cc), r, 0.05);
  });
  // 253 pó de luzita: montinho amarelo (234..249 é o vidro colorido)
  pintarTile(img, 253, (x, y, r) => {
    const d = Math.hypot((x - 7.5) / 6, (y - 10) / 3.6);
    if (y > 13 || d > 1) return [0, 0, 0, 0];
    if ((x * 7 + y * 3) % 11 === 0) return var_(hex(0xfff6c0), r, 0.05);
    return var_(d > 0.8 ? hex(0xb0801e) : hex(0xf0c040), r, 0.08);
  });
  // 145 vara de brasa (cai do fagulhão): varinha na diagonal, miolo amarelo e casca laranja, com fagulhas
  pintarTile(img, 145, (x, y, r) => {
    const a = x - 7.5, b = y - 7.5, u = (a - b) * 0.7071, v = (a + b) * 0.7071;
    if (Math.abs(u) > 6.6 || Math.abs(v) > 1.6) return (x * 5 + y * 3) % 17 === 0 && Math.abs(v) < 3.2 && Math.abs(u) < 6 ? var_(hex(0xffd860), r, 0.1) : [0, 0, 0, 0];
    if (Math.abs(v) > 0.9) return var_(Math.abs(u) > 5.6 ? hex(0x5a2a12) : hex(0xb8400e), r, 0.06);
    return var_(Math.abs(u) > 5.6 ? hex(0x8a3a12) : (Math.round(u) % 3 === 0 ? hex(0xfff0a0) : hex(0xffa82a)), r, 0.06);
  });
  // poções (pocoes-regras.js): 113..115 suporte de poções, 116 fungo-de-brasa, 117..127 e 139 os frascos
  pintarTile(img, 113, (x, y, r) => {
    // topo: base de pedra com 3 lugares de frasco e a vareta de cristal no meio
    if (Math.hypot(x - 7.5, y - 7.5) < 1.6) return var_(hex(0xfff2d8), r, 0.05);
    for (const [cx, cy] of [[3.5, 4], [11.5, 4], [7.5, 12.5]]) if (Math.hypot(x - cx, y - cy) < 2.2) return var_(hex(0x3a3f46), r, 0.06);
    if (x === 0 || y === 0 || x === 15 || y === 15) return var_(hex(0x4d5057), r, 0.05);
    return var_((x * 3 + y * 5) % 7 === 0 ? hex(0x6f737a) : hex(0x8a8e95), r, 0.08);
  });
  pintarTile(img, 114, (x, y, r) => {
    // lado: vareta branca de cristal, os braços e frascos coloridos pendurados em cima da base
    if (y >= 13) return var_(y === 13 ? hex(0x5c5f66) : hex(0x7d8188), r, 0.06);
    if (x >= 7 && x <= 8 && y >= 1) return var_(x === 7 ? hex(0xfff6e4) : hex(0xd8ccbc), r, 0.04);
    if (y === 5 && x >= 2 && x <= 13) return var_(hex(0x4a3a2c), r, 0.05);
    for (const [cx, cor] of [[3, 0xe04848], [12, 0x4fb0e8]]) {
      const d = Math.hypot(x - cx, y - 9.5);
      if (d < 2.4) return var_(hex(d > 1.7 ? 0xbfd8e2 : cor), r, 0.06);
      if (x === cx && (y === 6 || y === 7)) return var_(hex(0xbfd8e2), r, 0.04);
    }
    return var_((x * 3 + y * 5) % 9 === 0 ? hex(0x3a3d43) : hex(0x2e3136), r, 0.08); // fundo de pedra escura
  });
  pintarTile(img, 115, (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15 ? var_(hex(0x4d5057), r, 0.05) : var_(hex(0x6f737a), r, 0.1)));
  pintarTile(img, 116, (x, y, r) => {
    // fungo-de-brasa: talos tortos vermelho-escuros com bolinhas brilhando na ponta
    for (const [cx, topo, lado] of [[4, 6, 1], [8, 3, -1], [12, 7, 1]]) {
      const tx = cx + Math.round(Math.sin((y - topo) * 0.6) * lado);
      if (y >= topo && y <= 15 && x === tx) return var_(hex(0x6a1a24), r, 0.08);
      if (Math.hypot(x - cx, y - topo + 1) < 1.8) return var_(hex(y < topo - 1 ? 0xff8a4a : 0xc8322e), r, 0.08);
    }
    return [0, 0, 0, 0];
  });
  // frasco: gargalo com rolha, corpo redondo; cheio da cor; "longa" ganha uma faixa e "forte" uma estrelinha
  const vidroF = hex(0xd6eef4), bordaF = hex(0x6d8f9c);
  const frasco = (cor, cheio, marca) => (x, y, r) => {
    const d = Math.hypot(x - 7.5, y - 10);
    if (marca === 'forte' && ((x === 13 && y >= 1 && y <= 5) || (y === 3 && x >= 11 && x <= 15))) return var_(hex(0xfff3a0), r, 0.04);
    if (y >= 1 && y <= 2 && x >= 6 && x <= 9) return var_(hex(0x9a6a3a), r, 0.06); // rolha
    if (y >= 3 && y <= 5 && x >= 6 && x <= 9) return var_(x === 6 || x === 9 ? bordaF : vidroF, r, 0.04); // gargalo
    if (d > 5.6) return [0, 0, 0, 0];
    if (d > 4.7) return var_(bordaF, r, 0.04);
    if (cor == null || y < 10 - 4.7 + (cheio ? 1.5 : 4)) return Math.hypot(x - 5.5, y - 8) < 1.2 ? var_(hex(0xffffff), r, 0.02) : var_(vidroF, r, 0.04);
    if (marca === 'longa' && y === 11) return var_(hex(0xf4f0e0), r, 0.04);
    if (Math.hypot(x - 5.5, y - 8.5) < 1.1) return var_(hex(0xffffff), r, 0.02); // brilho
    return var_(hex(cor), r, 0.07);
  };
  pintarTile(img, 117, frasco(null));
  pintarTile(img, 118, frasco(0x3266d0, false));
  pintarTile(img, 119, frasco(0x8a7a9c, true));
  pintarTile(img, 121, frasco(0x5cd6e6, true));
  pintarTile(img, 122, frasco(0x5cd6e6, true, 'longa'));
  pintarTile(img, 123, frasco(0x5cd6e6, true, 'forte'));
  pintarTile(img, 124, frasco(0xc8322e, true));
  pintarTile(img, 125, frasco(0xc8322e, true, 'longa'));
  pintarTile(img, 126, frasco(0xc8322e, true, 'forte'));
  pintarTile(img, 127, frasco(0xf0589c, true));
  pintarTile(img, 139, frasco(0xf0589c, true, 'forte'));
  // 207 papel: folha clara com as linhas
  pintarTile(img, 207, (x, y, r) => {
    if (x < 3 || x > 12 || y < 2 || y > 13) return [0, 0, 0, 0];
    if (x === 3 || x === 12 || y === 2 || y === 13) return var_(hex(0xb9ad94), r, 0.04);
    return var_(y % 3 === 0 && x > 4 && x < 11 ? hex(0xc9c0aa) : hex(0xf6f0de), r, 0.03);
  });
  // 208 livro: capa de couro com as folhas aparecendo
  pintarTile(img, 208, (x, y, r) => {
    if (x < 3 || x > 12 || y < 2 || y > 13) return [0, 0, 0, 0];
    if (x === 12 && y > 2 && y < 13) return var_(hex(0xf1e9d4), r, 0.03); // folhas
    if (x === 3 || y === 2 || y === 13 || x === 11) return var_(hex(0x5e3519), r, 0.05);
    if (y === 5 && x > 5 && x < 10) return var_(hex(0xd8b84a), r, 0.05); // título
    return var_(hex(0xa0652f), r, 0.07);
  });
  // 137 carne: coxa de desenho animado (osso branco saindo do pedaço)
  pintarTile(img, 137, (x, y, r) => {
    const dx = x - 6, dy = y - 6, d = Math.hypot(dx, dy);
    if (d < 5.4) return var_(d > 4.5 ? hex(0x8e3b2c) : (dx + dy < -3 ? hex(0xe0806a) : hex(0xc4553f)), r, 0.06);
    const osso = x - y === 0 && x >= 10 && x <= 13;
    const ponta = Math.hypot(x - 13.2, y - 13.2) < 1.6;
    if (osso || ponta) return var_(hex(0xf3ead8), r, 0.04);
    if (x - y === 1 && x >= 11 && x <= 14 || x - y === -1 && x >= 10 && x <= 13) return var_(hex(0xcfc3a8), r, 0.04);
    return [0, 0, 0, 0];
  });
  // 138 couro: pele curtida esticada, com bordas onduladas e costura
  pintarTile(img, 138, (x, y, r) => {
    const onda = Math.sin(x * 1.3) * 0.7 + Math.sin(y * 1.1) * 0.7;
    const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
    const borda = Math.max(dx - 1.2, dy) + onda * 0.3;
    if (borda > 6.6) return [0, 0, 0, 0];
    if (borda > 5.8) return var_(hex(0x6e4424), r, 0.06);
    if (borda > 4.4 && borda < 5 && (x + y) % 2 === 0) return var_(hex(0xe9d3a6), r, 0.04);
    return var_(hex(0xa8703f), r, 0.1);
  });
}

// coordenadas UV de um tile (com pequena margem para evitar sangramento)
export function uvTile(idx) {
  const e = 0.02 / TILE;
  const u0 = (idx % COLS) / COLS + e, u1 = (idx % COLS + 1) / COLS - e;
  const v1 = 1 - Math.floor(idx / COLS) / LINHAS - e, v0 = 1 - (Math.floor(idx / COLS) + 1) / LINHAS + e;
  return [u0, v0, u1, v1];
}

// pederneira (1016): lasca de pedra escura com a ponta afiada e um brilho na quina
function desenharPederneira(ctx, tam) {
  const k = tam / 16;
  const lasca = (pts, cor) => { ctx.fillStyle = cor; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k))); ctx.closePath(); ctx.fill(); };
  lasca([[3, 11], [6, 4], [11, 2], [13, 7], [11, 13], [6, 14]], '#2a2c30'); // contorno
  lasca([[4, 11], [6.6, 5], [10.6, 3.2], [12, 7], [10.4, 12.2], [6.4, 13]], '#4a4e57'); // corpo
  lasca([[6.6, 5], [10.6, 3.2], [9.4, 7.2], [7, 8.6]], '#7d8390'); // face lascada clara
  lasca([[9.4, 7.2], [12, 7], [10.4, 12.2], [8.2, 10.4]], '#373a41'); // face na sombra
  lasca([[8.6, 4.2], [10, 3.6], [8.8, 5.6]], '#c9ced6'); // brilho
}

// ícones feitos à mão (formas redondas): formas.js registra aqui ICONES_ESPECIAIS.fn(ctx, id, tam, atlas)
export const ICONES_ESPECIAIS = { fn: null };

// desenha o ícone de um bloco em um canvas pequeno (para a barra e o inventário)
export function iconeBloco(atlasCanvas, id, tam = 40) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = tam;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (ICONES_ESPECIAIS.fn && ICONES_ESPECIAIS.fn(ctx, id, tam, atlasCanvas)) return cv;
  const src = (t) => [(t % COLS) * TILE, Math.floor(t / COLS) * TILE];
  if (!id) return cv; // mão vazia
  if (ehItem(id)) {
    const it = ITENS[id];
    if (it && typeof it.desenho === 'function') { it.desenho(ctx, tam); return cv; }
    if (it && typeof it.desenho === 'string' && desenharIcone(ctx, it.desenho, tam * 0.08, tam * 0.84)) return cv;
    if (it) {
      // copia o tile 1:1 antes de aumentar (senão o navegador puxa pixels do tile vizinho do atlas)
      const t = document.createElement('canvas'); t.width = t.height = TILE;
      const [sx, sy] = src(it.bola ? it.bola.tile : it.tile);
      const tc = t.getContext('2d');
      tc.drawImage(atlasCanvas, sx, sy, TILE, TILE, 0, 0, TILE, TILE);
      if (it.bola) {
        // tinge a bolinha (multiplica pela cor) e recorta de novo pelo desenho original (o fundo fica transparente)
        tc.globalCompositeOperation = 'multiply'; tc.fillStyle = it.bola.cor; tc.fillRect(0, 0, TILE, TILE);
        tc.globalCompositeOperation = 'destination-in'; tc.drawImage(atlasCanvas, sx, sy, TILE, TILE, 0, 0, TILE, TILE);
        tc.globalCompositeOperation = 'source-over';
      }
      if (it.tinta && TINTAS[it.tinta]) {
        const im = tc.getImageData(0, 0, TILE, TILE), d = im.data;
        for (let i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          const c = tingir(d[i], d[i + 1], d[i + 2], TINTAS[it.tinta]);
          if (c) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; }
        }
        tc.putImageData(im, 0, 0);
      }
      ctx.drawImage(t, 0, 0, TILE, TILE, Math.round(tam * 0.08), Math.round(tam * 0.08), Math.round(tam * 0.84), Math.round(tam * 0.84));
    }
    return cv;
  }
  const b = BLOCOS[id];
  if (b.planta || id === B.AGUA || b.icone !== null || b.forma === 'fio' || b.forma === 'placa') {
    const [sx, sy] = src(b.icone ?? b.tiles[2]);
    ctx.drawImage(atlasCanvas, sx, sy, TILE, TILE, tam * 0.1, tam * 0.1, tam * 0.8, tam * 0.8);
    return cv;
  }
  // cubo isométrico simples: topo + dois lados
  const s = tam / 2;
  const desenhar = (t, m, escurecer) => {
    const [sx, sy] = src(t);
    ctx.save();
    ctx.setTransform(...m);
    ctx.drawImage(atlasCanvas, sx, sy, TILE, TILE, 0, 0, 1, 1);
    if (escurecer) { ctx.fillStyle = `rgba(0,0,0,${escurecer})`; ctx.fillRect(0, 0, 1, 1); }
    ctx.restore();
  };
  const h = s * 0.58;
  desenhar(b.tiles[0], [s * 0.86, h * 0.5, -s * 0.86, h * 0.5, s, tam * 0.06], 0);
  desenhar(b.tiles[2], [s * 0.86, h * 0.5, 0, s * 0.95, tam * 0.07, tam * 0.06 + h * 0.5], 0.18);
  desenhar(b.tiles[2], [s * 0.86, -h * 0.5, 0, s * 0.95, s, tam * 0.06 + h], 0.35);
  return cv;
}
