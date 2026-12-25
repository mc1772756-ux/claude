/* Diário do Pet — dados salvos no aparelho (IndexedDB; localStorage se o IndexedDB não abrir; fotos em outro banco) */
'use strict';

const CHAVE = 'diario-pet-v1';
const ESPECIES = { cao: { nome: 'Cão' }, gato: { nome: 'Gato' } };

/* ---------- Estado e armazenamento ---------- */
// Listas de registros (cada item tem id). A sincronização entre aparelhos usa esta lista.
const COLECOES = ['pets', 'pesos', 'racoes', 'saude', 'banhos', 'doencas', 'remedios', 'ecc', 'checagens', 'sintomas', 'consultas', 'gastos', 'agenda', 'mudancasRacao', 'cirurgias', 'passeios', 'contatos', 'suprimentos', 'lugares', 'cronicos', 'exames'];
// Coleções da casa (não pertencem a um pet): contatos, lugares, areia e tapete
const COLECOES_CASA = ['contatos', 'lugares', 'suprimentos'];
function estadoVazio() {
  const e = { versao: 1, petAtual: null, sync: { apagados: {}, donos: {} } };
  for (const k of COLECOES) e[k] = [];
  return e;
}
// Dados vindos de fora (backup, outro aparelho) entram em HTML: ids e fotos precisam ser seguros
const RE_ID_SEGURO = /^[A-Za-z0-9_-]{1,80}$/;
const ID_SEGURO = { test: (x) => typeof x === 'string' && RE_ID_SEGURO.test(x) }; // RegExp.test(undefined) aceitaria "undefined"
const RE_MARCA = /^\d{4}-\d{2}-\d{2}(\|[A-Za-z0-9:_-]{1,20})?$/; // 'data' ou 'data|horário/item'
const FOTO_SEGURA = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
function sanearEstado(e) {
  normalizarEstado(e);
  // registros antigos sem id ganham o mesmo id que ganhariam em qualquer aparelho
  if (typeof idDeterministico === 'function') {
    for (const k of COLECOES) for (const r of e[k]) if (r && typeof r === 'object' && r.id === undefined) r.id = idDeterministico(k, r);
  }
  e.pets = e.pets.filter((p) => p && typeof p === 'object' && ID_SEGURO.test(p.id) && typeof p.nome === 'string');
  for (const p of e.pets) {
    if (!ESPECIES[p.especie]) p.especie = 'cao';
    if (p.foto && !(typeof p.foto === 'string' && FOTO_SEGURA.test(p.foto))) delete p.foto;
    if (p.sacoDe && !ID_SEGURO.test(p.sacoDe)) delete p.sacoDe;
  }
  const petsOk = new Set(e.pets.map((p) => p.id));
  for (const k of COLECOES) {
    if (k === 'pets') continue;
    e[k] = e[k].filter((r) => r && typeof r === 'object' && (r.id === undefined || ID_SEGURO.test(r.id)) && (COLECOES_CASA.includes(k) ? !r.petId : petsOk.has(r.petId)));
    for (const r of e[k]) if (r.fotoId && !ID_SEGURO.test(r.fotoId)) delete r.fotoId;
    for (const r of e[k]) if (r.foto && !ID_SEGURO.test(r.foto)) delete r.foto;
  }
  // campos de lista fechada entram em HTML e em buscas por tabela
  for (const g of e.gastos) if (!Object.prototype.hasOwnProperty.call(CATEGORIAS, g.categoria)) g.categoria = 'outros';
  // tipo desconhecido (ex.: versão mais nova do app): não descarta, guarda como vacina e anota
  for (const r of e.saude) {
    if (Object.prototype.hasOwnProperty.call(TIPOS, r.tipo)) continue;
    r.obs = [r.obs, `(tipo original: ${String(r.tipo || '?').slice(0, 30)})`].filter(Boolean).join(' ');
    r.tipo = 'vacina';
    if (typeof r.nome !== 'string') r.nome = '?';
  }
  for (const sx of e.sintomas) { if (!Object.prototype.hasOwnProperty.call(SINTOMAS, sx.tipo)) sx.tipo = 'outro'; if (typeof sx.doencaId !== 'string') sx.doencaId = ''; }
  sanearNovos(e);
  if (e.petAtual && !petsOk.has(e.petAtual)) e.petAtual = e.pets[0]?.id || null;
  return e;
}
// Coleções novas (contatos, lugares, areia/tapete, passeios, cirurgias, doença crônica, exames):
// dados de outro aparelho ou de backup podem vir com tipos errados. Corrige ou descarta antes de ir para a tela.
function sanearNovos(e) {
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  const iso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const txt = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
  const um = (v, lista, padrao) => (lista.includes(v) ? v : padrao);
  for (const p of e.pets) {
    p.cronicas = Array.isArray(p.cronicas) ? p.cronicas.filter((k) => ['diabetes', 'renal', 'cardiaco'].includes(k)) : [];
    if (p.cor !== undefined && !(typeof p.cor === 'string' && /^[a-z-]{0,20}$/.test(p.cor))) p.cor = '';
    if (p.porte !== undefined) p.porte = um(p.porte, ['', 'mini', 'pequeno', 'medio', 'grande', 'gigante'], '');
  }
  // coleções antigas: datas, números e horários usados em contas (texto em formato errado derruba as telas)
  for (const p of e.pets) {
    if (p.nascimento && !iso(p.nascimento)) { p.nascimento = ''; p.nascAprox = false; }
    if (typeof p.raca !== 'string') p.raca = '';
    p.nome = p.nome.slice(0, 60);
    if (p.icone && !(typeof p.icone === 'string' && /^[a-z-]{1,40}$/.test(p.icone))) p.icone = '';
  }
  e.pesos = e.pesos.filter((r) => iso(r.data) && num(r.kg) > 0);
  for (const r of e.pesos) r.kg = num(r.kg);
  for (const k of ['saude', 'banhos', 'sintomas', 'consultas', 'agenda', 'mudancasRacao', 'ecc', 'checagens']) e[k] = e[k].filter((r) => iso(r.data));
  // avaliação de ECC: escore de 1 a 9 e números (entram em contas e na tela)
  e.ecc = e.ecc.filter((r) => Number.isInteger(num(r.escore)) && num(r.escore) >= 1 && num(r.escore) <= 9);
  for (const r of e.ecc) { r.escore = num(r.escore); for (const k of ['peso', 'pesoIdeal', 'kcalMeta', 'gMeta']) if (r[k] != null) r[k] = num(r[k]); }
  for (const r of e.saude) { if (r.proxima && !iso(r.proxima)) r.proxima = ''; if (typeof r.nome !== 'string') r.nome = '?'; }
  for (const c of e.consultas) {
    if (c.retorno && !iso(c.retorno)) c.retorno = '';
    if (!['consulta', 'retorno', 'exame', 'vacinacao', 'cirurgia', 'emergencia'].includes(c.tipo)) c.tipo = 'consulta';
    if (c.valor != null && num(c.valor) === null) c.valor = null; else if (c.valor != null) c.valor = num(c.valor);
  }
  const hhmm = (h) => typeof h === 'string' && /^\d{2}:\d{2}$/.test(h);
  for (const s of e.sintomas) { if (!['leve', 'moderada', 'forte'].includes(s.intensidade)) s.intensidade = 'leve'; if (s.hora && !hhmm(s.hora)) s.hora = ''; }
  for (const c of e.agenda) { if (c.hora && !hhmm(c.hora)) c.hora = ''; if (c.ate && !iso(c.ate)) c.ate = ''; if (c.feitos && !Array.isArray(c.feitos)) c.feitos = []; sanearMarcas(c); }
  e.gastos = e.gastos.filter((g) => iso(g.data) && num(g.valor) !== null);
  for (const g of e.gastos) { g.valor = num(g.valor); if (g.loja !== undefined) g.loja = txt(g.loja, 40); }
  e.remedios = e.remedios.filter((r) => typeof r.nome === 'string' && iso(r.inicio));
  for (const r of e.remedios) {
    if (r.fim && !iso(r.fim)) r.fim = '';
    r.horas = Array.isArray(r.horas) ? r.horas.filter((h) => typeof h === 'string' && /^\d{2}:\d{2}$/.test(h)) : [];
    sanearMarcas(r);
    if (r.dadas && (typeof r.dadas !== 'object' || Array.isArray(r.dadas))) r.dadas = {};
  }
  // uma ração por pet: dois celulares que cadastraram a ração do mesmo pet ficam com a mais recente
  const racaoPorPet = new Map();
  for (const r of e.racoes) {
    const ant = racaoPorPet.get(r.petId);
    const quando = (x) => Math.max(x._m || 0, Date.parse(x.atualizado || '') || 0, x.criado || 0);
    if (!ant || quando(r) >= quando(ant)) racaoPorPet.set(r.petId, r);
  }
  e.racoes = e.racoes.filter((r) => racaoPorPet.get(r.petId) === r);
  for (const r of e.racoes) r.refeicoes = r.refeicoes.filter((x) => x && typeof x === 'object' && num(x.g) !== null).map((x) => ({ ...x, g: num(x.g), hora: typeof x.hora === 'string' && /^\d{2}:\d{2}$/.test(x.hora) ? x.hora : '' }));
  e.contatos = e.contatos.filter((c) => typeof c.nome === 'string');
  for (const c of e.contatos) { c.tipo = um(c.tipo, ['veterinario', 'emergencia', 'clinica', 'petshop', 'banho', 'hotel', 'cuidador', 'outro'], 'outro'); c.tel = txt(c.tel, 30); c.obs = txt(c.obs); }
  e.lugares = e.lugares.filter((l) => typeof l.nome === 'string');
  for (const l of e.lugares) {
    l.tipo = um(l.tipo, ['veterinario', 'emergencia', 'petshop', 'banho', 'parque', 'praia', 'hotel', 'restaurante', 'outro'], 'outro');
    l.estrelas = Math.min(5, Math.max(0, Math.round(num(l.estrelas) || 0)));
    l.lat = num(l.lat); l.lng = num(l.lng);
    if (l.lat === null || l.lng === null || Math.abs(l.lat) > 90 || Math.abs(l.lng) > 180) { l.lat = null; l.lng = null; }
    l.endereco = txt(l.endereco); l.nota = txt(l.nota);
  }
  e.suprimentos = e.suprimentos.filter((x) => ['areia', 'tapete'].includes(x.tipo) && iso(x.data) && num(x.qtd) > 0);
  for (const x of e.suprimentos) { x.qtd = num(x.qtd); x.preco = num(x.preco) || 0; x.petIds = Array.isArray(x.petIds) ? x.petIds.filter((id) => ID_SEGURO.test(id)) : []; }
  e.passeios = e.passeios.filter((x) => iso(x.data) && num(x.min) > 0);
  for (const x of e.passeios) { x.min = Math.min(600, num(x.min)); x.local = txt(x.local, 60); }
  e.cirurgias = e.cirurgias.filter((c) => iso(c.data));
  for (const c of e.cirurgias) {
    c.tipo = um(c.tipo, ['castracao', 'dental', 'pele', 'outra'], 'outra');
    c.pontos = um(c.pontos, ['retirar', 'absorvivel', 'sem'], 'retirar');
    if (c.retorno && !iso(c.retorno)) c.retorno = '';
    if (!c.dias || typeof c.dias !== 'object' || Array.isArray(c.dias)) c.dias = {};
    for (const [d, v] of Object.entries(c.dias)) if (!iso(d) || !Array.isArray(v)) delete c.dias[d];
    c.obs = txt(c.obs);
    sanearMarcas(c);
  }
  e.cronicos = e.cronicos.filter((r) => ['diabetes', 'renal', 'cardiaco'].includes(r.tipo) && iso(r.data));
  for (const r of e.cronicos) {
    for (const k of ['glicemia', 'insulina', 'agua', 'creatinina', 'sdma', 'fosforo', 'frpm']) if (r[k] !== undefined) { const v = num(r[k]); if (v === null) delete r[k]; else r[k] = v; }
    if (r.hora && !/^\d{2}:\d{2}$/.test(r.hora)) r.hora = '';
  }
  e.exames = e.exames.filter((x) => iso(x.data) && Array.isArray(x.itens));
  for (const x of e.exames) x.itens = x.itens.filter((it) => it && typeof it === 'object' && num(it.valor) !== null).map((it) => ({ ...it, valor: num(it.valor), min: num(it.min) ?? 0, max: num(it.max) ?? 0, nome: txt(it.nome, 40), un: txt(it.un, 20), chave: txt(it.chave, 20) }));
}
// Quando cada dose/item foi marcado (+) ou desmarcado (-): usado para juntar dois celulares
function sanearMarcas(r) {
  if (r.marcas === undefined) return;
  if (!r.marcas || typeof r.marcas !== 'object' || Array.isArray(r.marcas)) { delete r.marcas; return; }
  for (const [c, t] of Object.entries(r.marcas)) if (!RE_MARCA.test(c) || !Number.isFinite(t)) delete r.marcas[c];
}
function normalizarEstado(e) {
  for (const k of COLECOES) if (!Array.isArray(e[k])) e[k] = [];
  // ração sem lista de refeições (backup antigo ou importado): evita erro em todas as telas
  for (const r of e.racoes) if (r && !Array.isArray(r.refeicoes)) r.refeicoes = [];
  if (!e.sync || typeof e.sync !== 'object') e.sync = {};
  if (!e.sync.apagados || typeof e.sync.apagados !== 'object') e.sync.apagados = {};
  if (!e.sync.donos || typeof e.sync.donos !== 'object') e.sync.donos = {};
  return e;
}

