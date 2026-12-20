// Estado compartilhado entre site, app e painel: fica no navegador (localStorage), sem servidor.
// shortcut: cada navegador tem a sua cópia; para uma rede real isto vira uma API com banco.
import { semente } from "./dados.js";

const CHAVE = "rede-demo-v1";

export const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function salvar(e) {
  localStorage.setItem(CHAVE, JSON.stringify(e));
}

export function carregar() {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE));
    if (e?.versao === 7) {
      // foto nova da base entra no produto que ainda está sem foto; foto escolhida no painel fica como está
      const base = new Map(semente(hoje()).produtos.map(p => [p.id, p.foto]));
      return { ...e, produtos: e.produtos.map(p => !p.foto && base.get(p.id) ? { ...p, foto: base.get(p.id) } : p) };
    }
  } catch { /* dado corrompido: recomeça da base de demonstração */ }
  const e = semente(hoje());
  salvar(e);
  return e;
}

export function reiniciar() {
  localStorage.removeItem(CHAVE);
  return carregar();
}

/** Avisa quando outra aba (o painel, por exemplo) mudou os dados. */
export function aoMudar(cb) {
  addEventListener("storage", ev => { if (ev.key === CHAVE) cb(carregar()); });
}

/** Cria elemento só com texto: nenhum dado cadastrado vira HTML. */
export function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...filhos.flat(Infinity).filter(f => f != null && f !== false));
  return el;
}

const corValida = c => /^#[0-9a-f]{6}$/i.test(c || "");

/** Aplica nome e cores editáveis da rede. */
export function identidade(e, sufixo = "") {
  const raiz = document.documentElement.style;
  if (corValida(e.config.cor)) raiz.setProperty("--marca", e.config.cor);
  if (corValida(e.config.corOferta)) raiz.setProperty("--oferta", e.config.corOferta);
  document.title = e.config.nome + sufixo;
  // primeira palavra pequena em cima e o resto grande, como no logo ("Supermercado" sobre "Menudo")
  const [primeira, ...resto] = e.config.nome.split(" ");
  document.querySelectorAll("[data-nome]").forEach(el => el.replaceChildren(...(resto.length ? [h("small", { class: "logo-nome" }, primeira + " "), resto.join(" ")] : [primeira])));
}
