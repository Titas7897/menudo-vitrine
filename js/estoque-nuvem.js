// Estoque compartilhado: o banco guarda o número de cada produto em cada loja.
// O painel manda cada mudança como movimento (diferença) e depois puxa o número do banco, que vale para todos os aparelhos.
import { NUVEM, chamar } from "./nuvem.js";

/** Diferenças de estoque entre dois estados, por produto e loja. Só o que mudou. */
export function diferencas(antes, depois) {
  const velho = new Map(antes.produtos.flatMap(p => Object.entries(p.porLoja).map(([l, b]) => [`${p.id}|${l}`, b.estoque])));
  return depois.produtos.flatMap(p => Object.entries(p.porLoja).map(([loja, b]) => ({ produto: p.id, loja, delta: b.estoque - (velho.get(`${p.id}|${loja}`) ?? 0) })))
    .filter(x => x.delta !== 0);
}

/** Todo o estoque do estado, para semear o banco vazio. */
export const todoEstoque = e => e.produtos.flatMap(p => Object.entries(p.porLoja).map(([loja, b]) => ({ produto: p.id, loja, delta: b.estoque })));

/** Põe no estado os números do banco. Produto ou loja que o estado não tem é ignorado. Devolve estado novo. */
export function aplicarEstoque(e, linhas) {
  const banco = new Map(linhas.map(l => [`${l.produto}|${l.loja}`, l.qtd]));
  return { ...e, produtos: e.produtos.map(p => ({ ...p, porLoja: Object.fromEntries(Object.entries(p.porLoja).map(([loja, b]) =>
    [loja, banco.has(`${p.id}|${loja}`) ? { ...b, estoque: banco.get(`${p.id}|${loja}`) } : b])) })) };
}

/** Estoque atual do banco. Leitura pública: não precisa de senha. */
export async function puxar() {
  const resp = await fetch(`${NUVEM.url}/rest/v1/estoque?select=produto,loja,qtd`, { headers: { apikey: NUVEM.chave } });
  if (!resp.ok) throw new Error(`O banco não respondeu (${resp.status}).`);
  return resp.json();
}

// Fila de movimentos ainda não enviados: sem internet, a mudança espera aqui e vai quando a conexão voltar.
const FILA = "rede-demo-fila-estoque";
const lerFila = () => JSON.parse(localStorage.getItem(FILA) || "[]");
export const pendentes = () => lerFila().length;

export function enfileirar(motivo, itens, ref = crypto.randomUUID()) {
  if (itens.length) localStorage.setItem(FILA, JSON.stringify([...lerFila(), { motivo, ref, itens }]));
}

/** Manda a fila na ordem. Para no primeiro erro; o que não foi fica para a próxima vez. */
export async function enviarFila(token) {
  for (const mov of lerFila()) {
    await chamar("mover_estoque", { token, motivo: mov.motivo, ref: mov.ref, itens: mov.itens });
    localStorage.setItem(FILA, JSON.stringify(lerFila().filter(x => x.ref !== mov.ref)));
  }
}

// Ligações aprendidas na conferência que ainda não foram ao banco.
const FILA_LIGACOES = "rede-demo-fila-ligacoes";
export function guardarLigacoes(novas) {
  if (Object.keys(novas).length) localStorage.setItem(FILA_LIGACOES, JSON.stringify({ ...JSON.parse(localStorage.getItem(FILA_LIGACOES) || "{}"), ...novas }));
}
export async function enviarLigacoes(token) {
  const fila = JSON.parse(localStorage.getItem(FILA_LIGACOES) || "{}");
  if (!Object.keys(fila).length) return;
  await chamar("salvar_ligacoes", { token, ligacoes: fila });
  localStorage.removeItem(FILA_LIGACOES);
}
/** Ligações novas ou mudadas entre dois estados. */
export const ligacoesNovas = (antes, depois) =>
  Object.fromEntries(Object.entries(depois.ligacoes || {}).filter(([k, v]) => JSON.stringify(antes.ligacoes?.[k]) !== JSON.stringify(v)));

/**
 * Junta ao estado o que o painel lê do banco: ligações, pendências do caixa, pedidos e últimas vendas.
 * Pedido que só existe neste aparelho (feito antes de ligar ao banco) continua na lista; o que já veio do banco
 * (marcado doBanco) e o banco não manda mais foi apagado lá e sai daqui também. Devolve estado novo.
 */
export function mesclarPainel(e, dados) {
  const doBanco = new Set(dados.pedidos.map(p => p.protocolo));
  return {
    ...e,
    ligacoes: { ...e.ligacoes, ...dados.ligacoes },
    pendencias: dados.pendencias.map(p => ({ id: p.id, chave: p.chave_nota, numero: p.numero, loja: p.loja, item: p.item })),
    pedidos: [...dados.pedidos.map(p => ({ ...p, doBanco: true })), ...e.pedidos.filter(p => !p.doBanco && !doBanco.has(p.protocolo))],
    vendas: dados.vendas,
  };
}
