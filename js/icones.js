// Ícones de traço desenhados para este projeto (24 × 24). São enfeite: o texto ao lado é que nomeia a ação.
const TRACOS = {
  inicio: "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10",
  categorias: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  lista: "M3 9h18l-2 11H5L3 9zM8 9l4-6 4 6M9 13v4M12 13v4M15 13v4",
  pedidos: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6",
  conta: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  busca: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5",
  filtro: "M4 6h16M7 12h10M10 18h4",
  lixo: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  mais: "M12 5v14M5 12h14",
  menos: "M5 12h14",
  ok: "M5 12.5l4.5 4.5L19 7.5",
  entrega: "M2 6h11v10H2zM13 10h4l4 3v3h-8zM6.5 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17.5 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z",
  conversa: "M4 5h16v11H9l-5 4V5z",
  local: "M12 21s-6-6-6-11a6 6 0 1112 0c0 5-6 11-6 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  Mercearia: "M8 3h8v3H8zM7 6h10a2 2 0 012 2v11a2 2 0 01-2 2H7a2 2 0 01-2-2V8a2 2 0 012-2zM5 11h14M5 16h14",
  Padaria: "M4 11a4 4 0 014-4h8a4 4 0 014 4c0 1.2-.8 2-2 2v6H6v-6c-1.2 0-2-.8-2-2zM10 7v3M14 7v3",
  "Laticínios": "M8 3h8v3l2 3v12H6V9l2-3V3zM6 9h12M9 14h6",
  Bebidas: "M10 2h4v4l2 3v11a2 2 0 01-2 2h-4a2 2 0 01-2-2V9l2-3V2zM8 13h8",
  "Açougue": "M5 9c0-3 3-5 7-5s8 2 8 6-3 7-6 7c-2 0-2.5 3-5 3s-5-3-5-6c0-2 1-3 1-5zM15.5 10a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z",
  Limpeza: "M9 10h6l2 11H7l2-11zM10 10V6h4v4M14 6h3l2-2M10 6H8",
  Utilidades: "M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z",
};
const NS = "http://www.w3.org/2000/svg";

/** Ícone pelo nome; nome desconhecido (categoria nova criada no painel) cai no de categorias. */
export function icone(nome) {
  const svg = document.createElementNS(NS, "svg"), traco = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "ico"); svg.setAttribute("aria-hidden", "true");
  traco.setAttribute("d", TRACOS[nome] || TRACOS.categorias);
  svg.append(traco);
  return svg;
}
