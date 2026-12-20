// Programação das campanhas e das artes da página inicial. Para trocar a campanha, edite só esta lista: o layout não muda.
//   inicio, fim: datas AAAA-MM-DD, inclusive; sem elas a campanha vale sempre.
//   dias: dias da semana em que vale (0 = domingo ... 6 = sábado); sem "dias" vale todo dia.
//   lojas: ids das unidades (centro, jardim, cascavel); sem "lojas" vale em todas.
//   categoria: vitrine ao lado da qual a campanha aparece; filtros: o que o botão abre no catálogo.
// A primeira campanha vigente da lista é o destaque principal; as outras vigentes aparecem junto da vitrine da categoria.
// Sem campanha vigente, a home mostra o destaque institucional "Mercado de bairro, pronto para retirar".
export const CAMPANHAS = [
  { id: "quarta-da-carne", titulo: "Quarta da Carne", texto: "Toda quarta, os cortes do açougue da sua unidade em destaque.", botao: "Ver o açougue",
    arte: "artes/camp-quarta-da-carne.webp", cor: "#8a1f10", dias: [3], categoria: "Açougue", filtros: { categoria: "Açougue" } },
  { id: "pao-quentinho", titulo: "Pão Quentinho", texto: "Os pães da padaria da sua unidade, para retirar no horário que você marcar.", botao: "Ver a padaria",
    arte: "artes/camp-pao-quentinho.webp", cor: "#8f2414", categoria: "Padaria", filtros: { categoria: "Padaria" } },
  // Reservadas (as artes já estão em artes/): tire o comentário e ajuste as datas quando houver produtos para a campanha.
  // { id: "cestas-de-natal", titulo: "Cestas de Natal", texto: "...", botao: "Ver as cestas", arte: "artes/camp-cestas-de-natal.webp", cor: "#0b3d24", inicio: "2026-12-01", fim: "2026-12-25", filtros: {} },
  // { id: "ceia-de-ano-novo", titulo: "Ceia de Ano-Novo", texto: "...", botao: "Ver a ceia", arte: "artes/camp-ceia-de-ano-novo.webp", cor: "#0b3d24", inicio: "2026-12-26", fim: "2026-12-31", filtros: {} },
  // { id: "volta-as-aulas", titulo: "Volta às Aulas", texto: "...", botao: "Ver os lanches", arte: "artes/camp-volta-as-aulas.webp", cor: "#b34a00", inicio: "2027-01-18", fim: "2027-02-14", filtros: {} },
  // { id: "feira-fresca", titulo: "Feira Fresca", texto: "...", botao: "Ver o hortifruti", arte: "artes/camp-feira-fresca.webp", cor: "#0b3d24", categoria: "Hortifruti", filtros: { categoria: "Hortifruti" } },
];

// Foto de cada categoria; a de Hortifruti já está aqui e aparece sozinha quando o catálogo tiver produtos dessa categoria.
export const ARTE_CATEGORIA = { "Açougue": "artes/cat-acougue.webp", "Laticínios": "artes/cat-laticinios.webp", Padaria: "artes/cat-padaria.webp", Hortifruti: "artes/cat-hortifruti.webp",
  Bebidas: "artes/cat-bebidas.webp", Mercearia: "artes/cat-mercearia.webp", Limpeza: "artes/cat-limpeza.webp", Utilidades: "artes/cat-utilidades.webp" };
// Cor de fundo do destaque de cada categoria (escura, para o texto branco ter contraste).
export const COR_CATEGORIA = { "Açougue": "#8a1f10", "Laticínios": "#1d4e6b", Padaria: "#8f2414", Hortifruti: "#0b3d24", Bebidas: "#4a2a63", Mercearia: "#9a4310", Limpeza: "#0b5a3a", Utilidades: "#5b4a2e" };
// marca-páginas do início, um por categoria, feitos no Gemini na paleta do site (fundo verde --titulo)
export const MARCADOR = { "Açougue": "artes/marcadores/acougue.webp", Bebidas: "artes/marcadores/bebidas.webp", "Laticínios": "artes/marcadores/laticinios.webp", Limpeza: "artes/marcadores/limpeza.webp",
  Mercearia: "artes/marcadores/mercearia.webp", Padaria: "artes/marcadores/padaria.webp", Utilidades: "artes/marcadores/utilidades.webp" };
export const ARTE_KIT = { "kit-cafe": "artes/camp-cafe-da-manha.webp", "kit-churrasco": "artes/camp-kit-churrasco.webp", "kit-marmitas": "artes/kit-marmitas.webp", "kit-limpeza": "artes/kit-limpeza.webp" };
export const ARTE_SERVICO = { retirada: "artes/serv-retirada.webp", whatsapp: "artes/serv-whatsapp.webp" };
// Toda arte de artes/ tem uma versão com o dobro do tamanho em artes/grande/, usada no destaque do início.
export const arteGrande = caminho => caminho.replace("artes/", "artes/grande/");