/* ---------- Onde os dados ficam ----------
   'idb': IndexedDB (aberto em js/inicio.js antes deste arquivo), um registro por coleção + "meta".
   'ls': localStorage (só quando o IndexedDB não abre), um texto JSON com tudo, como antes. */
let modoDados = typeof DADOS_INICIAIS === 'object' && DADOS_INICIAIS ? 'idb' : 'ls';
let ultimoGravado = {};   // chave -> texto já gravado no banco: cada mudança regrava só o que mudou
let migrarDoLS = false;   // 1ª abertura com o banco: leva os dados do localStorage para ele
let gravacaoBloqueada = false; // os dados estão no banco, mas ele não abriu agora: não grava em outro lugar
const lerLSSeguro = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };

function ajustarLegado(e) {
  // Castração passou a ficar no cadastro do pet (antes só na calculadora ECC)
  for (const p of e.pets) if (p && p.castrado === undefined && typeof p.nutri?.castrado === 'boolean') p.castrado = p.nutri.castrado;
  return e;
}
// Estado -> registros do banco ({ meta, pets, pesos, ... } como texto JSON)
function partesDoEstado(e) {
  const meta = {};
  for (const [k, v] of Object.entries(e)) if (!COLECOES.includes(k)) meta[k] = v;
  const out = { meta: JSON.stringify(meta) };
  for (const k of COLECOES) out[k] = JSON.stringify(e[k] || []);
  return out;
}
function carregarDoBanco(d) {
  const e = estadoVazio();
  const ruins = {};
  for (const [k, txt] of Object.entries(d)) {
    if (k !== 'meta' && !COLECOES.includes(k)) continue; // chave de versão mais nova ou cópia: não mexe
    try {
      const v = JSON.parse(txt);
      if (k === 'meta') { if (v && typeof v === 'object') Object.assign(e, v); } else e[k] = v;
    } catch (err) { ruins[k] = txt; }
  }
  ultimoGravado = {};
  for (const k of ['meta', ...COLECOES]) if (typeof d[k] === 'string' && !(k in ruins)) ultimoGravado[k] = d[k];
  if (Object.keys(ruins).length) {
    // Não deixa o próximo salvar apagar o que não deu para ler: guarda uma cópia antes
    const bruto = JSON.stringify(ruins);
    BANCO.gravar({ ['danificado-' + Date.now()]: bruto }).catch(() => {});
    dadosDanificados = { chave: 'banco', bruto };
  }
  return ajustarLegado(normalizarEstado(e));
}
function carregarDoLS() {
  let bruto = null;
  try {
    bruto = localStorage.getItem(CHAVE);
    if (!bruto) return estadoVazio();
    return ajustarLegado(normalizarEstado(Object.assign(estadoVazio(), JSON.parse(bruto))));
  } catch (e) {
    console.warn('Falha ao ler dados salvos', e);
    // Não deixa o próximo salvar apagar os dados ilegíveis: guarda uma cópia antes
    if (bruto) {
      const chaveCopia = CHAVE + '-copia-' + Date.now();
      try { localStorage.setItem(chaveCopia, bruto); } catch (err) { /* sem espaço: segue */ }
      dadosDanificados = { chave: chaveCopia, bruto };
    }
    return estadoVazio();
  }
}
// Anota (fora do banco) que os dados moram no IndexedDB: se um dia ele não abrir, o app avisa em vez de parecer vazio
let usoDoBancoMarcado = false;
function marcarUsoDoBanco() {
  if (usoDoBancoMarcado) return;
  try { localStorage.setItem('diario-pet-banco', 'idb'); usoDoBancoMarcado = true; } catch (e) { /* sem localStorage */ }
}
function carregar() {
  if (modoDados === 'idb') {
    if (Object.keys(DADOS_INICIAIS).some((k) => k === 'meta' || COLECOES.includes(k))) { marcarUsoDoBanco(); return carregarDoBanco(DADOS_INICIAIS); }
    // Banco vazio: primeira vez nesta versão. Traz o que estava no localStorage.
    if (lerLSSeguro(CHAVE)) migrarDoLS = true;
    return carregarDoLS();
  }
  // Sem banco agora, mas os dados moram nele: não grava em outro lugar (o que fosse salvo sumiria depois)
  if (lerLSSeguro('diario-pet-banco') === 'idb') { gravacaoBloqueada = true; return estadoVazio(); }
  return carregarDoLS();
}

