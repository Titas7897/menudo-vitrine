// Dados de demonstração. Endereços e telefones das lojas vêm da busca pública enviada pelo dono; produtos, preços, ofertas e horários de retirada são fictícios.
// Os ids "centro" e "jardim" são internos (herdados da primeira versão); o cliente só vê nome e endereço. Preços em centavos. Rótulo sempre por 100 g ou 100 ml.
// Exemplos pedidos: preço diferente por loja (arroz), item esgotado (contrafilé no Jardim), rótulo incompleto (arroz parboilizado, café).

const dia = (hoje, delta) => {
  const d = new Date(hoje + "T12:00:00");
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
};

// p(id, nome, marca, categoria, tipo, [qtd, un], [preço centro, estoque centro, preço jardim, estoque jardim], rótulo, alergênicos)
// produtos com foto em fotos/<id>.jpg (créditos em fotos/creditos.html); os demais mostram o bloco listrado
const COM_FOTO = "arroz-branco arroz-integral arroz-parbo espaguete-integral leite cafe carvao contrafile espaguete feijao-carioca feijao-preto fraldinha iogurte-morango iogurte-natural linguica molho molho-leve pao-forma pao-integral queijo-minas refri-cola sabao-po suco-uva".split(" ");
const p = (id, nome, marca, categoria, tipo, [qtd, un], [pc, ec, pj, ej], rotulo = null, alergenicos = "") => ({
  id, nome, marca, categoria, tipo, emb: { qtd, un }, rotulo, alergenicos, foto: COM_FOTO.includes(id) ? `fotos/${id}.jpg` : "",
  porLoja: { centro: { preco: pc, estoque: ec }, jardim: { preco: pj, estoque: ej }, cascavel: { preco: pc, estoque: ec } },  // a terceira loja repete o preço da primeira
});

