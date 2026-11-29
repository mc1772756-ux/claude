'use strict';
/* =====================================================================
   4. Lembretes: resumo de todos os pets, avisos no celular e agenda completa
   ===================================================================== */
let escopoLemb = 'pet';
try { escopoLemb = localStorage.getItem('diario-pet-lemb-escopo') === 'todos' ? 'todos' : 'pet'; } catch (e) { /* ignora */ }
document.querySelectorAll('input[name="lemb-escopo"]').forEach((el) => {
  el.checked = el.value === escopoLemb;
  el.addEventListener('change', () => {
    escopoLemb = el.value;
    try { localStorage.setItem('diario-pet-lemb-escopo', escopoLemb); } catch (e) { /* ignora */ }
    renderLembretes();
  });
});
const petsDoEscopo = () => (escopoLemb === 'todos' && estado.pets.length > 1 ? estado.pets.map((p) => p.id) : [estado.petAtual]);

// Pendências: atrasados (ainda não resolvidos) + próximos dias
function pendencias(petIds, diasFrente = 30) {
  const hoje = hojeISO();
  const out = [];
  for (const id of petIds) {
    for (const e of eventosDoPet(id, somarDias(hoje, -60), somarDias(hoje, diasFrente))) {
      if (e.feito) continue;
      if (e.data < hoje && !(e.nivel === 'alerta' && !e.compromisso)) continue;
      out.push({ ...e, petId: id });
    }
  }
  return out.sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
}
function renderLembretes() {
  const p = petAtual();
  if (!p) return;
  const varios = estado.pets.length > 1;
  $('#lemb-escopo-grupo').hidden = !varios;
  $('#lemb-escopo-pet').textContent = p.nome;
  const ids = petsDoEscopo();
  const hoje = hojeISO();
  const evs = pendencias(ids);
  const grupos = [
    ['Atrasados', (e) => e.data < hoje, 'atrasada'],
    ['Hoje', (e) => e.data === hoje, 'perto'],
    ['Próximos 7 dias', (e) => e.data > hoje && e.data <= somarDias(hoje, 7), ''],
    ['Até 30 dias', (e) => e.data > somarDias(hoje, 7), ''],
  ];
  const mostrarPet = ids.length > 1;
  let html = '';
  for (const [nome, f, cls] of grupos) {
    const lista = evs.filter(f);
    if (!lista.length) continue;
    html += `<h3 class="lemb-grupo">${nome} <span class="selo-n ${cls}">${lista.length}</span></h3><ul class="lista proximos">`;
    html += lista.map((e) => {
      const item = itemEvento(mostrarPet ? { ...e, titulo: `${nomePet(e.petId)}: ${e.titulo}` } : e);
      return item.replace('<li class="clicavel"', `<li class="clicavel" data-lemb-pet="${e.petId}"`);
    }).join('');
    html += '</ul>';
  }
  $('#lemb-grupos').innerHTML = html || '<p class="vazio-lemb">Nada atrasado nem marcado para os próximos 30 dias.</p>';
  renderNotif();
}
$('#lemb-grupos').addEventListener('click', (ev) => {
  const li = ev.target.closest('[data-lemb-pet]');
  if (!li || ev.target.closest('button, a')) return;
  const [aba, sub] = li.dataset.irEvento.split('|');
  if (li.dataset.lembPet !== estado.petAtual) { estado.petAtual = li.dataset.lembPet; salvar(); aoTrocarPet(); }
  if (aba !== 'agenda') irPara(aba, sub || undefined);
  else { renderTudo(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});

/* ----- Avisos do sistema (notificações) ----- */
let syncPeriodicoAtivo = false;
async function registrarAvisosEmSegundoPlano() {
  try {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, f) => setTimeout(() => f(new Error('sw')), 4000))]);
    if (!reg || !('periodicSync' in reg)) return false;
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => null);
    if (st && st.state !== 'granted') return false;
    await reg.periodicSync.register('diario-pet-lembretes', { minInterval: 6 * 3600e3 });
    return true;
  } catch (e) { return false; }
}
function renderNotif() {
  const st = $('#notif-status'), b = $('#btn-notif'), t = $('#btn-notif-teste');
  if (!('Notification' in window) || EMBUTIDO) {
    st.textContent = /iphone|ipad/i.test(navigator.userAgent)
      ? 'No iPhone, os avisos só funcionam com o app instalado na Tela de Início (Compartilhar → Adicionar à Tela de Início). O jeito mais confiável é exportar a agenda abaixo: os alarmes ficam na agenda do celular.'
      : 'Este navegador não mostra avisos. Exporte a agenda abaixo: os alarmes ficam na agenda do celular.';
    b.hidden = true; t.hidden = true;
    if ($('#cfg-notif-status')) { $('#cfg-notif-status').textContent = st.textContent; $('#cfg-notif-ativar').hidden = true; $('#cfg-notif-teste').hidden = true; }
    return;
  }
  const perm = Notification.permission;
  b.hidden = perm !== 'default';
  t.hidden = perm !== 'granted';
  if (perm === 'granted') {
    st.textContent = syncPeriodicoAtivo
      ? 'Ativado ✓ O celular confere os lembretes algumas vezes por dia, mesmo com o app fechado, e avisa o que está atrasado, para hoje ou amanhã (no máximo um aviso por dia).'
      : 'Ativado ✓ Mas este navegador só deixa conferir os lembretes com o app aberto. Para ter alarme garantido, instale o app (Android: Chrome → Instalar app) ou exporte a agenda abaixo.';
  } else if (perm === 'denied') {
    st.textContent = 'Os avisos estão bloqueados para este site. Para ligar, libere as notificações nas configurações do navegador.';
  } else {
    st.textContent = 'Receba um aviso no celular quando houver vacina, remédio, ração ou retorno atrasado, para hoje ou para amanhã.';
  }
  if ($('#cfg-notif-status')) { $('#cfg-notif-status').textContent = st.textContent; $('#cfg-notif-ativar').hidden = b.hidden; $('#cfg-notif-teste').hidden = t.hidden; }
}
function renderConfigNotif() {
  const pr = prefsNotif();
  $('#cfg-notif-cats').innerHTML = Object.entries(NOTIF_CATS).map(([k, c]) =>
    `<label class="check"><input type="checkbox" data-notif-cat="${k}"${pr.cats[k] === false ? '' : ' checked'}> ${c.nome}</label>`).join('');
  $('#cfg-notif-antec').value = String(pr.antecedencia);
  $('#cfg-notif-atrasados').checked = pr.atrasados;
  $('#cfg-backup-dias').value = String(pr.backupDias);
  const st = $('#notif-status');
  $('#cfg-notif-status').textContent = st ? st.textContent : '';
  $('#cfg-notif-ativar').hidden = $('#btn-notif').hidden;
  $('#cfg-notif-teste').hidden = $('#btn-notif-teste').hidden;
  mostrarVersaoApp();
}
function salvarConfigNotif() {
  const pr = { cats: {}, antecedencia: Number($('#cfg-notif-antec').value), atrasados: $('#cfg-notif-atrasados').checked, backupDias: Number($('#cfg-backup-dias').value) };
  $('#cfg-notif-cats').querySelectorAll('[data-notif-cat]').forEach((i) => { if (!i.checked) pr.cats[i.dataset.notifCat] = false; });
  gravarPrefsNotif(pr);
  gravarLembretesParaAvisos();
  atualizarLembreteBackup();
}
$('#cfg-notif').addEventListener('change', salvarConfigNotif);
$('#cfg-notif-ativar').addEventListener('click', () => $('#btn-notif').click());
$('#cfg-notif-teste').addEventListener('click', () => $('#btn-notif-teste').click());

