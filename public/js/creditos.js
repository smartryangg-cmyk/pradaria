// Tela de "zerar" do jogo clássico: depois de vencer a Mariposa-Rainha no Céu Partido e voltar pelo portal,
// um texto final sobe devagar na tela escura, depois os créditos. No fim chama aoFim (quem chamou leva a
// pessoa de volta para casa). Só HTML e CSS transform (leve no tablet, sem canvas).
//
//   import { mostrarCreditos, marcarZerado, zerou } from './creditos.js';
//   marcarZerado('local');                         // guarda neste aparelho que este mundo foi zerado
//   mostrarCreditos({ aoFim: () => voltarParaCasa() });
//
// Toque, mouse ou tecla segurada aceleram o texto. "Pular" (toque, mouse, Enter, Esc/Voltar, OK do controle
// da TV, A ou B do videogame) termina na hora.
import { icone } from './icones.js';

// ---------- quem zerou (por mundo, neste aparelho) ----------
const CHAVE = 'pradaria.zerou.';
// mundo: o código do mundo online, ou 'local' para o mundo sem internet
export function marcarZerado(mundo = 'local') {
  try {
    const antes = JSON.parse(localStorage.getItem(CHAVE + mundo) || 'null');
    const vezes = (antes && antes.vezes) || 0;
    localStorage.setItem(CHAVE + mundo, JSON.stringify({ vezes: vezes + 1, primeira: (antes && antes.primeira) || Date.now(), ultima: Date.now() }));
  } catch {}
}
export function zerou(mundo = 'local') {
  try { return !!localStorage.getItem(CHAVE + mundo); } catch { return false; }
}

// ---------- o texto ----------
const TEXTO_FINAL = [
  'Você acordou numa pradaria sem nome.',
  'Havia grama, vento e um sol sem pressa.',
  '',
  'Com as mãos, tirou madeira das árvores',
  'e pedra do chão. Fez uma casa. Fez uma cama.',
  'A primeira noite veio, com os seus bichos,',
  'e passou.',
  '',
  'Depois você cavou mais fundo do que precisava.',
  'Acendeu o portal e atravessou para a Brasa,',
  'onde o chão queima e o ar pesa.',
  'Voltou de lá com as mãos quentes',
  'e o coração mais firme.',
  '',
  'E subiu. Foi até onde o céu se parte,',
  'e enfrentou a Mariposa-Rainha',
  'no meio da luz quebrada.',
  'Ela caiu. O céu fechou a ferida.',
  '',
  'A pradaria continua lá, do jeito que você deixou:',
  'a casa, a cama, as plantas esperando a chuva.',
  '',
  'Nada disto foi dado. Tudo foi feito por você,',
  'bloco por bloco.',
  '',
  'Descanse. Amanhã o sol nasce de novo,',
  'e o mundo ainda é seu.',
];
const CREDITOS = [
  ['titulo', 'Pradaria'],
  ['sub', 'um jogo de Ryan Krano'],
  ['papel', 'Ideia, criação e direção'], ['nome', 'Ryan Krano'],
  ['papel', 'Testador principal'], ['nome', 'o irmão do Ryan'],
  ['papel', 'Feito com'], ['nome', 'JavaScript e three.js'],
];
const ULTIMA = 'Obrigado por jogar.';

// velocidade em alturas de tela por segundo (calmo), e quanto acelera segurando
const VELOCIDADE = 1 / 16, RAPIDO = 6;
const PARADA_FINAL = 3; // segundos com o "Obrigado" parado no meio antes de terminar

let atual = null; // os créditos abertos agora (só um por vez)
export const creditosAbertos = () => !!atual;

function montar() {
  let el = document.getElementById('creditos');
  if (el) return el;
  // o index.html já traz a tela; isto é só para quando o módulo for usado numa página sem ela
  el = document.createElement('div');
  el.id = 'creditos'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Créditos'); el.hidden = true;
  el.innerHTML = '<div class="cred-rolo"></div><p class="cred-dica"></p><button class="bt cred-pular" type="button"></button>';
  document.body.appendChild(el);
  return el;
}

function encher(rolo) {
  rolo.textContent = '';
  const p = (classe, txt) => { const e = document.createElement('p'); e.className = classe; e.textContent = txt; rolo.appendChild(e); return e; };
  for (const l of TEXTO_FINAL) l ? p('cred-linha', l) : p('cred-espaco', '');
  rolo.appendChild(Object.assign(document.createElement('div'), { className: 'cred-pausa' }));
  for (const [tipo, txt] of CREDITOS) p('cred-' + tipo, txt);
  rolo.appendChild(Object.assign(document.createElement('div'), { className: 'cred-pausa' }));
  return p('cred-fim', ULTIMA);
}

