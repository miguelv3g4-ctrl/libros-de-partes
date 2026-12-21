/* Service worker simple de Libros de partes */
const CACHE = 'ldp-v195';
// medios del libro animado: se intentan uno por uno; si falta alguno no se cae la instalación
const OPCIONAL = ['bitacora-img/animado/hojas.bin', 'bitacora-img/animado/fondo-derecha.png', 'bitacora-img/animado/abierto-cuero.jpg', 'bitacora-img/animado/abierto.jpg', 'bitacora-img/animado/noche-fijo.png', 'bitacora-img/animado/noche-abre.png', 'bitacora-img/estante-noche.jpg'].concat(['protocolo', 'checklist', 'carpetas', 'setup', 'roadmap', 'notas'].map(n => 'bitacora-img/ejemplo/' + n + '.jpg'));
const PRECACHE = ['./', 'index.html', 'oscuro.js', 'gestos.js', 'escritura.js', 'flujo.js', 'pestanas.js', 'paginas.js', 'biblioteca.js', 'buscar.js', 'plantillas.js', 'sellos.js', 'audiohoja.js', 'aumento.js', 'validacion.js', 'pantallas.js', 'recorte.js', 'setup.js', 'protocolo.js', 'sync.js', 'archivo.js', 'pptx-roadmap.js', 'roadmap.js', 'plantillas/roadmap.pptx', 'plantillas/setup.xlsx', 'agenda.js', 'bitacora.js', 'libro-animado.js', 'bitacora-img/portada.webp', 'bitacora-img/portada-pt00113897-r1.webp', 'bitacora-img/lomo.png', 'bitacora-img/lomo-original.png', 'bitacora-img/estante-base.jpg', 'bitacora-img/placa-cliente.png', 'bitacora-img/ficha/marco.webp', 'bitacora-img/ficha/ic-cajas.png', 'bitacora-img/ficha/ic-barras.png', 'bitacora-img/ficha/ic-lupa.png', 'bitacora-img/ficha/ic-hoja.png', 'bitacora-img/ficha/ic-cubo.png', 'vista-excel.js', 'fuentes/arimo.woff2', 'fuentes/arimo-italic.woff2', 'fuentes/dejavu.woff2', 'fuentes/dejavu-bold.woff2', 'fuentes/tinos-bold.woff2', 'nombres.js', 'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-maskable-512.png', 'iconos/icono.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' }))).then(() => Promise.all(OPCIONAL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.indexOf('googleapis.com') >= 0) return;      // nunca cachear Gemini
  if (url.origin !== self.location.origin) return;
  // el código (.js, .css, .json) también va red primero y sin la copia vieja del navegador: al actualizar se ve lo último
  if (/\.(js|css|json|webmanifest)$/.test(url.pathname) && url.pathname.indexOf('sw.js') < 0) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  const esPagina = req.mode === 'navigate' || /(^|\/)(index\.html)?$/.test(url.pathname);
  if (esPagina) {                                                // red primero: llegan las actualizaciones
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => {
      const copia = r.clone();
      caches.open(CACHE).then(c => c.put('index.html', copia));
      return r;
    }).catch(() => caches.match('index.html').then(r => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req).then(r => r || fetch(req).then(resp => {   // cachÃ© primero (Ã­conos, manifest)
    if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
    return resp;
  })));
});
