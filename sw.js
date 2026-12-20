// App instalável: tenta a rede primeiro (o conteúdo novo sempre vence) e usa a cópia guardada só sem conexão.
const CACHE = "rede-demo-v23";
const BASE = ["./", "index.html", "painel.html", "privacidade.html", "termos.html", "css/base.css", "js/loja.js", "js/painel.js", "js/entrada.js", "js/saida.js", "js/nuvem.js", "js/estoque-nuvem.js", "js/catalogo-nuvem.js", "js/regras.js", "js/estado.js", "js/dados.js", "js/icones.js", "js/campanhas.js", "fontes/barlow-400.woff2", "fontes/barlow-600.woff2", "fontes/barlow-condensed-700.woff2", "fontes/barlow-condensed-800.woff2", "manifest.json", "logo-menudo.png"];

self.addEventListener("install", ev => ev.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
// ao assumir, apaga as cópias das versões anteriores
self.addEventListener("activate", ev => ev.waitUntil(caches.keys().then(nomes => Promise.all(nomes.filter(n => n.startsWith("rede-demo-") && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", ev => {
  if (ev.request.method !== "GET" || new URL(ev.request.url).origin !== location.origin) return;
  // "no-cache" faz o navegador conferir com o servidor em vez de reusar a cópia antiga dele
  ev.respondWith(fetch(ev.request, { cache: "no-cache" }).then(resp => {
    // só resposta boa entra na cópia: um erro do servidor não pode virar a versão sem conexão
    if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then(c => c.put(ev.request, copia)); }
    return resp;
  }).catch(() => caches.match(ev.request)));
});
