// Catálogo compartilhado: produtos, preços por loja, ofertas, kits, lojas e horários ficam num documento no banco.
// O site lê sem senha; só o painel, com login liberado, grava. O estoque fica à parte (estoque-nuvem.js).
import { NUVEM, chamar } from "./nuvem.js";

/** O pedaço do estado que é catálogo. O estoque de cada loja não entra: ele tem tabela e movimentos próprios. */
export const extrair = e => ({
  config: e.config, lojas: e.lojas, promocoes: e.promocoes, kits: e.kits,
  produtos: e.produtos.map(p => ({ ...p, porLoja: Object.fromEntries(Object.entries(p.porLoja).map(([l, b]) => [l, { preco: b.preco }])) })),
});

/** Põe o catálogo do banco no estado, guardando o estoque que o aparelho já tem (o banco de estoque corrige depois). */
export function aplicarCatalogo(e, doc) {
  const estoque = new Map(e.produtos.flatMap(p => Object.entries(p.porLoja).map(([l, b]) => [`${p.id}|${l}`, b.estoque])));
  return { ...e, ...doc, produtos: doc.produtos.map(p => ({ ...p, porLoja: Object.fromEntries(Object.entries(p.porLoja).map(([l, b]) =>
    [l, { ...b, estoque: estoque.get(`${p.id}|${l}`) ?? 0 }])) })) };
}

/** Catálogo do banco, ou null se ainda não há. Leitura pública. */
export async function puxarCatalogo() {
  const resp = await fetch(`${NUVEM.url}/rest/v1/catalogo?select=doc`, { headers: { apikey: NUVEM.chave } });
  if (!resp.ok) throw new Error(`O banco não respondeu (${resp.status}).`);
  return (await resp.json())[0]?.doc ?? null;
}

export const enviarCatalogo = e => chamar("salvar_catalogo", { token: "", catalogo: extrair(e) });
