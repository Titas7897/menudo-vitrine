// Painel da equipe do mercado: grava no mesmo estado que a loja lê.
import * as r from "./regras.js";
import { carregar, salvar, aoMudar, hoje, h, identidade } from "./estado.js";
import { lerNFe, conferir, darEntrada } from "./entrada.js";
import { baixarVenda, resolverPendencia } from "./saida.js";
import { chamar, sessao, entrar, criarConta, sair, entrarComGoogle, receberRetornoGoogle } from "./nuvem.js";
import { extrair, aplicarCatalogo, puxarCatalogo, enviarCatalogo } from "./catalogo-nuvem.js";
import { diferencas, aplicarEstoque, todoEstoque, puxar, enfileirar, enviarFila, pendentes, guardarLigacoes, enviarLigacoes, ligacoesNovas, mesclarPainel } from "./estoque-nuvem.js";

let e = carregar();
const $ = id => document.getElementById(id);
const avisar = t => { $("aviso").textContent = t; };
const copia = () => JSON.parse(JSON.stringify(e));
const slug = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const emReais = c => (c / 100).toFixed(2).replace(".", ",");

const centavos = r.centavos;
function inteiro(texto, campo, minimo = 0) {
  const v = Number(texto);
  if (!Number.isInteger(v) || v < minimo) throw new Error(`${campo}: informe um número inteiro a partir de ${minimo}.`);
  return v;
}
/** Foto do produto: arquivo dentro do projeto (fotos/arroz.jpg) ou endereço https. Vazio = bloco listrado. */
const fotoValida = v => {
  const t = String(v || "").trim().slice(0, 300);
  if (t && !/^(https:\/\/|fotos\/)[^\s"'<>]+$/.test(t)) throw new Error("Foto: use um arquivo da pasta fotos/ (fotos/arroz.jpg) ou um endereço que comece com https://.");
  return t;
};
const texto = (v, campo, max = 60) => {
  const t = String(v || "").trim().slice(0, max);
  if (!t) throw new Error(`${campo}: preencha este campo.`);
  return t;
};

/** Aplica a mudança numa cópia; se a validação falhar, nada é gravado e o motivo aparece. */
function gravar(mudanca, feito, motivo = "ajuste") {
  try {
    const novo = copia();
    mudanca(novo);
    confirmar(novo, motivo); desenhar(); avisar(feito);
  } catch (erro) { avisar(erro.message); }
}

// ---------- login e banco: quem entrou e foi liberado pelo dono mexe no estoque de todos; sem login, o painel fica só neste aparelho
let sincronia = { quando: "", erro: "" }, sincronizando = false, eu = null, modoConta = "entrar";
const NOME_PEDIDO = "rede-demo-nome-pedido";
const CATALOGO_PENDENTE = "rede-demo-catalogo-pendente";  // mudança de catálogo feita aqui que ainda não foi ao banco
const catalogoDe = x => JSON.stringify(extrair(x));  // nome digitado ao criar a conta, usado no pedido de acesso depois da confirmação
const ligado = () => !!sessao() && !!eu?.ativo;
/** Grava o estado novo e põe na fila o que mudou no estoque. */
function confirmar(novo, motivo) {
  enfileirar(motivo, diferencas(e, novo));
  guardarLigacoes(ligacoesNovas(e, novo));
  if (catalogoDe(e) !== catalogoDe(novo)) localStorage.setItem(CATALOGO_PENDENTE, "1");
  e = novo; salvar(e);
  sincronizar();
}
const editando = () => ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName);
/** Pergunta ao banco quem é o funcionário desta sessão; na primeira vez, já pede o acesso com o nome da conta criada. */
async function atualizarEu() {
  if (!sessao()) { eu = null; return; }
  eu = await chamar("quem_sou", {});
  const nome = localStorage.getItem(NOME_PEDIDO);
  if (!eu && nome) { await chamar("pedir_acesso", { nome }); localStorage.removeItem(NOME_PEDIDO); eu = await chamar("quem_sou", {}); }
}
async function sincronizar() {
  if (!sessao() || sincronizando) return;
  sincronizando = true;
  const jaLigado = !!eu?.ativo;  // acabou de descobrir quem entrou: redesenha mesmo sem dado novo
  try {
    if (!eu?.ativo) { await atualizarEu(); if (!eu?.ativo) { if (!editando()) desenhar(false); return; } }  // esperando o dono liberar
    await enviarLigacoes("");
    await enviarFila("");
    let linhas = await puxar();
    if (!linhas.length) { enfileirar("inicial", todoEstoque(e), "inicial"); await enviarFila(""); linhas = await puxar(); }  // banco vazio: leva o estoque deste aparelho
    let doc = await puxarCatalogo();
    if (!doc || localStorage.getItem(CATALOGO_PENDENTE)) {  // banco sem catálogo ou mudança daqui esperando: vale a deste aparelho
      await enviarCatalogo(e); localStorage.removeItem(CATALOGO_PENDENTE); doc = extrair(e);
    }
    const dados = await chamar("painel_dados", { token: "" });
    const novo = aplicarEstoque(mesclarPainel(aplicarCatalogo(e, doc), dados), linhas);
    const resumo = x => JSON.stringify([x.pendencias, x.pedidos, x.vendas, extrair(x)]);
    const mudou = diferencas(e, novo).length > 0 || resumo(e) !== resumo(novo);
    e = novo; salvar(e);
    sincronia = { quando: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), erro: "" };
    if ((mudou || !jaLigado) && !editando()) desenhar(false);
  } catch (erro) {
    if (/não liberado/.test(erro.message)) eu = null;  // o dono bloqueou: volta a mostrar a espera
    sincronia = { ...sincronia, erro: erro.message };
    if (!editando()) desenhar(false);
  } finally { sincronizando = false; }
}
async function aoEntrar(ev) {
  ev.preventDefault();
  const d = new FormData(ev.target), email = String(d.get("email")).trim(), senha = String(d.get("senha"));
  try {
    if (modoConta === "criar") {
      localStorage.setItem(NOME_PEDIDO, texto(d.get("nome"), "Nome", 60));
      await criarConta(email, senha);
      modoConta = "entrar"; desenhar();
      return avisar("Conta criada. Abra o e-mail de confirmação que o banco mandou, clique no link e depois entre aqui.");
    }
    await entrar(email, senha);
    await atualizarEu();
    desenhar();
    if (eu?.ativo) { avisar(`Olá, ${eu.nome}.`); sincronizar(); }
  } catch (erro) { avisar(erro.message); }
}
/** Faixa no topo de toda aba: entrar, esperar liberação ou mostrar quem entrou e quando o estoque foi atualizado. */
function vBanco() {
  const botaoSair = h("button", { type: "button", class: "link", onclick: () => { sair(); eu = null; sincronia = { quando: "", erro: "" }; desenhar(); avisar("Você saiu. O painel fica só neste aparelho até alguém entrar."); } }, "Sair");
  if (!sessao()) {
    const criar = modoConta === "criar";
    return h("form", { class: "caixa", onsubmit: aoEntrar },
      h("h3", {}, criar ? "Criar conta de funcionário" : "Entrar no painel"),
      h("p", { class: "suave" }, criar ? "Com o Google não precisa confirmar e-mail. Com e-mail e senha, confirme pelo link que chegar. O dono libera o seu acesso na aba Equipe." : "Entre com a sua conta para o estoque valer para todos os aparelhos. Sem entrar, o painel fica só neste aparelho."),
      h("div", { class: "acoes" }, h("button", { type: "button", class: "cheio", onclick: entrarComGoogle }, "Entrar com Google")),
      h("p", { class: "suave" }, "Ou com e-mail e senha:"),
      h("div", { class: "campos" },
        criar ? h("label", {}, "Seu nome", h("input", { type: "text", name: "nome", id: "c-conta-nome", autocomplete: "name", required: true, maxlength: 60 })) : null,
        h("label", {}, "E-mail", h("input", { type: "email", name: "email", id: "c-conta-email", autocomplete: "username", required: true })),
        h("label", {}, "Senha", h("input", { type: "password", name: "senha", id: "c-conta-senha", autocomplete: criar ? "new-password" : "current-password", required: true, minlength: 6 }))),
      h("div", { class: "acoes" }, h("button", {}, criar ? "Criar conta" : "Entrar"),
        h("button", { type: "button", class: "link", onclick: () => { modoConta = criar ? "entrar" : "criar"; desenhar(); } }, criar ? "Já tenho conta" : "Criar conta de funcionário")));
  }
  if (!eu)
    return h("form", { class: "caixa", onsubmit: ev => { ev.preventDefault(); chamar("pedir_acesso", { nome: texto(new FormData(ev.target).get("nome"), "Nome", 60) }).then(atualizarEu).then(() => desenhar()).catch(erro => avisar(erro.message)); } },
      h("h3", {}, "Pedir acesso ao painel"), h("p", { class: "suave" }, sincronia.erro || "Diga o seu nome para o dono saber quem está pedindo."),
      h("label", {}, "Seu nome", h("input", { type: "text", name: "nome", id: "c-acesso-nome", required: true, maxlength: 60 })),
      h("div", { class: "acoes" }, h("button", { class: "cheio" }, "Pedir acesso"), botaoSair));
  if (!eu.ativo)
    return h("p", { class: "suave", id: "estado-banco" }, `${eu.nome}, o seu acesso está esperando o dono liberar na aba Equipe. Esta tela confere sozinha a cada 30 segundos. `, botaoSair);
  const fila = pendentes();
  return h("p", { class: "suave", id: "estado-banco" }, `Entrou como ${eu.nome}${eu.papel === "dono" ? " (dono)" : ""}. `,
    sincronia.erro ? `Estoque sem atualizar: ${sincronia.erro}` : sincronia.quando ? `Estoque atualizado às ${sincronia.quando}.` : "Atualizando o estoque…",
    fila ? ` ${fila} mudança${fila > 1 ? "s" : ""} esperando a internet.` : "", " ", botaoSair);
}
const formulario = (titulo, campos, botao, aoEnviar) => h("form", { class: "caixa", onsubmit: ev => { ev.preventDefault(); aoEnviar(new FormData(ev.target), ev.target); } },
  h("h3", {}, titulo), h("div", { class: "campos" }, campos), h("div", { class: "acoes" }, h("button", { class: "cheio" }, botao)));
