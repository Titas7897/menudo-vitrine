// Regras de preço, estoque, kits, comparação e pedido. Funções puras: site, app, painel e atendimento usam as mesmas.
// Nenhuma altera o estado recebido; as que mudam algo devolvem um estado novo.

export const ETAPAS = ["recebido", "em separação", "pronto para retirada", "retirado"];
const NA_ENTREGA = { "pronto para retirada": "saiu para entrega", retirado: "entregue" };
/** Nome da etapa como o cliente lê: na entrega, as duas últimas mudam de nome. */
export const rotuloEtapa = (pedido, etapa) => (pedido.modo === "entrega" && NA_ENTREGA[etapa]) || etapa;
// usado só se o cadastro não trouxer a tabela de frete
const FRETE_PADRAO = [{ ate: 10, valor: 690 }, { ate: 25, valor: 990 }, { ate: null, valor: 1490 }];
export const CRITERIOS = {
  sodio: { rotulo: "menos sódio", campo: "sodio", unidade: "mg", menor: true },
  acucar: { rotulo: "menos açúcares adicionados", campo: "acucar", unidade: "g", menor: true },
  fibra: { rotulo: "mais fibras", campo: "fibra", unidade: "g", menor: false },
  medida: { rotulo: "menor preço por medida", campo: null, menor: true },
};
const MEDIDA = { g: [1000, "kg"], ml: [1000, "L"], un: [1, "unidade"] };

export const reais = c => typeof c !== "number" || !Number.isFinite(c) ? "sem valor" : (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataCurta = iso => iso.slice(8, 10) + "/" + iso.slice(5, 7);
/** "12,90" -> 1290. Só aceita "12", "12,9" ou "12.90"; "1.290,00", "12abc" e "-1" lançam erro em vez de virar outro valor em silêncio. */
export function centavos(texto, campo) {
  const t = String(texto).trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) throw new Error(`${campo}: informe um valor em reais, como 12,90.`);
  return Math.round(parseFloat(t.replace(",", ".")) * 100);
}
export const semAcento = t => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** O termo da busca aparece no nome, marca, tipo ou categoria do produto, sem contar acento nem maiúscula. */
export const combinaBusca = (p, termo) => semAcento(`${p.nome} ${p.marca} ${p.tipo} ${p.categoria}`).includes(semAcento(termo).trim());
const copia = v => JSON.parse(JSON.stringify(v));

export const produto = (e, id) => e.produtos.find(p => p.id === id);
export const loja = (e, id) => e.lojas.find(l => l.id === id);
export const kit = (e, id) => e.kits.find(k => k.id === id);
export const embalagem = p => p.emb.un === "un" ? `${p.emb.qtd} un` : p.emb.qtd >= 1000 ? `${p.emb.qtd / 1000} ${p.emb.un === "g" ? "kg" : "L"}`.replace(".", ",") : `${p.emb.qtd} ${p.emb.un}`;

/** Endereço da loja em uma linha (o bairro pode não estar cadastrado). */
export const onde = l => [l.endereco, l.bairro].filter(Boolean).join(", ");

/** Lojas cujo nome, rua, bairro ou CEP (5 primeiros dígitos) combina com o termo. Termo vazio devolve todas. */
export function buscarLojas(e, termo) {
  const t = semAcento(termo).trim(), cep = t.replace(/\D/g, "").slice(0, 5);
  if (!t) return e.lojas;
  return e.lojas.filter(l => semAcento(`${l.nome} ${l.endereco} ${l.bairro}`).includes(t) || (cep.length === 5 && l.ceps.includes(cep)));
}

/** Promoção vigente para o produto na loja, ou null. */
export function ofertaDe(e, lojaId, prodId, hoje) {
  return e.promocoes.find(o => o.lojas.includes(lojaId) && prodId in o.precos && o.inicio <= hoje && hoje <= o.fim) || null;
}

