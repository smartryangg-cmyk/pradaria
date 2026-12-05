// Deixa o jogo instalável e abrindo sem internet.
// Rede primeiro (para sempre pegar a versão nova); se não tiver internet, usa a cópia guardada.
const CACHE = 'pradaria-v131';
const BASICO = [
  '/', '/index.html', '/estilo.css', '/manifest.webmanifest', '/icone.svg', '/icone-192.png', '/icone-512.png',
  '/vendor/three.module.min.js',
  '/js/main.js', '/js/graficos.js', '/js/mundo.js', '/js/blocos.js', '/js/jogador.js', '/js/controles.js', '/js/atalhos.js',
  '/js/animais.js', '/js/modelos.js', '/js/redondos.js', '/js/som.js', '/js/som-materiais.js', '/js/rede.js', '/js/ruido.js', '/js/vilas.js', '/js/aldeoes.js', '/js/escavar.js', '/js/fisica.js', '/js/icones.js', '/js/comandos.js',
  '/js/opcoes-mundo.js', '/js/instintos.js', '/js/vida.js', '/js/fome-regras.js', '/js/fornalha-regras.js', '/js/bau-regras.js', '/js/cana-regras.js', '/js/bolo-regras.js', '/js/quebra-regras.js', '/js/rachaduras.js', '/js/xp-regras.js', '/js/monstros-regras.js', '/js/armadura-regras.js', '/js/encantos-regras.js', '/js/brasa-regras.js', '/js/portal.js', '/js/creditos.js', '/js/ceu-regras.js', '/js/portal-ceu.js', '/js/mariposa-regras.js', '/js/mariposa.js', '/js/energia.js', '/js/pistao-regras.js', '/js/mapa.js', '/js/economia.js', '/js/mercado.js', '/js/receitas.js', '/js/inventario.js', '/js/regras-chao.js', '/js/drops.js', '/js/ilha-aventura.js', '/js/mapa-ilha.js', '/js/gerador.js', '/js/gerador-worker.js', '/js/veiculos.js', '/js/garagem.js', '/js/lugares-veiculos.js', '/js/posefeitos.js', '/js/dono.js', '/js/armas.js', '/js/armas-dados.js', '/js/versao.js', '/js/visao.js', '/js/skin.js', '/js/personagem.js', '/js/editar-mundo.js', '/js/suave.js', '/js/arquivo-mundo.js', '/js/mecanismos.js', '/js/blocos-mecanismos.js', '/js/blocos-eras.js', '/js/chat.js', '/js/chat-filtro.js', '/js/voz.js', '/js/idade.js', '/js/hub.js', '/js/jogos.js', '/js/agua.js', '/js/plantacoes.js', '/js/lobby.js', '/js/amigos.js', '/js/pocoes-regras.js',
  '/xadrez', '/tabuleiro.css', '/js/xadrez.js', '/js/xadrez-regras.js', '/js/pontos-regras.js', '/js/xadrez-analise.js', '/js/xadrez-problemas.js', '/dama', '/js/dama.js', '/js/dama-regras.js', '/truco', '/truco.css', '/js/truco.js', '/js/truco-regras.js', '/js/voz-filtro.js', '/js/eras-regras.js', '/js/plantacoes-regras.js', '/js/arvores-regras.js', '/js/dormir-regras.js', '/js/cama.js', '/js/luz-blocos.js', '/js/escada-mao.js', '/js/lava-regras.js', '/js/fogo-regras.js',
  '/js/casas.js', '/js/trabalho.js', '/js/negocios.js', '/js/moveis.js',
  '/js/formas.js', '/js/formas-defs.js',
  '/js/texturas.js', '/js/texturas-worker.js',
  '/js/guerra.js', '/js/guerra-npc.js', '/js/guerra-mapa.js', '/js/guerra-veiculos.js',
  '/tv.css', '/js/tv.js', '/vendor/qrcode.mjs', '/js/qr.js', '/controle.html', '/js/controle-celular.js', '/js/tela-dividida.js', '/js/app.js', '/tv-dupla', '/js/tv-dupla.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(req)
      .then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return r;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : Response.error()))),
  );
});
