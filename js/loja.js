// Site e app (mesma base): telas por âncora (#inicio, #catalogo, #produto/<id>, #lista, #retirada, #pedidos, #conta, #atendimento, #unidade).
import * as r from "./regras.js";
import { carregar, salvar, reiniciar, aoMudar, hoje, h, identidade } from "./estado.js";
import { icone } from "./icones.js";
import { puxar, aplicarEstoque } from "./estoque-nuvem.js";
import { puxarCatalogo, aplicarCatalogo } from "./catalogo-nuvem.js";
import { chamar, entrarComGoogle, receberRetornoGoogle, usuario, sair } from "./nuvem.js";
import { CAMPANHAS, ARTE_CATEGORIA, COR_CATEGORIA, MARCADOR, ARTE_KIT, ARTE_SERVICO, arteGrande } from "./campanhas.js";

// com script, o CSS esconde os slides fora do ativo; sem script, o primeiro slide fica visível
document.documentElement.classList.add("js");

const SESSAO = "rede-demo-sessao";
const TONS = { Mercearia: "#f4d58d", Padaria: "#f0b67f", "Laticínios": "#cfe3f5", Bebidas: "#c9e4ca", "Açougue": "#f2b5b5", Limpeza: "#c5d5f0", Utilidades: "#d9d9d9" };
const FAIXAS = { "ate10": ["até R$ 10", 0, 1000], "10a25": ["de R$ 10 a R$ 25", 1000, 2500], "mais25": ["acima de R$ 25", 2500, Infinity] };
const TAMANHOS = { pequena: ["até 500 g ou ml", 0, 500], media: ["de 500 g a 2 kg ou L", 501, 2000], grande: ["acima de 2 kg ou L", 2001, Infinity] };
const BLOCOS = { ofertas: blocoOfertas, categorias: blocoCategorias, kits: blocoKits, atalhos: blocoAtalhos };

let e = carregar();
// sessão deste aparelho: unidade, lista, filtros, conversa e protocolos dos pedidos feitos aqui
const S = Object.assign({ loja: null, cesta: [], filtros: {}, conversa: [], meus: [], conta: null, listas: [],
  checkout: { modo: "retirada", pagamento: "na-hora", endereco: "", local: null, nome: "", fone4: "", horario: "" } }, lerSessao());
if (S.conta && !S.conta.email) S.conta = null;  // conta do formato antigo (por telefone): pede para entrar de novo
const $ = id => document.getElementById(id);
const dia = hoje();

function lerSessao() {
  try { return JSON.parse(localStorage.getItem(SESSAO)) || {}; } catch { return {}; }
}
const guardar = () => localStorage.setItem(SESSAO, JSON.stringify(S));
let avisadoEm = 0, avisoRelogio = null;
// o aviso aparece como um balão no pé da tela e some sozinho; texto longo (erro, protocolo) fica mais tempo
const avisar = texto => {
  $("aviso").textContent = texto; avisadoEm = Date.now(); clearTimeout(avisoRelogio);
  if (texto) avisoRelogio = setTimeout(() => { $("aviso").textContent = ""; }, Math.max(5000, texto.length * 80));
};
const lojaAtual = () => r.loja(e, S.loja);
const noCarrinho = id => S.cesta.find(i => i.tipo === "produto" && i.id === id);

function mudar(acao, aviso = "") {
  acao();
  guardar();
  desenhar();
  avisar(aviso);
}

/** Diálogo de confirmação: devolve true quando a pessoa aceita. */
function confirmar(titulo, corpo, ok, nao) {
  $("dlg-titulo").textContent = titulo;
  $("dlg-corpo").replaceChildren(...[corpo].flat().filter(Boolean));
  $("dlg-ok").textContent = ok;
  $("dlg-nao").textContent = nao;
  return new Promise(resolve => {
    const fechar = v => { $("dlg").close(); $("dlg-ok").onclick = $("dlg-nao").onclick = $("dlg").oncancel = null; resolve(v); };
    $("dlg-ok").onclick = () => fechar(true);
    $("dlg-nao").onclick = $("dlg").oncancel = () => fechar(false);
    $("dlg").showModal();
  });
}

// ---------- peças
function placa(pp, qtd = 1) {
  if (!pp.vendido) return h("span", { class: "selo neutro" }, "Não vendido nesta loja");
  const vale = pp.oferta && qtd >= (pp.oferta.minimo || 1), [, inteiro, cent] = r.reais(vale ? pp.precoOferta : pp.normal).match(/([\d.]+),(\d\d)/);
  return h("span", { class: "placa" + (vale ? " oferta" : "") }, h("small", {}, "R$"), inteiro, h("small", {}, "," + cent));
}

// produto sem foto: azulejo claro na cor da categoria, com o ícone dela e o tipo do produto
const listrado = (p, grande) => h("div", { class: "foto sem-foto" + (grande ? " grande" : ""), style: `--tom:${TONS[p.categoria] || "#ddd"}`, "aria-hidden": "true" }, icone(p.categoria), h("span", {}, p.tipo));
// foto real quando o produto tem uma cadastrada; se ela não carregar, volta o azulejo
const foto = (p, grande) => !p.foto ? listrado(p, grande)
  : h("img", { class: "foto" + (grande ? " grande" : ""), src: p.foto, alt: "", loading: "lazy", onerror: ev => ev.target.replaceWith(listrado(p, grande)) });

const arte = (src, largura, altura, cedo) => h("img", { class: "arte", src, alt: "", width: largura, height: altura, loading: cedo ? "eager" : "lazy", decoding: "async" });
/** Campanha da programação: título, texto curto e botão de um lado, a arte do outro. */
function campanhaEl(c, principal) {
  return h("section", { class: "destaque" + (principal ? "" : " menor"), style: `--cor:${c.cor}` },
    h("div", { class: "texto" }, h(principal ? "h1" : "h2", {}, c.titulo), h("p", {}, c.texto),
      h("a", { class: "botao", href: "#catalogo", id: "camp-" + c.id, onclick: ev => { ev.preventDefault(); irCatalogo(c.filtros); } }, c.botao)),
    arte(c.arte, 400, 512, principal));
}
/** No cartão, a oferta em uma linha: preço antigo riscado e o prazo. As condições completas ficam na página do produto. */
function ofertaCurta(pp) {
  if (!pp.oferta) return null;
  return h("p", { class: "oferta-curta" }, h("span", { class: "selo" }, pp.oferta.minimo > 1 ? `Leve ${pp.oferta.minimo}` : "Oferta"),
    pp.anterior ? h("s", {}, h("span", { class: "so-leitor" }, "antes "), r.reais(pp.anterior)) : null, ` até ${r.dataCurta(pp.oferta.fim)}`);
}
function ofertaEl(pp) {
  if (!pp.oferta) return null;
  return h("p", { class: "suave" }, h("span", { class: "selo" }, "Oferta"), " ",
    pp.oferta.minimo > 1 ? `${r.reais(pp.precoOferta)} cada, ` : "", r.condicoes(e, pp.oferta).join(", "),
    pp.anterior ? h("span", { class: "antes" }, `. Antes: ${r.reais(pp.anterior)}`) : null);
}

/** `pre` diferencia os ids quando o mesmo produto aparece em mais de um lugar da tela (destaque, ofertas, prateleira). */
function comprar(p, pp, pre = "") {
  const item = noCarrinho(p.id);
  if (!pp.vendido || pp.estoque < 1) return h("span", { class: "selo neutro" }, "Esgotado nesta loja");
  if (!item) return h("button", { class: "cheio mais", type: "button", id: pre + "add-" + p.id, onclick: () => mudar(() => S.cesta.push({ tipo: "produto", id: p.id, qtd: 1, subst: "similar" }), `${p.nome} entrou na lista.`), "aria-label": `Adicionar ${p.nome}` }, icone("mais"));
  return qtdEl(item, p.nome, pp.estoque, pre);
}
/** Teto da quantidade na lista e na gaveta: o estoque da loja para produto avulso. */
const teto = linha => linha.preco?.vendido ? linha.preco.estoque : 99;

function qtdEl(item, nome, maximo = 99, pre = "") {
  const passo = d => mudar(() => { item.qtd += d; if (item.qtd < 1) S.cesta.splice(S.cesta.indexOf(item), 1); });
  return h("span", { class: "qtd" },
    h("button", { type: "button", id: `${pre}menos-${item.tipo}-${item.id}`, "aria-label": "Tirar um: " + nome, onclick: () => passo(-1) }, icone(item.qtd === 1 ? "lixo" : "menos")),
    h("output", { "aria-label": "Quantidade de " + nome }, String(item.qtd)),
    h("button", { type: "button", id: `${pre}mais-${item.tipo}-${item.id}`, "aria-label": "Mais um: " + nome, disabled: item.qtd >= maximo, onclick: () => passo(1) }, icone("mais")));
}

function cartaoProduto(p, pre = "") {
  const pp = r.precoProduto(e, S.loja, p.id, 1, dia), medida = pp.vendido && r.precoMedida(p, pp.oferta && pp.oferta.minimo <= 1 ? pp.precoOferta : pp.normal);
  const c = comprar(p, pp, pre), esgotado = c.classList.contains("selo");
  return h("li", { class: "item" }, h("div", { class: "moldura" }, foto(p), esgotado ? null : c),
    h("div", {}, placa(pp), medida ? h("span", { class: "suave" }, ` ${r.reais(medida.valor)} por ${medida.por}`) : null),
    h("a", { class: "titulo", href: "#produto/" + p.id }, `${p.nome} ${r.embalagem(p)}`),
    h("span", { class: "suave" }, p.marca),
    ofertaCurta(pp), esgotado ? c : null);
}

