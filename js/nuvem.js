// Banco de dados do mercado (Supabase). A chave abaixo é a pública do projeto: sozinha ela não lê nem grava nada,
// porque as tabelas só abrem pelas funções, que pedem o login do funcionário ou a senha do caixa.
export const NUVEM = { url: "https://zefabcnkafohnuouhruk.supabase.co", chave: "sb_publishable_Mia76EB4QMCShs0SzCfndQ_wozARHDa" };

// Sessão do funcionário que entrou no painel, guardada só neste aparelho (sem localStorage, como no vigia, não há sessão).
const SESSAO = "rede-demo-sessao-painel";
const temArmazem = typeof localStorage !== "undefined";
const lerSessao = () => temArmazem ? JSON.parse(localStorage.getItem(SESSAO) || "null") : null;
const guardarSessao = s => { if (temArmazem) s ? localStorage.setItem(SESSAO, JSON.stringify(s)) : localStorage.removeItem(SESSAO); };
export const sessao = () => lerSessao();

async function auth(caminho, corpo) {
  let resp;
  try {
    resp = await fetch(`${NUVEM.url}/auth/v1/${caminho}`, { method: "POST", headers: { apikey: NUVEM.chave, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  } catch { throw new Error("Sem conexão com o banco de dados. Confira a internet."); }
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = dados.msg || dados.error_description || dados.message || "";
    if (/invalid login/i.test(msg)) throw new Error("E-mail ou senha não conferem.");
    if (/not confirmed/i.test(msg)) throw new Error("Confirme a conta pelo link que chegou no seu e-mail e entre de novo.");
    if (/already registered/i.test(msg)) throw new Error("Este e-mail já tem conta. Use Entrar.");
    if (/password/i.test(msg)) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
    throw new Error(`Não deu para entrar (${resp.status}).`);
  }
  return dados;
}
const guardarToken = d => guardarSessao({ acesso: d.access_token, renovar: d.refresh_token, vence: Date.now() + (d.expires_in - 60) * 1000, email: d.user?.email || lerSessao()?.email });

export async function entrar(email, senha) { guardarToken(await auth("token?grant_type=password", { email, password: senha })); }
/** Cria a conta. O Supabase manda um e-mail de confirmação; a conta só entra depois do clique no link. */
export async function criarConta(email, senha) { await auth("signup", { email, password: senha }); }
export function sair() { guardarSessao(null); }

/** Leva ao Google; o Google confirma o e-mail e devolve a pessoa a esta página com a sessão no # do endereço. */
export function entrarComGoogle() {
  location.href = `${NUVEM.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(location.origin + location.pathname)}`;
}
/** Nome e e-mail da conta que entrou, como o Google mandou. null sem sessão. */
export async function usuario() {
  const h = await cabecalhos();
  if (!h.Authorization) return null;
  let resp;
  try { resp = await fetch(`${NUVEM.url}/auth/v1/user`, { headers: h }); }
  catch { throw new Error("Sem conexão com o banco de dados. Confira a internet."); }
  if (!resp.ok) { guardarSessao(null); throw new Error("Não deu para entrar com o Google. Tente de novo."); }
  const u = await resp.json();
  return { email: String(u.email || "").toLowerCase(), nome: String(u.user_metadata?.full_name || u.user_metadata?.name || u.email || "").slice(0, 40) };
}
/** Na volta do Google: guarda a sessão que veio no endereço e limpa o endereço. Devolve a mensagem de erro, ou "". */
export function receberRetornoGoogle() {
  const p = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
  if (!p.has("access_token") && !p.has("error")) return "";
  history.replaceState(null, "", location.pathname);  // o token não fica no histórico nem em link copiado
  if (p.has("error")) return "Não deu para entrar com o Google. Tente de novo.";
  guardarToken({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_in: Number(p.get("expires_in")) || 3600 });
  return "";
}

/** Cabeçalhos da chamada: com sessão válida, o banco sabe quem é o funcionário. Renova a sessão vencida. */
async function cabecalhos() {
  let s = lerSessao();
  if (s && Date.now() > s.vence) {
    try { guardarToken(await auth("token?grant_type=refresh_token", { refresh_token: s.renovar })); s = lerSessao(); }
    catch { guardarSessao(null); s = null; }  // sessão perdida: pede para entrar de novo
  }
  return { apikey: NUVEM.chave, "Content-Type": "application/json", ...(s ? { Authorization: `Bearer ${s.acesso}` } : {}) };
}

/** Chama uma função do banco. Lança Error com mensagem para gente quando o acesso não vale ou a internet cai. */
export async function chamar(funcao, corpo) {
  let resp;
  try {
    resp = await fetch(`${NUVEM.url}/rest/v1/rpc/${funcao}`, { method: "POST", headers: await cabecalhos(), body: JSON.stringify(corpo) });
  } catch { throw new Error("Sem conexão com o banco de dados. Confira a internet."); }
  if (!resp.ok) {
    const erro = await resp.json().catch(() => ({}));
    if (/acesso negado/.test(erro.message || "")) throw new Error("Acesso não liberado.");
    if (resp.status === 401) { guardarSessao(null); throw new Error("A sessão acabou. Entre de novo."); }
    // P0001: recusa escrita pelas nossas funções, já em português para a pessoa ler
    throw new Error(erro.code === "P0001" && erro.message ? erro.message : `O banco recusou (${resp.status}).`);
  }
  const texto = await resp.text();  // função sem retorno responde vazio
  return texto ? JSON.parse(texto) : null;
}