// teclado e controle remoto: com os créditos abertos, toda tecla para aqui (o jogo e o Modo TV não veem nada).
// Fica escutando desde que o módulo carrega, antes do tv.js, para ser o primeiro a ouvir.
const VOLTAR = new Set(['Escape', 'GoBack', 'BrowserBack', 'Back', 'Backspace']);
function tecla(e) {
  if (!atual) return;
  e.stopImmediatePropagation();
  if (e.type === 'keyup') { atual.segurando.delete('k' + e.code); e.preventDefault(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return; // atalhos do navegador seguem
  e.preventDefault();
  if (e.repeat) return;
  // Enter/OK do controle remoto (o Pular está escolhido) ou Voltar: pula. Qualquer outra tecla segurada acelera
  if (e.key === 'Enter' || VOLTAR.has(e.key) || e.keyCode === 10009 || e.keyCode === 461) { pularCreditos(); return; }
  atual.segurando.add('k' + e.code);
}
if (typeof addEventListener === 'function') { addEventListener('keydown', tecla, true); addEventListener('keyup', tecla, true); }

// termina agora e chama o aoFim (botão Pular, Voltar do controle, Voltar do Android)
export function pularCreditos() { if (atual) atual.fechar(true); }

// abre os créditos. aoFim é chamado uma vez, quando acabam ou quando a pessoa pula
export function mostrarCreditos({ aoFim } = {}) {
  if (atual) atual.fechar(false);
  const tela = montar(), rolo = tela.querySelector('.cred-rolo'), pular = tela.querySelector('.cred-pular');
  const ultima = encher(rolo);
  const toque = matchMedia('(pointer: coarse)').matches;
  tela.querySelector('.cred-dica').textContent = toque ? 'Segure o dedo na tela para acelerar' : 'Segure o clique ou uma tecla para acelerar';
  pular.innerHTML = icone('seta') + 'Pular';
  if (document.pointerLockElement) document.exitPointerLock();

  const est = { y: 0, fimY: 0, parado: 0, segurando: new Set(), ultimo: performance.now(), raf: 0, acabou: false };
  // começa com o texto logo abaixo da tela; termina com a última linha no meio
  // altura da própria tela (no Modo TV tudo tem zoom: a altura da janela não vale aqui dentro)
  const altura = () => tela.offsetHeight || innerHeight;
  function medir() {
    const h = altura();
    est.inicio = h;
    est.fimY = ultima.offsetTop + ultima.offsetHeight / 2 - h / 2;
  }
  tela.hidden = false;
  document.body.classList.add('com-creditos');
  medir();
  est.y = -est.inicio;
  rolo.style.transform = `translate3d(0, ${-est.y}px, 0)`;

  const rapido = () => est.segurando.size > 0;
  function quadro(agora) {
    const dt = Math.min(0.25, (agora - est.ultimo) / 1000); est.ultimo = agora; // aparelho lento: o texto não fica para trás
    const fator = rapido() ? RAPIDO : 1;
    if (est.y < est.fimY) est.y = Math.min(est.fimY, est.y + altura() * VELOCIDADE * fator * dt);
    else if ((est.parado += dt * fator) >= PARADA_FINAL) { fechar(true); return; }
    rolo.style.transform = `translate3d(0, ${-est.y}px, 0)`;
    tela.classList.toggle('rapido', rapido());
    est.raf = requestAnimationFrame(quadro);
  }
  est.raf = requestAnimationFrame(quadro);

  // ----- acelerar: segurar o dedo, o mouse ou uma tecla -----
  const desceu = (e) => { if (e.target.closest('.cred-pular')) return; est.segurando.add('p' + e.pointerId); };
  const subiu = (e) => est.segurando.delete('p' + e.pointerId);
  tela.addEventListener('pointerdown', desceu);
  addEventListener('pointerup', subiu, true); addEventListener('pointercancel', subiu, true);
  // (na fase de captura: os controles de toque do jogo param a propagação desses eventos)
  // dedo saiu da tela e o pointerup se perdeu (aparelho lento): sem nenhum dedo, nada segurando
  const semDedos = (e) => { if (!e.touches.length) for (const k of [...est.segurando]) if (k[0] === 'p') est.segurando.delete(k); };
  addEventListener('touchend', semDedos, true); addEventListener('touchcancel', semDedos, true);
  const soltarTudo = () => est.segurando.clear();
  addEventListener('blur', soltarTudo);
  addEventListener('resize', medir);

  // ----- videogame: o A aperta o Pular escolhido e o B volta (os dois pelo tv.js: o B fecha a janela, e o
  // main.js troca isso por pularCreditos());
  // qualquer outro botão segurado acelera -----
  let padRaf = 0;
  function lerPad() {
    if (!atual) return;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const algum = pads.some((g) => g.buttons.some((b, i) => i !== 0 && i !== 1 && i !== 8 && i !== 9 && b && (b.pressed || b.value > 0.5)));
    if (algum) est.segurando.add('pad'); else est.segurando.delete('pad');
    padRaf = requestAnimationFrame(lerPad);
  }

  function fechar(chamar) {
    if (est.acabou) return;
    est.acabou = true;
    cancelAnimationFrame(est.raf); cancelAnimationFrame(padRaf);
    tela.removeEventListener('pointerdown', desceu);
    removeEventListener('pointerup', subiu, true); removeEventListener('pointercancel', subiu, true);
    removeEventListener('touchend', semDedos, true); removeEventListener('touchcancel', semDedos, true);
    removeEventListener('blur', soltarTudo); removeEventListener('resize', medir);
    pular.onclick = null;
    pular.classList.remove('foco-tv');
    tela.hidden = true; tela.classList.remove('rapido');
    document.body.classList.remove('com-creditos');
    atual = null;
    if (chamar && aoFim) aoFim();
  }
  pular.onclick = (e) => { e.stopPropagation(); fechar(true); };
  atual = { fechar, segurando: est.segurando };
  // o Pular já vem escolhido: Enter, OK do controle remoto e A do videogame apertam ele
  try { pular.focus({ preventScroll: true }); } catch { pular.focus(); }
  if (document.body.classList.contains('modo-tv')) pular.classList.add('foco-tv');
  padRaf = requestAnimationFrame(lerPad);
  return atual;
}