/** Condições que o cliente precisa ler antes de contar com a oferta. */
export function condicoes(e, o) {
  return [
    o.minimo > 1 ? `a partir de ${o.minimo} unidades` : null,
    o.limite ? `limite de ${o.limite} por cliente` : null,
    o.lojas.length < e.lojas.length ? `só em ${o.lojas.map(id => loja(e, id)?.nome).join(" e ")}` : null,
    `até ${dataCurta(o.fim)}`,
  ].filter(Boolean);
}

/** Preço de `qtd` unidades na loja. A oferta só vale a partir do mínimo e até o limite; o resto paga o preço normal. */
export function precoProduto(e, lojaId, prodId, qtd, hoje) {
  const base = produto(e, prodId)?.porLoja[lojaId];
  if (!base) return { vendido: false, estoque: 0, disponivel: false };
  const o = ofertaDe(e, lojaId, prodId, hoje);
  const naOferta = o && qtd >= (o.minimo || 1) ? Math.min(qtd, o.limite || qtd) : 0;
  return {
    vendido: true, estoque: base.estoque, disponivel: base.estoque >= qtd && base.estoque > 0, normal: base.preco, oferta: o,
    precoOferta: o ? o.precos[prodId] : null,
    anterior: o?.referencia?.[prodId] ?? null,  // só existe quando alguém registrou o valor de referência
    total: naOferta * (o ? o.precos[prodId] : 0) + (qtd - naOferta) * base.preco,
  };
}

/** Preço por kg, L ou unidade; null quando a embalagem não permite calcular. */
export function precoMedida(p, centavos) {
  const m = MEDIDA[p.emb.un];
  return m && p.emb.qtd > 0 ? { valor: Math.round(centavos * m[0] / p.emb.qtd), por: m[1] } : null;
}

/** Composição e preço do kit na loja. `trocas` leva produto original -> alternativa aprovada.
 *  Com `hoje`, a economia é contra os itens avulsos já com a oferta vigente (nunca negativa). */
export function precoKit(e, lojaId, k, trocas = {}, hoje = null) {
  const itens = k.itens.map(i => {
    const id = trocas[i.produto] || i.produto, base = produto(e, id)?.porLoja[lojaId];
    return { original: i.produto, produto: id, qtd: i.qtd, preco: base?.preco ?? null, disponivel: !!base && base.estoque >= i.qtd };
  });
  const completo = itens.every(i => i.preco !== null);  // sem preço de algum item não há comparação válida
  const avulso = completo ? itens.reduce((s, i) => s + i.preco * i.qtd, 0) : null;
  const total = completo ? Math.round(avulso * (1 - k.desconto / 100)) : null;
  const avulsoHoje = completo && hoje ? itens.reduce((s, i) => s + precoProduto(e, lojaId, i.produto, i.qtd, hoje).total, 0) : avulso;
  return { itens, avulso, total, economia: completo ? Math.max(0, avulsoHoje - total) : null, faltando: itens.filter(i => !i.disponivel).map(i => i.produto) };
}

/** Alternativa para um item de kit sem estoque: mesmo tipo, com estoque, preço mais próximo. */
export function alternativaKit(e, lojaId, prodId, qtd) {
  const p = produto(e, prodId), alvo = p.porLoja[lojaId]?.preco ?? 0;
  return e.produtos.filter(c => c.id !== prodId && c.tipo === p.tipo && (c.porLoja[lojaId]?.estoque ?? 0) >= qtd)
    .sort((a, b) => Math.abs(a.porLoja[lojaId].preco - alvo) - Math.abs(b.porLoja[lojaId].preco - alvo))[0] || null;
}

