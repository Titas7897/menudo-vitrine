// Saída pelo caixa: cada NFC-e emitida no caixa tira do estoque da loja o que foi vendido.
// O produto é achado pelas ligações aprendidas na entrada (código de barras). Item ainda sem ligação fica pendente até alguém ligar.
import { produto, loja } from "./regras.js";
import { chavesItem } from "./entrada.js";

const PROTOCOLO = /\b[A-Z]{2,4}-\d{4}\b/;  // o operador do caixa digita o protocolo do pedido do site na observação da nota
const copia = v => JSON.parse(JSON.stringify(v));

/** Para cada item da nota de venda, o produto do site já ligado (ou vazio). Venda é sempre na unidade do site, sem fator. */
export const reconhecer = (e, nota) =>
  nota.itens.map(item => ({ item, produto: chavesItem(nota, item).map(c => e.ligacoes?.[c]?.produto).find(Boolean) || "" }));

/** Tira do estoque; o que o pedido do site já tinha reservado não sai de novo. Estoque nunca fica negativo: vira aviso. */
function tirar(novo, lojaId, id, qtd, reservado, baixados, avisos) {
  const p = produto(novo, id), base = p?.porLoja[lojaId];
  if (!base) { avisos.push(`${p?.nome || id} não é vendido nesta unidade: nada foi baixado.`); return; }
  const jaSaiu = Math.min(reservado[id] || 0, qtd), resto = qtd - jaSaiu;
  reservado[id] = (reservado[id] || 0) - jaSaiu;
  if (base.estoque < resto) avisos.push(`${p.nome}: o caixa vendeu ${resto}, mas o estoque mostrava ${base.estoque}. Ficou em 0; vale contar a prateleira.`);
  base.estoque = Math.max(0, base.estoque - resto);
  baixados[id] = (baixados[id] || 0) + qtd;
}

/**
 * Baixa do estoque da loja a venda de uma nota do caixa. Devolve um estado novo; o original não muda.
 * A mesma nota não baixa duas vezes. Se a observação da nota traz o protocolo de um pedido do site desta loja,
 * o que o pedido já tirou do estoque não sai de novo.
 * @returns {{ estado: object, baixados: Record<string, number>, pendentes: number, avisos: string[], pedido: string }}
 */
export function baixarVenda(e, nota, lojaId, quando) {
  if (!loja(e, lojaId)) throw new Error("Escolha a unidade do caixa.");
  if ((e.vendas || []).some(v => v.chave === nota.chave)) throw new Error(`A nota ${nota.numero} do caixa já baixou o estoque.`);
  const novo = copia(e);
  novo.vendas = novo.vendas || []; novo.pendencias = novo.pendencias || [];
  const protocolo = (nota.obs.match(PROTOCOLO) || [])[0];
  const pedido = protocolo && novo.pedidos.find(p => p.protocolo === protocolo && p.loja === lojaId && !p.faturado);
  const reservado = { ...(pedido?.baixa || {}) }, baixados = {}, avisos = [];
  let pendentes = 0;
  for (const { item, produto: id } of reconhecer(novo, nota)) {
    // shortcut: quantidade fracionada (venda por quilo) é arredondada; produtos vendidos a granel pedem estoque em gramas
    const qtd = Math.max(1, Math.round(item.qtd));
    if (id) tirar(novo, lojaId, id, qtd, reservado, baixados, avisos);
    else { novo.pendencias.push({ chave: nota.chave, numero: nota.numero, cnpj: nota.emitente.cnpj, loja: lojaId, quando, item: { ...item, qtd } }); pendentes++; }
  }
  if (pedido) pedido.faturado = nota.chave;
  novo.vendas.unshift({ chave: nota.chave, numero: nota.numero, loja: lojaId, quando, itens: baixados, pedido: pedido ? pedido.protocolo : "" });
  novo.vendas = novo.vendas.slice(0, 500);  // histórico da demonstração; com banco de dados fica tudo lá
  return { estado: novo, baixados, pendentes, avisos, pedido: pedido ? pedido.protocolo : "" };
}

/** Liga um item pendente a um produto do site e baixa todas as pendências do mesmo item. Na próxima nota ele já sai sozinho. */
export function resolverPendencia(e, indice, produtoId) {
  const pend = e.pendencias?.[indice];
  if (!pend) throw new Error("Esta pendência já foi resolvida.");
  if (!produto(e, produtoId)) throw new Error("Escolha o produto do site.");
  const novo = copia(e), nota = { emitente: { cnpj: pend.cnpj } }, chaves = chavesItem(nota, pend.item);
  for (const c of chaves) novo.ligacoes = { ...novo.ligacoes, [c]: { produto: produtoId, fator: 1 } };
  const mesmas = novo.pendencias.filter(x => chavesItem({ emitente: { cnpj: x.cnpj } }, x.item).some(c => chaves.includes(c)));
  const avisos = [], baixados = {};
  for (const x of mesmas) tirar(novo, x.loja, produtoId, x.item.qtd, {}, baixados, avisos);
  novo.pendencias = novo.pendencias.filter(x => !mesmas.includes(x));
  return { estado: novo, resolvidas: mesmas.length, avisos };
}
