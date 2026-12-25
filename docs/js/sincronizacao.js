/* Diário do Pet — sincronização entre aparelhos, lembretes, padrões nos dados e vários pets */
'use strict';

/* =====================================================================
   1. Registro de mudanças (base da sincronização)
   Cada registro ganha _m (quando foi mudado pela última vez) e cada
   exclusão vira uma "lápide" em estado.sync.apagados ('colecao:id' → quando).
   estado.sync.donos guarda de qual pet era cada excluído ('colecao:id' → petId),
   para o envio de "Só um pet" não levar exclusões dos outros.
   Assim, ao juntar dois aparelhos, dá para saber o que é mais novo.
   ===================================================================== */
let fotografia = new Map(); // coleção → Map(id → JSON sem o carimbo)
function jsonSemCarimbo(r) {
  const { _m, ...resto } = r;
  return JSON.stringify(resto);
}
function anotarDono(donos, k, r) {
  const dono = k === 'pets' ? r.id : r.petId;
  if (dono) donos[k + ':' + r.id] = dono;
}
function hashTexto(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
// Registros antigos sem id: um id que sai igual nos dois aparelhos
function idDeterministico(colecao, r) {
  if (colecao === 'racoes' && r.petId) return 'rac-' + r.petId;
  return 'h-' + hashTexto(colecao + JSON.stringify(r));
}
function tirarFotografia() {
  fotografia = new Map();
  for (const k of COLECOES) {
    const m = new Map();
    for (const r of estado[k] || []) {
      if (!r || typeof r !== 'object') continue;
      if (!r.id) r.id = idDeterministico(k, r); // registros antigos sem id
      m.set(r.id, jsonSemCarimbo(r));
    }
    fotografia.set(k, m);
  }
}
/* Marcações que os dois celulares podem fazer no mesmo registro (doses dadas, checklist da cirurgia,
   compromissos repetidos feitos). r.marcas guarda quando cada uma foi marcada (+) ou desmarcada (-),
   para a junção somar as marcações em vez de ficar só com as do registro mais novo. */
const CAMPO_MARCAS = { remedios: 'dadas', cirurgias: 'dias', agenda: 'feitos' };
function lerMarcas(k, r) {
  const v = r[CAMPO_MARCAS[k]], s = new Set();
  if (Array.isArray(v)) v.forEach((d) => s.add(String(d)));
  else if (v && typeof v === 'object') for (const [d, l] of Object.entries(v)) if (Array.isArray(l)) l.forEach((x) => s.add(d + '|' + x));
  return s;
}
function gravarMarcas(k, r, set) {
  const lista = [...set].filter((c) => RE_MARCA.test(c)).sort();
  if (k === 'agenda') { if (lista.length || r.feitos) r.feitos = lista; return; }
  const o = {};
  for (const c of lista) { const i = c.indexOf('|'); if (i > 0) (o[c.slice(0, i)] ||= []).push(c.slice(i + 1)); }
  if (lista.length || r[CAMPO_MARCAS[k]]) r[CAMPO_MARCAS[k]] = o;
}
function anotarMarcas(k, antes, r, agora) {
  const a = antes ? lerMarcas(k, antes) : new Set(), b = lerMarcas(k, r);
  const m = { ...(r.marcas || {}) };
  for (const c of b) if (!a.has(c)) m[c] = agora;
  for (const c of a) if (!b.has(c)) m[c] = -agora;
  if (k === 'remedios') { const lim = somarDias(hojeISO(), -60); for (const c of Object.keys(m)) if (c.slice(0, 10) < lim) delete m[c]; }
  if (Object.keys(m).length) r.marcas = m; else delete r.marcas;
}
// base: o registro que venceu. Devolve uma cópia com as marcações dos dois; em cada uma vale a ação mais recente
function juntarMarcas(k, base, x, y) {
  const info = (r) => {
    const set = lerMarcas(k, r), m = r.marcas || {};
    return (c) => {
      const tem = set.has(c), t = m[c];
      if (t !== undefined) return { tem, t: (t > 0) === tem ? Math.abs(t) : Math.max(r._m || 0, Math.abs(t)) }; // mudou numa versão antiga do app
      return { tem, t: tem ? 0 : -1 };
    };
  };
  const ix = info(x), iy = info(y), fim = new Set(), marcas = {};
  const chaves = new Set([...lerMarcas(k, x), ...lerMarcas(k, y), ...Object.keys(x.marcas || {}), ...Object.keys(y.marcas || {})]);
  for (const c of [...chaves].sort()) {
    const a = ix(c), b = iy(c);
    const v = a.t !== b.t ? (a.t > b.t ? a : b) : a.tem ? a : b;
    if (v.tem) fim.add(c);
    if (v.t > 0) marcas[c] = v.tem ? v.t : -v.t;
  }
  const { marcas: _, ...r } = base;
  gravarMarcas(k, r, fim);
  if (Object.keys(marcas).length) r.marcas = marcas;
  return r;
}
function carimbarMudancas() {
  normalizarEstado(estado);
  const agora = Date.now();
  const { apagados, donos } = estado.sync;
  for (const k of COLECOES) {
    const ant = fotografia.get(k) || new Map();
    const nova = new Map();
    for (const r of estado[k]) {
      if (!r || typeof r !== 'object') continue;
      if (!r.id) r.id = idDeterministico(k, r);
      const a = ant.get(r.id);
      let j = jsonSemCarimbo(r);
      if (CAMPO_MARCAS[k] && a !== j && (a !== undefined || !r._m)) { anotarMarcas(k, a && JSON.parse(a), r, agora); j = jsonSemCarimbo(r); }
      if (a === undefined ? !r._m : a !== j) r._m = agora;
      if (k === 'racoes' && a !== undefined && a !== j) anotarTrocaDeRacao(JSON.parse(a), r);
      const lapide = apagados[k + ':' + r.id];
      if (lapide && r._m > lapide) delete apagados[k + ':' + r.id];
      nova.set(r.id, jsonSemCarimbo(r));
    }
    for (const [id, json] of ant) {
      if (nova.has(id)) continue;
      apagados[k + ':' + id] = agora;
      anotarDono(donos, k, JSON.parse(json));
    }
    fotografia.set(k, nova);
  }
  const limite = agora - 400 * 864e5; // lápides com mais de ~1 ano já não fazem falta
  for (const [c, t] of Object.entries(apagados)) if (!(t >= limite)) delete apagados[c];
  for (const c of Object.keys(donos)) if (!(c in apagados)) delete donos[c];
}
// Histórico de trocas de ração (usado pelo detector de padrões)
function anotarTrocaDeRacao(antes, depois) {
  const de = String(antes.marca || '').trim(), para = String(depois.marca || '').trim();
  if (!de || !para || normalizar(de) === normalizar(para)) return;
  estado.mudancasRacao.push({ id: novoId(), petId: depois.petId, data: hojeISO(), de, para, criado: Date.now() });
}
sanearEstado(estado); // mesmas regras para os dados daqui e os que vêm de fora
tirarFotografia();
// Registros salvos no localStorage por versões até a v96 enquanto o banco não abria: junta com os do banco
if (modoDados === 'idb' && !migrarDoLS && lerLSSeguro(CHAVE)) {
  try {
    const bruto = lerLSSeguro(CHAVE), solto = JSON.parse(bruto);
    localStorage.setItem(CHAVE + '-recuperado', bruto); // cópia de segurança
    if (solto && Array.isArray(solto.pets) && solto.pets.length) { estado = juntarEstados(estado, solto).estado; tirarFotografia(); salvar(); }
    localStorage.removeItem(CHAVE);
  } catch (e) { console.warn('registros soltos', e); }
}
window.addEventListener('diario-pet-externo', () => { sanearEstado(estado); tirarFotografia(); if (typeof versaoDados === 'number') versaoDados++; });

/* ---------- Juntar dois estados ---------- */
function venceRemoto(r, l) {
  const mr = r._m || 0, ml = l._m || 0;
  if (mr !== ml) return mr > ml;
  return jsonSemCarimbo(r) > jsonSemCarimbo(l); // empate: escolha igual nos dois aparelhos
}
function juntarEstados(local, remotoBruto) {
  const remoto = sanearEstado(Object.assign(estadoVazio(), remotoBruto));
  const lapides = { ...local.sync.apagados };
  for (const [c, t] of Object.entries(remoto.sync.apagados)) if (typeof t === 'number' && !(lapides[c] >= t)) lapides[c] = t;
  const donos = { ...local.sync.donos };
  for (const [c, d] of Object.entries(remoto.sync.donos)) if (ID_SEGURO.test(d) && !donos[c]) donos[c] = d;
  const stats = { novos: 0, atualizados: 0, apagados: 0 };
  const res = { ...local, sync: { ...local.sync, apagados: lapides, donos } };
  const origens = {};
  for (const k of COLECOES) {
    const porId = new Map();
    const ordem = [];
    const origem = new Map(); // id → 'l' (já estava aqui) | 'r' (veio do outro)
    origens[k] = origem;
    for (const r of local[k]) { if (r && r.id && !porId.has(r.id)) { porId.set(r.id, r); ordem.push(r.id); origem.set(r.id, 'l'); } }
    for (const r of remoto[k]) {
      if (!r || typeof r !== 'object') continue;
      if (!r.id) r.id = idDeterministico(k, r); // backup antigo (ex.: ração sem id)
      const l = porId.get(r.id);
      if (!l) { porId.set(r.id, r); ordem.push(r.id); origem.set(r.id, 'r'); }
      else if (origem.get(r.id) === 'l') {
        let v = venceRemoto(r, l) ? r : l;
        if (CAMPO_MARCAS[k]) v = juntarMarcas(k, v, l, r);
        if (jsonSemCarimbo(v) !== jsonSemCarimbo(l)) stats.atualizados++;
        porId.set(r.id, v);
      }
    }
    res[k] = ordem.map((id) => porId.get(id)).filter((r) => {
      const t = lapides[k + ':' + r.id];
      const vivo = !(t && t >= (r._m || 0));
      if (!vivo) anotarDono(donos, k, r);
      if (!vivo && origem.get(r.id) === 'l') stats.apagados++;
      if (vivo && origem.get(r.id) === 'r') stats.novos++;
      return vivo;
    });
  }
  // Pet apagado em um aparelho: some também com o que o outro registrou para ele
  const vivos = new Set(res.pets.map((p) => p.id));
  const agora = Date.now();
  for (const k of COLECOES) {
    if (k === 'pets') continue;
    res[k] = res[k].filter((r) => {
      if (!r.petId || vivos.has(r.petId)) return true;
      lapides[k + ':' + r.id] = Math.max(lapides[k + ':' + r.id] || 0, r._m || 0, agora);
      anotarDono(donos, k, r);
      if (origens[k].get(r.id) === 'l') stats.apagados++;
      else stats.novos--; // tinha sido contado como novo
      return false;
    });
  }
  return { estado: res, stats };
}
/* Exclusões que merecem pergunta antes de juntar */
const registrosDoPet = (id) => COLECOES.flatMap((k) => (k === 'pets' ? [] : estado[k].filter((r) => r.petId === id).map((r) => [k, r])));
// Pets que existem aqui e foram excluídos no outro aparelho
function petsExcluidosPeloOutro(remoto) {
  carimbarMudancas();
  const ap = remoto?.sync?.apagados || {};
  return estado.pets.filter((p) => { const t = ap['pets:' + p.id]; return typeof t === 'number' && t >= (p._m || 0); });
}
function textoPetsExcluidos(pets, onde) {
  const n = pets.reduce((s, p) => s + registrosDoPet(p.id).length, 0);
  const nomes = `<strong>${pets.map((p) => esc(p.nome)).join(', ')}</strong>`;
  return `${onde}, ${nomes} ${pets.length === 1 ? 'foi excluído' : 'foram excluídos'}. Excluir aqui também apaga ${plural(n, 'registro', 'registros')} deste celular. Se mantiver, ${pets.length === 1 ? 'ele volta' : 'eles voltam'} para o outro celular na próxima sincronização.`;
}
// Itens do backup que foram excluídos neste aparelho
function excluidosNoBackup(remoto) {
  carimbarMudancas();
  const ap = estado.sync.apagados, out = { total: 0, pets: [] };
  for (const k of COLECOES) for (const r of remoto[k] || []) {
    if (!r || !(ap[k + ':' + r.id] >= (r._m || 0))) continue;
    out.total++;
    if (k === 'pets') out.pets.push(r.nome);
  }
  return out;
}
function manterPets(remoto, ids) {
  const ap = remoto.sync.apagados;
  for (const id of ids) {
    const t = ap['pets:' + id], p = estado.pets.find((x) => x.id === id);
    if (!p || typeof t !== 'number') continue;
    const agora = Math.max(Date.now(), t + 1);
    delete ap['pets:' + id];
    p._m = agora;
    for (const [k, r] of registrosDoPet(id)) {
      const c = k + ':' + r.id;
      if (ap[c] >= t) delete ap[c]; // saiu junto com o pet; o que foi excluído antes, um a um, continua excluído
      if (!(ap[c] >= (r._m || 0))) r._m = Math.max(agora, r._m || 0);
    }
  }
}
function recuperarExcluidos(remoto) {
  const ap = estado.sync.apagados;
  for (const k of COLECOES) for (const r of remoto[k] || []) {
    const t = r && ap[k + ':' + r.id];
    if (!t || !(t >= (r._m || 0))) continue;
    r._m = Math.max(Date.now(), t + 1);
    delete ap[k + ':' + r.id];
    if (remoto.sync?.apagados) delete remoto.sync.apagados[k + ':' + r.id];
  }
}
function aplicarEstadoRemoto(remoto, { manter = [], recuperar = false } = {}) {
  carimbarMudancas(); // garante que as últimas edições daqui têm carimbo
  if (manter.length) manterPets(remoto, manter);
  if (recuperar) recuperarExcluidos(remoto);
  const { estado: novo, stats } = juntarEstados(estado, remoto);
  estado = novo;
  tirarFotografia();
  if (!estado.pets.some((p) => p.id === estado.petAtual)) estado.petAtual = estado.pets[0]?.id || null;
  salvar();
  aoTrocarPet();
  return stats;
}
function resumoJuncao(s) {
  const partes = [];
  if (s.novos) partes.push(plural(s.novos, 'registro novo', 'registros novos'));
  if (s.atualizados) partes.push(plural(s.atualizados, 'atualizado', 'atualizados'));
  if (s.apagados) partes.push(plural(s.apagados, 'apagado', 'apagados'));
  return partes.length ? `(${partes.join(', ')})` : '(já estava tudo igual)';
}

/* =====================================================================
   2. Criptografia, compressão e base64
   ===================================================================== */
function paraB64(bytes, url = false) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  const b = btoa(bin);
  return url ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b;
}
function deB64(txt) {
  let t = String(txt).replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (t.length % 4) t += '=';
  const bin = atob(t);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const TEM_COMPRESSAO = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
async function passarPor(bytes, fluxo) {
  const s = new Blob([bytes]).stream().pipeThrough(fluxo);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const comprimir = (b) => passarPor(b, new CompressionStream('deflate'));
const descomprimir = (b) => passarPor(b, new DecompressionStream('deflate'));

const Cofre = {
  async chave(senha, sal, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },
  async cifrar(obj, senha) {
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const iter = 310000;
    let bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (TEM_COMPRESSAO) bytes = await comprimir(bytes);
    const k = await Cofre.chave(senha, sal, iter);
    const dados = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes));
    return { app: 'diario-do-pet', formato: 2, cifrado: true, alg: 'AES-GCM-256 + PBKDF2-SHA256', compressao: TEM_COMPRESSAO ? 'deflate' : '',
      iter, sal: paraB64(sal), iv: paraB64(iv), dados: paraB64(dados), exportadoEm: obj.exportadoEm };
  },
  async decifrar(b, senha) {
    const iter = Number(b.iter) || 310000;
    if (!(iter >= 1000 && iter <= 2000000)) throw new Error('iteracoes'); // arquivo adulterado não trava o celular
    const k = await Cofre.chave(senha, deB64(b.sal), iter);
    let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(b.iv) }, k, deB64(b.dados)));
    if (b.compressao === 'deflate') bytes = await descomprimir(bytes);
    return JSON.parse(new TextDecoder().decode(bytes));
  },
};

