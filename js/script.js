/* QuoteWall — citação aleatória (coleção local ou API pública), favoritos, compartilhar e filtros */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const banco = {
  ler(k, padrao) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } },
  salvar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } }
};

const API = 'https://dummyjson.com/quotes/random'; // API pública e gratuita, sem chave
const GRADIENTES = [['#2b1055', '#d53a9d'], ['#0f2027', '#2c7a7b'], ['#3a1c71', '#d76d77'], ['#134e5e', '#71b280'], ['#1e3c72', '#2a5298'], ['#614385', '#516395'], ['#c94b4b', '#4b134f'], ['#0b486b', '#f56217'], ['#232526', '#414345'], ['#16222a', '#3a6073']];
let fonte = banco.ler('qw_fonte', 'pt'), tema = 'todos', atual = null, recentes = [];
let favoritos = banco.ler('qw_favs', []);

function candidatas() {
  const f = $('#busca').value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return CITACOES.filter((c) => (tema === 'todos' || c.tema === tema) && (!f || `${c.texto} ${c.autor}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(f)));
}
async function buscarApi() {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(API, { signal: ctrl.signal });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    return { id: `api-${d.id}`, texto: d.quote, autor: d.author, tema: '' };
  } finally { clearTimeout(t); }
}
async function proxima() {
  $('#proxima').disabled = true; $('#status').textContent = '';
  let c = null;
  if (fonte === 'api') {
    try { c = await buscarApi(); }
    catch { $('#status').textContent = 'Sem conexão com a API agora — mostrando uma citação da coleção em português.'; }
  }
  if (!c) {
    const lista = candidatas();
    if (!lista.length) { $('#status').textContent = 'Nenhuma citação com esse filtro.'; $('#proxima').disabled = false; return; }
    // evita repetir as últimas mostradas
    const novas = lista.filter((x) => !recentes.includes(x.id) && x.id !== atual?.id);
    const pool = novas.length ? novas : lista.filter((x) => x.id !== atual?.id).length ? lista.filter((x) => x.id !== atual?.id) : lista;
    c = pool[Math.floor(Math.random() * pool.length)];
    recentes = [c.id, ...recentes].slice(0, Math.min(10, Math.floor(lista.length / 2)));
  }
  await mostrar(c);
  $('#proxima').disabled = false;
}
async function mostrar(c) {
  const fig = $('#citacao');
  fig.classList.add('saindo');
  await new Promise((r) => setTimeout(r, 300));
  atual = c;
  $('#texto').textContent = c.texto; $('#autor').textContent = c.autor; $('#tema').textContent = c.tema ? TEMAS[c.tema] : '';
  const [a, b] = GRADIENTES[Math.floor(Math.random() * GRADIENTES.length)];
  document.body.style.setProperty('--a', a); document.body.style.setProperty('--b', b);
  marcarFav(); fig.classList.remove('saindo');
}

/* ---------- Favoritos e compartilhar ---------- */
const ehFav = (c) => c && favoritos.some((f) => f.texto === c.texto && f.autor === c.autor);
function marcarFav() { const f = ehFav(atual); $('#fav').setAttribute('aria-pressed', f); $('#fav').textContent = f ? '♥' : '♡'; $('#fav').setAttribute('aria-label', f ? 'Remover dos favoritos' : 'Favoritar'); }
function desenharFavs() {
  $('#n-fav').textContent = favoritos.length;
  $('#lista-fav').innerHTML = favoritos.length ? favoritos.map((f, i) => `<li><q>${escapar(f.texto)}</q><small><span>— ${escapar(f.autor)}</span><span><button data-ver="${i}">Mostrar</button><button data-tirar="${i}" aria-label="Remover dos favoritos">✕</button></span></small></li>`).join('') : '<li class="vazio">Toque no ♡ para guardar as citações que você gostar.</li>';
}
$('#fav').addEventListener('click', () => {
  if (!atual) return;
  if (ehFav(atual)) favoritos = favoritos.filter((f) => !(f.texto === atual.texto && f.autor === atual.autor));
  else { favoritos.unshift({ texto: atual.texto, autor: atual.autor, tema: atual.tema }); $('#fav').classList.remove('pulo'); void $('#fav').offsetWidth; $('#fav').classList.add('pulo'); }
  banco.salvar('qw_favs', favoritos); marcarFav(); desenharFavs();
});
$('#lista-fav').addEventListener('click', (e) => {
  const v = e.target.closest('[data-ver]'), t = e.target.closest('[data-tirar]');
  if (v) { mostrar(favoritos[+v.dataset.ver]); scrollTo({ top: 0, behavior: 'smooth' }); }
  if (t) { favoritos.splice(+t.dataset.tirar, 1); banco.salvar('qw_favs', favoritos); desenharFavs(); marcarFav(); }
});
$('#compartilhar').addEventListener('click', async () => {
  if (!atual) return;
  const txt = `“${atual.texto}” — ${atual.autor}`;
  if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(txt); toast('Citação copiada — cole onde quiser'); } catch { toast('Não foi possível copiar'); }
});

/* ---------- Filtros e fonte ---------- */
$('#temas').innerHTML = Object.entries(TEMAS).map(([id, n]) => `<button data-tema="${id}" aria-pressed="${id === tema}">${n}</button>`).join('');
$('#temas').addEventListener('click', (e) => { const b = e.target.closest('[data-tema]'); if (!b) return; tema = b.dataset.tema; $$('[data-tema]').forEach((x) => x.setAttribute('aria-pressed', x === b)); if (fonte === 'api') trocarFonte('pt'); else proxima(); });
let tBusca;
$('#busca').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(() => { if (fonte === 'api') trocarFonte('pt'); else proxima(); }, 350); });
function trocarFonte(f) {
  fonte = f; banco.salvar('qw_fonte', f);
  $$('[data-fonte]').forEach((b) => b.setAttribute('aria-checked', b.dataset.fonte === f));
  $$('#temas button').forEach((b) => { b.disabled = f === 'api'; });
  $('#busca').disabled = f === 'api'; $('#busca').placeholder = f === 'api' ? 'Filtros só na coleção em português' : 'Buscar autor ou palavra…';
  proxima();
}
$$('[data-fonte]').forEach((b) => b.addEventListener('click', () => trocarFonte(b.dataset.fonte)));
$('#proxima').addEventListener('click', proxima);
document.addEventListener('keydown', (e) => { if (e.key === ' ' && !e.target.matches('input, button')) { e.preventDefault(); proxima(); } });

let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 2200); }

desenharFavs();
trocarFonte(fonte);