function cartaoKit(k) {
  const pk = r.precoKit(e, S.loja, k, {}, dia), nomes = pk.itens.map(i => `${i.qtd}× ${r.produto(e, i.produto).nome}`).join(", ");
  const falta = pk.faltando.map(id => r.produto(e, id).nome).join(", ");
  return h("li", { class: "item kit" }, ARTE_KIT[k.id] ? arte(ARTE_KIT[k.id], 768, 512) : null, h("h3", {}, k.nome), h("p", { class: "suave" }, nomes),
    pk.total === null ? h("span", { class: "selo neutro" }, "Sem preço nesta loja")
      : h("div", {}, h("span", { class: "placa" }, r.reais(pk.total)), pk.economia > 0 && !falta ? h("p", { class: "suave" }, `Economia de ${r.reais(pk.economia)} em relação aos itens avulsos desta loja.`) : null),
    falta ? h("p", {}, h("span", { class: "selo neutro" }, "Item esgotado"), ` ${falta}. Dá para trocar por um parecido.`) : null,
    pk.total === null ? null : h("button", { class: "cheio", type: "button", id: "kit-" + k.id, onclick: () => adicionarKit(k) }, falta ? "Ver alternativa e adicionar" : "Adicionar kit"));
}

async function adicionarKit(k) {
  const pk = r.precoKit(e, S.loja, k), trocas = {};
  for (const id of pk.faltando) {
    const alt = r.alternativaKit(e, S.loja, id, k.itens.find(i => i.produto === id).qtd);
    if (!alt) return avisar(`O kit ${k.nome} não pode ser montado nesta loja: ${r.produto(e, id).nome} está esgotado e não há item parecido.`);
    trocas[id] = alt.id;
  }
  if (pk.faltando.length) {
    const novo = r.precoKit(e, S.loja, k, trocas);
    const sim = await confirmar("Trocar um item do kit?", [
      h("ul", {}, Object.entries(trocas).map(([de, para]) => h("li", {}, `${r.produto(e, de).nome} está esgotado nesta loja. Alternativa: ${r.produto(e, para).nome} ${r.embalagem(r.produto(e, para))}.`))),
      h("p", {}, `Com a troca, o kit passa de ${r.reais(pk.total)} para ${r.reais(novo.total)}.`)], "Aceitar a troca e adicionar", "Não adicionar");
    if (!sim) return avisar("O kit não foi adicionado.");
  }
  const igual = S.cesta.find(i => i.tipo === "kit" && i.id === k.id && JSON.stringify(i.trocas) === JSON.stringify(trocas));
  mudar(() => igual ? igual.qtd += 1 : S.cesta.push({ tipo: "kit", id: k.id, qtd: 1, trocas }), `Kit ${k.nome} entrou na lista.`);
}

// ---------- telas
function vUnidade() {
  const lista = h("ul", { class: "linhas" });
  const mostrar = termo => {
    const achadas = r.buscarLojas(e, termo);
    lista.replaceChildren(...(achadas.length ? achadas.map(l => h("li", {},
      h("div", {}, h("strong", {}, l.nome), h("p", { class: "suave" }, [r.onde(l), l.telefone, l.ceps.length ? "CEPs atendidos: " + l.ceps.join(", ") : ""].filter(Boolean).join(". ") + ".")),
      h("button", { class: l.id === S.loja ? "" : "cheio", type: "button", id: "loja-" + l.id, onclick: () => escolherLoja(l) }, l.id === S.loja ? "Unidade atual" : "Comprar nesta")))
      : [h("li", { class: "cheia" }, "Nenhuma unidade com essa rua, bairro ou CEP. Apague a busca para ver todas.")]));
  };
  mostrar("");
  return [S.loja ? null : h("img", { class: "logo", src: "logo-menudo.png", alt: "Logo do Supermercado Menudo", width: 112, height: 112 }),
    h("h1", { style: "margin-top:var(--e3)" }, S.loja ? "Trocar de unidade" : "Em qual unidade você vai retirar?"),
    h("p", { class: "suave" }, "Preços, ofertas e estoque mudam de uma loja para outra."),
    h("label", { style: "margin-top:var(--e4)" }, "Rua, bairro ou CEP", h("input", { type: "search", id: "busca-loja", placeholder: "Cascavel", oninput: ev => mostrar(ev.target.value) })),
    lista];
}

async function escolherLoja(l) {
  if (S.loja && S.loja !== l.id && S.cesta.length) {
    const impacto = r.impactoTroca(e, S.cesta, S.loja, l.id, dia), mudou = impacto.filter(i => i.situacao !== "igual");
    const sim = await confirmar(`Trocar para ${l.nome}?`, [
      mudou.length ? h("p", {}, "Veja o que muda na sua lista:") : h("p", {}, "Os itens da sua lista têm o mesmo preço e estão disponíveis nesta unidade."),
      h("ul", {}, mudou.map(i => h("li", {}, h("strong", {}, i.nome), i.situacao === "indisponivel" ? ": indisponível nesta unidade"
        : `: de ${i.antes === null ? "indisponível" : r.reais(i.antes)} para ${r.reais(i.depois)}`))),
      mudou.some(i => i.situacao === "indisponivel") ? h("p", { class: "suave" }, "Itens indisponíveis continuam na lista, marcados. O pedido só fecha depois que você tirar ou trocar.") : null,
    ], `Trocar para ${l.nome}`, `Ficar em ${lojaAtual().nome}`);
    if (!sim) return avisar(`Você continua comprando em ${lojaAtual().nome}.`);
  }
  S.loja = l.id; S.conversa = [];
  guardar();
  location.hash = "#inicio";
  desenhar();
  avisar(`Unidade selecionada: ${l.nome}.`);
}

// se a pessoa já está no catálogo o endereço não muda, então redesenha na mão
const irCatalogo = filtros => { S.filtros = filtros; guardar(); if (location.hash === "#catalogo") desenhar(); else location.hash = "#catalogo"; };
/** Uma prateleira por seção: ofertas da loja e depois cada categoria, com atalho para ver tudo no catálogo. */
function blocoOfertas() {
  const prateleira = (titulo, filtros, lista) => !lista.length ? [] : [
    h("div", { class: "cabeca" }, h("h2", {}, titulo), h("a", { href: "#catalogo", "aria-label": `Ver mais: ${titulo}`, onclick: ev => { ev.preventDefault(); irCatalogo(filtros); } }, "Ver mais")),
    h("ul", { class: "trilho" }, lista.map(p => cartaoProduto(p)))];
  // a faixa de ofertas que passa sozinha entra no meio das prateleiras, para quebrar a sequência de cartões
  const cats = [...new Set(e.produtos.map(p => p.categoria))], depois = Math.min(VITRINE_DEPOIS, cats.length - 1);
  // com poucas categorias, a faixa entra antes da última, para nunca sumir
  return cats.map((c, i) => [i === depois ? vitrineEl() : null,
    r.campanhasVigentes(CAMPANHAS, S.loja, dia).slice(1).filter(x => x.categoria === c).map(x => campanhaEl(x)),
    // ao lado de cada prateleira, um marca-página ilustrado da categoria
    e.produtos.some(p => p.categoria === c) ? h("section", { class: "prateleira" + (MARCADOR[c] ? " com-marcador" : "") },
      MARCADOR[c] ? h("img", { class: "marcador", src: MARCADOR[c], alt: "", width: 200, height: 542, loading: "lazy", decoding: "async" }) : null,
      h("div", {}, prateleira(c, { categoria: c }, e.produtos.filter(p => p.categoria === c)))) : null]);
}

const VITRINE_MS = 3500, VITRINE_MAX = 12, VITRINE_DEPOIS = 3;  // entra depois das três primeiras categorias
let vitrinePausada = false, vitrineRelogio = null;
/** Faixa laranja de ofertas e destaques que anda sozinha: ofertas primeiro, depois um produto de cada categoria. */
function vitrineEl() {
  const comEstoque = p => r.precoProduto(e, S.loja, p.id, 1, dia).estoque > 0, emOferta = p => r.ofertaDe(e, S.loja, p.id, dia);
  const ofertas = e.produtos.filter(p => emOferta(p) && comEstoque(p));
  const um = [...new Set(e.produtos.map(p => p.categoria))].map(c => e.produtos.find(p => p.categoria === c && !emOferta(p) && comEstoque(p))).filter(Boolean);
  const lista = [...ofertas, ...um].slice(0, VITRINE_MAX);
  if (!lista.length) return [];
  // quem está rolando com o dedo ou a roda do mouse não é atropelado: a passagem espera um pouco
  let tocadoEm = 0;
  const trilho = h("ul", { class: "trilho", onpointerdown: () => { tocadoEm = Date.now(); }, onwheel: () => { tocadoEm = Date.now(); } }, lista.map(p => cartaoProduto(p, "o-")));
  const pausa = h("button", { type: "button", class: "pausa", onclick: () => { vitrinePausada = !vitrinePausada; rotulo(); } });
  const rotulo = () => { pausa.classList.toggle("parada", vitrinePausada); pausa.setAttribute("aria-label", vitrinePausada ? "Continuar a passagem dos produtos" : "Pausar a passagem dos produtos"); };
  rotulo();
  const raiz = h("section", { class: "faixa-ofertas", "aria-label": "Ofertas e destaques" },
    h("div", { class: "cabeca" }, h("h2", {}, ofertas.length ? `Ofertas da ${lojaAtual().nome}` : "Destaques da semana"),
      h("a", { href: "#catalogo", onclick: ev => { ev.preventDefault(); irCatalogo(ofertas.length ? { oferta: true } : {}); } }, ofertas.length ? "Ver todas as ofertas" : "Ver o catálogo")),
    trilho, lista.length > 2 ? pausa : null);
  clearInterval(vitrineRelogio);
  // como no destaque do topo: quem pediu menos movimento rola com o dedo ou o mouse
  if (lista.length > 2 && !matchMedia("(prefers-reduced-motion: reduce)").matches) vitrineRelogio = setInterval(() => {
    if (!raiz.isConnected) return clearInterval(vitrineRelogio);
    const emUso = raiz.querySelector(":focus-visible") || (matchMedia("(hover: hover)").matches && raiz.matches(":hover"));
    // um carrossel andando por vez: enquanto o destaque do topo está na tela, a vitrine espera
    const giroNaTela = (document.querySelector(".giro")?.getBoundingClientRect().bottom ?? 0) > 0;
    if (vitrinePausada || document.hidden || emUso || giroNaTela || Date.now() - tocadoEm < 8000) return;
    const passo = trilho.firstElementChild.getBoundingClientRect().width + (parseFloat(getComputedStyle(trilho).columnGap) || 0), fim = trilho.scrollLeft + trilho.clientWidth >= trilho.scrollWidth - 4;
    trilho.scrollTo({ left: fim ? 0 : trilho.scrollLeft + passo, behavior: "smooth" });
  }, VITRINE_MS);
  return raiz;
}