// Versão do app e aviso de versão nova (o service worker troca sozinho; a página só precisa recarregar)
async function mostrarVersaoApp() {
  let v = '';
  try { v = ((await caches.keys()).find((k) => /^diario-pet-v\d+/.test(k)) || '').replace('diario-pet-', ''); } catch (e) { /* sem cache */ }
  $('#cfg-versao').textContent = v ? `Versão instalada: ${v}.` : 'Versão não disponível neste navegador.';
}
$('#btn-buscar-atualizacao').addEventListener('click', async () => {
  const el = $('#cfg-versao');
  el.textContent = 'Procurando atualização…';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('sem service worker');
    await reg.update();
    setTimeout(() => { if ($('#aviso-versao').hidden) { mostrarVersaoApp().then(() => { el.textContent += ' Você já está na versão mais recente.'; }); } }, 2500);
  } catch (e) { el.textContent = 'Não consegui procurar agora (sem internet ou app não instalado). Tente de novo mais tarde.'; }
});
if ('serviceWorker' in navigator) {
  const jaTinhaControle = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (jaTinhaControle) $('#aviso-versao').hidden = false; });
}
$('#btn-atualizar-app').addEventListener('click', () => location.reload());

async function mostrarNotificacao(titulo, corpo) {
  const opcoes = { body: corpo, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'diario-pet-lembretes' };
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, f) => setTimeout(() => f(new Error('sw')), 3000))]);
    await reg.showNotification(titulo, opcoes);
  } catch (e) { try { new Notification(titulo, opcoes); } catch (e2) { /* sem aviso */ } }
}
// Mesmo texto que o service worker monta (ver sw.js)
function textoAviso(eventos, hoje, ant = 1, mostrarAtrasados = true) {
  const amanha = somarDias(hoje, 1);
  const atras = mostrarAtrasados ? eventos.filter((e) => e.data < hoje && e.atrasavel !== false) : [];
  const deHoje = eventos.filter((e) => e.data === hoje), deAmanha = eventos.filter((e) => e.data > hoje && e.data <= somarDias(hoje, ant));
  const partes = [];
  if (atras.length) partes.push(plural(atras.length, 'atrasado', 'atrasados'));
  if (deHoje.length) partes.push(`${deHoje.length} para hoje`);
  if (deAmanha.length) partes.push(ant === 1 ? `${deAmanha.length} para amanhã` : `${deAmanha.length} nos próximos ${ant} dias`);
  const linhas = [...atras, ...deHoje, ...deAmanha].slice(0, 4).map((e) => `• ${e.pet}: ${e.titulo}${e.data < hoje ? ' (atrasado)' : e.data === amanha ? ' (amanhã)' : e.data > hoje ? ` (${e.data.slice(8)}/${e.data.slice(5, 7)})` : ''}`);
  return { titulo: `Diário do Pet: ${partes.join(', ')}`, corpo: linhas.join('\n') };
}
$('#btn-notif').addEventListener('click', async () => {
  try { await Notification.requestPermission(); } catch (e) { /* ignora */ }
  if (Notification.permission === 'granted') syncPeriodicoAtivo = await registrarAvisosEmSegundoPlano();
  gravarLembretesParaAvisos();
  renderNotif();
});
$('#btn-notif-teste').addEventListener('click', () => {
  const pr = prefsNotif();
  const evs = dadosParaAvisos().filter((e) => e.data <= somarDias(hojeISO(), pr.antecedencia) && (pr.atrasados || e.data >= hojeISO()));
  if (evs.length) { const t = textoAviso(evs, hojeISO(), pr.antecedencia, pr.atrasados); mostrarNotificacao(t.titulo, t.corpo); }
  else mostrarNotificacao('Diário do Pet', 'Os avisos estão funcionando. Nada atrasado nem para hoje ou amanhã.');
});

