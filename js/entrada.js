// Entrada de mercadoria pela NF-e do fornecedor: lê o XML, sugere o produto do site para cada item e soma ao estoque da loja.
// O que a pessoa liga na conferência fica guardado em e.ligacoes; na próxima nota o mesmo item já vem ligado.
import { produto, loja, semAcento } from "./regras.js";

const ENTIDADES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const limpo = t => t.replace(/&(amp|lt|gt|quot|apos);/g, x => ENTIDADES[x]).trim();
const tag = (xml, nome) => { const m = xml.match(new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`)); return m ? limpo(m[1]) : ""; };

/**
 * Lê o XML de uma NF-e (o arquivo que o fornecedor manda por e-mail).
 * shortcut: leitura por expressão regular das tags do leiaute da SEFAZ, sem validar assinatura nem esquema; para uso fiscal real, validar o XML.
 * @param {string} xml
 * @returns {{ chave: string, numero: string, emitente: { cnpj: string, nome: string }, itens: { n: number, codigo: string, ean: string, descricao: string, unidade: string, qtd: number }[] }}
 */
export function lerNFe(xml) {
  const texto = String(xml || "");
  const chave = (texto.match(/<infNFe[^>]*\bId="NFe(\d{44})"/) || [])[1];
  if (!chave) throw new Error("Este arquivo não é o XML de uma NF-e. Use o arquivo .xml que o fornecedor mandou junto com a nota.");
  const emit = tag(texto, "emit");
  const itens = [...texto.matchAll(/<det\b[^>]*\bnItem="(\d+)"[^>]*>([\s\S]*?)<\/det>/g)].map(([, n, det]) => {
    const prod = tag(det, "prod"), qtd = Number(tag(prod, "qCom"));
    if (!(qtd > 0)) throw new Error(`Item ${n} da nota sem quantidade válida.`);
    const ean = tag(prod, "cEAN");
    return { n: Number(n), codigo: tag(prod, "cProd"), ean: /^\d{8,14}$/.test(ean) ? ean : "", descricao: tag(prod, "xProd"), unidade: tag(prod, "uCom").toUpperCase(), qtd };
  });
  if (!itens.length) throw new Error("A nota não tem itens de produto.");
  return { chave, numero: tag(tag(texto, "ide"), "nNF"), obs: tag(texto, "infCpl"), emitente: { cnpj: tag(emit, "CNPJ"), nome: tag(emit, "xNome") }, itens };
}

/** Chaves com que um item da nota é lembrado: o código de barras vale para qualquer fornecedor; o código interno, só para aquele fornecedor. */
export const chavesItem = (nota, item) => [item.ean && "ean:" + item.ean, `${nota.emitente.cnpj}:${item.codigo}`].filter(Boolean);

const palavras = t => new Set(semAcento(t).split(/[^a-z0-9]+/).filter(p => p.length > 2 && !/^\d+$/.test(p)));
/** Palpite pelo nome quando o item ainda não foi ligado: o produto do site que divide mais palavras com a descrição do fornecedor. */
function palpite(e, item) {
  const doItem = palavras(item.descricao);
  let melhor = null, pontos = 1;  // precisa de ao menos 2 palavras em comum
  for (const p of e.produtos) {
    const comum = [...palavras(`${p.nome} ${p.marca} ${p.tipo}`)].filter(x => doItem.has(x)).length;
    if (comum > pontos) { melhor = p; pontos = comum; }
  }
  return melhor;
}

/**
 * Uma linha de conferência por item da nota: o produto do site, quantas unidades do site cada unidade da nota vale (fator) e de onde veio a ligação.
 * @returns {{ item: object, produto: string, fator: number, origem: "aprendido" | "palpite" | "novo" }[]}
 */
export function conferir(e, nota) {
  const ligacoes = e.ligacoes || {};
  return nota.itens.map(item => {
    const lig = chavesItem(nota, item).map(c => ligacoes[c]).find(Boolean);
    if (lig) return { item, produto: lig.produto, fator: lig.fator, origem: "aprendido" };
    const p = palpite(e, item);
    return { item, produto: p ? p.id : "", fator: 1, origem: p ? "palpite" : "novo" };
  });
}

/**
 * Soma a nota ao estoque da loja e guarda as ligações. Devolve um estado novo; o original não muda.
 * Linha com produto vazio é ignorada (sacola, material de uso da loja). A mesma nota não entra duas vezes na mesma loja.
 */
export function darEntrada(e, nota, lojaId, linhas, quando) {
  if (!loja(e, lojaId)) throw new Error("Escolha a unidade que recebeu a mercadoria.");
  if ((e.entradas || []).some(x => x.chave === nota.chave && x.loja === lojaId)) throw new Error(`A nota ${nota.numero} já entrou no estoque desta unidade.`);
  const novo = JSON.parse(JSON.stringify(e)), somas = {};
  novo.ligacoes = novo.ligacoes || {}; novo.entradas = novo.entradas || [];
  for (const l of linhas) {
    if (!l.produto) continue;
    const p = produto(novo, l.produto);
    if (!p) throw new Error(`Produto não encontrado: ${l.produto}.`);
    if (!Number.isInteger(l.fator) || l.fator < 1 || l.fator > 1000) throw new Error(`${l.item.descricao}: cada ${l.item.unidade} precisa valer de 1 a 1000 unidades do site.`);
    if (!p.porLoja[lojaId]) throw new Error(`${p.nome} não é vendido nesta unidade. Cadastre o preço dele aqui em Produtos antes.`);
    const unidades = Math.round(l.item.qtd * l.fator);
    p.porLoja[lojaId].estoque += unidades;
    somas[p.id] = (somas[p.id] || 0) + unidades;
    for (const c of chavesItem(nota, l.item)) novo.ligacoes[c] = { produto: p.id, fator: l.fator };
  }
  if (!Object.keys(somas).length) throw new Error("Nenhum item ligado a um produto do site. Escolha o produto de cada item antes de confirmar.");
  novo.entradas.unshift({ chave: nota.chave, numero: nota.numero, fornecedor: nota.emitente.nome, loja: lojaId, quando, itens: somas });
  return novo;
}