/** Gaveta lateral com a lista de compras: mesma conta da tela Lista, sem sair da página. */
function gaveta() {
  if (!S.loja || !S.cesta.length) return [h("p", { class: "vazio" }, "A lista está vazia. Adicione produtos avulsos ou um kit pronto.")];
  const t = r.totalCesta(e, S.loja, S.cesta, dia);
  return [h("ul", { class: "linhas" }, t.linhas.map(x => h("li", {}, h("div", {}, h("strong", {}, x.nome), h("br"), h("span", { class: "suave" }, x.disponivel ? r.reais(x.total) : "Indisponível nesta loja")),
      qtdEl(x.item, x.nome, teto(x), "g-")))),
    h("p", { class: "total" }, h("span", {}, "Subtotal"), h("span", {}, r.reais(t.subtotal))),
    h("div", { class: "acoes" }, h("a", { class: "botao cheio", href: "#retirada", id: "g-fechar-pedido" }, "Retirar ou receber em casa"), h("a", { class: "botao", href: "#lista" }, "Ver a lista completa"))];
}
function fotoCategoria(c) {
  const p = e.produtos.find(x => x.categoria === c && x.foto);
  return p && h("img", { src: p.foto, alt: "", loading: "lazy", onerror: ev => ev.target.replaceWith(icone(c)) });
}
function blocoCategorias() {
  return [h("h2", {}, "Compre por categoria"), h("div", { class: "rolo cats" }, [...new Set(e.produtos.map(p => p.categoria))].sort().map(c =>
    h("button", { type: "button", style: `--tom:${TONS[c] || "#ddd"}`, onclick: () => irCatalogo({ categoria: c }) },
      ARTE_CATEGORIA[c] ? arte(ARTE_CATEGORIA[c], 384, 384) : h("span", {}, fotoCategoria(c) || icone(c)), c)))];
}
function blocoKits() {
  return [h("h2", {}, "Kits prontos"), h("ul", { class: "grade larga" }, e.kits.map(cartaoKit))];
}
function blocoAtalhos() {
  const l = lojaAtual(), vantagem = (ico, titulo, texto) => h("li", {}, h("span", {}, icone(ico)), h("div", {}, h("strong", {}, titulo), h("br"), texto));
  const servico = (img, titulo, texto, ...acoes) => h("li", { class: "servico" }, arte(img, 768, 512), h("div", { class: "texto" }, h("h3", {}, titulo), h("p", {}, texto), h("div", { class: "acoes" }, acoes)));
  return [h("h2", {}, "Retirada e atendimento"),
    h("ul", { class: "servicos" },
      servico(ARTE_SERVICO.retirada, "Retirada na loja", "A loja separa e você retira no horário que marcou.", h("a", { class: "botao", href: "#retirada", id: "serv-retirada" }, "Escolher horário")),
      servico(ARTE_SERVICO.whatsapp, "Ofertas no WhatsApp", `As ofertas da ${l.nome} no grupo da unidade.`,
        l.grupo ? h("a", { class: "botao", href: l.grupo, id: "serv-grupo", target: "_blank", rel: "noopener" }, "Ver grupo de ofertas") : null,
        h("a", { class: "botao vazado", href: "#atendimento", id: "serv-atendimento" }, "Falar com a loja"))),
    h("ul", { class: "vantagens-loja" }, vantagem("local", `${e.lojas.length} unidades`, "Preço e estoque de cada loja, à vista."), vantagem("entrega", "Retire ou receba", "Frete pelo tamanho da compra."),
      vantagem("lista", "Listas com nome", "Guarde, repita ou programe a compra."), vantagem("pedidos", "Comprovante guardado", "Histórico e pagamentos na sua conta."))];
}