const campo = (rotulo, nome, props = {}) => h("label", {}, rotulo, h("input", { type: "text", name: nome, id: "c-" + nome, ...props }));
const selProduto = (nome, vazio) => h("select", { name: nome, id: "c-" + nome }, vazio ? h("option", { value: "" }, vazio) : null, e.produtos.map(p => h("option", { value: p.id }, `${p.nome} ${r.embalagem(p)}`)));

// ---------- seções
async function mudarEtapa(p, etapa) {
  try {
    if (ligado()) await chamar("mudar_etapa", { token: "", protocolo: p.protocolo, etapa });  // o cliente vê o andamento pelo banco
    e = r.mudarEtapa(e, p.protocolo, etapa); salvar(e); desenhar(); avisar(`Pedido ${p.protocolo}: ${r.rotuloEtapa(p, etapa)}.`);
  } catch (erro) { desenhar(); avisar(erro.message); }
}
function vPedidos() {
  return [h("h1", {}, "Pedidos"), e.pedidos.length ? h("div", { class: "rolagem" }, h("table", {},
    h("tr", {}, ["Protocolo", "Loja e horário", "Itens", "Total", "Andamento"].map(t => h("th", { scope: "col" }, t))),
    e.pedidos.map(p => h("tr", {}, h("td", {}, h("strong", {}, p.protocolo), h("br"), p.nome || "sem nome"), h("td", {}, r.loja(e, p.loja)?.nome, h("br"), p.horario, h("br"), p.modo === "entrega" ? "Entrega: " + p.endereco : "Retirada na loja", h("br"), p.comprovante ? "Pago online " + p.comprovante.numero : "Paga ao receber",
        p.modo === "entrega" && p.local ? [h("br"), h("a", { target: "_blank", rel: "noopener", href: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent("Supermercado Menudo, " + r.loja(e, p.loja)?.endereco)}&destination=${p.local.lat},${p.local.lng}` }, "Rota da entrega")] : null),
      h("td", {}, p.itens.map(i => h("div", {}, `${i.qtd}× ${i.nome}`, i.subst === "nao" ? " (não substituir)" : ""))), h("td", {}, r.reais(p.total)),
      h("td", {}, h("select", { id: "etapa-" + p.protocolo, "aria-label": "Andamento do pedido " + p.protocolo, onchange: ev => mudarEtapa(p, ev.target.value) },
        r.ETAPAS.map(x => h("option", { value: x, selected: x === p.etapa }, r.rotuloEtapa(p, x).replace(/^./, c => c.toUpperCase())))))))))
    : h("p", { class: "vazio" }, "Nenhum pedido ainda. Eles aparecem aqui quando um cliente gera o protocolo na loja.")];
}

function vProdutos() {
  const mudarFoto = (id, valor) => gravar(n => { r.produto(n, id).foto = fotoValida(valor); }, "Foto salva. Se a imagem não abrir, a loja mostra o bloco listrado.");
  const mudarLoja = (id, lojaId, chave, valor) => gravar(n => {
    r.produto(n, id).porLoja[lojaId][chave] = chave === "preco" ? centavos(valor, "Preço") : inteiro(valor, "Estoque");
  }, "Alteração salva. A loja já mostra o novo valor.");
  return [h("h1", {}, "Produtos"), h("p", { class: "suave" }, "Preço e estoque são por unidade. Mude o valor e saia do campo para salvar."),
    h("div", { class: "rolagem" }, h("table", {},
      h("tr", {}, h("th", { scope: "col" }, "Produto"), h("th", { scope: "col" }, "Foto"), e.lojas.flatMap(l => [h("th", { scope: "col" }, `Preço ${l.nome.replace("Menudo ", "")} (R$)`), h("th", { scope: "col" }, `Estoque ${l.nome.replace("Menudo ", "")}`)])),
      e.produtos.map(p => h("tr", {}, h("th", { scope: "row" }, `${p.nome} ${r.embalagem(p)}`, h("br"), h("span", { class: "suave" }, `${p.marca}${p.rotulo ? "" : ", sem rótulo"}`)),
        h("td", {}, h("input", { type: "text", style: "width:9rem;margin:0", id: "foto-" + p.id, "aria-label": "Foto de " + p.nome, placeholder: "fotos/arquivo.jpg", value: p.foto || "", onchange: ev => mudarFoto(p.id, ev.target.value) })),
        e.lojas.flatMap(l => ["preco", "estoque"].map(chave => h("td", {}, h("input", { type: chave === "preco" ? "text" : "number", inputmode: chave === "preco" ? "decimal" : "numeric", min: 0, style: "width:5.5rem;margin:0",
          id: `${chave}-${p.id}-${l.id}`, "aria-label": `${chave === "preco" ? "Preço" : "Estoque"} de ${p.nome} na ${l.nome}`,
          value: p.porLoja[l.id] ? (chave === "preco" ? emReais(p.porLoja[l.id].preco) : p.porLoja[l.id].estoque) : "", onchange: ev => mudarLoja(p.id, l.id, chave, ev.target.value) })))))))),
    formulario("Cadastrar produto", [
      campo("Nome", "nome", { required: true }), campo("Marca", "marca", { required: true }), campo("Categoria", "categoria", { required: true }), campo("Tipo de produto", "tipo", { required: true }),
      campo("Quantidade na embalagem", "qtd", { inputmode: "numeric", required: true }),
      h("label", {}, "Unidade", h("select", { name: "un" }, h("option", { value: "g" }, "gramas"), h("option", { value: "ml" }, "mililitros"), h("option", { value: "un" }, "unidades"))),
      e.lojas.flatMap(l => [campo(`Preço ${l.nome.replace("Menudo ", "")} (R$)`, "preco-" + l.id, { inputmode: "decimal", required: true }), campo(`Estoque ${l.nome.replace("Menudo ", "")}`, "estoque-" + l.id, { inputmode: "numeric", required: true })]),
      campo("Sódio por 100 g ou ml (mg)", "sodio", { inputmode: "decimal" }), campo("Açúcares adicionados (g)", "acucar", { inputmode: "decimal" }), campo("Fibras (g)", "fibra", { inputmode: "decimal" }),
      campo("Alergênicos, como no rótulo", "alergenicos"), campo("Foto (fotos/arquivo.jpg ou https://)", "foto"),
    ], "Cadastrar produto", d => gravar(n => {
      const nome = texto(d.get("nome"), "Nome"), id = slug(nome + "-" + d.get("qtd"));
      if (r.produto(n, id)) throw new Error("Já existe um produto com esse nome e essa embalagem.");
      const rotulo = Object.fromEntries(["sodio", "acucar", "fibra"].filter(c => d.get(c).trim() !== "").map(c => [c, centavos(d.get(c), "Rótulo") / 100]));
      n.produtos.push({ id, nome, marca: texto(d.get("marca"), "Marca"), categoria: texto(d.get("categoria"), "Categoria"), tipo: texto(d.get("tipo"), "Tipo"),
        emb: { qtd: inteiro(d.get("qtd"), "Quantidade", 1), un: d.get("un") }, rotulo: Object.keys(rotulo).length ? rotulo : null, alergenicos: String(d.get("alergenicos")).trim().slice(0, 120), foto: fotoValida(d.get("foto")),
        porLoja: Object.fromEntries(n.lojas.map(l => [l.id, { preco: centavos(d.get("preco-" + l.id), "Preço"), estoque: inteiro(d.get("estoque-" + l.id), "Estoque") }])) });
    }, "Produto cadastrado."))];
}

function vPromocoes() {
  const dia = hoje();
  return [h("h1", {}, "Promoções"), h("div", { class: "rolagem" }, h("table", {},
    h("tr", {}, ["Promoção", "Produto e preço", "Condições", "Situação", ""].map(t => h("th", { scope: "col" }, t))),
    e.promocoes.map(o => h("tr", {}, h("th", { scope: "row" }, o.titulo),
      h("td", {}, Object.entries(o.precos).map(([id, c]) => h("div", {}, `${r.produto(e, id)?.nome || id}: ${r.reais(c)}`, o.referencia?.[id] ? ` (referência ${r.reais(o.referencia[id])})` : " (sem preço de referência)"))),
      h("td", {}, `${r.dataCurta(o.inicio)} a ${r.dataCurta(o.fim)}; ${r.condicoes(e, o).slice(0, -1).join("; ") || "todas as unidades"}`),
      h("td", {}, dia < o.inicio ? "Programada" : dia > o.fim ? "Encerrada" : "Vigente"),
      h("td", {}, h("button", { type: "button", "aria-label": "Remover a promoção " + o.titulo, onclick: () => gravar(n => { n.promocoes = n.promocoes.filter(x => x.id !== o.id); }, "Promoção removida.") }, "Remover")))))),
    formulario("Programar promoção", [
      campo("Título", "titulo", { required: true }), h("label", {}, "Produto", selProduto("produto")),
      campo("Preço na promoção (R$)", "preco", { inputmode: "decimal", required: true }), campo("Preço de referência (R$), se houver", "referencia", { inputmode: "decimal" }),
      h("label", {}, "Começa em", h("input", { type: "date", name: "inicio", id: "c-inicio", value: dia, required: true })), h("label", {}, "Termina em", h("input", { type: "date", name: "fim", id: "c-fim", value: dia, required: true })),
      campo("Quantidade mínima", "minimo", { inputmode: "numeric", value: "1" }), campo("Limite por cliente (vazio = sem limite)", "limite", { inputmode: "numeric" }),
      h("fieldset", { style: "border:0;padding:0;margin:0" }, h("legend", { style: "font-weight:600;font-size:.9rem;padding:0" }, "Unidades participantes"),
        e.lojas.map(l => h("label", { class: "marcar" }, h("input", { type: "checkbox", name: "lojas", value: l.id, id: "c-loja-" + l.id, checked: true }), l.nome))),
    ], "Programar promoção", d => gravar(n => {
      const titulo = texto(d.get("titulo"), "Título"), prod = d.get("produto"), lojas = d.getAll("lojas");
      if (!lojas.length) throw new Error("Marque ao menos uma unidade participante.");
      if (d.get("fim") < d.get("inicio")) throw new Error("A promoção termina antes de começar. Confira as datas.");
      const preco = centavos(d.get("preco"), "Preço na promoção"), ref = d.get("referencia").trim() ? centavos(d.get("referencia"), "Preço de referência") : null;
      if (ref !== null && ref <= preco) throw new Error("O preço de referência precisa ser maior que o preço na promoção.");
      n.promocoes.push({ id: "promo-" + Date.now(), titulo, lojas, inicio: d.get("inicio"), fim: d.get("fim"), precos: { [prod]: preco }, referencia: ref === null ? {} : { [prod]: ref },
        minimo: inteiro(d.get("minimo") || 1, "Quantidade mínima", 1), limite: d.get("limite").trim() ? inteiro(d.get("limite"), "Limite por cliente", 1) : null });
    }, "Promoção programada. Ela aparece na loja dentro da vigência."))];
}

function vKits() {
  return [h("h1", {}, "Kits"), h("ul", { class: "linhas" }, e.kits.map(k => h("li", {},
    h("div", {}, h("strong", {}, k.nome), h("p", { class: "suave" }, k.itens.map(i => `${i.qtd}× ${r.produto(e, i.produto)?.nome}`).join(", ")),
      h("p", { class: "suave" }, `${k.desconto}% sobre os itens avulsos. ` + e.lojas.map(l => `${l.nome.replace("Menudo ", "")}: ${r.precoKit(e, l.id, k).total === null ? "sem preço" : r.reais(r.precoKit(e, l.id, k).total)}`).join("; "))),
    h("button", { type: "button", "aria-label": "Remover o kit " + k.nome, onclick: () => gravar(n => { n.kits = n.kits.filter(x => x.id !== k.id); }, "Kit removido.") }, "Remover")))),
    formulario("Montar kit", [campo("Nome do kit", "nome", { required: true }), campo("Desconto sobre os itens avulsos (%)", "desconto", { inputmode: "numeric", value: "5" }),
      [1, 2, 3, 4].flatMap(i => [h("label", {}, `Item ${i}`, selProduto("item" + i, i > 2 ? "Nenhum" : null)), campo(`Quantidade do item ${i}`, "qtd" + i, { inputmode: "numeric", value: "1" })])],
    "Montar kit", d => gravar(n => {
      const nome = texto(d.get("nome"), "Nome do kit"), desconto = inteiro(d.get("desconto"), "Desconto");
      if (desconto > 90) throw new Error("Desconto: use no máximo 90%.");
      const itens = [1, 2, 3, 4].filter(i => d.get("item" + i)).map(i => ({ produto: d.get("item" + i), qtd: inteiro(d.get("qtd" + i), "Quantidade", 1) }));
      if (new Set(itens.map(i => i.produto)).size !== itens.length) throw new Error("O mesmo produto aparece duas vezes: junte em um item e aumente a quantidade.");
      n.kits.push({ id: "kit-" + Date.now(), nome, desconto, itens });
    }, "Kit montado."))];
}

function vLojas() {
  return [h("h1", {}, "Lojas"), e.lojas.map(l => formulario(l.nome, [
    h("label", { style: "grid-column:1 / -1" }, "Horários de retirada, um por linha, no formato “horário; vagas”",
      h("textarea", { name: "horarios", id: "c-horarios-" + l.id, rows: 4 }, l.horarios.map(x => `${x.rotulo}; ${x.vagas}`).join("\n"))),
    campo("Link de convite do grupo de ofertas", "grupo", { type: "url", value: l.grupo, placeholder: "https://chat.whatsapp.com/..." }),
    campo("WhatsApp do atendimento, com DDI e DDD, só números", "atendimento", { inputmode: "numeric", value: l.atendimento, placeholder: "vazio = atendimento simulado" }),
  ], "Salvar " + l.nome, d => gravar(n => {
    const grupo = d.get("grupo").trim(), fone = d.get("atendimento").replace(/\D/g, "");
    if (grupo && !grupo.startsWith("https://chat.whatsapp.com/")) throw new Error("O link do grupo precisa começar com https://chat.whatsapp.com/.");
    if (fone && (fone.length < 12 || fone.length > 13)) throw new Error("WhatsApp: use DDI, DDD e número, como 5541999990000.");
    const horarios = d.get("horarios").split("\n").map(x => x.trim()).filter(Boolean).map((linha, i) => {
      const [rotulo, vagas] = linha.split(";");
      return { id: "h" + (i + 1), rotulo: texto(rotulo, "Horário"), vagas: inteiro((vagas || "").trim(), "Vagas") };
    });
    Object.assign(r.loja(n, l.id), { horarios, grupo, atendimento: fone });
  }, `${l.nome} atualizada.`)))];
}

function vIdentidade() {
  const blocos = { ofertas: "Ofertas da unidade", categorias: "Categorias", kits: "Kits prontos", atalhos: "Atalhos" };
  return [h("h1", {}, "Identidade"), formulario("Nome, cores e página inicial", [
    campo("Nome da rede", "nome", { value: e.config.nome, required: true }),
    h("label", {}, "Cor principal", h("input", { type: "color", name: "cor", id: "c-cor", value: e.config.cor })),
    h("label", {}, "Cor das ofertas", h("input", { type: "color", name: "corOferta", id: "c-corOferta", value: e.config.corOferta })),
    h("label", {}, "O que aparece primeiro no início, depois da busca", h("select", { name: "primeiro", id: "c-primeiro" }, Object.entries(blocos).map(([k, v]) => h("option", { value: k, selected: e.config.inicio[0] === k }, v)))),
  ], "Salvar identidade", d => gravar(n => {
    Object.assign(n.config, { nome: texto(d.get("nome"), "Nome da rede", 30), cor: d.get("cor"), corOferta: d.get("corOferta"),
      inicio: [d.get("primeiro"), ...Object.keys(blocos).filter(b => b !== d.get("primeiro"))] });
  }, "Identidade salva."))];
}


// ---------- entrada de mercadoria pela NF-e
let aberta = null;  // nota lida e ainda não confirmada: { nota, loja, linhas }
const ORIGEM = { aprendido: ["ok", "Já conhecido"], palpite: ["", "Sugestão: confira"], novo: ["neutro", "Escolha o produto"] };
function abrirNota(xml) {
  try {
    const nota = lerNFe(xml);
    aberta = { nota, loja: aberta?.loja || e.lojas[0].id, linhas: conferir(e, nota) };
    desenhar();
    const novos = aberta.linhas.filter(l => l.origem !== "aprendido").length;
    avisar(`Nota ${nota.numero} de ${nota.emitente.nome} lida: ${nota.itens.length} itens${novos ? `, ${novos} para conferir` : ", todos já conhecidos"}.`);
  } catch (erro) { avisar(erro.message); }
}
function vEntrada() {
  const escolher = h("div", { class: "caixa" }, h("h3", {}, "1. Abra a nota do fornecedor"),
    h("p", { class: "suave" }, "Use o arquivo .xml que o fornecedor manda por e-mail junto com a nota. Ele traz cada produto, a quantidade e o código de barras."),
    h("label", {}, "Arquivo da nota (.xml)", h("input", { type: "file", id: "nota-xml", accept: ".xml,text/xml,application/xml", onchange: ev => ev.target.files[0]?.text().then(abrirNota) })),
    h("div", { class: "acoes" }, ["1", "2"].map(n => h("button", { type: "button", id: "exemplo-" + n, onclick: () => fetch(`exemplos/nfe-grao-fino-${n}.xml`).then(x => x.text()).then(abrirNota).catch(() => avisar("Não foi possível abrir a nota de exemplo.")) }, `Nota de exemplo ${n}`))));
  const historico = (e.entradas || []).length ? [h("h2", {}, "Últimas entradas"), h("ul", { class: "linhas" }, e.entradas.slice(0, 10).map(x => h("li", {},
    h("div", {}, h("strong", {}, `Nota ${x.numero}, ${x.fornecedor}`), h("p", { class: "suave" }, `${r.loja(e, x.loja)?.nome}, ${r.dataCurta(x.quando)}: ` + Object.entries(x.itens).map(([id, q]) => `+${q} ${r.produto(e, id)?.nome || id}`).join(", "))))))] : null;
  if (!aberta) return [h("h1", {}, "Entrada de mercadoria"), escolher, historico];
  const { nota, linhas } = aberta, selOpcoes = atual => [h("option", { value: "" }, "Não é produto do site (não entra no estoque)"), e.produtos.map(p => h("option", { value: p.id, selected: p.id === atual }, `${p.nome} ${r.embalagem(p)}`))];
  const linha = (l, i) => { const [cor, rotulo] = ORIGEM[l.origem], entra = l.produto ? Math.round(l.item.qtd * l.fator) : 0;
    return h("tr", {}, h("td", {}, h("strong", {}, l.item.descricao), h("br"), h("span", { class: "suave" }, `${l.item.qtd} ${l.item.unidade}. Código ${l.item.codigo}${l.item.ean ? ", barras " + l.item.ean : ""}`), h("br"), h("span", { class: "selo " + cor }, rotulo)),
      h("td", {}, h("select", { id: "ent-prod-" + i, "aria-label": "Produto do site para " + l.item.descricao, onchange: ev => { l.produto = ev.target.value; l.origem = l.produto ? (l.origem === "novo" ? "palpite" : l.origem) : "novo"; desenhar(); } }, selOpcoes(l.produto))),
      h("td", {}, h("label", { class: "suave", style: "font-weight:400" }, `Cada ${l.item.unidade} tem`, h("input", { type: "number", min: 1, max: 1000, step: 1, id: "ent-fator-" + i, style: "width:5.5rem", value: l.fator, disabled: !l.produto,
        onchange: ev => { l.fator = Number(ev.target.value); desenhar(); } }), "unidades")),
      h("td", {}, l.produto ? h("strong", {}, `+${entra}`) : "—")); };
  const total = linhas.filter(l => l.produto).reduce((s, l) => s + Math.round(l.item.qtd * l.fator), 0);
  return [h("h1", {}, "Entrada de mercadoria"),
    h("div", { class: "caixa" }, h("h3", {}, `Nota ${nota.numero}: ${nota.emitente.nome}`), h("p", { class: "suave" }, `${nota.itens.length} itens. Chave ${nota.chave}.`),
      h("label", { style: "max-width:22rem" }, "Unidade que recebeu a mercadoria", h("select", { id: "ent-loja", onchange: ev => { aberta.loja = ev.target.value; desenhar(); } }, e.lojas.map(l => h("option", { value: l.id, selected: l.id === aberta.loja }, l.nome))))),
    h("h2", {}, "2. Confira cada item"),
    h("p", { class: "suave" }, "Ligue cada item da nota ao produto do site e diga quantas unidades vêm em cada caixa ou fardo. O painel guarda isso: na próxima nota, o item já vem certo."),
    h("div", { class: "rolagem" }, h("table", {}, h("tr", {}, ["Na nota", "Produto do site", "Embalagem", "Entra"].map(t => h("th", { scope: "col" }, t))), linhas.map(linha))),
    h("div", { class: "acoes" },
      h("button", { class: "cheio", type: "button", id: "confirmar-entrada", onclick: () => gravar(n => {
        Object.assign(n, darEntrada(n, nota, aberta.loja, linhas, hoje()));
        aberta = null;
      }, `Entrada confirmada: ${total} unidades no estoque da ${r.loja(e, aberta.loja)?.nome}. A loja já mostra os produtos disponíveis.`, "entrada") }, `Confirmar entrada de ${total} unidades`),
      h("button", { type: "button", onclick: () => { aberta = null; desenhar(); } }, "Cancelar")),
    historico];
}

// ---------- saída pelo caixa: notas de venda (NFC-e) baixam o estoque
let lojaCaixa = null;
/** Baixa várias notas de uma vez, na ordem; uma nota com erro não impede as outras. vendas: [{ nota, loja }] */
function baixarNotas(vendas, doBanco = false) {
  const partes = [];
  let novo = e, notas = 0, pendentes = 0;
  for (const { nota, loja: lojaId } of vendas) {
    try {
      const res = baixarVenda(novo, nota, lojaId, hoje());
      novo = res.estado; notas++; pendentes += res.pendentes;
      partes.push(...res.avisos, res.pedido ? `A nota do pedido ${res.pedido} não baixou de novo o que o pedido já tinha tirado.` : "");
    } catch (erro) { if (!(doBanco && /já baixou/.test(erro.message))) partes.push(erro.message); }
  }
  if (notas) { confirmar(novo, "venda"); desenhar(); }
  const texto = [notas ? `${notas} nota${notas > 1 ? "s" : ""} do caixa baixada${notas > 1 ? "s" : ""} no estoque.` : "", pendentes ? `${pendentes} item novo para ligar, abaixo.` : "", ...partes].filter(Boolean).join(" ");
  if (texto || !doBanco) avisar(texto || "Nenhuma nota nova.");
}
const lerXml = xml => { try { return [{ nota: lerNFe(xml), loja: lojaCaixa || e.lojas[0].id }]; } catch (erro) { avisar(erro.message); return []; } };

/** Com o painel ligado ao banco, a nota aberta à mão vai para o banco, que baixa o estoque como faz com o vigia. */
async function lancarNotas(vendas) {
  if (!ligado()) return baixarNotas(vendas);
  const partes = [];
  let notas = 0;
  for (const { nota, loja } of vendas) {
    try { await chamar("registrar_venda_painel", { token: "", loja, venda: { chave: nota.chave, numero: nota.numero, obs: nota.obs, emitente: nota.emitente, itens: nota.itens } }); notas++; }
    catch (erro) { partes.push(erro.message); }
  }
  await sincronizar();
  desenhar();
  const pend = (e.pendencias || []).length;
  avisar([notas ? `${notas} nota${notas > 1 ? "s" : ""} do caixa lançada${notas > 1 ? "s" : ""} no banco.` : "", pend ? `${pend} item${pend > 1 ? "s" : ""} para ligar, abaixo.` : "", ...partes].filter(Boolean).join(" "));
}
async function ligarPendencia(x, i) {
  const produtoId = $("pend-" + i).value;
  try {
    if (!produtoId) throw new Error("Escolha o produto do site.");
    if (ligado() && x.id) {
      await chamar("resolver_pendencia", { token: "", pendencia: x.id, produto: produtoId });
      await sincronizar(); desenhar();
      return avisar("Item ligado. O estoque baixou e as próximas vendas dele saem sozinhas.");
    }
    const res = resolverPendencia(e, i, produtoId);
    confirmar(res.estado, "venda"); desenhar();
    avisar(["Item ligado. O estoque baixou e as próximas vendas dele saem sozinhas.", ...res.avisos].join(" "));
  } catch (erro) { avisar(erro.message); }
}
// shortcut: consulta a cada 30 s com o painel aberto; com login de funcionário, trocar por aviso em tempo real do banco
setInterval(sincronizar, 30000);

function vCaixa() {
  const pend = e.pendencias || [], vendas = e.vendas || [];
  return [h("h1", {}, "Saída pelo caixa"),
    h("p", { class: "suave" }, "Cada venda no caixa gera uma nota (NFC-e). O vigia, no computador do caixa, manda cada nota para o banco de dados, que tira do estoque na hora, mesmo com o painel fechado."),
    ligado() ? h("div", { class: "acoes" }, h("button", { class: "cheio", type: "button", id: "buscar-caixa", onclick: () => sincronizar().then(() => { desenhar(); avisar("Painel atualizado com o banco."); }) }, "Atualizar agora")) : null,
    h("div", { class: "caixa" }, h("h3", {}, "Abrir notas à mão (teste)"),
      h("label", { style: "max-width:22rem" }, "Unidade do caixa", h("select", { id: "caixa-loja", onchange: ev => { lojaCaixa = ev.target.value; } }, e.lojas.map(l => h("option", { value: l.id, selected: l.id === (lojaCaixa || e.lojas[0].id) }, l.nome)))),
      h("label", {}, "Arquivos das notas (.xml, pode escolher vários)", h("input", { type: "file", id: "caixa-xml", multiple: true, accept: ".xml,text/xml,application/xml",
        onchange: ev => Promise.all([...ev.target.files].map(f => f.text())).then(ts => lancarNotas(ts.flatMap(lerXml))) })),
      h("div", { class: "acoes" }, ["101", "102", "103"].map(n => h("button", { type: "button", id: "venda-" + n,
        onclick: () => fetch(`exemplos/caixa/nfce-venda-${n}.xml`).then(x => x.text()).then(t => lancarNotas(lerXml(t))).catch(() => avisar("Não foi possível abrir a nota de exemplo.")) }, `Venda de exemplo ${n}`)))),
    pend.length ? [h("h2", {}, "Itens para ligar"), h("p", { class: "suave" }, "O caixa vendeu estes itens, mas o painel ainda não sabe qual produto do site eles são. Ligue uma vez: o estoque baixa agora e as próximas vendas saem sozinhas."),
      h("ul", { class: "linhas" }, pend.map((x, i) => h("li", {},
        h("div", {}, h("strong", {}, x.item.descricao), h("p", { class: "suave" }, `${x.item.qtd} vendido${x.item.qtd > 1 ? "s" : ""} na nota ${x.numero}, ${r.loja(e, x.loja)?.nome}. Código ${x.item.codigo}${x.item.ean ? ", barras " + x.item.ean : ""}`)),
        h("div", { class: "acoes" }, h("select", { id: "pend-" + i, "aria-label": "Produto do site para " + x.item.descricao }, h("option", { value: "" }, "Escolha o produto"), e.produtos.map(p => h("option", { value: p.id }, `${p.nome} ${r.embalagem(p)}`))),
          h("button", { type: "button", onclick: () => ligarPendencia(x, i) }, "Ligar")))))] : null,
    vendas.length ? [h("h2", {}, "Últimas vendas baixadas"), h("ul", { class: "linhas" }, vendas.slice(0, 10).map(v => h("li", {}, h("div", {},
      h("strong", {}, `Nota ${v.numero}${v.pedido ? `, pedido ${v.pedido}` : ""}`),
      h("p", { class: "suave" }, `${r.loja(e, v.loja)?.nome}, ${r.dataCurta(v.quando)}: ` + (Object.entries(v.itens).map(([id, q]) => `−${q} ${r.produto(e, id)?.nome || id}`).join(", ") || "nenhum item conhecido"))))))] : null];
}

// ---------- equipe: o dono libera ou bloqueia quem pediu acesso
let equipeLista = null;
const carregarEquipe = () => chamar("equipe", {}).then(l => { equipeLista = l; desenhar(false); }).catch(erro => avisar(erro.message));
async function mudarAcesso(f, ativo) {
  try {
    await chamar("liberar", { funcionario: f.id, ativo });
    await carregarEquipe();
    avisar(ativo ? `${f.nome} pode entrar no painel.` : `${f.nome} não entra mais no painel.`);
  } catch (erro) { avisar(erro.message); }
}
function vEquipe() {
  const titulo = h("h1", {}, "Equipe");
  if (!ligado() || eu.papel !== "dono") return [titulo, h("p", { class: "vazio" }, "Só o dono, depois de entrar, vê e libera a equipe.")];
  if (!equipeLista) { carregarEquipe(); return [titulo, h("p", { class: "suave" }, "Carregando a equipe…")]; }
  const esperando = equipeLista.filter(f => !f.ativo), ativos = equipeLista.filter(f => f.ativo);
  const linha = (f, botao) => h("li", {}, h("div", {}, h("strong", {}, f.nome), h("p", { class: "suave" }, `${f.email}${f.papel === "dono" ? ", dono" : ""}`)), botao);
  return [titulo,
    h("p", { class: "suave" }, "Cada funcionário cria a própria conta em “Criar conta de funcionário”, no topo do painel. Ela aparece aqui para você liberar."),
    h("h2", {}, "Esperando liberação"),
    esperando.length ? h("ul", { class: "linhas" }, esperando.map(f => linha(f, h("button", { class: "cheio", type: "button", onclick: () => mudarAcesso(f, true) }, "Liberar"))))
      : h("p", { class: "vazio" }, "Ninguém esperando."),
    h("h2", {}, "Com acesso"),
    h("ul", { class: "linhas" }, ativos.map(f => linha(f, f.papel === "dono" ? null : h("button", { type: "button", "aria-label": "Bloquear o acesso de " + f.nome, onclick: () => mudarAcesso(f, false) }, "Bloquear")))),
    h("div", { class: "acoes" }, h("button", { type: "button", onclick: () => { equipeLista = null; desenhar(); } }, "Atualizar a lista"))];
}

const TELAS = { pedidos: vPedidos, entrada: vEntrada, caixa: vCaixa, produtos: vProdutos, promocoes: vPromocoes, kits: vKits, lojas: vLojas, identidade: vIdentidade, equipe: vEquipe };

function desenhar(limparAviso = true) {
  identidade(e, ": painel");
  const rota = TELAS[location.hash.slice(1)] ? location.hash.slice(1) : "pedidos", foco = document.activeElement?.id;
  if (limparAviso) avisar("");
  for (const a of $("nav").querySelectorAll("a")) a.getAttribute("href") === "#" + rota ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  $("tela").replaceChildren(...[vBanco(), TELAS[rota]()].flat(Infinity).filter(Boolean));
  if (foco) $(foco)?.focus();
}

const erroGoogle = receberRetornoGoogle();  // antes do primeiro desenho, para o # do Google não virar rota
addEventListener("hashchange", desenhar);
// a loja mudou algo neste navegador; o pedido do site já foi ao banco pela própria loja
aoMudar(novo => { e = novo; desenhar(); sincronizar(); });
desenhar();
if (erroGoogle) avisar(erroGoogle);
sincronizar();