/** Melhor alternativa do mesmo tipo, com estoque na loja, pelo critério do rótulo (sempre na base de 100 g ou 100 ml). */
export function comparar(e, lojaId, prodId, criterio, hoje) {
  const c = CRITERIOS[criterio], p = produto(e, prodId);
  const unit = x => precoProduto(e, lojaId, x.id, 1, hoje).total;
  const dado = x => c.campo ? x.rotulo?.[c.campo] : precoMedida(x, unit(x))?.valor;
  const insuficiente = { ok: false, motivo: "Dados insuficientes para comparar" };
  if (!c || !p || dado(p) == null) return insuficiente;
  const candidatos = e.produtos.filter(x => x.id !== p.id && x.tipo === p.tipo && x.emb.un === p.emb.un
    && precoProduto(e, lojaId, x.id, 1, hoje).disponivel && dado(x) != null);
  if (!candidatos.length) return insuficiente;
  const melhor = candidatos.sort((a, b) => c.menor ? dado(a) - dado(b) : dado(b) - dado(a))[0];
  if (c.menor ? dado(melhor) >= dado(p) : dado(melhor) <= dado(p))
    return { ok: false, motivo: `Nesta loja não há opção com ${c.rotulo} que ${p.nome}.` };
  const base = p.emb.un === "ml" ? "100 ml" : "100 g", dif = unit(melhor) - unit(p);
  const tamanho = melhor.emb.qtd === p.emb.qtd ? "A embalagem tem o mesmo tamanho" : `A embalagem é ${melhor.emb.qtd < p.emb.qtd ? "menor" : "maior"}`;
  const preco = dif === 0 ? "custa o mesmo" : `custa ${reais(Math.abs(dif))} a ${dif > 0 ? "mais" : "menos"}`;
  const valor = x => c.campo ? `${String(dado(x)).replace(".", ",")} ${c.unidade} por ${base}` : `${reais(dado(x))} por ${precoMedida(x, 1).por}`;
  return {
    ok: true, alternativa: melhor, de: valor(p), para: valor(melhor),
    texto: `Alternativa com ${c.rotulo}${c.campo ? " por " + base : ""}, disponível nesta loja. ${tamanho} e ${preco}.`,
  };
}

/** Linhas e subtotal da cesta na loja. Item da cesta: { tipo: "produto"|"kit", id, qtd, subst, trocas }. */
export function totalCesta(e, lojaId, cesta, hoje) {
  const precisa = {};  // produto -> unidades pedidas, somando avulsos e kits
  const usar = (id, q) => { precisa[id] = (precisa[id] || 0) + q; };
  const linhas = cesta.map(item => {
    if (item.tipo === "kit") {
      const k = kit(e, item.id);
      if (!k) return { item, nome: "Kit removido do catálogo", total: null, disponivel: false, preco: precoProduto(e, lojaId, null, 1, hoje) };
      const pk = precoKit(e, lojaId, k, item.trocas);
      pk.itens.forEach(i => usar(i.produto, i.qtd * item.qtd));
      return { item, nome: "Kit " + k.nome, total: pk.total === null ? null : pk.total * item.qtd, disponivel: pk.total !== null, kit: pk };
    }
    const p = produto(e, item.id), pp = precoProduto(e, lojaId, item.id, item.qtd, hoje);
    usar(item.id, item.qtd);
    return { item, nome: p ? `${p.nome} ${embalagem(p)}` : "Produto removido do catálogo", total: pp.vendido ? pp.total : null, disponivel: pp.vendido, preco: pp };
  });
  for (const l of linhas) {
    const ids = l.kit ? l.kit.itens.map(i => i.produto) : [l.item.id];
    if (ids.some(id => (produto(e, id)?.porLoja[lojaId]?.estoque ?? 0) < precisa[id])) l.disponivel = false;
  }
  return { linhas, subtotal: linhas.reduce((s, l) => s + (l.disponivel ? l.total : 0), 0), completo: linhas.every(l => l.disponivel) };
}

/** O que muda em cada item ao levar a cesta de uma loja para outra. */
export function impactoTroca(e, cesta, de, para, hoje) {
  const antes = totalCesta(e, de, cesta, hoje).linhas, depois = totalCesta(e, para, cesta, hoje).linhas;
  return antes.map((a, i) => {
    const d = depois[i];
    return { nome: a.nome, antes: a.disponivel ? a.total : null, depois: d.disponivel ? d.total : null,
      situacao: !d.disponivel ? "indisponivel" : !a.disponivel || a.total !== d.total ? "preco" : "igual" };
  });
}