const buscar = ev => { ev.preventDefault(); irCatalogo({ busca: new FormData(ev.target).get("q").trim() }); ev.target.reset(); };
const TROCA_MS = 6000, GIRO_MAX = 3;  // três destaques: o que ninguém chega a ver não precisa estar no giro
let giroAtual = 0, giroVisto = -1, giroPausado = false, giroRelogio = null;
/** Destaque que passa pela campanha vigente e pelas categorias; em cada uma, os produtos em oferta nesta loja. */
function giroEl(campanha) {
  const l = lojaAtual(), cats = [...new Set(e.produtos.map(p => p.categoria))];
  const ofertas = c => e.produtos.filter(p => p.categoria === c && r.precoProduto(e, S.loja, p.id, 1, dia).oferta).slice(0, 3);
  const daCategoria = c => ({ id: "cat-" + c, titulo: c, texto: ofertas(c).length ? `Ofertas de hoje na ${l.nome}.` : `Preço e estoque da ${l.nome}.`, botao: "Ver " + c.toLowerCase(),
    arte: ARTE_CATEGORIA[c], cor: COR_CATEGORIA[c], categoria: c, filtros: { categoria: c } });
  const resto = cats.filter(c => c !== campanha?.categoria).map(daCategoria);
  const lista = [campanha || { id: "retirada", titulo: "Mercado de bairro, pronto para retirar", texto: "Você escolhe no site, a loja separa e você retira no horário que marcou.", botao: "Ver o catálogo", arte: ARTE_SERVICO.retirada, filtros: {} },
    ...resto.filter(s => ofertas(s.categoria).length), ...resto.filter(s => !ofertas(s.categoria).length)].slice(0, GIRO_MAX);
  giroAtual %= lista.length;
  const slides = lista.map((s, i) => h("div", { class: "slide" + (i === giroAtual ? " ativo" : ""), style: `--cor:${s.cor || "#0b3d24"}` },
    s.arte ? arte(arteGrande(s.arte), 800, 800, i === 0) : null,
    h("div", { class: "texto" }, h(i ? "h2" : "h1", {}, s.titulo), h("p", {}, s.texto),
      h("a", { class: "botao", href: "#catalogo", id: "camp-" + s.id, onclick: ev => { ev.preventDefault(); irCatalogo(s.filtros); } }, s.botao)),
    s.categoria && ofertas(s.categoria).length ? h("ul", { class: "promo" }, ofertas(s.categoria).map((p, k) => { const pp = r.precoProduto(e, S.loja, p.id, 1, dia); return h("li", { class: "item", style: `--i:${k}` }, h("div", { class: "moldura" }, foto(p), comprar(p, pp, "d-")), h("div", {}, placa(pp)), h("a", { class: "titulo", href: "#produto/" + p.id }, `${p.nome} ${r.embalagem(p)}`)); })) : null));
  const pontos = lista.map((s, i) => h("button", { type: "button", class: "ponto", "aria-label": "Mostrar " + s.titulo, onclick: () => mostrar(i) }));
  const pausa = h("button", { type: "button", class: "pausa", onclick: () => { giroPausado = !giroPausado; rotulo(); } });
  const rotulo = () => { pausa.classList.toggle("parada", giroPausado); pausa.setAttribute("aria-label", giroPausado ? "Continuar a troca dos destaques" : "Pausar a troca dos destaques"); };
  // "parado": ao redesenhar a tela sem trocar de destaque (ao pôr um produto na lista, por exemplo), os produtos não entram de novo
  const raiz = h("section", { class: "giro" + (giroVisto === giroAtual ? " parado" : ""), "aria-roledescription": "carrossel", "aria-label": "Destaques" }, slides,
    lista.length > 1 ? h("div", { class: "giro-nav" }, pontos, pausa) : null);
  function mostrar(i) {
    giroAtual = giroVisto = i; raiz.classList.remove("parado");
    // as fotos dos outros destaques só são baixadas quando chega a vez delas (a atual e a próxima)
    for (const k of [i, (i + 1) % slides.length]) slides[k].querySelector(".arte")?.setAttribute("loading", "eager");
    slides.forEach((s, k) => s.classList.toggle("ativo", k === i));
    pontos.forEach((b, k) => k === i ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"));
  }
  pontos[giroAtual].setAttribute("aria-current", "true"); giroVisto = giroAtual; rotulo();
  clearInterval(giroRelogio);
  // quem pediu menos movimento ao sistema troca só pelos pontos
  if (lista.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) giroRelogio = setInterval(() => {
    if (!raiz.isConnected) return clearInterval(giroRelogio);
    // pausa com o mouse em cima (só onde existe mouse) ou com foco de teclado dentro; o toque num ponto não prende o giro
    const emUso = raiz.querySelector(":focus-visible") || (matchMedia("(hover: hover)").matches && raiz.matches(":hover"));
    if (!giroPausado && !document.hidden && !emUso) mostrar((giroAtual + 1) % lista.length);
  }, TROCA_MS);
  return raiz;
}

function vInicio() {
  const l = lojaAtual(), hor = l.horarios.find(x => x.id === S.checkout.horario && x.vagas > 0), campanha = r.campanhasVigentes(CAMPANHAS, S.loja, dia)[0];
  return [giroEl(campanha),
    h("div", { class: "rolo faixa-loja" }, h("a", { class: "botao", href: "#unidade" }, icone("local"), l.nome),
      h("a", { class: "botao", href: "#retirada" }, icone("entrega"), S.checkout.modo === "entrega" ? "Receber em casa" : "Retirar na loja"),
      h("a", { class: "botao", href: "#retirada" }, icone("pedidos"), hor ? hor.rotulo : "Escolher horário")),
    (e.config.inicio || Object.keys(BLOCOS)).filter(b => BLOCOS[b]).map(b => BLOCOS[b]())];
}

function filtrar() {
  const f = S.filtros;
  return e.produtos.filter(p => {
    const pp = r.precoProduto(e, S.loja, p.id, 1, dia), preco = pp.oferta && pp.oferta.minimo <= 1 ? pp.precoOferta : pp.normal;
    return pp.vendido && (!f.busca || r.combinaBusca(p, f.busca))
      && ["marca", "categoria", "tipo"].every(c => !f[c] || p[c] === f[c])
      && (!f.faixa || (preco >= FAIXAS[f.faixa][1] && preco < FAIXAS[f.faixa][2]))
      && (!f.tamanho || (p.emb.un !== "un" && p.emb.qtd >= TAMANHOS[f.tamanho][1] && p.emb.qtd <= TAMANHOS[f.tamanho][2]))
      && (!f.oferta || pp.oferta) && (!f.disponivel || pp.estoque > 0);
  });
}

let filtrosAbertos = false;
function vCatalogo() {
  const f = S.filtros, por = (c, v) => mudar(() => { v ? f[c] = v : delete f[c]; });
  const sel = (c, rotulo, valores) => h("label", {}, rotulo, h("select", { id: "f-" + c, value: f[c] || "", onchange: ev => por(c, ev.target.value) },
    h("option", { value: "" }, "Qualquer"), valores.map(v => h("option", { value: v[0], selected: f[c] === v[0] }, v[1]))));
  const unicos = c => [...new Set(e.produtos.map(p => p[c]))].sort().map(v => [v, v]);
  const nomes = { busca: "Busca", marca: "Marca", categoria: "Categoria", tipo: "Tipo", faixa: "Preço", tamanho: "Embalagem", oferta: "Só ofertas", disponivel: "Só disponíveis" };
  const valor = c => c === "faixa" ? FAIXAS[f[c]][0] : c === "tamanho" ? TAMANHOS[f[c]][0] : f[c] === true ? "" : f[c];
  const ativos = Object.keys(f).filter(c => f[c]), lista = filtrar();
  // atalhos de um toque: o caminho mais curto para quem não quer mexer em filtros
  const atalho = (rotulo, ligado, acao, ico) => h("button", { type: "button", "aria-pressed": String(ligado), onclick: acao }, ico ? icone(ico) : null, rotulo);
  const atalhos = h("div", { class: "rolo atalhos-cat", role: "group", "aria-label": "Atalhos do catálogo" },
    atalho("Tudo", !f.categoria && !f.oferta, () => mudar(() => { delete f.categoria; delete f.oferta; })),
    atalho("Ofertas", !!f.oferta, () => por("oferta", !f.oferta)),
    unicos("categoria").map(([c]) => atalho(c, f.categoria === c, () => por("categoria", f.categoria === c ? "" : c), c)));
  return [h("h1", {}, "Catálogo"), atalhos,
    h("label", { class: "busca-cat" }, "Buscar", h("input", { type: "search", id: "f-busca", value: f.busca || "", onchange: ev => por("busca", ev.target.value.trim()) })),
    // no celular os filtros ficam recolhidos para o primeiro produto aparecer logo; só abrem quando a pessoa toca em Filtros (os ativos aparecem nas etiquetas)
    h("details", { class: "filtros", open: filtrosAbertos || innerWidth >= 768 }, h("summary", { onclick: ev => { filtrosAbertos = !ev.currentTarget.parentElement.open; } }, icone("filtro"), "Mais filtros"), h("div", { class: "campos" },
      sel("categoria", "Categoria", unicos("categoria")), sel("tipo", "Tipo de produto", unicos("tipo")), sel("marca", "Marca", unicos("marca")),
      sel("faixa", "Faixa de preço", Object.entries(FAIXAS).map(([k, v]) => [k, v[0]])), sel("tamanho", "Tamanho da embalagem", Object.entries(TAMANHOS).map(([k, v]) => [k, v[0]])),
      h("label", { class: "marcar" }, h("input", { type: "checkbox", id: "f-oferta", checked: !!f.oferta, onchange: ev => por("oferta", ev.target.checked) }), "Só ofertas"),
      h("label", { class: "marcar" }, h("input", { type: "checkbox", id: "f-disponivel", checked: !!f.disponivel, onchange: ev => por("disponivel", ev.target.checked) }), "Só disponíveis"))),
    ativos.length ? h("div", { class: "chips", "aria-label": "Filtros ativos" }, ativos.map(c => h("button", { type: "button", "aria-label": `Tirar o filtro ${nomes[c]} ${valor(c)}`, onclick: () => por(c, "") },
      [nomes[c], valor(c)].filter(Boolean).join(": "), " ×")), h("button", { class: "texto", type: "button", id: "limpar", onclick: () => mudar(() => { S.filtros = {}; }) }, "Limpar filtros")) : null,
    h("p", { class: "suave", "aria-live": "polite" }, `${lista.length} de ${e.produtos.length} produtos na ${lojaAtual().nome}`),
    lista.length ? h("ul", { class: "grade" }, lista.map(p => cartaoProduto(p))) : h("p", { class: "vazio" }, "Nenhum produto com esses filtros. Tire um filtro ou limpe todos para ver mais.")];
}

function vProduto(id) {
  const p = r.produto(e, id);
  if (!p) return [h("h1", {}, "Produto não encontrado"), h("p", {}, h("a", { href: "#catalogo" }, "Voltar ao catálogo"))];
  const pp = r.precoProduto(e, S.loja, p.id, 1, dia), medida = pp.vendido && r.precoMedida(p, pp.oferta && pp.oferta.minimo <= 1 ? pp.precoOferta : pp.normal);
  const base = p.emb.un === "ml" ? "100 ml" : "100 g", rot = p.rotulo || {};
  const linhas = [["Sódio", rot.sodio, "mg"], ["Açúcares adicionados", rot.acucar, "g"], ["Fibras", rot.fibra, "g"]];
  const saida = h("div", { id: "comparacao", "aria-live": "polite" });
  const comparar = () => {
    const c = r.comparar(e, S.loja, p.id, $("criterio").value, dia);
    if (!c.ok) return saida.replaceChildren(h("p", { class: "caixa" }, c.motivo));
    const alt = c.alternativa, item = noCarrinho(p.id);
    saida.replaceChildren(h("div", { class: "caixa destaque" },
      h("h3", {}, `${alt.nome} ${r.embalagem(alt)}`), h("p", {}, c.texto),
      h("p", { class: "suave" }, `Dado do rótulo: este produto tem ${c.de}; a alternativa tem ${c.para}.`),
      alt.alergenicos ? h("p", { class: "suave" }, "Alergênicos da alternativa, conforme o rótulo: " + alt.alergenicos) : null,
      h("div", { class: "acoes" },
        h("button", { class: "cheio", type: "button", id: "aprovar", onclick: () => mudar(() => {
          const ja = noCarrinho(alt.id), qtd = item ? item.qtd : 1;
          if (item) S.cesta.splice(S.cesta.indexOf(item), 1);
          ja ? ja.qtd += qtd : S.cesta.push({ tipo: "produto", id: alt.id, qtd, subst: "similar" });
        }, item ? `Substituição aprovada: ${alt.nome} entrou no lugar de ${p.nome}.` : `${alt.nome} entrou na lista.`) }, item ? "Aprovar a substituição na lista" : "Adicionar a alternativa"),
        h("a", { class: "botao", href: "#produto/" + alt.id }, "Ver a alternativa"))));
  };
  return [h("p", {}, h("a", { href: "#catalogo" }, "Voltar ao catálogo")),
    h("div", { class: "campos", style: "grid-template-columns:repeat(auto-fit,minmax(16rem,1fr));align-items:start" },
      Object.assign(foto(p, true), { style: "view-transition-name:foto-produto" }),
      h("div", {}, h("h1", {}, p.nome), h("p", { class: "suave" }, `${p.marca}. ${r.embalagem(p)}. ${p.categoria}, ${p.tipo}.`),
        h("p", {}, placa(pp), medida ? h("span", { class: "suave" }, ` ${r.reais(medida.valor)} por ${medida.por}`) : null), ofertaEl(pp),
        h("p", {}, pp.vendido && pp.estoque > 0 ? h("span", { class: "selo ok" }, `Disponível na ${lojaAtual().nome}`) : null),
        h("div", { class: "acoes" }, comprar(p, pp)))),
    h("h2", {}, "Informações do rótulo"),
    p.rotulo ? h("table", {}, h("caption", { class: "suave", style: "text-align:left" }, `Valores por ${base}, conforme o rótulo cadastrado.`),
      linhas.map(([nome, v, un]) => h("tr", {}, h("th", { scope: "row" }, nome), h("td", {}, v == null ? "Não informado" : `${String(v).replace(".", ",")} ${un}`))))
      : h("p", { class: "vazio" }, "Rótulo ainda não cadastrado para este produto."),
    h("p", {}, h("strong", {}, "Alergênicos: "), p.alergenicos || "não informado no cadastro. Confira a embalagem."),
    h("h2", {}, "Comparar alternativas"),
    h("p", { class: "suave" }, "Compara com produtos do mesmo tipo disponíveis nesta loja. A decisão de trocar é sua."),
    h("div", { class: "campos" }, h("label", {}, "Critério", h("select", { id: "criterio" }, Object.entries(r.CRITERIOS).map(([k, c]) => h("option", { value: k }, c.rotulo[0].toUpperCase() + c.rotulo.slice(1))))),
      h("button", { type: "button", id: "comparar", onclick: comparar }, "Comparar")),
    saida];
}

function vLista() {
  if (!S.cesta.length) return [h("h1", {}, "Sua lista"), h("div", { class: "vazio" }, h("p", {}, "A lista está vazia. Adicione produtos avulsos ou um kit pronto."),
    h("div", { class: "acoes" }, h("a", { class: "botao cheio", href: "#catalogo" }, "Ver o catálogo")))];
  const t = r.totalCesta(e, S.loja, S.cesta, dia);
  return [h("h1", {}, "Sua lista"), h("p", { class: "suave" }, `Preços da ${lojaAtual().nome}, conferidos agora.`),
    h("ul", { class: "linhas" }, t.linhas.map(l => h("li", {},
      h("div", {}, h("strong", {}, l.nome),
        l.kit ? h("p", { class: "suave" }, l.kit.itens.map(i => `${i.qtd}× ${r.produto(e, i.produto).nome}${i.produto !== i.original ? " (troca aprovada)" : ""}`).join(", ")) : ofertaEl(l.preco),
        l.disponivel ? h("p", {}, r.reais(l.total)) : h("p", {}, h("span", { class: "selo" }, "Indisponível nesta unidade"), " Tire da lista ou troque de unidade.")),
      qtdEl(l.item, l.nome, teto(l)),
      l.item.tipo === "produto" ? h("label", { class: "cheia" }, "Se faltar na separação", h("select", { id: "subst-" + l.item.id, onchange: ev => mudar(() => { l.item.subst = ev.target.value; }) },
        h("option", { value: "similar", selected: l.item.subst !== "nao" }, "Aceito um produto parecido"), h("option", { value: "nao", selected: l.item.subst === "nao" }, "Não substituir, tirar do pedido"))) : null))),
    h("p", { class: "total" }, h("span", {}, "Subtotal"), h("span", {}, r.reais(t.subtotal))),
    t.completo ? null : h("p", { class: "suave" }, "Há item indisponível: o subtotal não o inclui e o pedido não fecha com ele na lista."),
    h("div", { class: "acoes" }, h("a", { class: "botao cheio", href: "#retirada", id: "ir-retirada" }, "Retirar ou receber em casa"), h("a", { class: "botao", href: "#catalogo" }, "Continuar comprando")),
    h("form", { class: "caixa", onsubmit: ev => { ev.preventDefault(); const nome = new FormData(ev.target).get("nome").trim().slice(0, 40); if (!nome) return;
      mudar(() => S.listas.push({ id: Date.now().toString(36), nome, loja: S.loja, itens: JSON.parse(JSON.stringify(S.cesta)), prog: null }), `Lista “${nome}” guardada. Ela fica em Conta, em Minhas listas.`); } },
      h("h3", {}, "Guardar esta lista para depois"), h("p", { class: "suave" }, "Compras do mês, aniversário, churrasco: guarde com um nome e programe a compra em Conta."),
      h("div", { class: "campos" }, h("label", {}, "Nome da lista", h("input", { type: "text", name: "nome", id: "nome-lista", maxlength: 40, required: true })), h("button", { id: "guardar-lista" }, "Guardar lista")))];
}

function vRetirada() {
  if (!S.cesta.length) return [h("h1", {}, "Fechar o pedido"), h("p", { class: "vazio" }, "Monte a lista antes de fechar o pedido. ", h("a", { href: "#catalogo" }, "Ver o catálogo"))];
  const l = lojaAtual(), t = r.totalCesta(e, S.loja, S.cesta, dia), c = S.checkout, entrega = c.modo === "entrega", f = r.frete(e, S.cesta);
  const guarda = (campo, v) => { c[campo] = v; guardar(); }, muda = (campo, v) => mudar(() => { c[campo] = v; });
  const escolha = (campo, valor, rotulo, nota) => h("label", { class: "marcar" }, h("input", { type: "radio", name: campo, value: valor, id: `${campo}-${valor}`, checked: c[campo] === valor, onchange: () => muda(campo, valor) }), rotulo, nota ? h("span", { class: "suave" }, " " + nota) : null);
  const grupo = (titulo, ...filhos) => h("fieldset", { style: "border:0;padding:0;margin:var(--e4) 0 0" }, h("legend", { style: "font-weight:700;padding:0" }, titulo), filhos);
  const localizar = () => {
    if (!navigator.geolocation) return avisar("Este navegador não informa a localização. Digite o endereço de entrega.");
    avisar("Pedindo a sua localização ao navegador. Aceite o pedido que aparece na tela.");
    navigator.geolocation.getCurrentPosition(
      pos => mudar(() => { c.local = { lat: +pos.coords.latitude.toFixed(5), lng: +pos.coords.longitude.toFixed(5) }; }, "Localização recebida. Confira o ponto no mapa e complete o endereço."),
      () => avisar("Não foi possível obter a localização (permissão negada ou indisponível). Digite o endereço de entrega."), { timeout: 10000 });
  };
  const temDestino = () => !!c.local || c.endereco.trim().length >= 8;
  const rotaHref = () => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent("Supermercado Menudo, " + l.endereco)}&destination=${c.local ? `${c.local.lat},${c.local.lng}` : encodeURIComponent(c.endereco)}`;
  const rota = h("p", { hidden: !temDestino() }, h("a", { id: "rota", target: "_blank", rel: "noopener", href: rotaHref() }, "Ver a rota da loja até você no Google Maps"));
  // o link da rota é atualizado no lugar: redesenhar a tela ao sair do campo engolia o primeiro toque seguinte
  const aoDigitarEndereco = ev => { guarda("endereco", ev.target.value); rota.hidden = !temDestino(); rota.firstChild.href = rotaHref(); };
  const gerar = async ev => {
    ev.preventDefault();
    const botao = ev.submitter;
    if (botao) botao.disabled = true;  // um toque só: o envio ao banco leva um instante
    e = carregar();  // revalida com os dados mais recentes (o painel pode ter mudado preço ou estoque)
    try {
      const local = r.criarPedido(e, S.cesta, S.loja, c.horario, { nome: c.nome || S.conta?.nome, fone4: c.fone4 }, dia,
        { modo: c.modo, endereco: c.endereco, local: c.local, pagamento: c.pagamento, conta: S.conta?.email });
      avisar("Enviando o pedido para a loja…");
      const { estado, pedido } = await registrarNoBanco(local.estado, local.pedido, S.cesta, ev.target.elements.site?.value);
      salvar(estado); e = estado;
      S.cesta = []; c.horario = ""; S.meus.unshift(pedido.protocolo); guardar();
      avisar("");
      location.hash = "#feito/" + pedido.protocolo;
    } catch (erro) {
      if (/preços mudaram|vaga/.test(erro.message)) await atualizarDoBanco();  // mostra o preço e as vagas de agora
      desenhar(); avisar(textoErro(erro));
    }
  };
  return [h("h1", {}, "Fechar o pedido"),
    h("form", { class: "fechar", onsubmit: gerar },
      // armadilha para robôs: fora da tela e fora do Tab; gente não vê nem preenche
      h("label", { "aria-hidden": "true", style: "position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden" }, "Deixe em branco",
        h("input", { type: "text", name: "site", tabindex: "-1", autocomplete: "off" })),
      grupo("Como você quer receber?", escolha("modo", "retirada", "Retirar na loja", "sem frete"), escolha("modo", "entrega", "Receber em casa", `frete de ${r.reais(f.valor)} para ${f.itens} ${f.itens === 1 ? "item" : "itens"}`)),
      entrega ? h("div", { class: "caixa" }, h("h3", {}, "Onde entregar"),
        h("p", { class: "suave" }, `Sai da ${l.nome}, ${r.onde(l)}. O frete muda com a quantidade de itens: ` +
          (e.config.frete || []).map((x, i, todas) => x.ate === null ? `acima de ${todas[i - 1]?.ate ?? 0}, ${r.reais(x.valor)}` : `até ${x.ate}, ${r.reais(x.valor)}`).join("; ") + "."),
        h("div", { class: "acoes" }, h("button", { type: "button", id: "localizar", onclick: localizar }, c.local ? "Atualizar minha localização" : "Usar minha localização")),
        c.local ? h("iframe", { class: "mapa", title: "Mapa com o ponto de entrega", loading: "lazy", referrerpolicy: "no-referrer",
          src: `https://www.openstreetmap.org/export/embed.html?bbox=${c.local.lng - .008},${c.local.lat - .005},${c.local.lng + .008},${c.local.lat + .005}&layer=mapnik&marker=${c.local.lat},${c.local.lng}` }) : null,
        h("label", { style: "margin-top:var(--e3)" }, "Endereço de entrega (rua, número e complemento)", h("input", { type: "text", id: "ent-endereco", maxlength: 120, required: true, autocomplete: "street-address", value: c.endereco,
          oninput: aoDigitarEndereco })),
        rota,
        h("p", { class: "suave" }, "O mapa (OpenStreetMap) e a rota (Google Maps) são serviços externos e recebem o ponto de entrega quando você os abre."))
      : h("div", { class: "caixa" }, h("strong", {}, l.nome), h("p", { class: "suave" }, r.onde(l)), h("p", {}, h("a", { href: "#unidade" }, "Retirar em outra unidade"))),
      grupo(entrega ? "Horário de entrega" : "Horário de retirada",
        l.horarios.map(x => h("label", { class: "marcar" }, h("input", { type: "radio", name: "horario", value: x.id, id: "hor-" + x.id, required: true, disabled: x.vagas < 1, checked: c.horario === x.id && x.vagas > 0, onchange: () => guarda("horario", x.id) }),
          x.rotulo, h("span", { class: "suave" }, x.vagas < 1 ? " (sem vaga)" : ` (${x.vagas} ${x.vagas === 1 ? "vaga" : "vagas"})`)))),
      h("div", { class: "campos" }, h("label", {}, "Seu nome", h("input", { type: "text", id: "ret-nome", maxlength: 40, autocomplete: "given-name", value: c.nome || S.conta?.nome || "", oninput: ev => guarda("nome", ev.target.value) })),
        h("label", {}, "4 últimos dígitos do telefone", h("input", { type: "tel", id: "ret-fone", inputmode: "numeric", pattern: "\\d{4}", maxlength: 4, required: true, autocomplete: "off", value: c.fone4, oninput: ev => guarda("fone4", ev.target.value) }),
          h("span", { class: "suave", style: "font-weight:400" }, "Usados só para consultar este pedido no atendimento."))),
      grupo("Pagamento", escolha("pagamento", "na-hora", entrega ? "Pagar na entrega" : "Pagar na retirada"), escolha("pagamento", "online", "Pagar online agora", "simulado: nada é cobrado e nenhum dado de cartão é pedido")),
      S.conta ? null : h("p", { class: "suave" }, h("a", { href: "#conta" }, "Entre na sua conta"), " para este pedido ficar no seu histórico de compras."),
      h("aside", { class: "resumo" }, h("h2", {}, "Resumo com preço conferido agora"),
      h("ul", { class: "linhas" }, t.linhas.map(x => h("li", {}, h("span", {}, `${x.item.qtd}× ${x.nome}`), h("strong", {}, x.disponivel ? r.reais(x.total) : "Indisponível"))),
        entrega ? h("li", {}, h("span", {}, `Frete (${f.itens} ${f.itens === 1 ? "item" : "itens"})`), h("strong", {}, r.reais(f.valor))) : null),
      h("p", { class: "total" }, h("span", {}, "Total"), h("span", {}, r.reais(t.subtotal + (entrega ? f.valor : 0)))),
      h("div", { class: "acoes" }, h("button", { class: "cheio", id: "gerar", disabled: !t.completo }, c.pagamento === "online" ? "Pagar e fazer o pedido" : entrega ? "Fazer pedido para entrega" : "Fazer pedido para retirada"), h("a", { class: "botao", href: "#lista" }, "Voltar à lista")),
        h("p", { class: "faixa-demo" }, "Demonstração: este pedido não é entregue nem cobrado."),
        h("p", { class: "suave" }, "Ao fazer o pedido, você concorda com os ", h("a", { href: "termos.html" }, "Termos de Uso"), ". Seus dados são usados como explica a ", h("a", { href: "privacidade.html" }, "Política de Privacidade"), ".")))];
}