let dadosDanificados = null; // { chave, bruto }: dados salvos que não puderam ser lidos (avisa e oferece baixar)
let estado = carregar();

// Avisa as outras abas/janelas abertas do app que os dados mudaram
const canalDados = 'BroadcastChannel' in window ? new BroadcastChannel('diario-pet-dados') : null;
function mudouDeFora(antes) { window.dispatchEvent(new CustomEvent('diario-pet-externo', { detail: { antes } })); }
if (canalDados) {
  canalDados.onmessage = async () => {
    if (modoDados !== 'idb') return;
    try {
      const d = await BANCO.lerTudo();
      const antes = estado.petAtual;
      estado = carregarDoBanco(d);
      mudouDeFora(antes);
    } catch (e) { console.warn('dados de outra aba', e); }
  };
}
window.addEventListener('storage', (ev) => {
  if (modoDados !== 'ls' || ev.key !== CHAVE) return;
  const antes = estado.petAtual;
  estado = carregarDoLS();
  mudouDeFora(antes);
});

function avisoArmazenamento(e) {
  const av = document.getElementById('aviso-armazenamento');
  if (!av) return;
  const cheio = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
  av.dataset.cheio = cheio ? '1' : '';
  av.textContent = cheio
    ? 'O espaço deste aparelho para o app acabou e a última mudança NÃO foi salva. Faça um backup agora (Configurações) e apague fotos ou registros antigos que não precisa mais.'
    : gravacaoBloqueada
      ? 'Não consegui abrir os dados guardados agora, então as mudanças NÃO estão sendo salvas. Feche o app por completo e abra de novo.'
      : 'Não foi possível salvar neste navegador (modo anônimo ou armazenamento bloqueado). Os dados serão perdidos ao fechar.';
  av.hidden = false;
}
function gravouBem() {
  const av = document.getElementById('aviso-armazenamento');
  if (av && !dadosDanificados) { av.dataset.cheio = ''; av.hidden = true; } // salvou: some o aviso de erro anterior
}