/** Frete pela quantidade de itens (cada unidade conta, inclusive as de dentro dos kits). */
export function frete(e, cesta) {
  const itens = cesta.reduce((s, i) => s + i.qtd * (i.tipo === "kit" ? (kit(e, i.id)?.itens || []).reduce((n, x) => n + x.qtd, 0) : 1), 0);
  const faixa = (e.config.frete || FRETE_PADRAO).find(f => f.ate === null || itens <= f.ate);
  return { itens, valor: faixa.valor };
}

/** Valida estoque e horário, baixa os dois e cria o pedido. Lança Error com o motivo quando não dá.
 *  extra: { modo: "retirada"|"entrega", endereco, local: {lat,lng}, pagamento: "na-hora"|"online", conta, origem } */
export function criarPedido(e, cesta, lojaId, horarioId, cliente, hoje, extra = {}) {
  const entrega = extra.modo === "entrega", endereco = String(extra.endereco || "").trim().slice(0, 120);
  const l = loja(e, lojaId), h = l?.horarios.find(x => x.id === horarioId), t = totalCesta(e, lojaId, cesta, hoje);
  if (!cesta.length) throw new Error("A lista está vazia.");
  if (!h || h.vagas < 1) throw new Error("Este horário não tem mais vaga. Escolha outro.");
  if (entrega && endereco.length < 8) throw new Error("Informe o endereço de entrega com rua e número.");
  if (!t.completo) throw new Error("Há item indisponível nesta loja: " + t.linhas.filter(x => !x.disponivel).map(x => x.nome).join(", ") + ".");
  if (!/^\d{4}$/.test(cliente.fone4 || "")) throw new Error("Informe os 4 últimos dígitos do seu telefone.");
  const novo = copia(e), protocolo = `${l.sigla}-${String(e.seq).padStart(4, "0")}`, baixa = {};
  for (const x of t.linhas)
    for (const [id, q] of x.kit ? x.kit.itens.map(i => [i.produto, i.qtd * x.item.qtd]) : [[x.item.id, x.item.qtd]]) {
      produto(novo, id).porLoja[lojaId].estoque -= q;
      baixa[id] = (baixa[id] || 0) + q;
    }
  loja(novo, lojaId).horarios.find(x => x.id === horarioId).vagas -= 1;
  const valorFrete = entrega ? frete(e, cesta).valor : 0, total = t.subtotal + valorFrete;
  const pedido = {
    protocolo, loja: lojaId, horario: h.rotulo, horarioId: h.id, nome: String(cliente.nome || "").trim().slice(0, 40), fone4: cliente.fone4, etapa: ETAPAS[0], total,
    data: hoje, modo: entrega ? "entrega" : "retirada", frete: valorFrete, endereco: entrega ? endereco : "", local: entrega && extra.local ? extra.local : null,
    conta: extra.conta || null, origem: extra.origem || "",
    // shortcut: pagamento de demonstração, nada é cobrado; com rede real o comprovante vem do provedor de pagamento
    comprovante: extra.pagamento === "online" ? { numero: "PG-" + protocolo, data: hoje, valor: total, meio: "Pagamento online simulado" } : null,
    itens: t.linhas.map(x => ({ nome: x.nome, qtd: x.item.qtd, total: x.total, subst: x.item.subst || "similar" })),
    baixa,  // o que já saiu do estoque por produto: a nota do caixa deste pedido não baixa de novo
  };
  novo.seq += 1;
  novo.pedidos.unshift(pedido);
  return { estado: novo, pedido };
}

/** Compra programada: usa o primeiro horário com vaga da loja da lista e já sai paga (débito automático de demonstração). */
export function pedirLista(e, lista, cliente, hoje) {
  const h = loja(e, lista.loja)?.horarios.find(x => x.vagas > 0);
  if (!h) throw new Error("A loja está sem horário com vaga.");
  return criarPedido(e, lista.itens, lista.loja, h.id, cliente, hoje,
    { modo: lista.prog?.modo, endereco: lista.prog?.endereco, pagamento: "online", conta: cliente.conta, origem: lista.nome });
}

export function mudarEtapa(e, protocolo, etapa) {
  if (!ETAPAS.includes(etapa)) throw new Error("Etapa desconhecida.");
  return { ...e, pedidos: e.pedidos.map(p => p.protocolo === protocolo ? { ...p, etapa } : p) };
}