function pedidoEl(p) {
  const n = r.ETAPAS.indexOf(p.etapa), cp = p.comprovante;
  return h("li", { class: "cheia", style: "display:block" }, h("h3", {}, "Protocolo " + p.protocolo),
    h("p", { class: "suave" }, [p.data ? r.dataCurta(p.data) : "", p.modo === "entrega" ? `Entrega em ${p.endereco}` : `Retirada na ${r.loja(e, p.loja)?.nome}`, p.horario, p.origem ? `lista “${p.origem}”` : ""].filter(Boolean).join(", ") + "."),
    h("ol", { class: "etapas", "aria-label": "Andamento do pedido " + p.protocolo }, r.ETAPAS.map((etapa, i) =>
      h("li", { class: i < n ? "feita" : "", "aria-current": i === n ? "step" : null }, r.rotuloEtapa(p, etapa).replace(/^./, x => x.toUpperCase())))),
    h("p", { class: "suave" }, p.itens.map(i => `${i.qtd}× ${i.nome}`).join(", ") + (p.frete ? `. Frete ${r.reais(p.frete)}` : "") + `. Total ${r.reais(p.total)}.`),
    cp ? h("details", { class: "caixa" }, h("summary", {}, "Comprovante de pagamento " + cp.numero),
      h("table", {}, [["Número", cp.numero], ["Data", r.dataCurta(cp.data)], ["Valor pago", r.reais(cp.valor)], ["Forma", cp.meio], ["Pedido", p.protocolo]].map(([k, v]) => h("tr", {}, h("th", { scope: "row" }, k), h("td", {}, v)))),
      h("div", { class: "acoes" }, h("button", { type: "button", onclick: () => print() }, "Imprimir ou salvar em PDF")))
      : h("p", { class: "suave" }, p.modo === "entrega" ? "Pagamento na entrega." : "Pagamento na retirada."));
}

