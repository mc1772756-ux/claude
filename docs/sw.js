/* Diário do Pet — service worker: deixa o app funcionando sem internet.
   Página: busca a versão nova quando há internet (e guarda), senão usa a guardada.
   Ícones e manifesto: usa o guardado e atualiza em segundo plano.
   Leitor de fotos (ocr/, ~10 MB, inclui digitos.json: rede de dígitos à mão): só é baixado na primeira vez que alguém usa o leitor
   e depois sai sempre do guardado (sem baixar de novo a cada uso).
   Ao mudar a lista de arquivos ou o leitor, aumente a VERSAO. */
const VERSAO = 'diario-pet-v97';
const CACHE_LEMBRETES = 'diario-pet-lembretes'; // resumo dos lembretes escrito pela página (não apagar na atualização)
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './qr/qrcode.min.js',
  './qr/jsQR.min.js',
  './fontes/nunito.woff2',
  './css/estilo.css',
  './js/inicio.js',
  './js/icones.js',
  './js/dados.js',
  './js/vacinas.js',
  './js/leitor-carteira.js',
  './js/cuidados.js',
  './js/nutricao.js',
  './js/leitor-embalagem.js',
  './js/leitor-nota.js',
  './js/diario.js',
  './js/app.js',
  './js/sincronizacao.js',
  './js/lembretes-padroes.js',
  './js/novidades.js',
  './js/extras.js',
  './js/leitor-documentos.js',
  './js/registro-rapido.js',
  './js/busca.js',
  './js/animacoes.js',
  './js/sons.js',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO && n !== CACHE_LEMBRETES).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Rede ruim agora há pouco (página caiu na cópia guardada): por 30 s, código e estilo saem direto
// da cópia, sem esperar a rede de novo para cada arquivo
let redeRuimAte = 0;
// Rede lenta ou "pendurada" (sinal fraco): desiste depois de ms e usa a cópia guardada
function comPrazo(promessa, ms) {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('prazo')), ms);
    promessa.then((r) => { clearTimeout(t); ok(r); }, (e) => { clearTimeout(t); falha(e); });
  });
}

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    ev.respondWith(
      comPrazo(fetch(req, { cache: 'no-cache' }), 4000) // confere sempre no servidor (o GitHub Pages guarda a página por 10 min)
        .then((resp) => {
          // servidor fora do ar ou com erro (503, 404...): usa a cópia guardada, se houver
          if (!resp.ok) return caches.match('./index.html', { ignoreSearch: true }).then((g) => { if (g) redeRuimAte = Date.now() + 30000; return g || resp; });
          // só a própria página do app substitui a cópia guardada (não um ícone ou licença aberto numa aba)
          const caminho = new URL(req.url).pathname;
          const ehApp = caminho === new URL('./', self.registration.scope).pathname || caminho.endsWith('/index.html');
          if (resp.ok && ehApp) { const copia = resp.clone(); ev.waitUntil(caches.open(VERSAO).then((c) => c.put('./index.html', copia))); }
          return resp;
        })
        // sem cópia guardada (primeira visita com rede lenta): espera a rede sem prazo
        .catch(() => caches.match('./index.html', { ignoreSearch: true }).then((g) => { if (g) redeRuimAte = Date.now() + 30000; return g || fetch(req); })),
    );
    return;
  }

  // Código e estilo do app (js/, css/): a página e o código precisam ser da mesma versão.
  // Busca na rede primeiro (com prazo, para rede ruim não travar a abertura) e guarda; sem rede, usa o guardado.
  const caminhoReq = new URL(req.url).pathname;
  if (/\/(js|css)\/[^/]+\.(js|css)$/.test(caminhoReq)) {
    if (Date.now() < redeRuimAte) {
      ev.respondWith(caches.match(req, { ignoreSearch: true }).then((g) => g || fetch(req)));
      return;
    }
    const redeApp = comPrazo(fetch(req, { cache: 'no-cache' }), 4000).then((resp) => {
      if (resp.ok) { const copia = resp.clone(); ev.waitUntil(caches.open(VERSAO).then((c) => c.put(req, copia)).catch(() => {})); }
      return resp.ok ? resp : caches.match(req, { ignoreSearch: true }).then((g) => g || resp);
    });
    ev.respondWith(redeApp.catch(() => caches.match(req, { ignoreSearch: true }).then((g) => g || fetch(req))));
    return;
  }

  const doLeitor = caminhoReq.includes('/ocr/');
  const guardadoP = caches.match(req, { ignoreSearch: true });
  let gravar = Promise.resolve();
  // Rede (para atualizar a cópia): não busca de novo o leitor de fotos que já está guardado
  const redeP = guardadoP.then((guardado) => (guardado && doLeitor ? null : fetch(req).then((resp) => {
    if (resp.ok) { const copia = resp.clone(); gravar = caches.open(VERSAO).then((c) => c.put(req, copia)); }
    return resp;
  })));
  // registrado já (e não depois da resposta), para o navegador esperar a gravação terminar
  ev.waitUntil(redeP.then(() => gravar).catch(() => {}));
  ev.respondWith(guardadoP.then((guardado) => guardado || redeP).catch(() => guardadoP.then((g) => g || Response.error())));
});

