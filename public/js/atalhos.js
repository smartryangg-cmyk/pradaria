// Atalhos do navegador que brigam com os comandos do jogo.
// No clássico Ctrl corre: Ctrl+D (correr para a direita) marcava a página como favorita, Ctrl+S abria "Salvar como",
// Tab pulava para os botões, Alt abria o menu do navegador... a janela do navegador tomava o mouse e o jogo pausava.
// Aqui, enquanto se joga, essas teclas ficam só para o jogo.

// teclas que o navegador usa sem Ctrl e que o jogo não quer que ele use
const SOZINHAS = new Set(['Tab', 'F1', 'F2', 'F3', 'F4', 'F6', 'F7', 'F10', 'Backspace', 'Slash', 'Quote', 'AltLeft', 'AltRight', 'ContextMenu']);
// com Ctrl/Cmd + Shift o navegador abre as ferramentas de quem programa (I, J, C): essas continuam
const FERRAMENTAS = new Set(['KeyI', 'KeyJ', 'KeyC']);

// true = o jogo fica com a tecla (o navegador não faz nada com ela)
export function atalhoDoNavegador(e) {
  const k = e.code || '';
  if (k === 'F12' || k === 'F11' || k === 'Escape') return false; // F12 ferramentas, F11 tela cheia, Esc solta o mouse (abre o menu)
  if (e.altKey && (k === 'F4' || k === 'Tab')) return false; // Alt+F4 fecha e Alt+Tab troca de janela: ficam com o computador
  if (e.ctrlKey || e.metaKey) {
    if (e.shiftKey && FERRAMENTAS.has(k)) return false;
    // letras, números, espaço, setas e zoom (Ctrl + / Ctrl -)
    return /^(Key[A-Z]|Digit\d|Numpad\w+|Space|Arrow\w+|Equal|Minus|Tab|Enter|Backquote|Comma|Period|Semicolon|BracketLeft|BracketRight|Backslash|Slash|Quote|F\d+)$/.test(k);
  }
  if (e.altKey && /^(Key[A-Z]|Digit\d|Arrow\w+|Space|Home)$/.test(k)) return true; // Alt+setas volta a página, Alt+Home...
  return SOZINHAS.has(k);
}

const escrevendo = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

// jogando(): está dentro de um mundo (com ou sem o menu aberto)
// devolve uma função para chamar ao entrar e ao sair do mundo (sair em tela cheia solta as teclas)
export function protegerAtalhos(jogando) {
  let ultimoCtrl = 0;
  const pegar = (e) => {
    if (e.ctrlKey || e.metaKey) ultimoCtrl = performance.now();
    if (!jogando() || escrevendo(e.target)) return;
    // Tab com o mouse solto (menu de pausa, opções) continua passando de um botão para o outro
    // com o mouse solto (menu de pausa): Ctrl+C, Ctrl+A e Ctrl+V continuam (copiar o código do mundo, por exemplo)
    const solto = !document.pointerLockElement;
    if (solto && (e.code === 'Tab' || ((e.ctrlKey || e.metaKey) && /^Key[ACVX]$/.test(e.code)))) return;
    if (atalhoDoNavegador(e)) e.preventDefault(); // o jogo continua recebendo a tecla
  };
  addEventListener('keydown', pegar, { capture: true });
  // soltar o Alt sozinho põe o foco no menu do navegador (Windows)
  addEventListener('keyup', (e) => { if (jogando() && !escrevendo(e.target) && (e.code === 'AltLeft' || e.code === 'AltRight')) e.preventDefault(); }, { capture: true });
  // Ctrl + roda do mouse dá zoom na página
  addEventListener('wheel', (e) => { if (jogando() && (e.ctrlKey || e.metaKey)) e.preventDefault(); }, { passive: false, capture: true });
  // Ctrl+W, Ctrl+T, Ctrl+N e Ctrl+Q o navegador não deixa nenhum site segurar fora da tela cheia.
  // Ctrl+W fecharia a aba (correr + andar para frente): o navegador pergunta antes de sair, e o mundo não se perde.
  addEventListener('beforeunload', (e) => {
    if (!jogando() || performance.now() - ultimoCtrl > 1500) return;
    e.preventDefault();
    e.returnValue = '';
  });
  // em tela cheia o navegador deixa o jogo ficar com Ctrl+W, Ctrl+T, Ctrl+N (Chrome/Edge). Alt+Tab, a tecla do Windows e o Esc ficam com o navegador
  // (continua soltando o mouse e abrindo o menu do jogo).
  const kb = navigator.keyboard;
  if (kb && kb.lock) {
    const TECLAS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyT', 'KeyN', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyP', 'KeyM', 'KeyC', 'KeyZ', 'Space',
      'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F3', 'F5'];
    const mudou = () => {
      try {
        if (document.fullscreenElement && jogando()) kb.lock(TECLAS).catch(() => {});
        else kb.unlock();
      } catch {}
    };
    document.addEventListener('fullscreenchange', mudou);
    return mudou;
  }
  return () => {};
}