// O service worker não lê o localStorage: deixamos um resumo dos lembretes no Cache Storage
// Tipos de lembrete que o app mostra como "atrasado" depois que a data passa
// (vacina/vermífugo/antipulgas, plano de vacinas, retorno e validade da ração)
const PODE_ATRASAR = /^(sau-|plano-|ret-|rac-val)/;
function dadosParaAvisos() {
  const pr = prefsNotif();
  return pendencias(estado.pets.map((p) => p.id), 45)
    .filter((e) => { const c = categoriaNotif(e.chave); return !c || pr.cats[c] !== false; })
    .map((e) => ({ data: e.data, hora: e.hora || '', titulo: e.titulo, pet: nomePet(e.petId), atrasavel: PODE_ATRASAR.test(e.chave) }));
}
let timerAvisos = 0;
function gravarLembretesParaAvisos() {
  clearTimeout(timerAvisos);
  timerAvisos = setTimeout(() => {
    if (!('caches' in window) || EMBUTIDO) return;
    let eventos;
    try { eventos = dadosParaAvisos(); } catch (e) { return; }
    caches.open('diario-pet-lembretes').then((c) => c.put('lembretes-dados.json',
      new Response(JSON.stringify({ gerado: Date.now(), eventos, config: { antecedencia: prefsNotif().antecedencia, atrasados: prefsNotif().atrasados } }), { headers: { 'Content-Type': 'application/json' } }))).catch(() => {});
  }, 1500);
}
// Muda a cada gravação: os cálculos pesados (padrões) só refazem quando os dados mudam
let versaoDados = 0;
function aposSalvar() { versaoDados++; gravarLembretesParaAvisos(); }
if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
  registrarAvisosEmSegundoPlano().then((ok) => { syncPeriodicoAtivo = ok; if (abaAtual === 'agenda') renderNotif(); });
}
gravarLembretesParaAvisos();

/* ----- Exportar a agenda completa (.ics) ----- */
function statusLemb(html, classe = '') {
  const el = $('#lemb-status');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}
$('#btn-exportar-agenda').addEventListener('click', () => {
  const meses = Number($('#lemb-periodo').value) || 12;
  const hoje = hojeISO();
  const fim = somarDias(somarMeses(hoje, meses), -1); // janela exata: o dia final não entra de novo (evita aniversário duplicado)
  const ids = petsDoEscopo();
  const vistos = new Set();
  const evs = [];
  for (const id of ids) {
    for (const e of eventosDoPet(id, hoje, fim)) {
      if (e.feito) continue;
      const g = e.google || {
        uid: `${e.chave}-${id}`, titulo: `${nomePet(id)}: ${e.titulo}`, data: e.data, hora: e.hora || undefined,
        detalhes: `${e.detalhe ? e.detalhe + '.\n' : ''}Registrado no Diário do Pet.`, alarmes: e.hora ? ['-PT1H'] : ['PT9H'],
      };
      if (vistos.has(g.uid)) continue;
      vistos.add(g.uid);
      evs.push(g);
    }
  }
  if (!evs.length) { statusLemb('Nada para exportar nesse período.', 'erro-leitura'); return; }
  const nome = nomeArquivo('agenda', ids.length > 1 ? 'todos-os-pets' : nomePet(ids[0])) + '.ics';
  baixarTexto(nome, arquivoICS(evs));
  statusLemb(`${plural(evs.length, 'lembrete', 'lembretes')} em <strong>${esc(nome)}</strong>. Abra o arquivo para pôr na agenda do celular (os repetidos e os já importados são atualizados, não duplicados).`, 'ok-leitura');
});

/* =====================================================================
   5. Detector de padrões nos registros
   ===================================================================== */