/** Tela de pedido feito: o protocolo bem grande para mostrar no caixa e o que acontece a seguir, em três passos. */
function vFeito(protocolo) {
  const p = e.pedidos.find(x => x.protocolo === protocolo && S.meus.includes(x.protocolo));
  if (!p) return vPedidos();
  const l = r.loja(e, p.loja), entrega = p.modo === "entrega";
  const passo = (titulo, texto) => h("li", {}, h("strong", {}, titulo), h("br"), h("span", { class: "suave" }, texto));
  return h("section", { class: "feito" },
    h("span", { class: "feito-ok" }, icone("ok")),
    h("h1", { tabindex: "-1", id: "feito-titulo" }, "Pedido feito!"),
    h("p", { class: "suave" }, entrega ? "Seu pedido vai até você." : `A ${l?.nome} já recebeu seu pedido.`),
    h("div", { class: "protocolo" }, h("span", {}, "Número do pedido"), h("strong", {}, p.protocolo)),
    h("dl", { class: "feito-dados" },
      h("div", {}, h("dt", {}, entrega ? "Entrega" : "Retirada"), h("dd", {}, p.horario)),
      h("div", {}, h("dt", {}, entrega ? "Endereço" : "Loja"), h("dd", {}, entrega ? p.endereco : `${l?.nome}, ${r.onde(l)}`)),
      h("div", {}, h("dt", {}, "Total"), h("dd", {}, r.reais(p.total), h("span", { class: "suave" }, p.comprovante ? " pago online (simulado)" : entrega ? " pago na entrega" : " pago na retirada")))),
    h("h2", {}, "E agora?"),
    h("ol", { class: "feito-passos" },
      passo("A loja separa", "Os produtos são separados no horário que você marcou."),
      passo(entrega ? "Sai para entrega" : "Fica pronto", "Você acompanha o andamento em Pedidos."),
      passo(entrega ? "Você recebe" : "Você retira", entrega ? "Tenha o número do pedido em mãos." : "No caixa, diga o número do pedido.")),
    h("div", { class: "acoes" }, h("a", { class: "botao cheio", href: "#pedidos" }, "Acompanhar o pedido"), h("a", { class: "botao", href: "#inicio" }, "Voltar ao início")));
}

function vPedidos() {
  // com conta: tudo o que foi comprado com este e-mail; sem conta: só o que foi pedido neste aparelho
  const meus = e.pedidos.filter(p => (S.conta && p.conta === S.conta.email) || S.meus.includes(p.protocolo));
  return [h("h1", {}, S.conta ? `Histórico de compras de ${S.conta.nome}` : "Seus pedidos"),
    S.conta ? null : h("p", { class: "suave" }, h("a", { href: "#conta" }, "Entre na sua conta"), " para guardar o histórico e os comprovantes."),
    meus.length ? h("ul", { class: "linhas" }, meus.map(pedidoEl))
    : h("div", { class: "vazio" }, h("p", {}, "Nenhum pedido por aqui ainda."), h("div", { class: "acoes" }, h("a", { class: "botao cheio", href: "#catalogo" }, "Começar uma lista")))];
}

/**
 * Manda o pedido ao banco, que confere e reserva o estoque de todas as lojas e dá o número oficial.
 * Só depois disso o pedido vale neste aparelho. Devolve o estado e o pedido com o protocolo do banco.
 */
async function registrarNoBanco(estado, pedido, cesta, armadilha = "") {
  const itens = cesta.map(({ tipo, id, qtd, trocas }) => ({ tipo, id, qtd, trocas: trocas || {} }));
  const protocolo = await chamar("criar_pedido", { pedido: { loja: pedido.loja, fone4: pedido.fone4, horario: pedido.horarioId,
    modo: pedido.modo, total: pedido.total, cesta: itens, armadilha, dados: pedido } });
  const oficial = { ...pedido, protocolo, doBanco: true };
  return { estado: { ...estado, pedidos: estado.pedidos.map(p => p === pedido ? oficial : p) }, pedido: oficial };
}
/** Recusa do banco com o nome do produto no lugar do código interno. */
const textoErro = erro => erro.message.replace(/Acabou o estoque de um item: (\S+)/, (_, id) => `Acabou o estoque de ${r.produto(e, id)?.nome || "um item"} nesta loja. Tire o item da lista ou troque por outro.`)
  .replace(/^Sem conexão.*/, "Sem conexão com a loja: o pedido não foi enviado. Confira a internet e tente de novo.");