export function semente(hoje) {
  return {
    versao: 7,
    seq: 1,
    config: { nome: "Supermercado Menudo", cor: "#007a3d", corOferta: "#b03800", inicio: ["categorias", "ofertas", "kits", "atalhos"],
      frete: [{ ate: 10, valor: 690 }, { ate: 25, valor: 990 }, { ate: null, valor: 1490 }] },  // frete pela quantidade de itens; ate: null = acima disso
    lojas: [
      { id: "centro", sigla: "FAL", nome: "Menudo Falavinha", bairro: "", ceps: [], endereco: "R. Dulcídio Falavinha, 961", telefone: "(41) 3663-8166",
        horarios: [{ id: "h1", rotulo: "Hoje, 17h às 19h", vagas: 3 }, { id: "h2", rotulo: "Amanhã, 9h às 12h", vagas: 5 }, { id: "h3", rotulo: "Amanhã, 17h às 19h", vagas: 0 }],
        grupo: "https://chat.whatsapp.com/EXEMPLO-MENUDO-FALAVINHA", atendimento: "" },
      { id: "jardim", sigla: "BAD", nome: "Menudo Baduy", bairro: "", ceps: [], endereco: "R. Alfredo Miguel Baduy, 368", telefone: "(41) 3666-3790",
        horarios: [{ id: "h1", rotulo: "Hoje, 18h às 20h", vagas: 2 }, { id: "h2", rotulo: "Amanhã, 10h às 13h", vagas: 4 }],
        grupo: "https://chat.whatsapp.com/EXEMPLO-MENUDO-BADUY", atendimento: "" },
      { id: "cascavel", sigla: "CAS", nome: "Menudo Cascavel", bairro: "", ceps: [], endereco: "R. Cascavel, 1311", telefone: "(41) 3666-1343",
        horarios: [{ id: "h1", rotulo: "Hoje, 17h às 19h", vagas: 4 }, { id: "h2", rotulo: "Amanhã, 9h às 12h", vagas: 6 }],
        grupo: "https://chat.whatsapp.com/EXEMPLO-MENUDO-CASCAVEL", atendimento: "" },
    ],
    produtos: [
      p("arroz-branco", "Arroz branco tipo 1", "Grão da Serra", "Mercearia", "Arroz", [5000, "g"], [2790, 40, 2590, 25], { sodio: 1, acucar: 0, fibra: 1.6 }),
      p("arroz-integral", "Arroz integral", "Grão da Serra", "Mercearia", "Arroz", [1000, "g"], [890, 30, 890, 18], { sodio: 2, acucar: 0, fibra: 4.8 }),
      p("arroz-parbo", "Arroz parboilizado", "Campo Claro", "Mercearia", "Arroz", [2000, "g"], [1290, 22, 1290, 20], { sodio: 5 }),
      p("feijao-carioca", "Feijão carioca", "Roça Boa", "Mercearia", "Feijão", [1000, "g"], [849, 50, 849, 35], { sodio: 12, acucar: 0, fibra: 18.4 }),
      p("feijao-preto", "Feijão preto", "Roça Boa", "Mercearia", "Feijão", [1000, "g"], [929, 28, 929, 30], { sodio: 9, acucar: 0, fibra: 21.8 }),
      p("espaguete", "Macarrão espaguete", "Nona Lia", "Mercearia", "Massa", [500, "g"], [459, 60, 459, 40], { sodio: 7, acucar: 0, fibra: 2.9 }, "Contém glúten. Pode conter ovos."),
      p("espaguete-integral", "Macarrão espaguete integral", "Nona Lia", "Mercearia", "Massa", [500, "g"], [649, 24, 649, 16], { sodio: 6, acucar: 0, fibra: 8.1 }, "Contém glúten."),
      p("molho", "Molho de tomate tradicional", "Horta Rubra", "Mercearia", "Molho de tomate", [340, "g"], [329, 70, 329, 55], { sodio: 420, acucar: 4.2, fibra: 1.2 }),
      p("molho-leve", "Molho de tomate menos sódio", "Horta Rubra", "Mercearia", "Molho de tomate", [300, "g"], [449, 26, 449, 14], { sodio: 180, acucar: 0, fibra: 1.5 }),
      p("pao-forma", "Pão de forma", "Forno da Vila", "Padaria", "Pão", [500, "g"], [899, 20, 899, 15], { sodio: 410, acucar: 5.5, fibra: 2.4 }, "Contém glúten, leite e soja."),
      p("pao-integral", "Pão integral com grãos", "Forno da Vila", "Padaria", "Pão", [450, "g"], [1090, 14, 1090, 12], { sodio: 350, acucar: 2.1, fibra: 6.9 }, "Contém glúten. Pode conter castanhas."),
      p("iogurte-morango", "Iogurte de morango", "Leite & Cia", "Laticínios", "Iogurte", [170, "g"], [399, 36, 399, 30], { sodio: 52, acucar: 10.5, fibra: 0 }, "Contém leite."),
      p("iogurte-natural", "Iogurte natural sem açúcar", "Leite & Cia", "Laticínios", "Iogurte", [170, "g"], [379, 30, 379, 22], { sodio: 48, acucar: 0, fibra: 0 }, "Contém leite."),
      p("queijo-minas", "Queijo minas frescal", "Sítio Novo", "Laticínios", "Queijo", [400, "g"], [1890, 16, 1890, 10], { sodio: 310, acucar: 0, fibra: 0 }, "Contém leite."),
      p("leite", "Leite integral", "Sítio Novo", "Laticínios", "Leite", [1000, "ml"], [529, 80, 529, 60], { sodio: 50, acucar: 0, fibra: 0 }, "Contém leite."),
      p("cafe", "Café torrado e moído", "Serra Alta", "Mercearia", "Café", [500, "g"], [1890, 25, 1890, 25]),
      p("refri-cola", "Refrigerante cola", "Bolha", "Bebidas", "Refrigerante", [2000, "ml"], [899, 48, 899, 60], { sodio: 5, acucar: 10.6, fibra: 0 }),
      p("suco-uva", "Suco de uva integral", "Vale Roxo", "Bebidas", "Suco", [1000, "ml"], [1490, 18, 1490, 12], { sodio: 2, acucar: 0, fibra: 0 }),
      p("contrafile", "Contrafilé bovino em bifes", "Açougue Menudo", "Açougue", "Carne bovina", [1000, "g"], [5990, 8, 5990, 0], { sodio: 55, acucar: 0, fibra: 0 }),
      p("fraldinha", "Fraldinha bovina", "Açougue Menudo", "Açougue", "Carne bovina", [1000, "g"], [4790, 6, 4790, 9], { sodio: 60, acucar: 0, fibra: 0 }),
      p("linguica", "Linguiça toscana", "Açougue Menudo", "Açougue", "Linguiça", [700, "g"], [1790, 15, 1790, 12], { sodio: 980, acucar: 0, fibra: 0 }),
      p("carvao", "Carvão vegetal", "Brasa Boa", "Utilidades", "Carvão", [1, "un"], [1990, 30, 1990, 20]),
      p("detergente", "Detergente neutro", "Brilho", "Limpeza", "Detergente", [500, "ml"], [279, 90, 279, 70]),
      p("sabao-po", "Sabão em pó", "Brilho", "Limpeza", "Lavanderia", [1600, "g"], [2190, 22, 2190, 18]),
    ],
    promocoes: [
      { id: "promo-feijao", titulo: "Feijão da semana", lojas: ["centro", "jardim"], inicio: dia(hoje, -2), fim: dia(hoje, 5),
        precos: { "feijao-carioca": 699 }, referencia: { "feijao-carioca": 849 }, minimo: 1, limite: null },
      { id: "promo-refri", titulo: "Leve 3 refrigerantes", lojas: ["jardim"], inicio: dia(hoje, -1), fim: dia(hoje, 3),
        precos: { "refri-cola": 749 }, referencia: { "refri-cola": 899 }, minimo: 3, limite: 6 },
      { id: "promo-queijo", titulo: "Queijo minas da Falavinha", lojas: ["centro"], inicio: dia(hoje, 0), fim: dia(hoje, 2),
        precos: { "queijo-minas": 1590 }, referencia: {}, minimo: 1, limite: 2 },  // sem valor de referência: não mostra preço anterior
    ],
    kits: [
      { id: "kit-cafe", nome: "Café da manhã", desconto: 8, itens: [{ produto: "pao-integral", qtd: 1 }, { produto: "queijo-minas", qtd: 1 }, { produto: "cafe", qtd: 1 }, { produto: "leite", qtd: 2 }] },
      { id: "kit-churrasco", nome: "Churrasco para quatro pessoas", desconto: 10, itens: [{ produto: "contrafile", qtd: 1 }, { produto: "linguica", qtd: 1 }, { produto: "carvao", qtd: 1 }, { produto: "refri-cola", qtd: 2 }] },
      { id: "kit-marmitas", nome: "Marmitas da semana", desconto: 7, itens: [{ produto: "arroz-integral", qtd: 1 }, { produto: "feijao-preto", qtd: 2 }, { produto: "molho", qtd: 1 }, { produto: "espaguete-integral", qtd: 1 }] },
      { id: "kit-limpeza", nome: "Limpeza da casa", desconto: 5, itens: [{ produto: "detergente", qtd: 2 }, { produto: "sabao-po", qtd: 1 }] },
    ],
    pedidos: [],
  };
}