const chaveSintoma = (s) => (s.tipo === 'outro' && s.outroNome ? 'outro:' + normalizar(s.outroNome) : s.tipo);
// Dias seguidos com o mesmo sintoma contam como um episódio
function episodios(petId, filtro) {
  const datas = [...new Set(estado.sintomas.filter((s) => s.petId === petId && filtro(s)).map((s) => s.data))].sort();
  const ep = [];
  for (const d of datas) {
    if (ep.length && diasEntre(ep[ep.length - 1].fim, d) <= 1) ep[ep.length - 1].fim = d;
    else ep.push({ ini: d, fim: d });
  }
  return ep;
}
function regressao(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const b = den ? num / den : 0;
  return { a: my - b * mx, b };
}
const mesAno = (iso) => `${NOMES_MES_LONGO[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
const fmtPct = (n) => fmtNum(Math.abs(n), Math.abs(n) < 10 ? 1 : 0) + '%';
const tempoTexto = (dias) => (dias < 21 ? plural(dias, 'dia', 'dias') : dias < 70 ? plural(Math.round(dias / 7), 'semana', 'semanas') : plural(Math.round(dias / 30), 'mês', 'meses'));
const contarEm = (ep, ini, fim) => ep.filter((e) => e.ini >= ini && e.ini <= fim).length;

function padroesPeso(p) {
  const out = [];
  const pesos = estado.pesos.filter((x) => x.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
  if (pesos.length < 2) return out;
  const ult = pesos[pesos.length - 1];
  if (diasEntre(ult.data, hojeISO()) > 120) return out;
  const janela = pesos.filter((x) => diasEntre(x.data, ult.data) <= 120);
  const span = janela.length >= 2 ? diasEntre(janela[0].data, ult.data) : 0;
  if (span < 14) return out;
  const { a, b } = regressao(janela.map((x) => diasEntre(janela[0].data, x.data)), janela.map((x) => x.kg));
  const ini = a, fim = a + b * span;
  if (!(ini > 0)) return out;
  const pct = ((fim - ini) / ini) * 100;
  const pctSemana = ((b * 7) / ini) * 100;
  const meses = p.nascimento ? idadeEmMeses(p.nascimento) : null;
  const ecc = ultimaAvaliacao(p.id);
  const como = `Linha de tendência sobre ${plural(janela.length, 'pesagem', 'pesagens')} de ${fmtData(janela[0].data)} a ${fmtData(ult.data)} (${fmtKg(ini)} → ${fmtKg(fim)}; ${pctSemana >= 0 ? '+' : '−'}${fmtNum(Math.abs(pctSemana), 1)}% por semana).`;
  const base = { ic: 'peso', aba: 'peso', sub: 'peso', como };
  if (meses !== null && meses < 12) {
    if (pct <= -3) out.push({ ...base, chave: `peso-filhote-${p.id}-${ult.data}`, nivel: 'atencao', titulo: `${p.nome} está perdendo peso`, texto: `Caiu ${fmtPct(pct)} em ${tempoTexto(span)}. Filhote deveria estar ganhando peso: vale levar ao veterinário.` });
    return out;
  }
  const emDieta = ecc && ecc.escore >= 6;
  if (pct <= -5) {
    const rapido = pctSemana < -2;
    out.push({ ...base, chave: `peso-perda-${p.id}-${ult.data}`, nivel: emDieta && !rapido ? 'bom' : 'atencao',
      titulo: emDieta ? (rapido ? 'Emagrecendo rápido demais' : 'A dieta está funcionando') : `${p.nome} perdeu peso`,
      texto: `Perdeu ${fmtPct(pct)} em ${tempoTexto(span)} (${fmtKg(ini)} → ${fmtKg(fim)}).` + (emDieta
        ? (rapido ? ' Mais de 2% por semana pode fazer mal (principalmente em gatos): fale com o veterinário sobre a quantidade.' : ' Ritmo seguro é até ~1% a 2% por semana.')
        : ' Perda de peso sem dieta merece consulta, principalmente em gatos e pets idosos.') });
  } else if (pct >= 5) {
    const magro = ecc && ecc.escore <= 4;
    out.push({ ...base, chave: `peso-ganho-${p.id}-${ult.data}`, nivel: magro ? 'bom' : 'atencao', titulo: magro ? 'Recuperando peso' : `${p.nome} engordou`,
      texto: `Ganhou ${fmtPct(pct)} em ${tempoTexto(span)} (${fmtKg(ini)} → ${fmtKg(fim)}).` + (magro ? ' Bom sinal para quem estava abaixo do peso.' : ' Confira a quantidade de ração e os petiscos; avaliar o corpo (ECC) ajuda a saber se é excesso.') });
  }
  // Previsão de quando chega ao peso ideal estimado pela última avaliação de corpo
  if (ecc?.pesoIdeal && Math.abs(b) > 1e-4) {
    const alvo = ecc.pesoIdeal;
    const falta = alvo - ult.kg;
    if (Math.abs(falta) / alvo > 0.02 && Math.sign(falta) === Math.sign(b)) {
      const dias = Math.round(falta / b);
      if (dias > 7 && dias < 730) out.push({ ...base, chave: `peso-prev-${p.id}-${ult.data}`, nivel: 'info', ic: 'alvo', titulo: 'Previsão para o peso ideal',
        texto: `No ritmo atual, ${esc(p.nome)} chega ao peso ideal estimado (${fmtKg(alvo)}) por volta de ${mesAno(somarDias(ult.data, dias))}.`,
        como: `${como} Peso ideal da avaliação de corpo de ${fmtData(ecc.data)}.` });
    }
  }
  return out;
}

function padroesSintomas(p) {
  const out = [];
  const hoje = hojeISO();
  const tipos = new Map();
  for (const s of estado.sintomas) if (s.petId === p.id && s.tipo !== 'cio') tipos.set(chaveSintoma(s), s);
  for (const [k, ex] of tipos) {
    const nome = nomeSintoma(ex);
    const ic = (SINTOMAS[ex.tipo] || SINTOMAS.outro).ic;
    const ep = episodios(p.id, (s) => chaveSintoma(s) === k).filter((e) => e.ini >= somarDias(hoje, -365));
    // Repetição em intervalos regulares
    if (ep.length >= 4) {
      const gaps = ep.slice(1).map((e, i) => diasEntre(ep[i].ini, e.ini));
      const m = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      const dp = Math.sqrt(gaps.reduce((a, g) => a + (g - m) ** 2, 0) / gaps.length);
      if (m >= 4 && m <= 120 && dp / m <= 0.35) {
        const prox = somarDias(ep[ep.length - 1].ini, Math.round(m));
        out.push({ chave: `ciclo-${p.id}-${k}-${ep[ep.length - 1].ini}`, nivel: 'atencao', ic, aba: 'diario', sub: 'sintomas',
          titulo: `${nome}: se repete a cada ~${plural(Math.round(m), 'dia', 'dias')}`,
          texto: `${plural(ep.length, 'episódio', 'episódios')} desde ${fmtData(ep[0].ini)}, em intervalos parecidos.${prox >= hoje ? ` Se o padrão continuar, o próximo seria por volta de ${fmtData(prox)}.` : ''} Anote o que aconteceu antes (comida nova, petisco, passeio, remédio): ajuda o veterinário a achar a causa.`,
          como: `Intervalos entre episódios: ${gaps.join(', ')} dias (média ${fmtNum(m, 0)}, variação de ${fmtNum((dp / m) * 100, 0)}%). Dias seguidos contam como um episódio.` });
      }
    }
    // Ficando mais frequente
    const primeiro = ep[0]?.ini;
    if (primeiro && diasEntre(primeiro, hoje) >= 60) {
      const n30 = contarEm(ep, somarDias(hoje, -29), hoje);
      const antes = contarEm(ep, somarDias(hoje, -119), somarDias(hoje, -30));
      const mediaAntes = antes / 3;
      if (n30 >= 3 && n30 >= 2 * Math.max(mediaAntes, 0.5)) {
        out.push({ chave: `freq-${p.id}-${k}-${hoje.slice(0, 7)}`, nivel: 'atencao', ic, aba: 'diario', sub: 'sintomas',
          titulo: `${nome}: mais frequente`,
          texto: `${plural(n30, 'episódio', 'episódios')} nos últimos 30 dias, contra uma média de ${fmtNum(mediaAntes, 1)} por mês nos 3 meses anteriores.`,
          como: 'Compara os episódios dos últimos 30 dias com a média mensal dos 90 dias anteriores.' });
      }
    }
  }
  return out;
}

const DIGESTIVOS = ['vomito', 'diarreia', 'apetite', 'sangue'];
const EFEITOS_REMEDIO = ['vomito', 'diarreia', 'apetite', 'apatia', 'coceira'];
const nomesTipos = (tipos, p) => [...new Set(estado.sintomas.filter((s) => s.petId === p.id && tipos.includes(s.tipo)).map((s) => SINTOMAS[s.tipo].nome.toLowerCase()))];
function antesDepois(p, tipos, data, dias) {
  const ep = episodios(p.id, (s) => tipos.includes(s.tipo));
  const depois = ep.filter((e) => e.ini >= data && e.ini <= somarDias(data, dias));
  const antes = ep.filter((e) => e.ini < data && e.ini >= somarDias(data, -dias));
  return { antes: antes.length, depois: depois.length, tiposDepois: [...new Set(estado.sintomas.filter((s) => s.petId === p.id && tipos.includes(s.tipo) && s.data >= data && s.data <= somarDias(data, dias)).map((s) => SINTOMAS[s.tipo].nome.toLowerCase()))] };
}
const suspeito = (r) => r.depois >= 2 && r.depois >= 2 * r.antes + 1;

function padroesCausas(p) {
  const out = [];
  const hoje = hojeISO();
  // Troca de ração → problemas digestivos ou coceira
  for (const m of estado.mudancasRacao.filter((x) => x.petId === p.id && x.data >= somarDias(hoje, -150) && diasEntre(x.data, hoje) >= 5)) {
    for (const [tipos, rotulo] of [[DIGESTIVOS, 'digestivos'], [['coceira'], 'de pele']]) {
      const r = antesDepois(p, tipos, m.data, 21);
      if (!suspeito(r)) continue;
      out.push({ chave: `racao-${p.id}-${m.id}-${rotulo}`, nivel: 'atencao', ic: 'racao', aba: 'peso', sub: 'racao',
        titulo: `Sintomas ${rotulo} depois da troca de ração`,
        texto: `Em ${fmtData(m.data)} a ração mudou de ${esc(m.de)} para ${esc(m.para)}. Nas 3 semanas seguintes houve ${plural(r.depois, 'episódio', 'episódios')} (${r.tiposDepois.join(', ')}), contra ${r.antes} nas 3 semanas antes. A troca deve ser gradual (7 a 10 dias); se continuar, pode ser intolerância a algum ingrediente.`,
        como: 'Compara episódios de sintomas nas 3 semanas antes e depois da troca de marca registrada na aba Ração.' });
    }
  }
  // Remédio novo → possível efeito colateral
  for (const rem of estado.remedios.filter((x) => x.petId === p.id && x.inicio && x.inicio >= somarDias(hoje, -120) && diasEntre(x.inicio, hoje) >= 3)) {
    const r = antesDepois(p, EFEITOS_REMEDIO, rem.inicio, 14);
    if (!suspeito(r)) continue;
    out.push({ chave: `remedio-${p.id}-${rem.id}`, nivel: 'atencao', ic: 'pilula', aba: 'saude', sub: 'clinico',
      titulo: `Sintomas depois de começar ${rem.nome}`,
      texto: `Desde ${fmtData(rem.inicio)} houve ${plural(r.depois, 'episódio', 'episódios')} de ${r.tiposDepois.join(', ')} em 2 semanas, contra ${r.antes} nas 2 semanas antes. Pode ser efeito do remédio ou da doença: não pare por conta própria, fale com o veterinário.`,
      como: 'Compara episódios de vômito, diarreia, falta de apetite, apatia e coceira nas 2 semanas antes e depois do início do remédio.' });
  }
  // Coceira logo depois do banho
  const banhos = estado.banhos.filter((b) => b.petId === p.id && semTosa(b) && b.data >= somarDias(hoje, -365)).map((b) => b.data).sort();
  const coceira = episodios(p.id, (s) => s.tipo === 'coceira').filter((e) => e.ini >= somarDias(hoje, -365));
  if (banhos.length >= 2 && coceira.length >= 3) {
    const cobertosSet = new Set();
    for (const b of banhos) for (let i = 0; i <= 3; i++) cobertosSet.add(somarDias(b, i));
    const posBanho = (d) => cobertosSet.has(d);
    const n = coceira.filter((e) => posBanho(e.ini)).length;
    const ini = [banhos[0], coceira[0].ini].sort()[0];
    const total = Math.max(1, diasEntre(ini, hoje) + 1);
    let cobertos = 0;
    for (const d of cobertosSet) if (d >= ini && d <= hoje) cobertos++;
    const esperado = cobertos / total;
    const frac = n / coceira.length;
    if (n >= 3 && frac >= 0.6 && frac >= 2 * esperado) {
      out.push({ chave: `banho-${p.id}-${coceira[coceira.length - 1].ini}`, nivel: 'info', ic: 'banho', aba: 'diario', sub: 'sintomas',
        titulo: 'A coceira costuma vir depois do banho',
        texto: `${n} de ${coceira.length} episódios de coceira começaram até 3 dias depois de um banho. Pode ser o xampu, o perfume ou o pelo mal seco: peça ao pet shop um produto hipoalergênico e secagem completa.`,
        como: `Só ${fmtNum(esperado * 100, 0)}% dos dias do período ficam até 3 dias depois de um banho; ${fmtNum(frac * 100, 0)}% das coceiras caíram nesses dias.` });
    }
  }
  // Escore corporal mudando
  const eccs = estado.ecc.filter((x) => x.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
  if (eccs.length >= 2) {
    const [x, y] = eccs.slice(-2);
    const d = y.escore - x.escore;
    if (Math.abs(d) >= 2 && diasEntre(x.data, y.data) <= 240) {
      const bom = (d < 0 && x.escore > 5) || (d > 0 && x.escore < 5);
      out.push({ chave: `ecc-${p.id}-${y.id}`, nivel: bom ? 'bom' : 'atencao', ic: 'alvo', aba: 'peso', sub: 'ecc',
        titulo: `Corpo: de ${x.escore}/9 para ${y.escore}/9`,
        texto: bom ? 'Está indo na direção do ideal (5/9). Continue assim.' : `Mudou ${Math.abs(d)} pontos em ${tempoTexto(diasEntre(x.data, y.data))}, se afastando do ideal (5/9). Reveja a quantidade de ração.`,
        como: `Avaliações de ${fmtData(x.data)} e ${fmtData(y.data)}.` });
    }
  }
  return out;
}

function padroesGastos(p) {
  const out = [];
  const hoje = hojeISO();
  const gs = estado.gastos.filter((g) => g.petId === p.id && g.valor > 0 && g.data <= hoje);
  if (gs.length < 5) return out;
  const soma = (ini, fim) => gs.filter((g) => g.data >= ini && g.data <= fim).reduce((a, g) => a + g.valor, 0);
  const ult = soma(somarDias(hoje, -89), hoje), ant = soma(somarDias(hoje, -179), somarDias(hoje, -90));
  const primeiro = gs.map((g) => g.data).sort()[0];
  if (ant >= 50 && ult >= 1.5 * ant && ult - ant >= 100 && diasEntre(primeiro, hoje) >= 150) {
    const porCat = (ini, fim) => { const o = {}; for (const g of gs) if (g.data >= ini && g.data <= fim) o[g.categoria] = (o[g.categoria] || 0) + g.valor; return o; };
    const a = porCat(somarDias(hoje, -89), hoje), b = porCat(somarDias(hoje, -179), somarDias(hoje, -90));
    const [cat, dif] = Object.keys(a).map((c) => [c, a[c] - (b[c] || 0)]).sort((x, y) => y[1] - x[1])[0] || [];
    out.push({ chave: `gasto-alta-${p.id}-${hoje.slice(0, 7)}`, nivel: 'info', ic: 'moedas', aba: 'diario', sub: 'gastos',
      titulo: `Gastos subiram ${fmtPct(((ult - ant) / ant) * 100)}`,
      texto: `${fmtReais(ult)} nos últimos 3 meses, contra ${fmtReais(ant)} nos 3 anteriores.${cat && dif > 0 ? ` O que mais cresceu: ${esc(CATEGORIAS[cat] || cat)} (+${fmtReais(dif)}).` : ''}`,
      como: 'Soma dos gastos deste pet em dois períodos de 90 dias.' });
  }
  const desde = primeiro > somarDias(hoje, -364) ? primeiro : somarDias(hoje, -364);
  const dias = diasEntre(desde, hoje) + 1;
  if (dias >= 60) {
    const total = soma(desde, hoje);
    const ano = (total / dias) * 365;
    const cats = {};
    for (const g of gs) if (g.data >= desde) cats[g.categoria] = (cats[g.categoria] || 0) + g.valor;
    const [top, v] = Object.entries(cats).sort((x, y) => y[1] - x[1])[0] || [];
    out.push({ chave: `gasto-ano-${p.id}-${hoje.slice(0, 7)}`, nivel: 'info', ic: 'moedas', aba: 'diario', sub: 'gastos',
      titulo: `≈ ${fmtReais(ano)} por ano`,
      texto: `No ritmo dos últimos ${dias >= 360 ? '12 meses' : tempoTexto(dias)}, ${esc(p.nome)} custa cerca de ${fmtReais(ano / 12)} por mês.${top ? ` A maior parte vai para ${esc((CATEGORIAS[top] || top).toLowerCase())} (${fmtNum((v / total) * 100, 0)}%).` : ''}`,
      como: `${fmtReais(total)} registrados desde ${fmtData(desde)}, projetados para 365 dias.` });
  }
  return out;
}

const cachePadroes = new Map();
function padroesDoPet(p) {
  const chave = `${p.id}|${versaoDados}|${hojeISO()}`;
  if (cachePadroes.has(chave)) return cachePadroes.get(chave);
  cachePadroes.clear();
  const r = calcularPadroes(p);
  cachePadroes.set(chave, r);
  return r;
}
function calcularPadroes(p) {
  const todos = [];
  for (const f of [padroesPeso, padroesSintomas, padroesCausas, padroesGastos]) {
    try { todos.push(...f(p)); } catch (e) { console.warn('padrão', f.name, e); }
  }
  const ordem = { atencao: 0, bom: 1, info: 2 };
  return todos.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
}
function padroesOcultos() { try { return new Set(JSON.parse(localStorage.getItem('diario-pet-padroes-ocultos') || '[]')); } catch (e) { return new Set(); } }
function guardarOcultos(s) { try { localStorage.setItem('diario-pet-padroes-ocultos', JSON.stringify([...s].slice(-300))); } catch (e) { /* ignora */ } }
let verOcultos = false;
function renderPadroes() {
  const p = petAtual();
  if (!p) return;
  const ocultos = padroesOcultos();
  const todos = padroesDoPet(p);
  const nOcultos = todos.filter((x) => ocultos.has(x.chave)).length;
  const lista = verOcultos ? todos : todos.filter((x) => !ocultos.has(x.chave));
  $('#cartao-padroes').hidden = !todos.length;
  const icNivel = { atencao: ' perto-ic', bom: ' ok-ic', info: '' };
  $('#lista-padroes').innerHTML = lista.slice(0, 8).map((x) => `
    <li class="padrao" data-padrao-ir="${x.aba}|${x.sub || ''}">
      <span class="ic-lista${icNivel[x.nivel]}">${ic(x.ic)}</span>
      <div class="info">
        <div class="principal">${esc(x.titulo)}</div>
        <div class="secundario">${x.texto}</div>
        <details><summary>Como calculei</summary><p>${x.como}</p></details>
      </div>
      <button type="button" class="btn pequeno" data-ocultar-padrao="${esc(x.chave)}" aria-label="${ocultos.has(x.chave) ? 'Mostrar de novo' : 'Ocultar'}">${ocultos.has(x.chave) ? '↺' : '✕'}</button>
    </li>`).join('') || '<li class="vazio">Tudo oculto.</li>';
  const b = $('#btn-padroes-ocultos');
  b.hidden = !nOcultos;
  b.textContent = verOcultos ? 'Esconder os ocultos' : `Ver ${plural(nOcultos, 'oculto', 'ocultos')}`;
}
$('#lista-padroes').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-ocultar-padrao]');
  if (b) {
    const s = padroesOcultos();
    if (s.has(b.dataset.ocultarPadrao)) s.delete(b.dataset.ocultarPadrao); else s.add(b.dataset.ocultarPadrao);
    guardarOcultos(s);
    renderPadroes();
    return;
  }
  if (ev.target.closest('details, button, a')) return;
  const li = ev.target.closest('[data-padrao-ir]');
  if (li) { const [aba, sub] = li.dataset.padraoIr.split('|'); irPara(aba, sub || undefined); }
});
$('#btn-padroes-ocultos').addEventListener('click', () => { verOcultos = !verOcultos; renderPadroes(); });

/* =====================================================================
   6. Vários pets: visão geral, comparação e registro em lote
   ===================================================================== */
function proximaDoseTipo(petId, tipo) {
  const regs = saudeDoPet(petId);
  const ids = vigentes(regs);
  return regs.filter((r) => ids.has(r.id) && r.tipo === tipo && r.proxima).map((r) => r.proxima).sort()[0] || '';
}
function gastoPeriodo(petId, dias) {
  const ini = somarDias(hojeISO(), -(dias - 1));
  return estado.gastos.filter((g) => g.petId === petId && g.data >= ini && g.data <= hojeISO()).reduce((a, g) => a + (g.valor || 0), 0);
}
function renderTodosPets() {
  const varios = estado.pets.length > 1;
  $('#cartao-todos-pets').hidden = !varios;
  if (!varios) { $('#cartao-lote').hidden = true; return; }
  const hoje = hojeISO();
  $('#lista-todos-pets').innerHTML = estado.pets.map((p) => {
    const al = avisosDoPet(p.id);
    const nA = al.filter((a) => a.nivel === 'atrasada').length, nP = al.length - nA;
    const pesos = estado.pesos.filter((x) => x.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
    const ecc = ultimaAvaliacao(p.id);
    const prox = eventosDoPet(p.id, hoje, somarDias(hoje, 60)).find((e) => !e.feito);
    const atual = p.id === estado.petAtual;
    const det = [idadeDoPet(p), pesos.length ? fmtKg(pesos[pesos.length - 1].kg) : '', ecc ? `ECC ${ecc.escore}/9` : ''].filter(Boolean).join(' · ');
    return `<li class="clicavel${atual ? ' atual' : ''}" data-trocar-pet="${p.id}">
      <span class="avatar mini" aria-hidden="true">${avatarHTML(p, 40)}</span>
      <div class="info">
        <div class="principal">${esc(p.nome)}${atual ? ' <span class="delta">aberto</span>' : ''}</div>
        <div class="secundario">${esc(det || ESPECIES[p.especie].nome)}</div>
        <div class="secundario">${prox ? `Próximo: ${esc(prox.titulo)} — ${quandoTexto(prox.data)[0]}` : 'Nada marcado nos próximos 60 dias'}</div>
      </div>
      <span class="selos">${nA ? `<span class="selo-n atrasada" title="atrasados">${nA}</span>` : ''}${nP ? `<span class="selo-n perto" title="avisos">${nP}</span>` : ''}</span>
    </li>`;
  }).join('');
  if ($('#comparar-pets').open) renderComparacao();
}
function renderComparacao() {
  const hoje = hojeISO();
  const linhas = [
    ['Espécie / raça', (p) => esc([ESPECIES[p.especie]?.nome, p.raca].filter(Boolean).join(' · '))],
    ['Idade', (p) => idadeDoPet(p) || '—'],
    ['Peso', (p) => { const ps = estado.pesos.filter((x) => x.petId === p.id).sort((a, b) => a.data.localeCompare(b.data)); return ps.length ? `${fmtKg(ps[ps.length - 1].kg)}<small>${fmtDataCurta(ps[ps.length - 1].data)}</small>` : '—'; }],
    ['Corpo (ECC)', (p) => { const e = ultimaAvaliacao(p.id); return e ? `${e.escore}/9${e.pesoIdeal ? `<small>ideal ${fmtKg(e.pesoIdeal)}</small>` : ''}` : '—'; }],
    ['Ração por dia', (p) => { const r = racaoDoPet(p.id); return r && r.refeicoes.length ? fmtG(totalDia(r.refeicoes)) : '—'; }],
    ['Ração acaba', (p) => { const e = estoqueRacao(p); return e?.acaba ? fmtDataCurta(e.acaba) : '—'; }],
    ['Próx. vacina', (p) => { const d = proximaDoseTipo(p.id, 'vacina'); return d ? `<span class="${d < hoje ? 'txt-erro' : ''}">${fmtDataCurta(d)}</span>` : '—'; }],
    ['Próx. vermífugo', (p) => { const d = proximaDoseTipo(p.id, 'vermifugo'); return d ? `<span class="${d < hoje ? 'txt-erro' : ''}">${fmtDataCurta(d)}</span>` : '—'; }],
    ['Próx. antipulgas', (p) => { const d = proximaDoseTipo(p.id, 'antipulgas'); return d ? `<span class="${d < hoje ? 'txt-erro' : ''}">${fmtDataCurta(d)}</span>` : '—'; }],
    ['Remédios em uso', (p) => String(estado.remedios.filter((r) => r.petId === p.id && remedioAtivo(r) && r.inicio <= hoje).length || '—')],
    ['Sintomas (30 dias)', (p) => String(estado.sintomas.filter((s) => s.petId === p.id && s.data >= somarDias(hoje, -29)).length || '—')],
    ['Último banho', (p) => { const b = estado.banhos.filter((x) => x.petId === p.id && semTosa(x)).map((x) => x.data).sort().pop(); return b ? textoHaDias(b) : '—'; }],
    ['Gastos (30 dias)', (p) => fmtReais(gastoPeriodo(p.id, 30))],
    ['Gastos (12 meses)', (p) => fmtReais(gastoPeriodo(p.id, 365))],
  ];
  $('#tabela-comparar').innerHTML = `<table>
    <thead><tr><th scope="col"></th>${estado.pets.map((p) => `<th scope="col">${esc(p.nome)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(([rot, f]) => `<tr><th scope="row">${rot}</th>${estado.pets.map((p) => { let v; try { v = f(p); } catch (e) { v = '—'; } return `<td>${v}</td>`; }).join('')}</tr>`).join('')}</tbody>
  </table>`;
}
$('#comparar-pets').addEventListener('toggle', () => { if ($('#comparar-pets').open) renderComparacao(); });
$('#lista-todos-pets').addEventListener('click', (ev) => {
  const li = ev.target.closest('[data-trocar-pet]');
  if (!li || li.dataset.trocarPet === estado.petAtual) return;
  estado.petAtual = li.dataset.trocarPet;
  salvar();
  aoTrocarPet();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

/* ----- Registro em lote ----- */
const LOTE_PADRAO = { vermifugo: '90', antipulgas: '30', vacina: '365', banho: '' };
const loteTipo = () => document.querySelector('input[name="lote-tipo"]:checked')?.value || 'vermifugo';
function statusLote(html, classe = '') {
  const el = $('#lote-status');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}
function abrirLote() {
  $('#form-lote').reset();
  $('#lote-data').value = hojeISO();
  $('#lote-data').max = hojeISO();
  $('#lote-pets').innerHTML = estado.pets.map((p) => `<label class="check"><input type="checkbox" data-lote-pet="${p.id}" checked> ${esc(p.nome)} <small class="dica-campo" style="margin:0">${esc(ESPECIES[p.especie].nome)}</small></label>`).join('');
  $('#lote-erro').hidden = true;
  statusLote('');
  ajustarLote();
  $('#cartao-lote').hidden = false;
  $('#cartao-lote').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function ajustarLote(mudouTipo = false) {
  const t = loteTipo();
  $('#lote-nome-rot').hidden = t === 'banho';
  $('#lote-repetir-rot').hidden = t === 'banho';
  $('#lote-nome').placeholder = t === 'vacina' ? 'ex.: Antirrábica' : t === 'antipulgas' ? 'ex.: Bravecto' : 'ex.: Drontal Plus';
  if (mudouTipo) $('#lote-repetir').value = LOTE_PADRAO[t];
  const marcados = estado.pets.filter((p) => document.querySelector(`[data-lote-pet="${p.id}"]`)?.checked);
  const misto = new Set(marcados.map((p) => p.especie)).size > 1;
  const aviso = $('#lote-aviso-especie');
  aviso.hidden = !(misto && t !== 'banho');
  aviso.textContent = t === 'antipulgas'
    ? '⚠️ Cães e gatos juntos: muitos antipulgas de cão (com permetrina) são tóxicos para gatos. Confirme que o produto serve para cada um.'
    : '⚠️ Cães e gatos juntos: confira se o produto e a dose servem para cada espécie e peso.';
}
$('#btn-abrir-lote').addEventListener('click', abrirLote);
$('#btn-cancelar-lote').addEventListener('click', () => { $('#cartao-lote').hidden = true; });
document.querySelectorAll('input[name="lote-tipo"]').forEach((el) => el.addEventListener('change', () => ajustarLote(true)));
$('#lote-pets').addEventListener('change', () => ajustarLote());
$('#form-lote').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#lote-erro');
  const tipo = loteTipo();
  const nome = $('#lote-nome').value.trim();
  const data = $('#lote-data').value;
  const repetir = Number($('#lote-repetir').value) || 0;
  const valorTxt = $('#lote-valor').value.trim();
  const valor = valorTxt ? lerValor(valorTxt) : 0;
  const pets = estado.pets.filter((p) => document.querySelector(`[data-lote-pet="${p.id}"]`)?.checked);
  let msg = '';
  if (tipo !== 'banho' && !nome) msg = 'Informe o nome do produto ou da vacina.';
  else if (!data) msg = 'Informe a data.';
  else if (data > hojeISO()) msg = 'A data não pode estar no futuro.';
  else if (pets.length < 1) msg = 'Marque pelo menos um pet.';
  else if (valorTxt && !(valor > 0)) msg = 'Valor inválido (ex.: 120,00).';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  erro.hidden = true;
  const feitos = [], repetidos = [];
  const agora = Date.now();
  for (const p of pets) {
    if (tipo === 'banho') {
      if (estado.banhos.some((b) => b.petId === p.id && b.data === data)) { repetidos.push(p.nome); continue; }
      estado.banhos.push({ id: novoId(), petId: p.id, data, criado: agora });
    } else {
      if (estado.saude.some((r) => r.petId === p.id && r.tipo === tipo && r.data === data && normalizar(r.nome) === normalizar(nome))) { repetidos.push(p.nome); continue; }
      estado.saude.push({ id: novoId(), petId: p.id, tipo, nome, data, proxima: repetir ? somarDias(data, repetir) : '', obs: pets.length > 1 ? 'Registrado para vários pets' : '', criado: agora });
    }
    feitos.push(p);
  }
  if (valor > 0 && feitos.length) {
    // divide entre todos os pets marcados; quem já tinha o registro não ganha gasto de novo
    const centavos = Math.round(valor * 100);
    const parte = Math.floor(centavos / pets.length);
    const categoria = tipo === 'vacina' ? 'vacinas' : tipo === 'banho' ? 'higiene' : 'remedios';
    feitos.forEach((p, i) => {
      const ultimo = feitos.length === pets.length && i === feitos.length - 1;
      const v = (ultimo ? centavos - parte * (pets.length - 1) : parte) / 100;
      estado.gastos.push({ id: novoId(), petId: p.id, data, valor: v, categoria, descricao: `${tipo === 'banho' ? 'Banho' : nome}${pets.length > 1 ? ` (dividido entre ${pets.length})` : ''}`, criado: agora });
    });
  }
  salvar();
  renderTudo();
  const nomeTipo = tipo === 'banho' ? 'Banho' : TIPOS[tipo].nome;
  statusLote(feitos.length
    ? `${nomeTipo} registrado para ${esc(feitos.map((p) => p.nome).join(', '))} ✓${repetir && tipo !== 'banho' ? ` Próxima dose: ${fmtData(somarDias(data, repetir))}.` : ''}${repetidos.length ? `<br>Já existia para ${esc(repetidos.join(', '))} (não repeti).` : ''}`
    : `Já estava registrado para ${esc(repetidos.join(', '))}.`, feitos.length ? 'ok-leitura' : 'erro-leitura');
  if (feitos.length) { $('#form-lote').reset(); $('#lote-data').value = hojeISO(); ajustarLote(); }
});

/* Primeira pintura das partes novas (o render geral já rodou antes deste bloco) */
renderTudo();