// Leva os dados do localStorage para o banco (uma vez). Depois do banco confirmar, tira do localStorage
// (guarda uma cópia com outro nome, por segurança).
if (migrarDoLS) {
  const partes = partesDoEstado(estado);
  ultimoGravado = { ...partes };
  BANCO.gravar(partes).then(() => {
    const bruto = lerLSSeguro(CHAVE);
    try {
      localStorage.removeItem(CHAVE);
      localStorage.setItem('diario-pet-banco', 'idb');
      if (bruto) localStorage.setItem(CHAVE + '-antes-do-banco', bruto);
    } catch (e) { /* sem espaço para a cópia: os dados já estão no banco */ }
  }).catch((e) => {
    console.warn('Não deu para levar os dados ao IndexedDB; seguindo no localStorage', e);
    modoDados = 'ls';
    ultimoGravado = {};
  });
}
if (gravacaoBloqueada) setTimeout(() => avisoArmazenamento(null), 0);

// Limite do localStorage: cerca de 5 MB. Avisa antes de chegar lá (só sem o banco).
const LIMITE_AVISO = 4e6;
function salvar() {
  const av = document.getElementById('aviso-armazenamento');
  if (gravacaoBloqueada) { avisoArmazenamento(null); return; }
  try {
    if (typeof carimbarMudancas === 'function') carimbarMudancas();
    if (modoDados === 'idb') {
      const partes = partesDoEstado(estado);
      const mudou = {};
      for (const [k, txt] of Object.entries(partes)) if (ultimoGravado[k] !== txt) mudou[k] = txt;
      if (Object.keys(mudou).length) {
        Object.assign(ultimoGravado, mudou);
        BANCO.gravar(mudou).then(() => {
          if (!migrarDoLS) marcarUsoDoBanco();
          gravouBem();
          if (canalDados) canalDados.postMessage('mudou');
        }).catch((e) => {
          for (const [k, txt] of Object.entries(mudou)) if (ultimoGravado[k] === txt) delete ultimoGravado[k]; // tenta de novo na próxima
          avisoArmazenamento(e);
        });
      }
    } else {
      const json = JSON.stringify(estado);
      localStorage.setItem(CHAVE, json);
      gravouBem();
      if (av && !dadosDanificados && json.length >= LIMITE_AVISO) {
        av.hidden = false;
        av.textContent = `Os dados do app estão perto do limite deste navegador (${(json.length / 1e6).toFixed(1).replace('.', ',')} MB de ~5 MB). Faça um backup (Configurações) para não correr risco.`;
      }
    }
    if (typeof aposSalvar === 'function') aposSalvar();
  } catch (e) {
    avisoArmazenamento(e);
  }
}

// Dados salvos ilegíveis: avisa e oferece baixar a cópia (para recuperar com um backup ou com ajuda)
if (dadosDanificados) {
  const av = document.getElementById('aviso-armazenamento');
  if (av) {
    av.innerHTML = 'Os dados salvos neste aparelho estavam danificados e não puderam ser abertos. Uma cópia foi guardada. '
      + '<button type="button" class="btn pequeno" id="btn-baixar-danificados">Baixar a cópia</button> Se tiver um backup, importe em Configurações.';
    av.hidden = false;
    av.dataset.cheio = '1'; // não some no próximo salvar
    av.querySelector('#btn-baixar-danificados').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([dadosDanificados.bruto], { type: 'application/json' }));
      a.download = 'diario-do-pet-dados-danificados.json';
      document.body.appendChild(a); a.click(); a.remove();
    });
  }
}

const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const $ = (sel) => document.querySelector(sel);
// Ações menos usadas de um item ficam atrás de um botão "⋯"
function menuAcoes(html) {
  if (!String(html).trim()) return '';
  return `<details class="menu-acoes"><summary class="btn pequeno" aria-label="Mais ações" title="Mais ações">⋯</summary><div class="menu-acoes-lista">${html}</div></details>`;
}
// Um menu aberto por vez; toque fora fecha
document.addEventListener('click', (ev) => {
  const aqui = ev.target.closest('details.menu-acoes');
  document.querySelectorAll('details.menu-acoes[open]').forEach((d) => { if (d !== aqui) d.open = false; });
});
// Abre os <details> em volta do elemento (formulários recolhidos) e rola até ele
function abrirAte(el, bloco = 'start') {
  if (typeof el === 'string') el = $(el);
  if (!el) return null;
  for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
  el.scrollIntoView({ behavior: 'smooth', block: bloco });
  return el;
}

// Confirmação no próprio botão: o 1º toque pede confirmação, o 2º executa.
// (Evita confirm(), que é bloqueado em alguns visualizadores.)
function pedeConfirmacao(btn, texto = 'Confirmar?') {
  if (btn.dataset.confirmando === '1') return true;
  btn.dataset.confirmando = '1';
  btn.dataset.textoOriginal = btn.textContent;
  btn.textContent = texto;
  btn.classList.add('confirmando');
  setTimeout(() => {
    if (!btn.isConnected) return;
    btn.dataset.confirmando = '';
    btn.textContent = btn.dataset.textoOriginal;
    btn.classList.remove('confirmando');
  }, 4000);
  return false;
}