/* ---------- Avisos de lembretes com o app fechado (Android/Chrome com o app instalado) ----------
   A página guarda em CACHE_LEMBRETES um resumo dos próximos lembretes de todos os pets.
   Algumas vezes por dia o navegador acorda este service worker (periodicsync); se houver
   algo atrasado, para hoje ou para amanhã, mostra um aviso — no máximo um por dia. */
const urlDe = (nome) => new URL(nome, self.registration.scope).href;
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function somarDiasISO(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  return isoLocal(new Date(a, m - 1, d + n));
}
async function avisarLembretes() {
  const c = await caches.open(CACHE_LEMBRETES);
  const resp = await c.match(urlDe('lembretes-dados.json'));
  if (!resp) return;
  const { eventos = [], config = {} } = await resp.json();
  const ant = [0, 1, 3, 7].includes(config.antecedencia) ? config.antecedencia : 1;
  const hoje = isoLocal(new Date());
  const controle = await c.match(urlDe('lembretes-ultimo-aviso.txt'));
  if (controle && (await controle.text()) === hoje) return;
  const amanha = somarDiasISO(hoje, 1);
  const atras = config.atrasados === false ? [] : eventos.filter((e) => e.data < hoje && e.atrasavel !== false);
  const deHoje = eventos.filter((e) => e.data === hoje), deAmanha = eventos.filter((e) => e.data > hoje && e.data <= somarDiasISO(hoje, ant));
  if (!atras.length && !deHoje.length && !deAmanha.length) return;
  const partes = [];
  if (atras.length) partes.push(`${atras.length} ${atras.length === 1 ? 'atrasado' : 'atrasados'}`);
  if (deHoje.length) partes.push(`${deHoje.length} para hoje`);
  if (deAmanha.length) partes.push(ant === 1 ? `${deAmanha.length} para amanhã` : `${deAmanha.length} nos próximos ${ant} dias`);
  const linhas = [...atras, ...deHoje, ...deAmanha].slice(0, 4)
    .map((e) => `• ${e.pet}: ${e.titulo}${e.data < hoje ? ' (atrasado)' : e.data === amanha ? ' (amanhã)' : e.data > hoje ? ` (${e.data.slice(8)}/${e.data.slice(5, 7)})` : ''}`);
  await self.registration.showNotification(`Diário do Pet: ${partes.join(', ')}`, {
    body: linhas.join('\n'), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'diario-pet-lembretes',
  });
  await c.put(urlDe('lembretes-ultimo-aviso.txt'), new Response(hoje));
}
self.addEventListener('periodicsync', (ev) => {
  if (ev.tag === 'diario-pet-lembretes') ev.waitUntil(avisarLembretes().catch(() => {}));
});
self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  ev.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) if ('focus' in j) return j.focus();
      return self.clients.openWindow(self.registration.scope);
    }),
  );
});