/** Atendimento de demonstração: responde com os mesmos dados do site. `humano` = encaminhar para a equipe da unidade. */
export function responder(e, lojaId, texto, hoje) {
  const l = loja(e, lojaId), t = semAcento(texto), equipe = `Encaminhei para a equipe da ${l.nome}.`;
  if (/atendente|humano|pessoa|gerente|reclama/.test(t)) return { humano: true, texto: `Certo. ${equipe} Alguém da loja continua esta conversa.` };
  const prot = t.match(/[a-z]{3}-\d{4}/);
  if (prot) {
    const ped = e.pedidos.find(p => p.protocolo.toLowerCase() === prot[0]), fone = t.replace(prot[0], "").match(/\b\d{4}\b/);
    if (!fone) return { texto: "Para mostrar um pedido, envie o protocolo e os 4 últimos dígitos do telefone informado na compra. Exemplo: FAL-0001 1234." };
    // protocolo inexistente e telefone errado dão a mesma resposta, para não confirmar que o pedido existe
    if (!ped || ped.fone4 !== fone[0]) return { humano: true, texto: `Protocolo e telefone não conferem, então não posso mostrar o pedido. ${equipe}` };
    return { texto: `Pedido ${ped.protocolo}: ${rotuloEtapa(ped, ped.etapa)}. ${ped.modo === "entrega" ? "Entrega saindo da" : "Retirada em"} ${loja(e, ped.loja).nome}, ${ped.horario}. Total ${reais(ped.total)}.` };
  }
  if (/pedido|status|andamento|protocolo/.test(t)) return { texto: "Envie o protocolo e os 4 últimos dígitos do telefone informado na compra. Exemplo: FAL-0001 1234." };
  if (/onde|endereco|localiza|fica/.test(t)) return { texto: `${l.nome} fica em ${onde(l)}.` };
  if (/horario|retira|buscar|abre|fecha/.test(t)) {
    const vagos = l.horarios.filter(h => h.vagas > 0).map(h => h.rotulo);
    return { texto: vagos.length ? `Horários de retirada com vaga na ${l.nome}: ${vagos.join("; ")}.` : `A ${l.nome} está sem horário de retirada com vaga agora. ${equipe}`, humano: !vagos.length };
  }
  const palavras = t.split(/[^a-z0-9]+/).filter(w => w.length > 3);
  // o nome pesa mais que a marca: "leite" é o Leite integral, não o iogurte da marca Leite & Cia
  const pontos = p => palavras.reduce((s, w) => s + (semAcento(p.nome).includes(w) ? 2 : semAcento(p.marca).includes(w) ? 1 : 0), 0);
  const achado = e.produtos.map(p => [pontos(p), p]).sort((a, b) => b[0] - a[0])[0];
  if (achado && achado[0] > 0) {
    const p = achado[1], pp = precoProduto(e, lojaId, p.id, 1, hoje);
    if (!pp.vendido) return { humano: true, texto: `${p.nome} não está cadastrado na ${l.nome}. ${equipe}` };
    const oferta = pp.oferta ? ` Oferta "${pp.oferta.titulo}": ${reais(pp.precoOferta)} (${condicoes(e, pp.oferta).join(", ")}).` : "";
    return { texto: `${p.nome} ${embalagem(p)} (${p.marca}) na ${l.nome}: ${reais(pp.normal)}.${oferta} ${pp.estoque > 0 ? "Disponível agora." : "Esgotado no momento."} O preço vale o do site na hora do pedido.` };
  }
  return { humano: true, texto: `Não encontrei essa informação nos dados da loja. ${equipe}` };
}

/** Campanhas da home que valem hoje nesta loja, na ordem da programação (a primeira é o destaque principal). */
export function campanhasVigentes(campanhas, lojaId, hoje) {
  const semana = new Date(hoje + "T12:00:00").getDay();
  return campanhas.filter(c => (!c.lojas || c.lojas.includes(lojaId)) && (!c.inicio || c.inicio <= hoje) && (!c.fim || hoje <= c.fim) && (!c.dias || c.dias.includes(semana)));
}