/* ---------- Datas e números ---------- */
// Date → 'AAAA-MM-DD' no fuso local
function paraISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const hojeISO = () => paraISO(new Date());
// Converte 'AAAA-MM-DD' para Date local (sem deslocamento de fuso)
function dataLocal(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}
function fmtData(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '—'; // registro antigo ou importado sem data: não derruba a tela
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
function fmtDataCurta(iso) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a.slice(2)}`;
}
// Formatadores reaproveitados: criar um Intl.NumberFormat a cada número (toLocaleString) é lento
const FORMATOS = new Map();
function formato(chave, opcoes) {
  let f = FORMATOS.get(chave);
  if (!f) { f = new Intl.NumberFormat('pt-BR', opcoes); FORMATOS.set(chave, f); }
  return f;
}
const fmtNum = (n, casas = 2) => formato('n' + casas, { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(n);
// Listas longas: desenha 60 itens por vez ("Mostrar mais"), para não pesar no celular
const PASSO_LISTA = 60;
const limitesListas = {};
function listaLimitada(chave, itens, render) {
  const lim = limitesListas[chave] || PASSO_LISTA;
  let html = itens.slice(0, lim).map(render).join('');
  const resto = itens.length - lim;
  if (resto > 0) html += `<li class="mais-itens"><button type="button" class="btn pequeno" data-mais-lista="${chave}">Mostrar mais ${Math.min(PASSO_LISTA, resto)} (faltam ${resto})</button></li>`;
  return html;
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-mais-lista]');
  if (!b) return;
  limitesListas[b.dataset.maisLista] = (limitesListas[b.dataset.maisLista] || PASSO_LISTA) + PASSO_LISTA;
  renderTudo();
});
const fmtInt = (n) => formato('int', { maximumFractionDigits: 0 }).format(Math.round(n));
const fmtKg = (n) => fmtNum(n) + ' kg';
function lerNumero(txt) {
  const limpo = String(txt).trim().replace(/\s*(kg|g)\.?$/i, '').replace(/\s/g, '').replace(',', '.');
  const n = limpo === '' ? NaN : Number(limpo);
  return Number.isFinite(n) ? n : NaN;
}
function vazioIlustrado(icone, texto, botao, alvo) {
  const gato = (typeof petAtual === 'function' && petAtual()?.especie) === 'gato';
  const orelhas = gato ? '<path d="M45 42l1-17 13 10M75 42l-1-17-13 10"/>' : '<path d="M43 38c-9-3-13 9-9 19 3 4 8 2 10-3M77 38c9-3 13 9 9 19-3 4-8 2-10-3"/>';
  const bigodes = gato ? '<path d="M38 55h10M38 59l10-2M82 55H72M82 59l-10-2"/>' : '';
  return `<div class="vazio-ilustrado">
    <svg viewBox="0 0 120 92" aria-hidden="true" focusable="false">
      <circle cx="60" cy="48" r="40" class="vz-fundo"/>
      <g class="vz-traco">${orelhas}<ellipse cx="60" cy="51" rx="20" ry="18" class="vz-cabeca"/>${bigodes}<path d="M60 58v3M55.5 62c2.5 2.5 6.5 2.5 9 0"/></g>
      <circle cx="53" cy="48" r="2.2" class="vz-olho"/><circle cx="67" cy="48" r="2.2" class="vz-olho"/><ellipse cx="60" cy="55.5" rx="3.6" ry="2.6" class="vz-olho"/>
      <circle cx="88" cy="68" r="14" class="vz-selo"/>
      <svg x="79" y="59" width="18" height="18" viewBox="0 0 24 24" class="vz-ic">${(typeof IC !== 'undefined' && IC[icone]) || ''}</svg>
    </svg>
    <p>${texto}</p>
    ${botao ? `<button type="button" class="btn pequeno primario" data-vazio-ir="${alvo}">${botao}</button>` : ''}
  </div>`;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function diasEntre(isoA, isoB) {
  return Math.round((dataLocal(isoB) - dataLocal(isoA)) / 864e5);
}
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Idade a partir da data de nascimento: "3 anos e 2 meses", "5 meses", "12 dias"
function idadeTexto(nasc, ref = hojeISO()) {
  if (!nasc) return '';
  const [a1, m1, d1] = nasc.split('-').map(Number);
  const [a2, m2, d2] = ref.split('-').map(Number);
  const meses = (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (meses < 0) return '';
  if (meses === 0) return plural(diasEntre(nasc, ref), 'dia', 'dias');
  const anos = Math.floor(meses / 12), resto = meses % 12;
  if (!anos) return plural(resto, 'mês', 'meses');
  return plural(anos, 'ano', 'anos') + (resto ? ' e ' + plural(resto, 'mês', 'meses') : '');
}
function idadeDoPet(p) {
  const t = idadeTexto(p.nascimento);
  return t ? (p.nascAprox ? '≈ ' : '') + t : '';
}
// Data de nascimento estimada a partir de anos/meses informados hoje
function nascimentoEstimado(anos, meses) {
  const hoje = new Date();
  const alvo = new Date(hoje.getFullYear(), hoje.getMonth() - (anos * 12 + meses), 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(hoje.getDate(), ultimo));
  return paraISO(alvo);
}

/* ---------- Sexo e castração ---------- */
const SEXOS = { macho: { nome: 'Macho', simb: '♂' }, femea: { nome: 'Fêmea', simb: '♀' } };
const oa = (p) => (p?.sexo === 'femea' ? 'a' : p?.sexo === 'macho' ? 'o' : 'o(a)'); // castrad${oa(p)}
function sexoTexto(p) {
  if (!SEXOS[p?.sexo]) return '';
  const c = p.castrado === true ? ` · castrad${oa(p)}` : p.castrado === false ? ` · não castrad${oa(p)}` : '';
  return `${SEXOS[p.sexo].simb} ${SEXOS[p.sexo].nome}${c}`;
}
const femeaInteira = (p) => p?.sexo === 'femea' && p.castrado !== true;
function sexoDoForm() { return document.querySelector('input[name="pet-sexo"]:checked')?.value || ''; }
function atualizarRotuloCastrado() {
  const s = sexoDoForm();
  $('#pet-castrado-rot').textContent = s === 'femea' ? 'Castrada?' : s === 'macho' ? 'Castrado?' : 'Castrado(a)?';
}
document.querySelectorAll('input[name="pet-sexo"]').forEach((el) => el.addEventListener('change', atualizarRotuloCastrado));

/* ---------- Pets ---------- */
function petAtual() {
  return estado.pets.find((p) => p.id === estado.petAtual) || null;
}

function renderSeletorPet() {
  const sel = $('#pet-atual');
  if (!estado.pets.length) {
    sel.innerHTML = '<option value="">Nenhum pet</option>';
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  sel.innerHTML = estado.pets.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  sel.value = estado.petAtual;
  // Ponto vermelho: o pet escolhido tem algo atrasado (a lista fica na aba Agenda)
  const p = petAtual();
  const n = p ? avisosDoPet(p.id).filter((a) => a.nivel === 'atrasada').length : 0;
  $('#pet-ponto').hidden = !n;
  $('#pet-ponto-txt').textContent = n ? `${p.nome} tem ${n === 1 ? '1 item atrasado' : n + ' itens atrasados'}: veja na aba Agenda.` : '';
}

function renderListaPets() {
  const ul = $('#lista-pets');
  if (!estado.pets.length) {
    ul.innerHTML = '<li class="vazio">Nenhum pet cadastrado.</li>';
    return;
  }
  ul.innerHTML = estado.pets
    .map((p) => `
      <li>
        <span class="avatar pequeno" aria-hidden="true">${avatarHTML(p, 36)}</span>
        <div class="info">
          <div class="principal">${esc(p.nome)}</div>
          <div class="secundario">${ESPECIES[p.especie].nome}${SEXOS[p.sexo] ? ' · ' + SEXOS[p.sexo].nome.toLowerCase() : ''}${p.raca ? ' · ' + esc(p.raca) : ''}${idadeDoPet(p) ? ' · ' + idadeDoPet(p) : ''}</div>
        </div>
        <button type="button" class="btn pequeno" data-editar-pet="${p.id}">Editar</button>
        <button type="button" class="btn pequeno perigo" data-remover-pet="${p.id}">Excluir</button>
      </li>`)
    .join('');
}

function abrirPainelPets() {
  if ($('#painel-config')) $('#painel-config').hidden = true;
  $('#painel-pets').hidden = false;
  limparFormPet();
  renderListaPets();
  $('#painel-pets').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function fecharPainelPets() {
  $('#painel-pets').hidden = true;
}

function limparFormPet() {
  $('#form-pet').reset();
  $('#pet-id').value = '';
  $('#form-pet-titulo').textContent = 'Adicionar pet';
  $('#btn-salvar-pet').textContent = 'Adicionar';
  $('#btn-cancelar-pet').hidden = true;
  $('#pet-erro').hidden = true;
  atualizarSugestoesRaca();
  fotoForm = '';
  iconeForm = '';
  corForm = '';
  atualizarPreviaAvatar();
  atualizarRotuloCastrado();
  if (typeof renderCoresPet === 'function') renderCoresPet();
}

function editarPet(id) {
  const p = estado.pets.find((x) => x.id === id);
  if (!p) return;
  $('#pet-id').value = p.id;
  $('#pet-nome').value = p.nome;
  $('#pet-especie').value = p.especie;
  $('#pet-raca').value = p.raca || '';
  document.querySelectorAll('input[name="pet-sexo"]').forEach((el) => { el.checked = el.value === p.sexo; });
  $('#pet-castrado').value = p.castrado === true ? 'sim' : p.castrado === false ? 'nao' : '';
  atualizarRotuloCastrado();
  atualizarSugestoesRaca();
  fotoForm = p.foto || '';
  iconeForm = p.icone || '';
  corForm = p.cor || '';
  $('#pet-porte').value = p.porte || '';
  atualizarPreviaAvatar();
  if (typeof renderCoresPet === 'function') renderCoresPet();
  $('#pet-nasc').value = p.nascimento || '';
  $('#pet-idade-anos').value = '';
  $('#pet-idade-meses').value = '';
  $('#form-pet-titulo').textContent = `Editar ${p.nome}`;
  $('#btn-salvar-pet').textContent = 'Salvar alterações';
  $('#btn-cancelar-pet').hidden = false;
  $('#pet-nome').focus();
}

function removerPet(id, btn) {
  const p = estado.pets.find((x) => x.id === id);
  if (!p) return;
  if (!pedeConfirmacao(btn, 'Apagar tudo?')) return;
  if ($('#pet-id').value === id) limparFormPet();
  for (const r of [...estado.sintomas, ...estado.consultas, ...estado.gastos]) if (r.petId === id && r.fotoId) FotosDB.apagar(r.fotoId);
  const seguidores = estado.pets.filter((x) => x.sacoDe === id);
  if (seguidores.length) {
    const novoDono = seguidores[0];
    delete novoDono.sacoDe;
    if (p.saco) novoDono.saco = p.saco;
    for (const x of seguidores.slice(1)) x.sacoDe = novoDono.id;
  }
  estado.pets = estado.pets.filter((x) => x.id !== id);
  for (const k of ['pesos', 'racoes', 'saude', 'banhos', 'doencas', 'remedios', 'ecc', 'checagens', 'sintomas', 'consultas', 'gastos', 'agenda', 'mudancasRacao', 'cirurgias', 'passeios', 'cronicos', 'exames']) estado[k] = estado[k].filter((r) => r.petId !== id);
  const eraAtual = estado.petAtual === id;
  if (eraAtual) estado.petAtual = estado.pets[0]?.id || null;
  salvar();
  if (eraAtual) aoTrocarPet(); else renderTudo();
  renderListaPets();
}

$('#form-pet').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const nome = $('#pet-nome').value.trim();
  const especie = $('#pet-especie').value;
  const raca = $('#pet-raca').value.trim();
  const erro = $('#pet-erro');
  if (!nome) { erro.textContent = 'Informe o nome do pet.'; erro.hidden = false; return; }
  if (!ESPECIES[especie]) { erro.textContent = 'Escolha cão ou gato.'; erro.hidden = false; return; }
  const sexo = sexoDoForm();
  if (!SEXOS[sexo]) { erro.textContent = 'Escolha se é macho ou fêmea.'; erro.hidden = false; return; }
  const castradoTxt = $('#pet-castrado').value;
  const castrado = castradoTxt === 'sim' ? true : castradoTxt === 'nao' ? false : undefined;
  // Idade: anos/meses aproximados têm prioridade se preenchidos; senão, a data exata
  let nascimento = $('#pet-nasc').value || '';
  let nascAprox = false;
  const anosTxt = $('#pet-idade-anos').value.trim(), mesesTxt = $('#pet-idade-meses').value.trim();
  if ($('#pet-idade-anos').validity.badInput || $('#pet-idade-meses').validity.badInput) {
    erro.textContent = 'Idade aproximada: use só números inteiros (ex.: 3 anos e 2 meses).'; erro.hidden = false; return;
  }
  if (anosTxt || mesesTxt) {
    const anos = anosTxt ? Number(anosTxt) : 0, meses = mesesTxt ? Number(mesesTxt) : 0;
    if (!Number.isInteger(anos) || !Number.isInteger(meses) || anos < 0 || anos > 30 || meses < 0 || meses > 11) {
      erro.textContent = 'Idade aproximada: anos de 0 a 30 e meses de 0 a 11.'; erro.hidden = false; return;
    }
    if (anos === 0 && meses === 0) {
      erro.textContent = 'Com menos de 1 mês, informe a data de nascimento.'; erro.hidden = false; return;
    }
    nascimento = nascimentoEstimado(anos, meses);
    nascAprox = true;
  } else if (nascimento) {
    if (nascimento > hojeISO()) { erro.textContent = 'A data de nascimento não pode estar no futuro.'; erro.hidden = false; return; }
    const antigo = estado.pets.find((p) => p.id === $('#pet-id').value);
    nascAprox = !!(antigo && antigo.nascAprox && antigo.nascimento === nascimento);
  }
  const id = $('#pet-id').value;
  const existente = id && estado.pets.find((p) => p.id === id);
  if (id && !existente) { limparFormPet(); erro.textContent = 'Este pet foi excluído. Cadastre de novo, se quiser.'; erro.hidden = false; return; }
  if (existente) {
    if (existente.raca !== raca || existente.especie !== especie) existente.racaGuia = '';
    Object.assign(existente, { nome, especie, raca, sexo, castrado, nascimento, nascAprox, foto: fotoForm, icone: iconeForm, cor: corForm, porte: $('#pet-porte').value });
    if (castrado !== undefined && existente.nutri) existente.nutri.castrado = castrado;
  } else {
    const p = { id: novoId(), nome, especie, raca, sexo, castrado, nascimento, nascAprox, foto: fotoForm, icone: iconeForm, cor: corForm, porte: $('#pet-porte').value };
    estado.pets.push(p);
    estado.petAtual = p.id;
  }
  salvar();
  limparFormPet();
  renderTudo();
  renderListaPets();
  if (!id) { fecharPainelPets(); aoTrocarPet(); }
  else if (id === estado.petAtual) { preencherFormEcc(); if (!$('#sintoma-id').value) limparFormSintoma(); }
});

$('#lista-pets').addEventListener('click', (ev) => {
  const ed = ev.target.closest('[data-editar-pet]');
  const rm = ev.target.closest('[data-remover-pet]');
  if (ed) editarPet(ed.dataset.editarPet);
  if (rm) removerPet(rm.dataset.removerPet, rm);
});
$('#btn-cancelar-pet').addEventListener('click', limparFormPet);
$('#btn-pets').addEventListener('click', () => ($('#painel-pets').hidden ? abrirPainelPets() : fecharPainelPets()));
function abrirConfig() {
  fecharPainelPets();
  $('#painel-config').hidden = false;
  renderCores();
  if (typeof renderConfigNotif === 'function') renderConfigNotif();
  $('#painel-config').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function fecharConfig() { $('#painel-config').hidden = true; }
$('#btn-config').addEventListener('click', () => ($('#painel-config').hidden ? abrirConfig() : fecharConfig()));
$('#btn-fechar-config').addEventListener('click', fecharConfig);
$('#btn-fechar-pets').addEventListener('click', fecharPainelPets);
$('#btn-primeiro-pet').addEventListener('click', abrirPainelPets);
$('#pet-atual').addEventListener('change', (ev) => {
  estado.petAtual = ev.target.value;
  salvar();
  aoTrocarPet();
});

/* ---------- Peso ---------- */
function pesosDoPet() {
  return estado.pesos
    .filter((r) => r.petId === estado.petAtual)
    .sort((a, b) => (a.data === b.data ? (a.criado || 0) - (b.criado || 0) : a.data < b.data ? -1 : 1));
}

$('#form-peso').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#peso-erro');
  const data = $('#peso-data').value;
  const kg = lerNumero($('#peso-kg').value);
  const obs = $('#peso-obs').value.trim();
  let msg = '';
  if (!petAtual()) msg = 'Cadastre um pet primeiro.';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) msg = 'Informe a data.';
  else if (data > hojeISO()) msg = 'A data não pode estar no futuro.';
  else if (!(kg >= 0.05 && kg <= 150)) msg = 'Informe um peso válido em kg (ex.: 6,2; filhote recém-nascido: 0,1).';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  erro.hidden = true;
  estado.pesos.push({ id: novoId(), petId: estado.petAtual, data, kg: Math.round(kg * 100) / 100, obs, criado: Date.now() });
  salvar();
  $('#peso-kg').value = '';
  $('#peso-obs').value = '';
  $('#ecc-peso').value = String(Math.round(kg * 100) / 100).replace('.', ',');
  renderTudo();
});

$('#lista-peso').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-remover-peso]');
  if (!b) return;
  const r = estado.pesos.find((x) => x.id === b.dataset.removerPeso);
  if (r && pedeConfirmacao(b)) {
    estado.pesos = estado.pesos.filter((x) => x.id !== r.id);
    salvar();
    renderTudo();
  }
});

function renderPeso() {
  const regs = pesosDoPet();

  // Histórico (mais recente primeiro), com variação em relação ao registro anterior
  const ul = $('#lista-peso');
  if (!regs.length) {
    ul.innerHTML = `<li class="vazio">${vazioIlustrado('peso', 'Nenhum peso registrado ainda.', 'Registrar o primeiro peso', 'peso|registro|#peso-kg')}</li>`;
  } else {
    const recentes = regs.map((r, i) => [r, regs[i - 1]]).reverse();
    ul.innerHTML = listaLimitada('peso', recentes, ([r, ant]) => {
        let delta = '';
        if (ant) {
          const d = Math.round((r.kg - ant.kg) * 100) / 100;
          delta = d === 0 ? '= 0,00' : (d > 0 ? '▲ +' : '▼ ') + formato('min2', { minimumFractionDigits: 2 }).format(d);
        }
        return `
        <li>
          <div class="info">
            <div class="principal">${fmtKg(r.kg)} <span class="delta">${delta}</span></div>
            <div class="secundario">${fmtData(r.data)}${r.obs ? ' · ' + esc(r.obs) : ''}</div>
          </div>
          <button type="button" class="btn pequeno perigo" data-remover-peso="${r.id}" aria-label="Excluir registro de ${fmtData(r.data)}">Excluir</button>
        </li>`;
      });
  }

  // Resumo
  const est = $('#peso-estat');
  if (regs.length) {
    const ult = regs[regs.length - 1];
    const prim = regs[0];
    const var_ = Math.round((ult.kg - prim.kg) * 100) / 100;
    const min = Math.min(...regs.map((r) => r.kg));
    const max = Math.max(...regs.map((r) => r.kg));
    est.innerHTML = `
      <div class="bloco"><div class="rot">Atual</div><div class="val">${fmtKg(ult.kg)}</div></div>
      <div class="bloco"><div class="rot">Variação total</div><div class="val">${var_ > 0 ? '+' : ''}${fmtKg(var_)}</div></div>
      <div class="bloco"><div class="rot">Mín – Máx</div><div class="val">${fmtNum(min)} – ${fmtNum(max)}</div></div>`;
  } else {
    est.innerHTML = '';
  }

  desenharGrafico($('#grafico-peso'), regs, ultimaAvaliacao()?.pesoIdeal || null, faixaDoGrafico());
  // Variação em cerca de 30 dias: acima de 10% merece atenção
  if (typeof renderFaixaPeso === 'function') { try { renderFaixaPeso(regs); } catch (e) { console.warn('faixa de peso', e); } }
  const vp = $('#peso-variacao');
  const ultimoPeso = regs[regs.length - 1];
  const ref = ultimoPeso && [...regs].reverse().find((r) => diasEntre(r.data, ultimoPeso.data) >= 20 && diasEntre(r.data, ultimoPeso.data) <= 45);
  if (ref && ref.kg > 0) {
    const pct = ((ultimoPeso.kg - ref.kg) / ref.kg) * 100;
    const forte = Math.abs(pct) > 10;
    vp.hidden = false;
    vp.className = 'dica-campo' + (forte ? ' txt-erro' : '');
    vp.innerHTML = (forte ? ic('alerta') + ' ' : '') + `Variação em ${diasEntre(ref.data, ultimoPeso.data)} dias: ${pct > 0 ? '+' : ''}${fmtNum(pct, 1)}% (${fmtKg(ref.kg)} → ${fmtKg(ultimoPeso.kg)}).`
      + (forte ? ' Mudança de mais de 10% em um mês merece conversa com o veterinário.' : '');
  } else vp.hidden = true;
}

/* ---------- Gráfico de linha (SVG) ---------- */
// Faixa de peso da raça (definida no último <script>): só para adultos com raça ou porte conhecidos
function faixaDoGrafico() {
  try { const f = typeof faixaPeso === 'function' && petAtual() ? faixaPeso(petAtual()) : null; return f && f.adulto ? f : null; } catch (e) { return null; }
}
function desenharGrafico(cont, regs, ideal = null, faixa = null) {
  if (regs.length < 2) {
    cont.innerHTML = regs.length ? `<p class="vazio">Registre mais um peso para ver o gráfico.</p>`
      : vazioIlustrado('peso', 'O gráfico aparece a partir do segundo peso.', 'Registrar o primeiro peso', 'peso|registro|#peso-kg');
    return;
  }
  const L = Math.max(280, cont.clientWidth || 320);
  const A = 200;
  const m = { t: 14, r: 12, b: 26, l: 40 };
  const w = L - m.l - m.r;
  const h = A - m.t - m.b;

  const xs = regs.map((r) => dataLocal(r.data).getTime());
  const ys = regs.map((r) => r.kg);
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 864e5; x1 += 864e5; }
  let y0 = Math.min(...ys, ideal ?? Infinity, faixa ? faixa.min : Infinity), y1 = Math.max(...ys, ideal ?? -Infinity, faixa ? faixa.max : -Infinity);
  const folga = Math.max((y1 - y0) * 0.15, 0.1);
  y0 -= folga; y1 += folga;

  // Marcas do eixo Y com passo "redondo"
  const passos = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10];
  const passo = passos.find((p) => (y1 - y0) / p <= 5) || 10;
  const ticksY = [];
  for (let v = Math.ceil(y0 / passo) * passo; v <= y1 + 1e-9; v += passo) ticksY.push(Math.round(v * 100) / 100);

  const casasY = (String(passo).split('.')[1] || '').length;
  const px = (t) => m.l + ((t - x0) / (x1 - x0)) * w;
  const py = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * h;

  // Rótulos de data espaçados igualmente no tempo (1 a cada ~90px), sem sobreposição
  const nx = Math.max(2, Math.floor(w / 90));
  const isoDe = (t) => paraISO(new Date(t));
  const ticksX = [...new Set(Array.from({ length: nx }, (_, i) => isoDe(x0 + ((x1 - x0) * i) / (nx - 1))))];

  const pts = regs.map((r, i) => [px(xs[i]), py(r.kg)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const mostrarPontos = regs.length <= 40;

  cont.innerHTML = `
    <svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Gráfico de peso: de ${fmtKg(ys[0])} em ${fmtData(regs[0].data)} a ${fmtKg(ys[ys.length - 1])} em ${fmtData(regs[regs.length - 1].data)}">
      ${ticksY.map((v) => `
        <line class="grade" x1="${m.l}" x2="${L - m.r}" y1="${py(v)}" y2="${py(v)}"/>
        <text class="eixo" x="${m.l - 6}" y="${py(v) + 4}" text-anchor="end">${fmtNum(v, casasY)}</text>`).join('')}
      ${ticksX.map((iso, k) => `
        <text class="eixo" x="${Math.min(Math.max(px(dataLocal(iso).getTime()), m.l), L - m.r)}" y="${A - 6}" text-anchor="${k === 0 ? 'start' : k === ticksX.length - 1 ? 'end' : 'middle'}">${fmtDataCurta(iso)}</text>`).join('')}
      ${faixa ? `<rect class="faixa-raca" x="${m.l}" y="${py(faixa.max)}" width="${w}" height="${Math.max(1, py(faixa.min) - py(faixa.max))}"/>
        <text class="eixo rotulo-faixa" x="${L - m.r - 6}" y="${py(faixa.min) - 6}" text-anchor="end">faixa ${esc(faixa.curto)}: ${fmtNum(faixa.min, 1)}–${fmtNum(faixa.max, 1)} kg</text>` : ''}
      ${ideal ? `<line class="linha-ideal" x1="${m.l}" x2="${L - m.r}" y1="${py(ideal)}" y2="${py(ideal)}"/>
        <text class="eixo rotulo-ideal" x="${L - m.r}" y="${py(ideal) - 5}" text-anchor="end">peso ideal ${fmtNum(ideal)}</text>` : ''}
      <path class="linha-serie" d="${d}"/>
      ${mostrarPontos ? pts.map((p) => `<circle class="ponto" cx="${p[0]}" cy="${p[1]}" r="4"/>`).join('') : ''}
      <line class="mira" x1="0" x2="0" y1="${m.t}" y2="${m.t + h}" visibility="hidden"/>
      <circle class="ponto foco" r="6" visibility="hidden"/>
      <rect x="${m.l}" y="0" width="${w}" height="${A}" fill="transparent" class="alvo"/>
    </svg>
    <div class="dica" hidden></div>`;

  // Camada de interação: dedo/mouse mostra o ponto mais próximo
  const svg = cont.querySelector('svg');
  const mira = svg.querySelector('.mira');
  const foco = svg.querySelector('.foco');
  const dica = cont.querySelector('.dica');
  function mostrar(ev) {
    const caixa = svg.getBoundingClientRect();
    const escala = L / caixa.width;
    const x = (ev.clientX - caixa.left) * escala;
    let i = 0;
    for (let k = 1; k < pts.length; k++) if (Math.abs(pts[k][0] - x) < Math.abs(pts[i][0] - x)) i = k;
    const [cx, cy] = pts[i];
    mira.setAttribute('x1', cx); mira.setAttribute('x2', cx); mira.setAttribute('visibility', 'visible');
    foco.setAttribute('cx', cx); foco.setAttribute('cy', cy); foco.setAttribute('visibility', 'visible');
    dica.hidden = false;
    dica.textContent = `${fmtData(regs[i].data)} · ${fmtKg(regs[i].kg)}`;
    const larg = dica.offsetWidth / 2;
    const left = Math.min(Math.max(cx / escala, larg), caixa.width - larg);
    dica.style.left = left + 'px';
    dica.style.top = cy / escala + 'px';
  }
  function esconder() {
    mira.setAttribute('visibility', 'hidden');
    foco.setAttribute('visibility', 'hidden');
    dica.hidden = true;
  }
  svg.addEventListener('pointermove', mostrar);
  svg.addEventListener('pointerdown', mostrar);
  svg.addEventListener('pointerleave', esconder);
}

let tRedim;
window.addEventListener('resize', () => {
  clearTimeout(tRedim);
  tRedim = setTimeout(() => petAtual() && desenharGrafico($('#grafico-peso'), pesosDoPet(), ultimaAvaliacao()?.pesoIdeal || null, faixaDoGrafico()), 150);
});