/** Atualiza o andamento dos meus pedidos com o que a loja marcou no painel. */
async function atualizarAndamento() {
  const meus = e.pedidos.filter(p => (S.meus.includes(p.protocolo) || (S.conta && p.conta === S.conta.email)) && p.etapa !== r.ETAPAS.at(-1) && p.fone4);
  const novas = await Promise.all(meus.map(p => chamar("situacao_pedido", { protocolo: p.protocolo, fone4: p.fone4 }).catch(() => null)));
  const mudou = meus.filter((p, i) => novas[i] && novas[i] !== p.etapa);
  if (!mudou.length) return;
  const etapa = new Map(mudou.map(p => [p.protocolo, novas[meus.indexOf(p)]]));
  e = { ...carregar(), pedidos: carregar().pedidos.map(p => etapa.has(p.protocolo) ? { ...p, etapa: etapa.get(p.protocolo) } : p) };
  salvar(e);
  if (/^#(pedidos|feito)/.test(location.hash)) desenhar();
}

/** Cria os pedidos das listas programadas que venceram. Devolve os recados para mostrar. */
async function programadas() {
  const recados = [];
  for (const lista of S.listas) {
    const pg = lista.prog;
    if (!pg || pg.feita || pg.data > dia) continue;
    if (!pg.auto || !S.conta) { recados.push(`A lista “${lista.nome}” está programada para ${r.dataCurta(pg.data)}. Abra Conta para pedir.`); continue; }
    try {
      e = carregar();
      const local = r.pedirLista(e, lista, { nome: S.conta.nome, fone4: pg.fone4, conta: S.conta.email }, dia);
      const { estado, pedido } = await registrarNoBanco(local.estado, local.pedido, lista.itens);
      salvar(estado); e = estado; pg.feita = pedido.protocolo; S.meus.unshift(pedido.protocolo);
      recados.push(`Compra programada “${lista.nome}” feita: pedido ${pedido.protocolo}, ${r.reais(pedido.total)} no débito automático (simulado).`);
    } catch (erro) { recados.push(`A compra programada “${lista.nome}” não saiu: ${textoErro(erro)}`); pg.auto = false; }
  }
  guardar();
  return recados.join(" ");
}

const qtdItens = itens => { const n = itens.reduce((s, i) => s + i.qtd, 0); return `${n} ${n === 1 ? "item" : "itens"}`; };
function minhasListas() {
  if (!S.listas.length) return h("p", { class: "vazio" }, "Nenhuma lista guardada. Monte uma lista de compras e use “Guardar esta lista para depois”.");
  const programar = (lista, ev) => {
    ev.preventDefault();
    const d = new FormData(ev.target), modo = d.get("modo"), endereco = d.get("endereco").trim().slice(0, 120);
    if (modo === "entrega" && endereco.length < 8) return avisar("Para programar entrega, informe o endereço com rua e número.");
    if (d.get("auto") && !S.conta) return avisar("Entre na sua conta para ligar o débito automático.");
    lista.prog = { data: d.get("data"), modo, endereco, fone4: d.get("fone4"), auto: !!d.get("auto"), feita: null };
    const recado = programadas();
    desenhar();
    avisar(recado || `Lista “${lista.nome}” programada para ${r.dataCurta(lista.prog.data)}.`);
  };
  return h("ul", { class: "linhas" }, S.listas.map(lista => { const pg = lista.prog; return h("li", { class: "cheia", style: "display:block" },
    h("h3", {}, lista.nome),
    h("p", { class: "suave" }, `${qtdItens(lista.itens)}, ${r.loja(e, lista.loja)?.nome || "loja removida"}. ` + (!pg ? "Sem programação."
      : pg.feita ? `Compra feita em ${r.dataCurta(pg.data)}: pedido ${pg.feita}.`
      : `Programada para ${r.dataCurta(pg.data)}, ${pg.modo === "entrega" ? "entrega em " + pg.endereco : "retirada na loja"}, débito automático ${pg.auto ? "ligado" : "desligado"}.`)),
    h("div", { class: "acoes" },
      h("button", { type: "button", id: "usar-" + lista.id, onclick: async () => {
        if (S.cesta.length && !await confirmar("Trocar a lista de compras atual?", h("p", {}, `A sua lista de agora tem ${qtdItens(S.cesta)} e será trocada pelos itens de “${lista.nome}”.`), "Trocar pela lista guardada", "Manter a lista atual")) return;
        S.cesta = JSON.parse(JSON.stringify(lista.itens)); guardar(); location.hash = "#lista"; avisar(`Lista “${lista.nome}” colocada na sua lista de compras.`); } }, "Comprar agora"),
      pg && !pg.feita ? h("button", { type: "button", onclick: () => mudar(() => { lista.prog = null; }, "Programação cancelada.") }, "Cancelar a programação") : null,
      h("button", { type: "button", class: "texto", onclick: async () => { if (await confirmar(`Apagar a lista “${lista.nome}”?`, h("p", {}, "A lista e a programação dela somem. Pedidos já feitos continuam no histórico."), "Apagar a lista", "Manter")) mudar(() => S.listas.splice(S.listas.indexOf(lista), 1), "Lista apagada."); } }, "Apagar")),
    pg && !pg.feita ? null : h("details", {}, h("summary", {}, pg?.feita ? "Programar de novo" : "Programar esta compra"),
      h("form", { onsubmit: ev => programar(lista, ev) }, h("div", { class: "campos" },
        h("label", {}, "Dia da compra", h("input", { type: "date", name: "data", id: "data-" + lista.id, min: dia, value: dia, required: true })),
        h("label", {}, "Como receber", h("select", { name: "modo", id: "modo-" + lista.id }, h("option", { value: "retirada" }, "Retirar na loja"), h("option", { value: "entrega" }, "Receber em casa"))),
        h("label", {}, "Endereço, se for entrega", h("input", { type: "text", name: "endereco", id: "end-" + lista.id, maxlength: 120, autocomplete: "street-address", value: S.checkout.endereco }))),
        h("label", {}, "4 últimos dígitos do telefone", h("input", { type: "tel", name: "fone4", id: "fone-" + lista.id, inputmode: "numeric", pattern: "\\d{4}", maxlength: 4, required: true, autocomplete: "off", value: S.checkout.fone4 })),
        h("label", { class: "marcar" }, h("input", { type: "checkbox", name: "auto", id: "auto-" + lista.id }), "Débito automático: no dia, o pedido é feito e pago sem perguntar de novo (simulado)"),
        h("div", { class: "acoes" }, h("button", { class: "cheio", id: "programar-" + lista.id }, "Programar")))));
  }));
}

let provedor = null;  // provedor escolhido na tela de entrada, enquanto a simulação pede nome e e-mail
function contaEl() {
  if (S.conta) return h("div", { class: "caixa" }, h("h3", { class: "ola" }, h("span", { class: "selo-conta" }, icone("conta")), `Olá, ${S.conta.nome}`), h("p", { class: "suave" }, `Conta ${S.conta.provedor}: ${S.conta.email}.`),
    h("div", { class: "acoes" }, h("a", { class: "botao cheio", href: "#pedidos" }, "Histórico de compras e comprovantes"),
      h("button", { type: "button", id: "sair", onclick: () => mudar(() => { if (S.conta.provedor === "Google") sair(); S.conta = null; S.meus = []; }, "Você saiu da conta.") }, "Sair")));
  // Google é de verdade (Supabase Auth); Apple segue simulada até o app ser cadastrado na Apple
  const escolher = p => h("button", { type: "button", class: "provedor " + p.toLowerCase(), id: "entrar-" + p.toLowerCase(), onclick: () => { if (p === "Google") return entrarComGoogle(); provedor = p; desenhar(); } }, "Continuar com " + p);
  if (!provedor) return h("div", { class: "caixa entrada" }, h("span", { class: "selo-conta" }, icone("conta")), h("h3", {}, "Entre na sua conta"),
    h("p", { class: "suave" }, "Seu histórico de compras, os comprovantes e as listas ficam guardados."),
    escolher("Google"), escolher("Apple"),
    h("ul", { class: "vantagens" }, h("li", {}, icone("pedidos"), "Histórico e comprovantes"), h("li", {}, icone("lista"), "Listas com nome"), h("li", {}, icone("entrega"), "Compra programada")));
  const entrar = ev => {
    ev.preventDefault();
    const d = new FormData(ev.target), nome = d.get("nome").trim().slice(0, 40), email = d.get("email").trim().toLowerCase().slice(0, 80);
    if (!nome) return avisar("Informe o seu nome.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return avisar("Informe um e-mail válido, como nome@exemplo.com.");
    const p = provedor; provedor = null;
    mudar(() => { S.conta = { nome, email, provedor: p }; }, `Olá, ${nome}. Seus pedidos ficam guardados no histórico.`);
  };
  // shortcut: entrada da Apple simulada, sem senha e sem falar com a Apple; a real precisa do cadastro do app na Apple
  return h("form", { class: "caixa entrada", onsubmit: entrar }, h("span", { class: "selo-conta" }, icone("conta")), h("h3", {}, "Entrar com " + provedor),
    h("p", { class: "suave" }, `Simulação: no site publicado, aqui abre a tela da ${provedor} e o nome e o e-mail vêm de lá. Nenhuma senha é pedida.`),
    h("div", { class: "campos" }, h("label", {}, "Nome", h("input", { type: "text", name: "nome", id: "login-nome", maxlength: 40, required: true, autocomplete: "name" })),
      h("label", {}, "E-mail da conta " + provedor, h("input", { type: "email", name: "email", id: "login-email", maxlength: 80, required: true, autocomplete: "email" }))),
    h("div", { class: "acoes" }, h("button", { class: "cheio", id: "entrar" }, "Entrar"), h("button", { type: "button", onclick: () => { provedor = null; desenhar(); } }, "Voltar")));
}

function canais() {
  const l = lojaAtual(), exemplo = /EXEMPLO/.test(l.grupo);
  return [h("div", { class: "caixa" }, h("h3", {}, `Grupo de ofertas da ${l.nome}`),
    h("p", { class: "suave" }, "Ofertas e avisos gerais da loja. Não envie dados pessoais nem detalhes de pedido no grupo."),
    l.grupo ? h("div", { class: "acoes" }, h("a", { class: "botao", id: "grupo", href: l.grupo, target: "_blank", rel: "noopener" }, "Entrar no grupo de ofertas"),
      h("span", { class: "selo neutro" }, exemplo ? "Link de exemplo" : "Link cadastrado pela loja")) : h("p", {}, "A loja ainda não cadastrou o grupo.")),
  h("div", { class: "caixa" }, h("h3", {}, "Atendimento individual"),
    h("p", { class: "suave" }, "Conversa privada sobre preço, estoque, horário, localização, retirada e o seu pedido."),
    h("div", { class: "acoes" }, l.atendimento
      ? [h("a", { class: "botao cheio", id: "whats", href: `https://wa.me/${l.atendimento}`, target: "_blank", rel: "noopener" }, "Abrir conversa no WhatsApp"), h("span", { class: "selo ok" }, "Número cadastrado")]
      : [h("a", { class: "botao cheio", id: "abrir-atendimento", href: "#atendimento" }, "Abrir atendimento"), h("span", { class: "selo neutro" }, "Simulado nesta demonstração")]))];
}

function vAtendimento() {
  const l = lojaAtual();
  const enviar = ev => {
    ev.preventDefault();
    const texto = new FormData(ev.target).get("msg").trim();
    if (!texto) return;
    e = carregar();
    const resp = r.responder(e, S.loja, texto, dia);
    mudar(() => S.conversa.push({ de: "voce", texto }, { de: resp.humano ? "equipe" : "ia", texto: resp.texto }));
    $("msg").focus();
  };
  return [h("h1", {}, "Atendimento da " + l.nome), h("p", {}, h("span", { class: "selo neutro" }, "Simulado"),
    " Esta conversa roda dentro do site, com os mesmos dados do catálogo. Nenhuma mensagem sai para o WhatsApp."),
    h("div", { class: "conversa", "aria-live": "polite" },
      h("div", { class: "fala" }, h("small", {}, "Assistente"), "Posso informar preço, estoque, horário de retirada, endereço e o andamento do seu pedido. Para o pedido, envie o protocolo e os 4 últimos dígitos do telefone."),
      S.conversa.map(m => h("div", { class: "fala " + m.de }, h("small", {}, m.de === "voce" ? "Você" : m.de === "equipe" ? "Assistente, encaminhando para a equipe" : "Assistente"), m.texto))),
    h("form", { onsubmit: enviar, class: "campos", style: "grid-template-columns:1fr auto" },
      h("label", {}, "Sua mensagem", h("input", { type: "text", name: "msg", id: "msg", maxlength: 200, autocomplete: "off", required: true })), h("button", { class: "cheio", id: "enviar" }, "Enviar")),
    h("h2", {}, "Outros canais"), canais()];
}

function vConta() {
  const instalado = matchMedia("(display-mode: standalone)").matches;
  return [h("h1", {}, "Conta"), contaEl(),
    h("h2", {}, "Minhas listas"), minhasListas(),
    h("h2", {}, "Loja"),
    h("div", { class: "caixa" }, h("h3", {}, "Sua unidade"), h("p", {}, `${lojaAtual().nome}: ${r.onde(lojaAtual())}. Telefone ${lojaAtual().telefone || "não cadastrado"}.`), h("div", { class: "acoes" }, h("a", { class: "botao", href: "#unidade" }, "Trocar de unidade"))),
    h("h2", {}, "WhatsApp da unidade"), canais(),
    h("h2", {}, "Aplicativo"),
    h("div", { class: "caixa" }, h("p", {}, instalado ? "Você está usando a versão instalada." : "Para instalar: no Chrome ou Edge, use “Instalar app” na barra de endereço; no iPhone, Compartilhar e “Adicionar à Tela de Início”."),
      h("p", { class: "suave" }, "Site e app são o mesmo sistema: mesmo catálogo, mesmos preços, mesmo pedido.")),
    h("h2", {}, "Equipe do mercado"),
    h("div", { class: "acoes" }, h("a", { class: "botao", href: "painel.html" }, "Abrir o painel do mercado"),
      h("button", { type: "button", id: "reiniciar", onclick: async () => {
        if (!await confirmar("Recomeçar a demonstração?", h("p", {}, "Volta produtos, preços, ofertas e kits ao cadastro inicial e apaga pedidos e lista deste navegador."), "Recomeçar", "Manter como está")) return;
        e = reiniciar(); Object.assign(S, { cesta: [], filtros: {}, conversa: [], meus: [], listas: [] }); guardar(); desenhar(); avisar("Demonstração recomeçada.");
      } }, "Recomeçar a demonstração"))];
}

// ---------- desenho
const TELAS = { inicio: vInicio, catalogo: vCatalogo, produto: vProduto, lista: vLista, retirada: vRetirada, pedidos: vPedidos, feito: vFeito, conta: vConta, atendimento: vAtendimento, unidade: vUnidade };

let telaVista = "";
const rolos = () => [...$("tela").querySelectorAll(".trilho, .promo, .rolo")];
function desenhar() {
  identidade(e);
  if (S.loja && !lojaAtual()) S.loja = null;  // a loja escolhida saiu do cadastro
  const [rota, arg] = location.hash.slice(1).split("/"), nome = !S.loja ? "unidade" : TELAS[rota] ? rota : "inicio";
  const foco = document.activeElement?.id;
  $("unidade").replaceChildren(...(S.loja ? [h("span", {}, lojaAtual().nome, h("br"), h("small", { style: "font-weight:400" }, "trocar unidade"))] : ["Escolher unidade"]));
  $("nav").hidden = !S.loja;
  // com categoria filtrada e os atalhos de categoria à vista (computador), o atual é o atalho, não "Categorias"
  const noAtalho = nome === "catalogo" && !!S.filtros.categoria && matchMedia("(min-width:48rem)").matches;
  for (const a of $("nav").querySelectorAll("a:not(.cat-nav)")) a.getAttribute("href") === "#" + ({ produto: "catalogo", retirada: "lista", feito: "pedidos" }[nome] || nome) && !(noAtalho && a.hash === "#catalogo") ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  for (const a of $("nav").querySelectorAll(".cat-nav")) noAtalho && S.filtros.categoria === a.dataset.cat ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  const n = S.cesta.reduce((s, i) => s + i.qtd, 0);
  for (const c of [$("n-lista"), $("n-topo")]) { c.hidden = !n; c.textContent = n; c.setAttribute("aria-label", `${n} na lista`); }
  document.querySelector(".icones").hidden = !S.loja;
  if ($("gaveta").open) $("gaveta-corpo").replaceChildren(...gaveta());
  // redesenhar a mesma tela não pode devolver as prateleiras ao início
  const rolado = telaVista === location.hash ? rolos().map(x => x.scrollLeft) : [];
  $("tela").replaceChildren(...[TELAS[nome](decodeURIComponent(arg || ""))].flat(Infinity).filter(Boolean));
  rolos().forEach((x, i) => { if (rolado[i]) x.scrollLeft = rolado[i]; });
  telaVista = location.hash;
  // o "+" vira a pílula de quantidade (e volta): o foco acompanha o controle que ficou no lugar
  if (foco) ($(foco) || $(foco.replace("add-", "mais-produto-")) || $(foco.replace("menos-produto-", "add-")))?.focus({ preventScroll: true });
}

$("unidade").addEventListener("click", () => { location.hash = "#unidade"; });
$("aviso").addEventListener("click", () => avisar(""));  // tocar no balão fecha
for (const [id, ico] of [["t-busca", "busca"], ["t-conta", "conta"], ["t-lista", "lista"]]) $(id).prepend(icone(ico));
$("t-lista").addEventListener("click", () => { $("gaveta-corpo").replaceChildren(...gaveta()); $("gaveta").showModal(); });
$("gaveta-fechar").addEventListener("click", () => $("gaveta").close());
$("gaveta").addEventListener("click", ev => { if (ev.target === $("gaveta") || ev.target.closest("a")) $("gaveta").close(); });  // fora da gaveta ou em um dos links
$("busca-topo").addEventListener("submit", buscar);
$("busca-topo").lastElementChild.append(icone("busca"));
$("t-busca").addEventListener("click", () => setTimeout(() => $("f-busca")?.focus(), 50));
// troca de tela com transição suave (View Transitions); navegador sem suporte ou pedido de menos movimento troca direto
const trocarTela = trocar => document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches ? document.startViewTransition(trocar) : trocar();
// a foto do cartão clicado "voa" até a foto grande da página do produto
document.addEventListener("click", ev => { const a = ev.target.closest(".item > a.titulo"); const f = a?.parentElement.querySelector(".foto"); if (f) f.style.viewTransitionName = "foto-produto"; }, true);
addEventListener("hashchange", () => {
  if (Date.now() - avisadoEm > 500) avisar("");
  trocarTela(() => { desenhar(); scrollTo(0, 0); $("feito-titulo")?.focus({ preventScroll: true }); });
});
aoMudar(novo => { e = novo; desenhar(); });  // o painel mudou algo em outra aba
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* sem app instalável (prévia isolada ou navegador antigo): o site segue funcionando */ });
const ICONE_NAV = { inicio: "inicio", catalogo: "categorias", lista: "lista", pedidos: "pedidos", conta: "conta" };
document.querySelectorAll("#nav a").forEach(a => a.prepend(icone(ICONE_NAV[a.hash.slice(1)])));
// no computador a linha de navegação também leva direto a cada categoria
$("nav").append(...[...new Set(e.produtos.map(p => p.categoria))].sort().map(c =>
  h("a", { class: "cat-nav", "data-cat": c, href: "#catalogo", onclick: ev => { ev.preventDefault(); irCatalogo({ categoria: c }); } }, icone(c), c)));