/* =====================================================================
   3. Sincronizar aparelho ↔ aparelho (WebRTC, sem servidor)
   A troca da "apresentação" (SDP) entre os dois é feita por QR code
   ou por texto copiado. Depois disso os dados vão direto, criptografados
   pelo próprio WebRTC (DTLS).
   ===================================================================== */
const Sync = {
  papel: '', pc: null, dc: null, fluxo: null, lendo: false, partes: new Map(),
  recebiFotos: false, respondiFotos: false, juntou: false, terminou: false, stats: null, timer: 0,
  fotosRecebidas: 0, fotosEnviadas: 0,
};
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

function syncProgresso(html, classe = '') {
  const el = $('#sync-progresso');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}
function syncInstrucao(txt) { $('#sync-instrucao').innerHTML = txt; }

// Compartilhar com a família: juntar todos os pets ou só um (o resto do aparelho não sai nem entra)
function soUmPet(e, petId, recebendo = false) {
  if (!petId) return e;
  const r = { ...e };
  for (const k of COLECOES) {
    if (k === 'pets') r.pets = (e.pets || []).filter((p) => p && p.id === petId);
    else if (COLECOES_CASA.includes(k)) r[k] = [];
    else r[k] = (e[k] || []).filter((x) => x && x.petId === petId);
  }
  const { apagados = {}, donos = {} } = e.sync || {};
  let vale;
  if (recebendo) { // exclusões que chegam: só as de registros deste pet que existem aqui
    const meus = new Set(['pets:' + petId]);
    for (const k of COLECOES) for (const x of estado[k] || []) if (x && x.petId === petId) meus.add(k + ':' + x.id);
    vale = (c) => meus.has(c);
  } else vale = (c) => donos[c] === petId; // que saem: só as deste pet (exclusão antiga, sem dono anotado, fica de fora)
  const deste = (o) => Object.fromEntries(Object.entries(o || {}).filter(([c]) => vale(c)));
  r.sync = { ...(e.sync || {}), apagados: deste(apagados), donos: deste(donos) };
  return r;
}
function preencherEscolhaSync() {
  const sel = $('#sync-escopo');
  const atual = sel.value;
  sel.innerHTML = '<option value="">Todos os pets e a casa</option>' + estado.pets.map((p) => `<option value="${esc(p.id)}">Só ${esc(p.nome)}</option>`).join('');
  sel.value = estado.pets.some((p) => p.id === atual) ? atual : '';
}
const escopoSync = () => { const v = $('#sync-escopo').value; return estado.pets.some((p) => p.id === v) ? v : ''; };
function abrirSync() {
  fecharConfig();
  preencherEscolhaSync();
  $('#painel-sync').hidden = false;
  reiniciarSync();
  $('#painel-sync').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function reiniciarSync() {
  pararCamera();
  try { Sync.dc?.close(); } catch (e) { /* ignora */ }
  try { Sync.pc?.close(); } catch (e) { /* ignora */ }
  clearTimeout(Sync.timer);
  Object.assign(Sync, { papel: '', pc: null, dc: null, partes: new Map(), fila: null, recebiFotos: false, respondiFotos: false, juntou: false, terminou: false, stats: null, mantidos: 0, fotosRecebidas: 0, fotosEnviadas: 0 });
  $('#sync-inicio').hidden = false;
  $('#sync-etapa').hidden = true;
  $('#sync-qr').hidden = true;
  $('#sync-qr').innerHTML = '';
  $('#sync-acoes-codigo').hidden = true;
  $('#sync-btn-ler-resposta').hidden = true;
  $('#sync-colar').open = false;
  $('#sync-texto').value = '';
  $('#sync-cancelar').textContent = 'Fechar';
  syncProgresso('');
}
function fecharSync() { reiniciarSync(); $('#painel-sync').hidden = true; }
function mostrarEtapa() { $('#sync-inicio').hidden = true; $('#sync-etapa').hidden = false; $('#sync-cancelar').textContent = 'Cancelar'; }

/* ----- Código da apresentação: DP1 + O/R (oferta/resposta) + Z/T (comprimido/texto) + base64url ----- */
// Código menor = QR menos denso (câmera de celular lê melhor). Só fica o essencial para o canal de dados.
// Candidatos: sem TCP e sem IPv6; endereços IPv4 normais antes dos .local (mDNS), até 4 no total.
function enxugarSDP(sdp) {
  const linhas = sdp.split(/\r?\n/).filter((l) => l && !/^a=(extmap|rtcp|msid|ssrc|rtpmap|fmtp)/.test(l));
  const cands = linhas.filter((l) => l.startsWith('a=candidate:') && !/ tcp /i.test(l) && !/:[0-9a-f]*:[0-9a-f]*:/i.test(l.split(' ')[4] || ''));
  const ordenados = [...cands.filter((l) => !/\.local /.test(l)), ...cands.filter((l) => /\.local /.test(l))].slice(0, 4);
  const resto = linhas.filter((l) => !l.startsWith('a=candidate:'));
  return [...resto, ...ordenados].join('\r\n') + '\r\n';
}
async function codificarSDP(tipo, sdp) {
  let bytes = new TextEncoder().encode(enxugarSDP(sdp));
  let modo = 'T';
  if (TEM_COMPRESSAO) { bytes = await comprimir(bytes); modo = 'Z'; }
  return 'DP1' + tipo + modo + paraB64(bytes, true);
}
async function decodificarSDP(txt) {
  // Aceita o código sozinho ou dentro de um texto (ex.: “Segue o código: DP1…”), com espaços ou quebras de linha
  const texto = String(txt);
  // Primeiro tenta só a palavra do código; se ele veio partido por espaços/quebras, junta o resto do trecho
  const tentativas = [/DP1([OR])([ZT])([A-Za-z0-9_-]+)/.exec(texto), /DP1([OR])([ZT])([A-Za-z0-9_\-\s]+)/.exec(texto)]
    .filter(Boolean).map((m) => ({ tipo: m[1], modo: m[2], corpo: m[3].replace(/\s/g, '') }));
  if (!tentativas.length) throw new Error('codigo');
  let ultimo = new Error('codigo');
  for (const { tipo, modo, corpo } of tentativas) {
    try {
      let bytes = deB64(corpo);
      if (modo === 'Z') {
        if (!TEM_COMPRESSAO) throw new Error('compressao');
        bytes = await descomprimir(bytes);
      }
      const sdp = new TextDecoder().decode(bytes);
      if (!sdp.startsWith('v=0')) throw new Error('codigo');
      return { tipo: tipo === 'O' ? 'offer' : 'answer', sdp };
    } catch (e) { ultimo = e; if (e.message === 'compressao') throw e; }
  }
  throw ultimo;
}

/* ----- QR code: desenha (qrcode-generator) e lê (BarcodeDetector ou jsQR) ----- */
async function desenharQR(texto) {
  if (typeof qrcode !== 'function') await carregarScript('qr/qrcode.min.js');
  const qr = qrcode(0, 'L');
  qr.addData(texto, 'Byte');
  qr.make();
  const n = qr.getModuleCount(), m = 4, lado = n + m * 2;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      let w = 1;
      while (c + w < n && qr.isDark(r, c + w)) w++;
      d += `M${c + m} ${r + m}h${w}v1h-${w}z`;
      c += w - 1;
    }
  }
  return `<svg viewBox="0 0 ${lado} ${lado}" role="img" aria-label="Código QR para o outro celular" shape-rendering="crispEdges"><rect width="${lado}" height="${lado}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
let detectorQR = null;
async function obterDetectorQR() {
  if (detectorQR) return detectorQR;
  if ('BarcodeDetector' in window) {
    try {
      const formatos = await BarcodeDetector.getSupportedFormats();
      if (formatos.includes('qr_code')) {
        const bd = new BarcodeDetector({ formats: ['qr_code'] });
        detectorQR = async (fonte) => (await bd.detect(fonte)).map((x) => x.rawValue).find((v) => v) || '';
        return detectorQR;
      }
    } catch (e) { /* usa o jsQR */ }
  }
  if (typeof jsQR !== 'function') await carregarScript('qr/jsQR.min.js');
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  detectorQR = async (fonte, maior = 1100) => {
    const w = fonte.videoWidth || fonte.naturalWidth || fonte.width, h = fonte.videoHeight || fonte.naturalHeight || fonte.height;
    if (!w || !h) return '';
    const f = Math.min(1, maior / Math.max(w, h));
    c.width = Math.round(w * f); c.height = Math.round(h * f);
    ctx.drawImage(fonte, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const r = jsQR(img.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
    return r?.data || '';
  };
  return detectorQR;
}
let sessaoCamera = 0;
async function abrirCamera() {
  pararCamera();
  const minha = ++sessaoCamera;
  const caixa = $('#sync-camera');
  const video = $('#sync-video');
  caixa.hidden = false;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem camera');
    const fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
    // fechou a tela (ou pediu outra leitura) enquanto a câmera abria: desliga
    if (minha !== sessaoCamera || $('#painel-sync').hidden) { for (const t of fluxo.getTracks()) t.stop(); return; }
    Sync.fluxo = fluxo;
    video.srcObject = fluxo;
    await video.play();
  } catch (e) {
    if (minha !== sessaoCamera) return;
    caixa.hidden = true;
    syncProgresso('Não deu para usar a câmera aqui. Use <strong>“Colar o código recebido”</strong> ou <strong>“Ler QR de uma foto”</strong> abaixo.', 'erro-leitura');
    $('#sync-colar').open = true;
    return;
  }
  let detectar;
  try { detectar = await obterDetectorQR(); } catch (e) { syncProgresso('Não deu para carregar o leitor de QR. Use “Colar o código recebido”.', 'erro-leitura'); return; }
  if (minha !== sessaoCamera || !Sync.fluxo) return;
  Sync.lendo = true;
  const passo = async () => {
    if (!Sync.lendo || minha !== sessaoCamera) return;
    try {
      const txt = video.readyState >= 2 ? await detectar(video) : '';
      if (txt && /DP1[OR][ZT]/.test(txt)) { pararCamera(); receberCodigo(txt); return; }
    } catch (e) { /* tenta o próximo quadro */ }
    setTimeout(passo, 180);
  };
  passo();
}
function pararCamera() {
  sessaoCamera++;
  Sync.lendo = false;
  if (Sync.fluxo) { for (const t of Sync.fluxo.getTracks()) t.stop(); Sync.fluxo = null; }
  const v = $('#sync-video');
  if (v) v.srcObject = null;
  $('#sync-camera').hidden = true;
}
async function lerQRDeFoto(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    await new Promise((ok, falha) => { img.onload = ok; img.onerror = falha; img.src = url; });
    const detectar = await obterDetectorQR();
    let txt = '';
    for (const tamanho of [1100, 2400, 600]) {
      txt = await detectar(img, tamanho);
      if (txt) break;
    }
    if (!txt) throw new Error('nada');
    receberCodigo(txt);
  } catch (e) {
    const motivo = e && e.message === 'nada' ? 'a imagem foi lida, mas nenhum QR apareceu'
      : e && e.message === 'script' ? 'o leitor de QR não carregou (verifique a internet)' : 'a foto não abriu';
    syncProgresso(`Não achei um código QR nessa foto (${motivo}). Tente uma foto mais de perto, reta e sem reflexo, ou cole o código.`, 'erro-leitura');
  } finally { URL.revokeObjectURL(url); }
}

/* ----- Conexão ----- */
function esperarIce(pc, max = 6000) {
  return new Promise((ok) => {
    if (pc.iceGatheringState === 'complete') { ok(); return; }
    const t = setTimeout(ok, max);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
}
function novaConexao() {
  if (typeof RTCPeerConnection !== 'function') throw new Error('webrtc');
  const pc = new RTCPeerConnection({ iceServers: ICE });
  pc.addEventListener('connectionstatechange', () => {
    if (pc === Sync.pc && pc.connectionState === 'failed' && !Sync.terminou) falhaConexao();
  });
  return pc;
}
// Resumo técnico da tentativa (para o usuário mandar print se não conectar)
function diagnosticoConexao() {
  const pc = Sync.pc;
  if (!pc) return '';
  const tipos = (sdp) => {
    const c = { host: 0, mdns: 0, srflx: 0, relay: 0 };
    for (const l of String(sdp || '').split(/\r?\n/)) {
      if (!l.startsWith('a=candidate:')) continue;
      const t = (/ typ (\w+)/.exec(l) || [])[1];
      if (t === 'host') { if (/\.local /.test(l)) c.mdns++; else c.host++; } else if (c[t] !== undefined) c[t]++;
    }
    return `IP local ${c.host}, mDNS ${c.mdns}, público ${c.srflx}`;
  };
  return `Papel: ${Sync.papel || '?'} · ICE: ${pc.iceConnectionState} · conexão: ${pc.connectionState}<br>Este aparelho: ${tipos(pc.localDescription?.sdp)}<br>Outro aparelho: ${tipos(pc.remoteDescription?.sdp)}`;
}
function falhaConexao() {
  clearTimeout(Sync.timer);
  const diag = diagnosticoConexao();
  syncProgresso('Os celulares não conseguiram se conectar. Confira se os dois estão no <strong>mesmo Wi-Fi</strong> (sem VPN) e tente de novo. Se continuar, use o backup: Exportar → Importar → Juntar.'
    + (diag ? `<details><summary>Detalhes técnicos</summary><p class="dica-campo">${diag}</p></details>` : ''), 'erro-leitura');
}
// O prazo só vale depois que os dois códigos foram trocados; esperando a pessoa ler o QR, o prazo é longo
function vigiarConexao(ms = 45000) {
  clearTimeout(Sync.timer);
  Sync.timer = setTimeout(() => { if (!Sync.dc || Sync.dc.readyState !== 'open') falhaConexao(); }, ms);
}
async function mostrarCodigo(codigo) {
  try {
    $('#sync-qr').innerHTML = await desenharQR(codigo);
  } catch (e) {
    $('#sync-qr').hidden = true;
    syncProgresso(`Não consegui desenhar o QR neste celular (${esc(e.message || e.name || 'erro')}). Use “Copiar código” e cole no outro aparelho.`, 'erro-leitura');
    $('#sync-acoes-codigo').hidden = false;
    $('#sync-qr').dataset.codigo = codigo;
    return;
  }
  $('#sync-qr').hidden = false;
  $('#sync-qr').dataset.codigo = codigo;
  $('#sync-acoes-codigo').hidden = false;
  $('#sync-compartilhar').hidden = !navigator.share;
}

// O Chrome do Android esconde o IP do celular atrás de um nome .local (mDNS), que muitas redes não resolvem.
// Com permissão de câmera concedida, ele revela o IP local verdadeiro. Abre e fecha a câmera só para isso.
async function liberarEnderecosLocais() {
  if (!navigator.mediaDevices?.getUserMedia) return;
  try {
    // Espera o pedido de permissão ser respondido (o limite antigo de 4 s fechava antes de o usuário aceitar)
    syncInstrucao('Se aparecer um pedido de <strong>câmera</strong>, toque em <em>Permitir</em>. Ele ajuda os celulares a se encontrarem.');
    const fluxo = await Promise.race([
      navigator.mediaDevices.getUserMedia({ video: true, audio: false }),
      new Promise((_, f) => setTimeout(() => f(new Error('tempo')), 30000)),
    ]);
    for (const t of fluxo.getTracks()) t.stop();
  } catch (e) { /* sem permissão: segue só com o nome .local */ }
}
// Aparelho A: cria a oferta e mostra o QR
async function iniciarOferta() {
  reiniciarSync();
  mostrarEtapa();
  Sync.papel = 'oferta';
  syncInstrucao('Preparando o código…');
  try {
    await liberarEnderecosLocais();
    Sync.pc = novaConexao();
    configurarCanal(Sync.pc.createDataChannel('diario-do-pet', { ordered: true }));
    await Sync.pc.setLocalDescription(await Sync.pc.createOffer());
    await esperarIce(Sync.pc);
    await mostrarCodigo(await codificarSDP('O', Sync.pc.localDescription.sdp));
    syncInstrucao('<strong>1.</strong> No outro celular, toque em <em>“Ler o código do outro”</em> e aponte para este QR.<br><strong>2.</strong> Ele vai mostrar um código de resposta: toque em <em>“Ler a resposta”</em> aqui e aponte para ele.');
    $('#sync-btn-ler-resposta').hidden = false;
  } catch (e) {
    syncInstrucao('');
    syncProgresso('Este navegador não permite a conexão direta entre aparelhos. Use o backup (Exportar → Importar → Juntar).', 'erro-leitura');
  }
}
// Aparelho B: lê a oferta e mostra a resposta
async function responderOferta(sdp) {
  mostrarEtapa();
  Sync.papel = 'resposta';
  syncInstrucao('Preparando a resposta…');
  await liberarEnderecosLocais();
  Sync.pc = novaConexao();
  Sync.pc.addEventListener('datachannel', (ev) => configurarCanal(ev.channel));
  await Sync.pc.setRemoteDescription({ type: 'offer', sdp });
  await Sync.pc.setLocalDescription(await Sync.pc.createAnswer());
  await esperarIce(Sync.pc);
  await mostrarCodigo(await codificarSDP('R', Sync.pc.localDescription.sdp));
  syncInstrucao('Agora, no <strong>primeiro celular</strong>, toque em <em>“Ler a resposta”</em> e aponte para este QR. Deixe esta tela aberta.');
  vigiarConexao(5 * 60000); // tempo para a pessoa ler este QR no outro celular
}
async function receberCodigo(txt) {
  let d;
  try { d = await decodificarSDP(txt); } catch (e) {
    syncProgresso(e.message === 'compressao' ? 'Este navegador é antigo demais para ler este código. Atualize o navegador.' : 'Esse código não é do Diário do Pet (ou veio cortado).', 'erro-leitura');
    return;
  }
  try {
    if (d.tipo === 'offer') {
      if (Sync.papel === 'oferta') { syncProgresso('Esse é o código deste mesmo tipo. Aqui você precisa ler a <strong>resposta</strong> que aparece no outro celular.', 'erro-leitura'); return; }
      reiniciarSync();
      await responderOferta(d.sdp);
    } else {
      if (Sync.papel !== 'oferta' || !Sync.pc) { syncProgresso('Esse é um código de resposta: ele deve ser lido no celular que tocou em “Começar”.', 'erro-leitura'); return; }
      await Sync.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
      $('#sync-qr').hidden = true;
      $('#sync-acoes-codigo').hidden = true;
      syncInstrucao('Conectando…');
      vigiarConexao();
    }
    syncProgresso('');
  } catch (e) {
    syncProgresso(`Não deu para usar esse código (${esc(e && e.message || 'erro')}). Confira se copiou o código inteiro, começando por DP1, ou comece de novo nos dois celulares.`, 'erro-leitura');
  }
}

/* ----- Conversa pelo canal de dados (em partes de 16 KB) ----- */
const TAM_PARTE = 16000;
function espacoNoCanal(dc) {
  if (dc.bufferedAmount < 1 << 20) return Promise.resolve();
  return new Promise((ok) => {
    dc.bufferedAmountLowThreshold = 1 << 18;
    const f = () => { dc.removeEventListener('bufferedamountlow', f); ok(); };
    dc.addEventListener('bufferedamountlow', f);
  });
}
async function enviarMsg(obj) {
  const dc = Sync.dc;
  if (!dc || dc.readyState !== 'open') return;
  const s = JSON.stringify(obj);
  const id = Math.random().toString(36).slice(2, 10);
  const n = Math.max(1, Math.ceil(s.length / TAM_PARTE));
  for (let i = 0; i < n; i++) {
    await espacoNoCanal(dc);
    if (dc.readyState !== 'open') return;
    dc.send(JSON.stringify({ t: 'p', id, i, n, s: s.slice(i * TAM_PARTE, (i + 1) * TAM_PARTE) }));
  }
}
function configurarCanal(dc) {
  Sync.dc = dc;
  dc.addEventListener('open', aoAbrirCanal);
  dc.addEventListener('message', (ev) => {
    if (dc !== Sync.dc) return;
    let m;
    try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.t !== 'p') return;
    let p = Sync.partes.get(m.id);
    if (!p) { p = { n: m.n, rec: 0, s: new Array(m.n) }; Sync.partes.set(m.id, p); }
    if (p.s[m.i] === undefined) { p.s[m.i] = m.s; p.rec++; }
    if (p.rec === p.n) {
      Sync.partes.delete(m.id);
      let msg;
      try { msg = JSON.parse(p.s.join('')); } catch (e) { console.warn('mensagem inválida', e); return; }
      // uma mensagem por vez, na ordem em que chegaram (fotos são salvas antes do "fim")
      Sync.fila = (Sync.fila || Promise.resolve()).then(() => tratarMsg(msg)).catch((e) => console.warn('sync', e));
    }
  });
  dc.addEventListener('close', () => {
    if (dc === Sync.dc && !Sync.terminou && Sync.papel) syncProgresso('A conexão caiu antes de terminar. Comece de novo nos dois celulares.', 'erro-leitura');
  });
}
function estadoParaEnviar() {
  carimbarMudancas();
  salvar();
  const { petAtual, ...resto } = soUmPet(estado, escopoSync());
  return resto;
}
async function aoAbrirCanal() {
  clearTimeout(Sync.timer);
  syncProgresso(''); // conectou: some qualquer aviso de falha anterior
  pararCamera();
  $('#sync-qr').hidden = true;
  $('#sync-acoes-codigo').hidden = true;
  $('#sync-colar').open = false;
  syncInstrucao('Conectado ✓ Trocando os dados…');
  await enviarMsg({ t: 'estado', app: 'diario-do-pet', v: 1, estado: estadoParaEnviar() });
}
// Pergunta na tela da sincronização: true = manter aqui
function perguntarNaSync(html) {
  return new Promise((ok) => {
    syncInstrucao(`<span>${html}</span><span class="linha-botoes" style="margin-top:8px"><button type="button" class="btn pequeno primario" data-sync-resp="1">Manter aqui</button>
      <button type="button" class="btn pequeno perigo" data-sync-resp="0">Excluir aqui também</button></span>`);
    $('#sync-instrucao').querySelectorAll('[data-sync-resp]').forEach((b) => b.addEventListener('click', () => {
      syncInstrucao('Juntando os dados…');
      ok(b.dataset.syncResp === '1');
    }));
  });
}
async function tratarMsg(m) {
  if (m.t === 'estado') {
    if (m.app !== 'diario-do-pet' || !m.estado || !Array.isArray(m.estado.pets)) { syncProgresso('O outro aparelho mandou dados que não são do Diário do Pet.', 'erro-leitura'); return; }
    const so = escopoSync();
    const remoto = so ? soUmPet(m.estado, so, true) : m.estado;
    const sairiam = petsExcluidosPeloOutro(remoto);
    let manter = [];
    if (sairiam.length) {
      const dc = Sync.dc;
      if (await perguntarNaSync(textoPetsExcluidos(sairiam, 'No outro celular'))) manter = sairiam.map((p) => p.id);
      if (dc !== Sync.dc) return; // cancelou ou recomeçou enquanto a pergunta estava aberta
    }
    Sync.stats = aplicarEstadoRemoto(remoto, { manter });
    Sync.mantidos = manter.length;
    Sync.juntou = true;
    renderListaPets();
    const faltam = [];
    for (const id of idsDeFotos()) {
      if (cacheFotos.has(id)) continue;
      try { if (!(await FotosDB.ler(id))) faltam.push(id); } catch (e) { faltam.push(id); }
    }
    syncInstrucao(`Dados juntados ✓ ${resumoJuncao(Sync.stats)}${faltam.length ? `<br>Recebendo ${plural(faltam.length, 'foto', 'fotos')}…` : ''}`);
    await enviarMsg({ t: 'pedir-fotos', ids: faltam });
  } else if (m.t === 'pedir-fotos') {
    // só envia fotos que podem sair do aparelho (sintomas e consultas), mesmo que o outro peça outras
    const permitidas = new Set(idsDeFotos(soUmPet(estado, escopoSync())));
    for (const id of (m.ids || []).slice(0, 2000)) {
      if (!permitidas.has(id)) continue;
      let url = cacheFotos.get(id);
      if (!url) { try { url = await FotosDB.ler(id); } catch (e) { url = null; } }
      if (url) { await enviarMsg({ t: 'foto', id, url }); Sync.fotosEnviadas++; }
    }
    Sync.respondiFotos = true;
    await enviarMsg({ t: 'fotos-fim' });
    verSeTerminou();
  } else if (m.t === 'foto') {
    if (typeof m.url === 'string' && FOTO_SEGURA.test(m.url) && ID_SEGURO.test(m.id)) {
      Sync.fotosRecebidas += await guardarFotosRecebidas({ [m.id]: m.url });
    }
  } else if (m.t === 'fotos-fim') {
    Sync.recebiFotos = true;
    verSeTerminou();
  } else if (m.t === 'tchau') {
    setTimeout(() => { try { Sync.pc?.close(); } catch (e) { /* ignora */ } }, 500);
  }
}
async function verSeTerminou() {
  if (Sync.terminou || !Sync.juntou || !Sync.recebiFotos || !Sync.respondiFotos) return;
  Sync.terminou = true;
  await enviarMsg({ t: 'tchau' });
  renderTudo();
  renderListaPets();
  syncInstrucao('');
  const fotos = [Sync.fotosRecebidas ? plural(Sync.fotosRecebidas, 'foto recebida', 'fotos recebidas') : '', Sync.fotosEnviadas ? plural(Sync.fotosEnviadas, 'foto enviada', 'fotos enviadas') : ''].filter(Boolean).join(', ');
  const so = estado.pets.find((p) => p.id === escopoSync());
  syncProgresso(`<strong>${Sync.mantidos ? 'Pronto! Os pets que você manteve voltam para o outro celular na próxima sincronização' : so ? `Pronto! Os dados de ${esc(so.nome)} estão iguais nos dois celulares` : 'Pronto! Os dois celulares estão com os mesmos dados'}</strong> ${resumoJuncao(Sync.stats)}${fotos ? `<br>${fotos}.` : ''}`, 'ok-leitura');
  $('#sync-cancelar').textContent = 'Fechar';
  try { localStorage.setItem('diario-pet-ultima-sync', new Date().toISOString()); } catch (e) { /* ignora */ }
  marcarAjuda('sync');
}

$('#btn-abrir-sync').addEventListener('click', abrirSync);
$('#sync-cancelar').addEventListener('click', fecharSync);
$('#sync-btn-mostrar').addEventListener('click', iniciarOferta);
$('#sync-btn-ler').addEventListener('click', () => {
  reiniciarSync();
  mostrarEtapa();
  syncInstrucao('Aponte a câmera para o QR que aparece no outro celular.');
  abrirCamera();
});
$('#sync-btn-ler-resposta').addEventListener('click', () => {
  syncInstrucao('Aponte a câmera para o QR de resposta do outro celular.');
  abrirCamera();
});
$('#sync-usar-texto').addEventListener('click', () => { const t = $('#sync-texto').value.trim(); if (t) receberCodigo(t); });
$('#sync-foto').addEventListener('change', (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) lerQRDeFoto(f); });
$('#sync-copiar').addEventListener('click', async () => {
  const c = $('#sync-qr').dataset.codigo || '';
  try { await navigator.clipboard.writeText(c); syncProgresso('Código copiado. Mande para o outro celular e cole lá em “Colar o código recebido”.', 'ok-leitura'); }
  catch (e) { $('#sync-texto').value = c; $('#sync-colar').open = true; $('#sync-texto').select(); syncProgresso('Copie o código do campo abaixo.'); }
});
$('#sync-compartilhar').addEventListener('click', async () => {
  try { await navigator.share({ text: $('#sync-qr').dataset.codigo || '' }); } catch (e) { /* cancelado */ }
});