// "Categorias" no menu tira só o filtro da categoria visitada antes; a busca e os outros filtros ficam
$("nav").querySelector('a[href="#catalogo"]:not(.cat-nav)').addEventListener("click", ev => { ev.preventDefault(); const { categoria, ...resto } = S.filtros; irCatalogo(resto); });

// volta do Google: guarda a sessão, busca nome e e-mail que o Google mandou e abre a Conta
const voltouDoGoogle = /access_token=/.test(location.hash), erroGoogle = receberRetornoGoogle();
desenhar();
if (erroGoogle) avisar(erroGoogle);
else if (voltouDoGoogle) usuario().then(u => {
  if (!u?.email) return;
  mudar(() => { S.conta = { nome: u.nome, email: u.email, provedor: "Google" }; }, `Olá, ${u.nome}. Seus pedidos ficam guardados no histórico.`);
  location.hash = "#conta";
}).catch(erro => avisar(erro.message));
// estoque que vale para todos os aparelhos; sem internet, a loja segue com o último número que conhecia
/** Produtos, preços, ofertas, horários e estoque do banco, que valem para todos os aparelhos. Sem internet, fica o que o aparelho já tem. */
async function atualizarDoBanco() {
  try {
    const [doc, linhas] = await Promise.all([puxarCatalogo(), puxar()]);
    let novo = carregar();
    if (doc) novo = aplicarCatalogo(novo, doc);
    if (linhas.length) novo = aplicarEstoque(novo, linhas);
    e = novo; salvar(e); desenhar();
  } catch { /* sem conexão: segue com a cópia do aparelho */ }
}
atualizarDoBanco();
// compras programadas que venceram enquanto o app estava fechado
programadas().then(recado => { if (recado) { desenhar(); avisar(recado); } });
atualizarAndamento();
setInterval(atualizarAndamento, 60000);
