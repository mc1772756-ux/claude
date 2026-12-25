'use strict';
/* ---------- Calendário: tudo o que está por vir, de todo o app ---------- */
const NOMES_MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const TIPOS_COMPROMISSO = {
  consulta: { nome: 'Veterinário', ic: 'estetoscopio' }, vacina: { nome: 'Vacina', ic: 'vacina' }, exame: { nome: 'Exame', ic: 'frasco' },
  banho: { nome: 'Banho e tosa', ic: 'banho' }, remedio: { nome: 'Remédio', ic: 'pilula' }, outro: { nome: 'Compromisso', ic: 'agenda' },
};

// Compromissos que se repetem
const REPETIR = {
  semana: { nome: 'toda semana', dias: 7, rrule: 'FREQ=WEEKLY' },
  '2semanas': { nome: 'a cada 2 semanas', dias: 14, rrule: 'FREQ=WEEKLY;INTERVAL=2' },
  '4semanas': { nome: 'a cada 4 semanas', dias: 28, rrule: 'FREQ=WEEKLY;INTERVAL=4' },
  mes: { nome: 'todo mês', meses: 1, rrule: 'FREQ=MONTHLY' },
  '3meses': { nome: 'a cada 3 meses', meses: 3, rrule: 'FREQ=MONTHLY;INTERVAL=3' },
  '6meses': { nome: 'a cada 6 meses', meses: 6, rrule: 'FREQ=MONTHLY;INTERVAL=6' },
  ano: { nome: 'todo ano', meses: 12, rrule: 'FREQ=YEARLY' },
};
// Soma meses mantendo o dia (31/01 + 1 mês = 28 ou 29/02)
function somarMeses(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const alvo = new Date(a, m - 1 + n, 1);
  const ult = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(d, ult));
  return paraISO(alvo);
}
// Datas do compromisso entre ini e fim
function ocorrencias(c, ini, fim) {
  const r = REPETIR[c.repetir];
  if (!r) return c.data >= ini && c.data <= fim ? [c.data] : [];
  const limite = c.ate && c.ate < fim ? c.ate : fim;
  const out = [];
  if (limite < c.data) return out;
  let i = 0;
  if (ini > c.data) {
    if (r.dias) i = Math.max(0, Math.floor(diasEntre(c.data, ini) / r.dias));
    else { const [a1, m1] = c.data.split('-').map(Number); const [a2, m2] = ini.split('-').map(Number); i = Math.max(0, Math.floor(((a2 - a1) * 12 + (m2 - m1)) / r.meses) - 1); }
  }
  for (let n = 0; n < 1500; n++, i++) {
    const d = r.dias ? somarDias(c.data, r.dias * i) : somarMeses(c.data, r.meses * i);
    if (d > limite) break;
    if (d >= ini) out.push(d);
  }
  return out;
}
const compromissoFeito = (c, d) => (REPETIR[c.repetir] ? (c.feitos || []).includes(d) : !!c.feito);
function rrulePara(c) {
  const r = REPETIR[c.repetir];
  // RFC 5545: UNTIL tem o mesmo tipo do DTSTART (data, ou data e hora local)
  return r ? r.rrule + (c.ate ? ';UNTIL=' + compacto(c.ate) + (c.hora ? 'T235959' : '') : '') : undefined;
}

// Eventos entre ini e fim (ISO). Cada um: { chave, data, hora?, ic, titulo, detalhe, nivel, aba, sub, compromisso? }
// Intervalo de vermífugo e antipulgas quando o registro não traz a próxima dose (dias).
// Segue o que está marcado no registro; sem marcação, usa referência geral (diretrizes ESCCAP/CAPC e bulas):
// vermífugo: filhote até 2 meses a cada 2 semanas, até 6 meses todo mês, depois a cada 3 meses;
// antipulgas: depende do produto (mensal na maioria, Bravecto 12 semanas, coleira Seresto 8 meses).
function intervaloSaude(p, tipo, produto = '') {
  const nome = normalizar(produto);
  const m = idadeEmMeses(p.nascimento);
  if (tipo === 'antipulgas') {
    if (/bravecto/.test(nome)) return { dias: 84, motivo: 'Bravecto dura 12 semanas (bula)' };
    if (/seresto/.test(nome)) return { dias: 240, motivo: 'coleira Seresto dura 8 meses (bula)' };
    return { dias: 30, motivo: 'a maioria dos antipulgas protege por 1 mês (veja a bula do produto)' };
  }
  if (/simparica trio|nexgard spectra|milbemax|interceptor|heartgard|revolution/.test(nome)) {
    return { dias: 30, motivo: 'produto que também previne dirofilariose: aplicação mensal (bula)' };
  }
  if (m !== null && m < 2) return { dias: 14, motivo: 'filhote até 2 meses: a cada 2 semanas' };
  if (m !== null && m < 6) return { dias: 30, motivo: 'filhote até 6 meses: uma vez por mês' };
  const base = m === null ? 'sem data de nascimento, usei o padrão de adulto: ' : '';
  const extra = p.especie === 'gato' ? ' (gato que sai de casa ou caça: pergunte sobre intervalo mensal)' : ' (se vai a parques ou come fezes, pergunte sobre intervalo mensal)';
  return { dias: 90, motivo: `${base}adulto: a cada 3 meses${extra}` };
}

function eventosDoPet(petId, ini, fim) {
  const p = estado.pets.find((x) => x.id === petId);
  if (!p) return [];
  const hoje = hojeISO();
  const ev = [];
  const dentro = (d) => d && d >= ini && d <= fim;
  // Vacinas, vermífugos, antipulgas: próxima dose do registro mais recente
  const regs = saudeDoPet(petId);
  const ids = vigentes(regs);
  for (const r of regs.filter((x) => ids.has(x.id))) {
    // Vermífugo/antipulgas sem data marcada: sugere pelo intervalo padrão
    const iv = !r.proxima && r.tipo !== 'vacina' ? intervaloSaude(p, r.tipo, r.nome) : null;
    const sugerida = iv ? somarDias(r.data, iv.dias) : '';
    const prox = r.proxima || sugerida;
    if (!prox) continue;
    // Atrasada: aparece hoje, para não sumir do cronograma
    const quando = prox < hoje ? hoje : prox;
    if (!dentro(quando)) continue;
    const st = statusDose(prox);
    const g = eventoVacina({ ...r, proxima: prox });
    ev.push({ chave: 'sau-' + r.id, data: quando, ic: TIPOS[r.tipo].ic, titulo: `${TIPOS[r.tipo].nome}: ${r.nome}`,
      detalhe: prox < hoje ? `atrasada desde ${fmtData(prox)}` : sugerida ? `sugerido: ${iv.motivo}` : 'próxima dose',
      nivel: st.nivel === 'atrasada' ? 'alerta' : st.nivel === 'perto' ? 'perto' : '',
      aba: 'saude', sub: 'prevencao', google: { ...g, data: quando, uid: `${r.id}-${compacto(prox)}` } });
  }
  // Plano de vacinação: datas sugeridas ainda sem registro
  ev.push(...eventosPlano(p, dentro));
  ev.push(...eventosBanho(p, dentro, hoje));
  // Vacina essencial sem nenhuma dose registrada (pet com data de nascimento): lembra de conferir
  if (p.nascimento && dentro(hoje)) {
    for (const x of planoVacinas(p).filter((y) => y.essencial && y.situacao === 'sem-registro')) {
      ev.push({ chave: 'semreg-' + x.v.id, data: hoje, ic: 'vacina', titulo: `Sem registro: ${x.v.nome}`,
        detalhe: 'nenhuma dose registrada: confira a carteira ou fale com o veterinário', nivel: 'alerta', aba: 'saude', sub: 'prevencao',
        google: { uid: `semreg-${p.id}-${x.v.id}`, titulo: `${p.nome}: sem registro de ${x.v.nome}`, detalhes: 'Nenhuma dose registrada. Confira a carteira ou fale com o veterinário.\nRegistrado no Diário do Pet.', data: hoje, alarmes: ['PT9H'] } });
    }
  }
  // Retornos marcados nas consultas
  for (const c of consultasDoPet(petId).filter(retornoPendente)) {
    if (!dentro(c.retorno)) continue;
    ev.push({ chave: 'ret-' + c.id, data: c.retorno, ic: 'estetoscopio', titulo: 'Retorno no veterinário',
      detalhe: [c.clinica, c.motivo].filter(Boolean).join(' · '), nivel: c.retorno < hoje ? 'alerta' : '', aba: 'diario', sub: 'consultas', google: eventoRetorno(c) });
  }
  // Ração: fim teórico do saco e validade
  const er = estoqueRacao(p);
  if (er && er.acaba && dentro(er.acaba)) {
    ev.push({ chave: 'rac-fim', data: er.acaba, ic: 'racao', titulo: 'Ração deve acabar', detalhe: `${racaoDoPet(petId)?.marca || 'saco atual'} · ${fmtG(er.consumo)}/dia`,
      nivel: er.diasRestantes <= 0 ? 'alerta' : er.diasRestantes <= 5 ? 'perto' : '', aba: 'peso', sub: 'racao' });
  }
  const sacoP = sacoDono(p).saco;
  if (sacoP?.validade && dentro(sacoP.validade)) {
    ev.push({ chave: 'rac-val', data: sacoP.validade, ic: 'saco', titulo: 'Validade da ração', detalhe: racaoDoPet(petId)?.marca || '',
      nivel: sacoP.validade < hoje ? 'alerta' : diasEntre(hoje, sacoP.validade) <= 15 ? 'perto' : '', aba: 'peso', sub: 'racao' });
  }
  // Remédios: último dia e fim do estoque
  for (const r of estado.remedios.filter((x) => x.petId === petId && remedioAtivo(x))) {
    if (r.fim && dentro(r.fim)) ev.push({ chave: 'rem-fim-' + r.id, data: r.fim, ic: 'pilula', titulo: `Último dia: ${r.nome}`, detalhe: r.dose || '', nivel: '', aba: 'saude', sub: 'clinico' });
    const e = estoqueRemedio(r);
    if (e && dentro(e.acaba) && (!r.fim || e.acaba < r.fim)) ev.push({ chave: 'rem-est-' + r.id, data: e.acaba, ic: 'pilula', titulo: `${r.nome} acaba`, detalhe: e.restante <= 0 ? 'o estoque acabou: compre mais' : 'compre mais antes', nivel: e.restante <= 0 ? 'alerta' : e.diasRestantes <= 3 ? 'perto' : '', aba: 'saude', sub: 'clinico' });
  }
  // Aniversário (só com data de nascimento real: com idade aproximada a data seria inventada)
  if (p.nascimento && !p.nascAprox) {
    const [an, mn, dn] = p.nascimento.split('-').map(Number);
    for (let a = Number(ini.slice(0, 4)); a <= Number(fim.slice(0, 4)); a++) {
      const ult = new Date(a, mn, 0).getDate();
      const d = `${a}-${String(mn).padStart(2, '0')}-${String(Math.min(dn, ult)).padStart(2, '0')}`;
      if (!dentro(d) || a <= an) continue;
      ev.push({ chave: 'niver-' + a, data: d, ic: 'bolo', titulo: `Aniversário de ${p.nome}`, detalhe: `${p.nascAprox ? '≈ ' : ''}${plural(a - an, 'ano', 'anos')}`, nivel: 'ok', aba: 'inicio',
        google: { uid: `niver-${p.id}-${a}`, titulo: `Aniversário de ${p.nome}`, detalhes: `${p.nome} faz ${a - an} anos.\nRegistrado no Diário do Pet.`, data: d, alarmes: ['PT9H'] } });
    }
  }
  // Cio previsto (cadelas não castradas): intervalo médio entre os cios registrados, ou ~6 meses
  // Só fêmeas inteiras (castrada não tem cio). Gatas: ciclos de ~2 a 3 semanas na estação
  if (femeaInteira(p) && (p.especie === 'cao' || p.especie === 'gato')) {
    const gata = p.especie === 'gato';
    const cios = [...new Set(estado.sintomas.filter((s) => s.petId === petId && s.tipo === 'cio').map((s) => s.data))].sort()
      .filter((d, i, a) => i === 0 || diasEntre(a[i - 1], d) > (gata ? 7 : 30)); // dias seguidos do mesmo cio contam uma vez
    if (cios.length) {
      const [minG, maxG, padrao] = gata ? [10, 60, 21] : [120, 365, 182];
      const gaps = cios.slice(1).map((d, i) => diasEntre(cios[i], d)).filter((g) => g >= minG && g <= maxG);
      const intervalo = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : padrao;
      let prev = somarDias(cios[cios.length - 1], intervalo);
      while (prev < hoje) prev = somarDias(prev, intervalo);
      if (dentro(prev)) ev.push({ chave: 'cio-' + prev, data: prev, ic: 'gota', titulo: 'Cio previsto',
        detalhe: gata ? `a cada ~${intervalo} dias${gaps.length ? '' : ' (estimado)'}` : `a cada ~${Math.round(intervalo / 30)} meses${gaps.length ? '' : ' (estimado)'}`,
        nivel: '', aba: 'diario', sub: 'sintomas' });
    }
  }
  // Compromissos anotados (os que se repetem geram uma ocorrência por data)
  for (const c of estado.agenda.filter((x) => x.petId === petId)) {
    const t = TIPOS_COMPROMISSO[c.tipo] || TIPOS_COMPROMISSO.outro;
    const rep = REPETIR[c.repetir];
    const google = { uid: `cmp-${c.id}`, titulo: `${nomePet(petId)}: ${c.descricao || t.nome}`, detalhes: `${t.nome}${c.descricao ? ': ' + c.descricao : ''}${rep ? ` (${rep.nome})` : ''}.\nRegistrado no Diário do Pet.`, data: c.data, hora: c.hora || undefined, rrule: rrulePara(c), alarmes: c.hora ? ['-PT1H'] : ['-PT15H', 'PT8H'] };
    for (const d of ocorrencias(c, ini, fim)) {
      const feito = compromissoFeito(c, d);
      ev.push({ chave: 'cmp-' + c.id + (rep ? '-' + d : ''), data: d, hora: c.hora || '', ic: t.ic, titulo: c.descricao || t.nome,
        detalhe: [c.descricao ? t.nome : '', rep ? rep.nome : ''].filter(Boolean).join(' · '),
        nivel: feito ? 'ok' : '', aba: 'agenda', compromisso: c, ocorrencia: d, feito, google });
    }
  }
  if (typeof eventosExtras === 'function') { try { ev.push(...eventosExtras(p, dentro, hoje)); } catch (e) { console.warn('eventos extras', e); } }
  return ev.sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
}

// Um botão só ("Pôr na agenda"): .ics no site/app instalado; dentro do Claude, link do Google Agenda
function botaoAgenda(chave, ev) { return botoesEvento(chave, [ev]); }
function quandoTexto(d) {
  const n = diasEntre(hojeISO(), d);
  if (n < 0) return ['atrasado', 'hoje'];
  if (n === 0) return ['hoje', 'hoje'];
  if (n === 1) return ['amanhã', 'logo'];
  if (n <= 7) return [`em ${n} dias`, 'logo'];
  return [`em ${n} dias`, ''];
}
function itemEvento(e, { acoes = false } = {}) {
  const d = dataLocal(e.data);
  const [q, cls] = quandoTexto(e.data);
  const nivelIc = e.nivel === 'alerta' ? ' alerta-ic' : e.nivel === 'perto' ? ' perto-ic' : e.nivel === 'ok' ? ' ok-ic' : '';
  const c = e.compromisso;
  // Compromisso anotado à mão: deslizar para a direita marca como feito
  const deslizar = acoes && c && !e.feito;
  return `
    <li class="clicavel${deslizar ? ' deslizavel' : ''}"${deslizar ? ` data-deslizar="comp|${c.id}|${e.ocorrencia}"` : ''} data-ir-evento="${e.aba}|${e.sub || ''}"${e.petId ? ` data-lemb-pet="${e.petId}"` : ''}>
      <span class="ic-lista${nivelIc}">${ic(e.ic)}</span>
      <div class="info">
        <div class="principal">${esc(e.titulo)}${e.feito ? ' <span class="delta">feito</span>' : ''}</div>
        <div class="secundario">${DIAS_SEMANA[d.getDay()]}, ${fmtData(e.data)}${e.hora ? ' às ' + esc(e.hora) : ''}${e.detalhe ? ' · ' + esc(e.detalhe) : ''}</div>
        ${acoes && c ? `<div class="acoes">
          <button type="button" class="btn pequeno" data-feito-comp="${c.id}|${e.ocorrencia}">${e.feito ? 'Desmarcar' : 'Feito'}</button>
          <button type="button" class="btn pequeno" data-editar-comp="${c.id}">Editar</button>
          ${e.google && e.data >= hojeISO() ? botaoAgenda('cal-' + e.chave, e.google) : ''}
          <button type="button" class="btn pequeno perigo" data-remover-comp="${c.id}">Excluir</button>
        </div>` : ''}
      </div>
      <span class="quando ${cls}">${q}</span>
    </li>`;
}
function irDoEvento(ev) {
  if (ev.target.closest('button, a')) return;
  const li = ev.target.closest('[data-ir-evento]');
  if (!li) return;
  const [aba, sub] = li.dataset.irEvento.split('|');
  if (aba === 'agenda' && abaAtual === 'agenda') return;
  irPara(aba, sub || undefined);
}

/* Início: remédios de hoje */
// Doses de remédio de hoje de todos os pets (marcar como dada)
function dosesDeHoje() {
  const hoje = hojeISO(), out = [];
  for (const r of estado.remedios) {
    if (!remedioAtivo(r) || r.inicio > hoje || !(r.horas || []).length || !estado.pets.some((p) => p.id === r.petId)) continue;
    for (const h of [...r.horas].sort()) out.push({ r, hora: h, feita: ((r.dadas || {})[hoje] || []).includes(h) });
  }
  return out.sort((a, b) => a.hora.localeCompare(b.hora));
}
function marcarDose(id, hora) {
  const r = estado.remedios.find((x) => x.id === id);
  if (!r) return;
  const hoje = hojeISO();
  r.dadas = r.dadas || {};
  const lista = r.dadas[hoje] || [];
  r.dadas[hoje] = lista.includes(hora) ? lista.filter((x) => x !== hora) : [...lista, hora];
  if (!r.dadas[hoje].length) delete r.dadas[hoje];
  for (const d of Object.keys(r.dadas)) if (d < somarDias(hoje, -60)) delete r.dadas[d]; // guarda só 60 dias
  r.atualizado = Date.now();
  salvar();
  renderTudo();
}
// Início: só os remédios de hoje (marcar como dada). Avisos e prazos ficam na aba Agenda.
function renderHoje() {
  const box = $('#hoje-conteudo');
  if (!box) return;
  const varios = estado.pets.length > 1;
  const nomeDe = (id) => (varios ? nomePet(id) + ': ' : '');
  const doses = dosesDeHoje();
  $('#cartao-hoje').hidden = !doses.length;
  if (!doses.length) { box.innerHTML = ''; return; }
  const n = $('#hoje-doses-n');
  n.textContent = `${doses.filter((d) => d.feita).length}/${doses.length}`;
  n.className = 'selo-n' + (doses.every((d) => d.feita) ? '' : ' perto');
  box.innerHTML = '<ul class="lista">'
    + doses.map((d) => `<li class="dose-hoje${d.feita ? '' : ' deslizavel'}"${d.feita ? '' : ` data-deslizar="dose|${d.r.id}|${esc(d.hora)}"`}><div class="info"><div class="principal">${esc(d.hora)} · ${esc(nomeDe(d.r.petId) + d.r.nome)}</div><div class="secundario">${esc(d.r.dose || '')}</div></div>
        <button type="button" class="btn pequeno${d.feita ? '' : ' primario'}" data-dose-remedio="${d.r.id}|${d.hora}" aria-pressed="${d.feita}">${d.feita ? '✓ Dada' : 'Marcar como dada'}</button></li>`).join('') + '</ul>';
  if (box.querySelector('.deslizavel')) box.insertAdjacentHTML('beforeend', '<p class="dica-campo dica-deslizar">Dica: deslize para a direita para marcar como dada.</p>');
}
$('#hoje-conteudo').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-dose-remedio]');
  if (b) { const [id, hora] = b.dataset.doseRemedio.split('|'); marcarDose(id, hora); }
});

/* Aba Agenda: mês + cronograma (o único lugar com a lista de avisos e prazos) */
let mesCal = hojeISO().slice(0, 7);
let diaCal = '';
// Eventos dos pets escolhidos (este pet ou todos), com o nome do pet quando são vários
function eventosDoEscopo(ids, ini, fim) {
  const varios = ids.length > 1;
  return ids.flatMap((id) => eventosDoPet(id, ini, fim).map((e) => ({ ...e, petId: id, titulo: varios ? `${nomePet(id)}: ${e.titulo}` : e.titulo })))
    .sort((x, y) => (x.data + (x.hora || '')).localeCompare(y.data + (y.hora || '')));
}
function renderAgenda() {
  const ids = typeof petsDoEscopo === 'function' ? petsDoEscopo() : [estado.petAtual];
  $('#lemb-escopo-grupo').hidden = estado.pets.length < 2;
  $('#lemb-escopo-pet').textContent = petAtual()?.nome || 'Este pet';
  const [a, m] = mesCal.split('-').map(Number);
  const ini = `${mesCal}-01`;
  const ult = new Date(a, m, 0).getDate();
  const fim = `${mesCal}-${String(ult).padStart(2, '0')}`;
  $('#cal-titulo').textContent = `${NOMES_MES_LONGO[m - 1]} ${a}`;
  const evsMes = eventosDoEscopo(ids, ini, fim);
  const porDia = {};
  for (const e of evsMes) (porDia[e.data] = porDia[e.data] || []).push(e);
  const primeiro = new Date(a, m - 1, 1).getDay();
  const hoje = hojeISO();
  let html = '';
  for (let i = 0; i < primeiro; i++) html += '<span class="cal-dia fora"></span>';
  for (let d = 1; d <= ult; d++) {
    const iso = `${mesCal}-${String(d).padStart(2, '0')}`;
    const evs = porDia[iso] || [];
    const cls = ['cal-dia', iso === hoje ? 'hoje' : '', iso < hoje ? 'passado' : ''].filter(Boolean).join(' ');
    html += `<button type="button" class="${cls}" data-dia="${iso}" aria-pressed="${iso === diaCal}" aria-label="${d} de ${NOMES_MES_LONGO[m - 1]}${evs.length ? ': ' + plural(evs.length, 'compromisso', 'compromissos') : ''}">${d}${evs.length ? `<span class="cal-pontos">${evs.slice(0, 3).map((e) => `<span class="${e.nivel ? 'p-' + e.nivel : ''}"></span>`).join('')}</span>` : ''}</button>`;
  }
  $('#cal-grade').innerHTML = html;
  $('#cal-legenda').innerHTML = '<span><i style="background:var(--erro)"></i>atrasado</span><span><i style="background:var(--aviso)"></i>perto</span><span><i style="background:var(--primaria)"></i>agendado</span><span><i style="background:var(--ok)"></i>aniversário / feito</span>';
  // Lista: o dia escolhido, ou o cronograma (atrasados, hoje, próximos dias)
  $('#cal-limpar-dia').hidden = !diaCal;
  if (diaCal) {
    const evs = eventosDoEscopo(ids, diaCal, diaCal);
    $('#cal-lista-titulo').innerHTML = `${ic('agenda')}${DIAS_SEMANA[dataLocal(diaCal).getDay()]}, ${fmtData(diaCal)}`;
    $('#cal-lista').innerHTML = evs.length ? `<ul class="lista proximos">${evs.map((e) => itemEvento(e, { acoes: true })).join('')}</ul>`
      : '<p class="vazio-lemb">Nada neste dia.</p>';
  } else {
    $('#cal-lista-titulo').innerHTML = `${ic('relogio')}Cronograma`;
    if (typeof renderCronograma === 'function') renderCronograma(ids);
  }
  if ($('#cal-lista .deslizavel')) $('#cal-lista').insertAdjacentHTML('beforeend', '<p class="dica-campo dica-deslizar">Dica: deslize um compromisso para a direita para marcar como feito.</p>');
}
$('#cal-ant').addEventListener('click', () => { const [a, m] = mesCal.split('-').map(Number); const d = new Date(a, m - 2, 1); mesCal = paraISO(d).slice(0, 7); diaCal = ''; renderAgenda(); });
$('#cal-prox').addEventListener('click', () => { const [a, m] = mesCal.split('-').map(Number); const d = new Date(a, m, 1); mesCal = paraISO(d).slice(0, 7); diaCal = ''; renderAgenda(); });
$('#cal-grade').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-dia]');
  if (!b) return;
  diaCal = diaCal === b.dataset.dia ? '' : b.dataset.dia;
  if (diaCal && diaCal >= hojeISO() && !$('#comp-id').value) $('#comp-data').value = diaCal;
  renderAgenda();
});
$('#cal-limpar-dia').addEventListener('click', () => { diaCal = ''; renderAgenda(); });
$('#cal-lista').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-feito-comp]'))) {
    const [idC, dia] = b.dataset.feitoComp.split('|');
    const c = estado.agenda.find((x) => x.id === idC);
    if (c) {
      if (REPETIR[c.repetir]) {
        const f = new Set(c.feitos || []);
        if (f.has(dia)) f.delete(dia); else f.add(dia);
        c.feitos = [...f].sort();
      } else c.feito = !c.feito;
      salvar(); renderTudo();
    }
    return;
  }
  if ((b = ev.target.closest('[data-editar-comp]'))) { editarCompromisso(b.dataset.editarComp); return; }
  if ((b = ev.target.closest('[data-remover-comp]'))) {
    if (!pedeConfirmacao(b)) return;
    if ($('#comp-id').value === b.dataset.removerComp) limparFormCompromisso();
    estado.agenda = estado.agenda.filter((x) => x.id !== b.dataset.removerComp);
    salvar(); renderTudo();
    return;
  }
  // Item de outro pet (cronograma de todos os pets): abre aquele pet
  const li = ev.target.closest('[data-lemb-pet]');
  if (li && !ev.target.closest('button, a') && li.dataset.lembPet !== estado.petAtual && estado.pets.some((p) => p.id === li.dataset.lembPet)) {
    estado.petAtual = li.dataset.lembPet; salvar(); aoTrocarPet();
  }
  irDoEvento(ev);
});

/* Compromissos anotados à mão */
function limparFormCompromisso() {
  $('#form-compromisso').reset();
  $('#comp-id').value = '';
  $('#comp-data').value = diaCal && diaCal >= hojeISO() ? diaCal : '';
  $('#comp-data').min = somarDias(hojeISO(), -365);
  $('#comp-ate-rot').hidden = true;
  $('#form-compromisso-titulo').innerHTML = `${ic('mais')}Anotar compromisso`;
  $('#btn-salvar-comp').textContent = 'Anotar';
  $('#btn-cancelar-comp').hidden = true;
  $('#comp-erro').hidden = true;
}
function editarCompromisso(id) {
  const c = estado.agenda.find((x) => x.id === id);
  if (!c) return;
  $('#comp-id').value = c.id;
  $('#comp-data').value = c.data;
  $('#comp-hora').value = c.hora || '';
  $('#comp-tipo').value = c.tipo;
  $('#comp-desc').value = c.descricao || '';
  $('#comp-repetir').value = REPETIR[c.repetir] ? c.repetir : '';
  $('#comp-ate').value = c.ate || '';
  $('#comp-ate-rot').hidden = !REPETIR[c.repetir];
  $('#form-compromisso-titulo').innerHTML = `${ic('agenda')}Editar compromisso`;
  $('#btn-salvar-comp').textContent = 'Salvar alterações';
  $('#btn-cancelar-comp').hidden = false;
  abrirAte('#form-compromisso', 'center');
}
$('#btn-cancelar-comp').addEventListener('click', limparFormCompromisso);
$('#comp-repetir').addEventListener('change', () => { $('#comp-ate-rot').hidden = !$('#comp-repetir').value; });
$('#form-compromisso').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#comp-erro');
  const data = $('#comp-data').value;
  const hora = $('#comp-hora').value || '';
  const tipo = $('#comp-tipo').value;
  const descricao = $('#comp-desc').value.trim();
  const repetir = REPETIR[$('#comp-repetir').value] ? $('#comp-repetir').value : '';
  const ate = repetir ? $('#comp-ate').value || '' : '';
  let msg = '';
  if (!data) msg = 'Informe a data.';
  else if (!TIPOS_COMPROMISSO[tipo]) msg = 'Escolha o tipo.';
  else if (ate && ate <= data) msg = 'A data final da repetição precisa ser depois da primeira data.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const id = $('#comp-id').value;
  const existente = id && estado.agenda.find((x) => x.id === id);
  if (existente) {
    Object.assign(existente, { data, hora, tipo, descricao, repetir, ate });
    if (repetir) existente.feitos = (existente.feitos || []).filter((d) => ocorrencias(existente, d, d).length);
  } else estado.agenda.push({ id: novoId(), petId: estado.petAtual, data, hora, tipo, descricao, repetir, ate, feitos: [], feito: false, criado: Date.now() });
  salvar();
  marcarAjuda('agenda');
  mesCal = data.slice(0, 7);
  diaCal = '';
  limparFormCompromisso();
  renderTudo();
});
limparFormCompromisso();

/* ---------- Abas ---------- */
const ABAS = ['inicio', 'agenda', 'peso', 'saude', 'diario'];
let abaAtual = 'inicio';
try { abaAtual = localStorage.getItem('diario-pet-aba') || 'inicio'; } catch (e) { /* sem armazenamento */ }
if (abaAtual === 'ecc' || abaAtual === 'racao') {
  const sub = abaAtual === 'ecc' ? 'corpo' : 'racao';
  abaAtual = 'peso'; subabaPeso = sub;
  try { localStorage.setItem('diario-pet-subaba-peso', sub); } catch (e) { /* ignora */ }
}
if (!ABAS.includes(abaAtual)) abaAtual = 'inicio';
function mostrarAba(nome) {
  if (nome === 'racao' || nome === 'alimentos') { mostrarSubabaPeso(nome); nome = 'peso'; }
  if (!ABAS.includes(nome)) nome = 'inicio';
  abaAtual = nome;
  document.body.dataset.aba = nome;
  if (typeof atualizarLembreteBackup === 'function') atualizarLembreteBackup();
  if (nome === 'peso') { preencherFormEcc(); preencherFormRacao(); preencherFormSaco(); }
  try { localStorage.setItem('diario-pet-aba', nome); } catch (e) { /* ignora */ }
  document.querySelectorAll('.aba-btn').forEach((b) => {
    if (b.dataset.aba === nome) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  renderTudo();
}
$('#abas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-aba]');
  if (b) { mostrarAba(b.dataset.aba); window.scrollTo({ top: 0 }); }
});

/* Deslizar para os lados troca de aba (na ordem da barra).
   Ignora: itens deslizáveis, campos, gráficos, áreas com rolagem horizontal, janelas abertas e bordas da tela. */
let toqueAba = null;
function rolaNaHorizontal(el) {
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}
document.addEventListener('touchstart', (ev) => {
  toqueAba = null;
  if (ev.touches.length !== 1 || $('#abas').hidden) return;
  const t = ev.touches[0], alvo = ev.target;
  if (t.clientX < 24 || t.clientX > window.innerWidth - 24) return;
  if (alvo.closest('.deslizavel, input, textarea, select, svg, canvas, [contenteditable], [data-sem-deslizar]')) return;
  if ([...document.querySelectorAll('[role="dialog"], dialog[open]')].some((d) => d.getClientRects().length)) return;
  if (rolaNaHorizontal(alvo)) return;
  toqueAba = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });
document.addEventListener('touchend', (ev) => {
  const a = toqueAba; toqueAba = null;
  if (!a || !ev.changedTouches.length) return;
  const dx = ev.changedTouches[0].clientX - a.x, dy = ev.changedTouches[0].clientY - a.y;
  if (Date.now() - a.t > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
  if (window.getSelection && String(window.getSelection())) return;
  const passo = dx < 0 ? 1 : -1;
  // Sub-abas (inclusive aninhadas, como os grupos de Alimentos): anda pela mais interna primeiro;
  // só nas extremidades de todas passa para a aba vizinha, entrando pela ponta certa.
  const visivel = (el) => el.getClientRects().length > 0;
  const listas = (aba) => [...document.querySelectorAll('#aba-' + aba + ' .subabas')].filter(visivel)
    .map((l) => [...l.querySelectorAll(':scope > .subaba')].filter(visivel)).filter((l) => l.length);
  const irPontas = (aba, desde) => {
    for (let k = desde; k < listas(aba).length; k++) { const l = listas(aba)[k]; (passo > 0 ? l[0] : l[l.length - 1]).click(); }
  };
  const atuais = listas(abaAtual);
  for (let k = atuais.length - 1; k >= 0; k--) {
    const j = atuais[k].findIndex((b) => b.getAttribute('aria-selected') === 'true');
    if (j >= 0 && atuais[k][j + passo]) {
      atuais[k][j + passo].click(); irPontas(abaAtual, k + 1);
      window.scrollTo({ top: 0 }); animarEntrada($('#aba-' + abaAtual), passo); return;
    }
  }
  const i = ABAS.indexOf(abaAtual) + passo;
  if (i < 0 || i >= ABAS.length) return;
  mostrarAba(ABAS[i]);
  irPontas(ABAS[i], 0);
  window.scrollTo({ top: 0 });
  animarEntrada($('#aba-' + ABAS[i]), passo);
}, { passive: true });
function animarEntrada(painel, passo) {
  if (painel) { painel.classList.remove('entra-dir', 'entra-esq'); void painel.offsetWidth; painel.classList.add(passo > 0 ? 'entra-dir' : 'entra-esq'); }
}
document.addEventListener('touchcancel', () => { toqueAba = null; }, { passive: true });

/* ---------- Troca de pet ---------- */
// Formulários com dados de um pet não podem "vazar" para outro
function aoTrocarPet() {
  limparFormSaude();
  limparFormDoenca();
  limparFormRemedio();
  preencherFormRacao();
  preencherFormEcc();
  preencherFormSaco();
  limparFormSintoma();
  limparFormConsulta();
  limparFormGasto();
  limparFormCompromisso();
  if (!lendoEmb) limparEmbalagem();
  if (!lendoNota) limparNota();
  renderTudo();
}

/* ---------- Mudanças vindas de outra aba/janela ---------- */
// dados.js já recarregou `estado` (BroadcastChannel do banco, ou evento storage no modo localStorage)
window.addEventListener('diario-pet-externo', (ev) => {
  const antes = ev.detail.antes;
  const sumiu = (campo, lista) => $(campo).value && !lista.some((r) => r.id === $(campo).value);
  if (estado.petAtual !== antes || sumiu('#saude-id', estado.saude) || sumiu('#doenca-id', estado.doencas) || sumiu('#remedio-id', estado.remedios)) aoTrocarPet();
  else renderTudo();
  if (!$('#painel-pets').hidden) renderListaPets();
});

/* ---------- Virada do dia com o app aberto ---------- */
let diaAtual = hojeISO();
const CAMPOS_DATA = ['#peso-data', '#banho-data', '#saude-data', '#sintoma-data', '#consulta-data', '#gasto-data'];
// (#comp-data é data futura: não entra aqui)
function atualizarDia() {
  const hoje = hojeISO();
  if (hoje !== diaAtual) {
    for (const sel of CAMPOS_DATA) if ($(sel).value === diaAtual) $(sel).value = hoje;
    for (const sel of [...CAMPOS_DATA, '#pet-nasc']) $(sel).max = hoje;
    diaAtual = hoje;
  }
  renderTudo(); // idade, "há X dias", avisos e próxima refeição
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizarDia(); });
setInterval(() => { if (!document.hidden && hojeISO() !== diaAtual) atualizarDia(); }, 60000);

/* ---------- Render geral ---------- */
function renderTudo() {
  if (typeof renderDoencasAtuais === 'function') renderDoencasAtuais();
  if (estado.petAtual && !petAtual()) estado.petAtual = estado.pets[0]?.id || null;
  if (!estado.petAtual && estado.pets.length) estado.petAtual = estado.pets[0].id;
  renderSeletorPet();
  const temPet = !!petAtual();
  $('#sem-pets').hidden = temPet;
  $('#resumo-pet').hidden = !temPet;
  $('#abas').hidden = !temPet;
  for (const a of ABAS) $('#aba-' + a).hidden = !temPet || abaAtual !== a;
  if (typeof aplicarCorPet === 'function') { try { aplicarCorPet(); } catch (e) { console.warn('cor do pet', e); } }
  if (!temPet) return;
  renderResumo();
  // (as partes de padrões, vários pets e lembretes ficam no último <script>, carregado depois)
  if (abaAtual === 'inicio') { try { renderHoje(); } catch (e) { console.warn('remédios de hoje', e); } if (typeof renderPadroes === 'function') { renderPadroes(); renderTodosPets(); } if (typeof renderContatos === 'function') { try { renderContatos(); } catch (e) { console.warn('contatos', e); } } }
  else if (abaAtual === 'agenda') renderAgenda();
  else if (abaAtual === 'peso') { renderPeso(); renderEcc(); renderListaEcc(); renderRacao(); renderSaco(); renderAlimentos(); }
  else if (abaAtual === 'diario') renderDiario();
  else { renderSaude(); renderSintomas(); renderConsultas(); renderClinico(); renderRaca(); renderSocorros(); if (typeof renderCirurgias === 'function') { try { renderCirurgias(); } catch (e) { console.warn('cirurgias', e); } } }
  // partes do js/extras.js (lugares, custo da ração, areia e tapete, doença crônica, triagem, exames)
  if (typeof renderExtras === 'function') { try { renderExtras(abaAtual); } catch (e) { console.warn('extras', e); } }
}

$('#peso-data').value = hojeISO();
$('#peso-data').max = hojeISO();
$('#banho-data').value = hojeISO();
$('#banho-data').max = hojeISO();
$('#pet-nasc').max = hojeISO();
mostrarSubaba(subabaSaude);
mostrarSubabaDiario(subabaDiario);
limparFormSintoma();
limparFormConsulta();
limparFormGasto();
mostrarSubabaPeso(subabaPeso);
mostrarAba(abaAtual);
limparFormDoenca();
limparFormRemedio();
limparFormSaude();

/* ---------- Backup (exportar / importar) ---------- */
// Lembrete no Início: 1º backup após 7 dias de uso, depois a cada 30 dias
function lerLS(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function gravarLS(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignora */ } }
if (!lerLS('diario-pet-primeiro-uso')) gravarLS('diario-pet-primeiro-uso', hojeISO());
// Preferências de avisos: só deste aparelho (não entram no backup nem na sincronização)
const NOTIF_CATS = {
  saude: { nome: 'Vacinas, vermífugo e antipulgas', re: /^(sau-|plano-|semreg-)/ },
  banho: { nome: 'Banho e tosa', re: /^(banho-prox|tosa-prox)/ },
  remedios: { nome: 'Remédios (fim e estoque)', re: /^rem-/ },
  racao: { nome: 'Ração, areia e tapete (fim e validade)', re: /^(rac-|sup-)/ },
  retornos: { nome: 'Retornos no veterinário', re: /^ret-/ },
  agenda: { nome: 'Compromissos da agenda', re: /^cmp-/ },
  datas: { nome: 'Aniversário e cio', re: /^(niver-|cio-)/ },
  cirurgia: { nome: 'Recuperação de cirurgia (pontos e retorno)', re: /^cir-/ },
  cronica: { nome: 'Doença crônica (medições)', re: /^cron-/ },
};
function categoriaNotif(chave) { return Object.keys(NOTIF_CATS).find((k) => NOTIF_CATS[k].re.test(chave || '')) || ''; }
function prefsNotif() {
  const pr = { cats: {}, antecedencia: 1, atrasados: true, backupDias: 30 };
  try {
    const sv = JSON.parse(lerLS('diario-pet-notif') || '{}');
    if (sv.cats && typeof sv.cats === 'object') for (const k of Object.keys(NOTIF_CATS)) if (sv.cats[k] === false) pr.cats[k] = false;
    if ([0, 1, 3, 7].includes(sv.antecedencia)) pr.antecedencia = sv.antecedencia;
    if (sv.atrasados === false) pr.atrasados = false;
    if ([0, 15, 30, 60].includes(sv.backupDias)) pr.backupDias = sv.backupDias;
  } catch (e) { /* usa o padrão */ }
  return pr;
}
function gravarPrefsNotif(pr) { gravarLS('diario-pet-notif', JSON.stringify(pr)); }
function diasDesde(iso) { return iso ? Math.floor((new Date(hojeISO() + 'T12:00') - new Date(iso + 'T12:00')) / 86400000) : 0; }
function atualizarLembreteBackup() {
  const el = $('#lembrete-backup');
  if (!el) return;
  const ultimo = lerLS('diario-pet-ultimo-backup');
  const adiado = lerLS('diario-pet-backup-adiado');
  const dias = diasDesde(ultimo || lerLS('diario-pet-primeiro-uso'));
  const limiteBackup = prefsNotif().backupDias;
  const mostrar = estado.pets.length > 0 && limiteBackup > 0 && dias >= (ultimo ? limiteBackup : 7) && adiado !== hojeISO();
  el.hidden = !mostrar;
  if (mostrar) {
    $('#lembrete-backup-txt').innerHTML = ultimo
      ? `<strong>Faz ${dias} dias desde o último backup.</strong> Os dados ficam só neste celular: se ele for perdido ou o app apagado, tudo some.`
      : '<strong>Você ainda não fez backup.</strong> Os dados ficam só neste celular: se ele for perdido ou o app apagado, tudo some.';
  }
}
function marcarBackupFeito() { gravarLS('diario-pet-ultimo-backup', hojeISO()); atualizarLembreteBackup(); }
$('#btn-backup-agora').addEventListener('click', () => {
  gravarLS('diario-pet-backup-adiado', hojeISO()); // se cancelar, não insiste de novo hoje
  // a mensagem e o botão "Salvar ou compartilhar" ficam nas Configurações: abre antes, senão nada aparece
  abrirConfig();
  $('#btn-exportar').click();
  $('#lembrete-backup').hidden = true;
});

/* ---------- Relatório para o veterinário (imprimir ou salvar em PDF) ---------- */
function montarRelatorio(p) {
  const de = (lista) => lista.filter((r) => r.petId === p.id);
  const ordem = (a, b) => String(b.data || b.inicio || '').localeCompare(String(a.data || a.inicio || ''));
  const tabela = (cab, linhas) => linhas.length
    ? `<table><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : '<p class="vazio-rel">Nenhum registro.</p>';
  const d = (iso) => (iso ? fmtData(iso) : '—');
  const pesos = de(estado.pesos).sort(ordem).slice(0, 12);
  const saude = (tipo) => de(estado.saude).filter((r) => r.tipo === tipo).sort(ordem);
  const remedios = de(estado.remedios).sort(ordem);
  const doencas = de(estado.doencas);
  const sintomas = de(estado.sintomas).sort(ordem).slice(0, 20);
  const consultas = de(estado.consultas).sort(ordem).slice(0, 10);
  const info = [ESPECIES[p.especie]?.nome, sexoTexto(p), p.raca, idadeDoPet(p)].filter(Boolean).map(esc).join(' · ');
  const prev = (tipo) => tabela(['Nome', 'Aplicada', 'Próxima', 'Obs.'], saude(tipo).map((r) => [esc(r.nome), d(r.data), d(r.proxima), esc(r.obs || '')]));
  return `<h1>${esc(p.nome)}</h1>
    <p>${info}${p.nascimento && !p.nascAprox ? ` · nasc. ${fmtData(p.nascimento)}` : ''}</p>
    <p style="color:#666;font-size:.85rem">Relatório do Diário do Pet gerado em ${fmtData(hojeISO())}.</p>
    <h2>Peso (últimos registros)</h2>${graficoPesoRel(de(estado.pesos))}${tabela(['Data', 'Peso', 'Obs.'], pesos.map((r) => [d(r.data), `${fmtNum(r.kg, 2)} kg`, esc(r.obs || '')]))}
    <h2>Doenças / diagnósticos</h2>${tabela(['Doença', 'Situação', 'Obs.'], doencas.map((r) => [esc(r.nome), esc(r.situacao || ''), esc(r.obs || '')]))}
    <h2>Remédios</h2>${tabela(['Remédio', 'Dose', 'Início', 'Fim', 'Em uso'], remedios.map((r) => [esc(r.nome), esc(r.dose || ''), d(r.inicio), d(r.fim), remedioAtivo(r) ? 'sim' : 'não']))}
    <h2>Vacinas</h2>${prev('vacina')}
    <h2>Vermífugo</h2>${prev('vermifugo')}
    <h2>Antipulgas</h2>${prev('antipulgas')}
    <h2>Sintomas recentes</h2>${tabela(['Data', 'Sintoma', 'Intensidade', 'Obs.'], sintomas.map((r) => [d(r.data) + (r.hora ? ' ' + esc(r.hora) : ''), esc(nomeSintoma(r)), esc(r.intensidade || ''), esc(r.obs || '')]))}
    <h2>Consultas e exames</h2>${tabela(['Data', 'Tipo', 'Clínica', 'Motivo / resultado'], consultas.map((r) => [d(r.data), esc((TIPOS_CONSULTA[r.tipo] || TIPOS_CONSULTA.consulta).nome), esc(r.clinica || ''), esc([r.motivo, r.resultado].filter(Boolean).join(' — '))]))}
    ${extrasRelatorio(p, d, tabela)}`;
}
// Gráfico simples do peso no relatório (SVG: sai nítido na impressão e no PDF)
function graficoPesoRel(lista) {
  const regs = [...lista].filter((r) => r.data && r.kg > 0).sort((a, b) => a.data.localeCompare(b.data)).slice(-30);
  if (regs.length < 2) return '';
  const W = 640, H = 200, m = { e: 48, d: 12, t: 12, b: 28 };
  const t0 = dataLocal(regs[0].data).getTime(), t1 = dataLocal(regs[regs.length - 1].data).getTime() || t0 + 1;
  let min = Math.min(...regs.map((r) => r.kg)), max = Math.max(...regs.map((r) => r.kg));
  const folga = Math.max((max - min) * 0.15, 0.1); min -= folga; max += folga;
  const x = (r) => m.e + ((dataLocal(r.data).getTime() - t0) / Math.max(1, t1 - t0)) * (W - m.e - m.d);
  const y = (kg) => m.t + (1 - (kg - min) / (max - min)) * (H - m.t - m.b);
  const pts = regs.map((r) => `${x(r).toFixed(1)},${y(r.kg).toFixed(1)}`).join(' ');
  const linhas = [0, 0.5, 1].map((f) => { const v = min + (max - min) * f; return `<line x1="${m.e}" x2="${W - m.d}" y1="${y(v)}" y2="${y(v)}" stroke="#ccc"/><text x="${m.e - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11">${fmtNum(v, 1)}</text>`; }).join('');
  return `<svg class="rel-grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico do peso de ${fmtData(regs[0].data)} a ${fmtData(regs[regs.length - 1].data)}" style="width:100%;max-width:640px;height:auto;font-family:inherit">
    ${linhas}<polyline points="${pts}" fill="none" stroke="#1b5e20" stroke-width="2"/>
    ${regs.map((r) => `<circle cx="${x(r).toFixed(1)}" cy="${y(r.kg).toFixed(1)}" r="3" fill="#1b5e20"/>`).join('')}
    <text x="${m.e}" y="${H - 8}" font-size="11">${fmtData(regs[0].data)}</text><text x="${W - m.d}" y="${H - 8}" font-size="11" text-anchor="end">${fmtData(regs[regs.length - 1].data)}</text>
  </svg>`;
}
// Partes novas no relatório: cirurgias, exames de sangue e medições de doença crônica
function extrasRelatorio(p, d, tabela) {
  const partes = [];
  const cir = (estado.cirurgias || []).filter((c) => c.petId === p.id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 6);
  if (cir.length && typeof TIPOS_CIRURGIA !== 'undefined') partes.push(`<h2>Cirurgias</h2>${tabela(['Data', 'Cirurgia', 'Obs.'], cir.map((c) => [d(c.data), esc(TIPOS_CIRURGIA[c.tipo] || 'Cirurgia'), esc(c.obs || '')]))}`);
  const ex = (estado.exames || []).filter((x) => x.petId === p.id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 3);
  for (const x of ex) {
    partes.push(`<h2>Exame de sangue de ${d(x.data)}</h2>${tabela(['Exame', 'Valor', 'Referência', ''], (x.itens || []).map((it) => [esc(it.nome), `${fmtNum(it.valor, it.valor % 1 ? 2 : 0)} ${esc(it.un)}`, `${fmtNum(it.min, it.min % 1 ? 2 : 0)}–${fmtNum(it.max, it.max % 1 ? 2 : 0)}`, it.valor > it.max ? 'alto' : it.valor < it.min ? 'baixo' : '']))}`);
  }
  if (typeof CRONICAS !== 'undefined' && typeof medicoesCronica === 'function') {
    for (const k of (p.cronicas || []).filter((c) => CRONICAS[c])) {
      const c = CRONICAS[k];
      const regs = medicoesCronica(p, k).filter((r) => !r.doExame).slice(-15).reverse();
      if (!regs.length) continue;
      partes.push(`<h2>${esc(c.nome)}: últimas medições em casa</h2>${tabela(['Data', ...c.campos.map((x) => `${esc(x.rot)} (${esc(x.un)})`)], regs.map((r) => [d(r.data) + (r.hora ? ' ' + esc(r.hora) : ''), ...c.campos.map((x) => (r[x.k] != null ? fmtNum(r[x.k], x.casas) : ''))]))}`);
    }
  }
  return partes.join('');
}
$('#btn-relatorio').addEventListener('click', () => {
  const p = petAtual();
  if (!p) return;
  $('#relatorio-conteudo').innerHTML = montarRelatorio(p);
  $('#relatorio').hidden = false;
  document.body.classList.add('imprimindo');
});
$('#btn-rel-fechar').addEventListener('click', () => { $('#relatorio').hidden = true; document.body.classList.remove('imprimindo'); });
$('#btn-rel-imprimir').addEventListener('click', () => window.print());

function statusBackup(html, classe = '') {
  const el = $('#backup-status');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
  if (html) {
    if ($('#painel-config').hidden) abrirConfig();
    requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
}
let backupPendente = null;


// Fotos guardadas no IndexedDB que os registros usam
function idsDeFotos(e = estado) {
  // fotos de carteira, ração e nota fiscal não entram na sincronização nem no backup.
  // (A foto guardada num gasto é sempre a da nota fiscal: por isso os gastos ficam de fora.)
  return [...new Set([...e.sintomas, ...e.consultas].map((r) => r.fotoId).filter(Boolean))];
}
// Limite de tempo por foto: se o banco de fotos travar (comum em alguns iPhones), o backup segue sem ela
const comLimite = (promessa, ms) => Promise.race([promessa, new Promise((_, f) => setTimeout(() => f(new Error('tempo')), ms))]);
async function fotosDoEstado(e = estado) {
  const fotos = {};
  for (const id of idsDeFotos(e)) {
    try { const u = await comLimite(FotosDB.ler(id), 4000); if (u) fotos[id] = u; } catch (er) { /* sem foto */ }
  }
  return fotos;
}
async function guardarFotosRecebidas(fotos) {
  let n = 0;
  for (const [id, url] of Object.entries(fotos || {})) {
    if (typeof url !== 'string' || !FOTO_SEGURA.test(url) || !ID_SEGURO.test(id)) continue;
    try { await FotosDB.salvar(id, url); cacheFotos.set(id, url); n++; } catch (e) { /* segue */ }
  }
  return n;
}

$('#btn-exportar').addEventListener('click', async () => {
  statusBackup('Preparando o backup…');
  let arq, nome;
  try {
    const fotos = await fotosDoEstado();
    const dados = { app: 'diario-do-pet', formato: 1, exportadoEm: new Date().toISOString(), estado, fotos };
    nome = `diario-do-pet-backup-${hojeISO()}.json`;
    arq = new File([JSON.stringify(dados)], nome, { type: 'application/json' });
  } catch (e) {
    statusBackup('Não consegui criar o backup neste navegador. Feche outras abas do app e tente de novo.', 'erro-leitura');
    return;
  }
  // No celular, o compartilhar só abre com o toque do usuário: por isso o botão, em vez de chamar direto
  if (navigator.canShare && navigator.canShare({ files: [arq] })) {
    statusBackup(`Backup pronto (${Math.max(1, Math.round(arq.size / 1024))} KB). <button type="button" class="btn pequeno primario" id="btn-backup-compartilhar">Salvar ou compartilhar</button>`, 'ok-leitura');
    $('#btn-backup-compartilhar').addEventListener('click', async () => {
      try {
        await navigator.share({ files: [arq], title: 'Backup do Diário do Pet' });
        marcarBackupFeito();
        statusBackup('Backup pronto ✓', 'ok-leitura');
      } catch (e) {
        if (e && e.name === 'AbortError') { statusBackup('Backup pronto. Toque em “Salvar ou compartilhar” quando quiser.', 'ok-leitura'); return; }
        baixarBackup(arq, nome);
      }
    }, { once: true });
    return;
  }
  baixarBackup(arq, nome);
});
// Em navegadores sem compartilhar: baixa o arquivo; se o download não sair, mostra o texto para copiar
function baixarBackup(arq, nome) {
  marcarAjuda('backup');
  try {
    baixarTexto(nome, arq, arq.type);
    marcarBackupFeito();
    statusBackup(`Backup salvo: <strong>${esc(nome)}</strong> (pasta de downloads). Se não apareceu, use “Compartilhar” no seu celular.`, 'ok-leitura');
  } catch (e) {
    statusBackup('Este navegador não deixou salvar o arquivo. Abra o app no Safari (fora da tela de início) e exporte de novo.', 'erro-leitura');
  }
}

function validarBackup(b) {
  if (!b || b.app !== 'diario-do-pet' || !b.estado || typeof b.estado !== 'object' || !Array.isArray(b.estado.pets)) throw new Error('formato');
  sanearEstado(b.estado);
  for (const id of Object.keys(b.fotos || {})) if (!ID_SEGURO.test(id)) delete b.fotos[id];
  return b;
}
function oferecerImportacao(b) {
  backupPendente = b;
  const nomes = b.estado.pets.map((p) => esc(p.nome)).join(', ') || 'nenhum pet';
  const data = b.exportadoEm ? new Date(b.exportadoEm).toLocaleDateString('pt-BR') : '?';
  statusBackup(`Backup de ${data} com ${plural(b.estado.pets.length, 'pet', 'pets')} (${nomes}).
    <p class="dica-campo"><strong>Juntar</strong>: mantém o que está neste aparelho e acrescenta o do backup (quando o mesmo registro foi editado nos dois, fica a edição mais recente).<br><strong>Substituir</strong>: apaga os dados atuais e deixa só os do backup.</p>
    <div class="linha-botoes" style="margin-top:8px"><button type="button" class="btn pequeno primario" id="btn-juntar-import">Juntar</button>
    <button type="button" class="btn pequeno perigo" id="btn-confirmar-import">Substituir</button>
    <button type="button" class="btn pequeno" id="btn-cancelar-import">Cancelar</button></div>`);
}
// Pergunta de duas opções dentro da área do backup: true (1ª), false (2ª) ou null (cancelou)
let responderStatus = null;
function perguntarNoStatus(html, sim, nao) {
  return new Promise((ok) => {
    responderStatus = ok;
    statusBackup(`<p>${html}</p><div class="linha-botoes" style="margin-top:8px"><button type="button" class="btn pequeno primario" data-resp-status="1">${sim}</button>
      <button type="button" class="btn pequeno" data-resp-status="0">${nao}</button>
      <button type="button" class="btn pequeno" id="btn-cancelar-import">Cancelar</button></div>`);
  });
}
let backupCifrado = null;
$('#arquivo-backup').addEventListener('change', async (ev) => {
  const arq = ev.target.files[0];
  ev.target.value = '';
  if (!arq) return;
  backupPendente = null; backupCifrado = null;
  try {
    const b = JSON.parse(await arq.text());
    if (b && b.app === 'diario-do-pet' && b.cifrado) {
      backupCifrado = b;
      statusBackup(`Este backup tem senha.
        <label style="margin-top:8px">Senha<input type="password" id="import-senha" autocomplete="current-password"></label>
        <div class="linha-botoes"><button type="button" class="btn pequeno primario" id="btn-abrir-cifrado">Abrir</button>
        <button type="button" class="btn pequeno" id="btn-cancelar-import">Cancelar</button></div>`);
      $('#import-senha').focus();
      return;
    }
    oferecerImportacao(validarBackup(b));
  } catch (e) {
    statusBackup('Esse arquivo não é um backup do Diário do Pet.', 'erro-leitura');
  }
});

async function abrirCifrado() {
  const senha = $('#import-senha')?.value || '';
  if (!backupCifrado || !senha) return;
  try {
    oferecerImportacao(validarBackup(await Cofre.decifrar(backupCifrado, senha)));
    backupCifrado = null;
  } catch (e) {
    statusBackup(`Senha errada (ou arquivo danificado).
      <label style="margin-top:8px">Senha<input type="password" id="import-senha" autocomplete="current-password"></label>
      <div class="linha-botoes"><button type="button" class="btn pequeno primario" id="btn-abrir-cifrado">Tentar de novo</button>
      <button type="button" class="btn pequeno" id="btn-cancelar-import">Cancelar</button></div>`, 'erro-leitura');
    $('#import-senha').focus();
  }
}
$('#backup-status').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'import-senha') { ev.preventDefault(); abrirCifrado(); } });

$('#backup-status').addEventListener('click', async (ev) => {
  const rs = ev.target.closest('[data-resp-status]');
  if (rs) { const f = responderStatus; responderStatus = null; if (f) f(rs.dataset.respStatus === '1'); return; }
  if (ev.target.closest('#btn-cancelar-import')) { const f = responderStatus; responderStatus = null; if (f) f(null); backupPendente = null; backupCifrado = null; statusBackup(''); return; }
  if (ev.target.closest('#btn-abrir-cifrado')) { abrirCifrado(); return; }
  if (ev.target.closest('#btn-juntar-import') && backupPendente) {
    const b = backupPendente;
    // nada muda antes das respostas (Cancelar continua valendo)
    const esc1 = excluidosNoBackup(b.estado);
    let recuperar = false;
    if (esc1.total) {
      recuperar = await perguntarNoStatus(`Este backup tem ${plural(esc1.total, 'item que foi excluído', 'itens que foram excluídos')} neste aparelho${esc1.pets.length ? `, inclusive ${esc1.pets.length === 1 ? 'o pet' : 'os pets'} <strong>${esc1.pets.map(esc).join(', ')}</strong>` : ''}. Quer recuperar?`, 'Recuperar', 'Deixar excluídos');
      if (recuperar === null || backupPendente !== b) return;
    }
    const sairiam = petsExcluidosPeloOutro(b.estado);
    let manter = [];
    if (sairiam.length) {
      const fica = await perguntarNoStatus(textoPetsExcluidos(sairiam, 'Neste backup'), 'Manter aqui', 'Excluir aqui também');
      if (fica === null || backupPendente !== b) return;
      if (fica) manter = sairiam.map((p) => p.id);
    }
    backupPendente = null;
    await guardarFotosRecebidas(b.fotos);
    const r = aplicarEstadoRemoto(b.estado, { manter, recuperar });
    renderListaPets();
    statusBackup(`Dados juntados ✓ ${resumoJuncao(r)}`, 'ok-leitura');
    return;
  }
  const b = ev.target.closest('#btn-confirmar-import');
  if (!b || !backupPendente || !pedeConfirmacao(b, 'Tem certeza? Toque de novo')) return;
  const novo = normalizarEstado(Object.assign(estadoVazio(), backupPendente.estado));
  await guardarFotosRecebidas(backupPendente.fotos);
  estado = novo;
  backupPendente = null;
  // O backup entra como está: sem marcar os registros como editados agora
  // (senão ele "venceria" edições mais novas do outro aparelho na próxima sincronização)
  // Mas o que existia aqui e não está no backup foi apagado de propósito: vira lápide,
  // para não voltar do outro aparelho na próxima sincronização
  const agoraImp = Date.now();
  for (const k of COLECOES) {
    const novosIds = new Set(novo[k].map((r) => r && r.id));
    for (const [id, json] of (typeof fotografia !== 'undefined' ? fotografia.get(k) : null) || []) {
      if (novosIds.has(id)) continue;
      novo.sync.apagados[k + ':' + id] = agoraImp;
      anotarDono(novo.sync.donos, k, JSON.parse(json));
    }
  }
  if (typeof tirarFotografia === 'function') tirarFotografia();
  salvar();
  aoTrocarPet();
  renderListaPets();
  statusBackup(`Backup restaurado ✓ (${plural(estado.pets.length, 'pet', 'pets')}).`, 'ok-leitura');
});

/* ---------- Tema: automático, claro ou escuro ---------- */
function aplicarTema(t) {
  const raiz = document.documentElement;
  if (t === 'claro') raiz.dataset.theme = 'light';
  else if (t === 'escuro') raiz.dataset.theme = 'dark';
  else delete raiz.dataset.theme;
}
let tema = 'auto';
try { const t = localStorage.getItem('diario-pet-tema'); if (t === 'claro' || t === 'escuro') tema = t; } catch (e) { /* ignora */ }
aplicarTema(tema);
document.querySelectorAll('input[name="tema"]').forEach((el) => {
  el.checked = el.value === tema;
  el.addEventListener('change', () => {
    tema = el.value;
    try { localStorage.setItem('diario-pet-tema', tema); } catch (e) { /* ignora */ }
    aplicarTema(tema);
  });
});


/* ---------- Cor de fundo (Configurações) ---------- */
const CORES_FUNDO = {
  padrao: ['Padrão', '#f3f4f6', '#257de0'], azul: ['Azul', '#e6f0fb', '#1f6fd1'], amarelo: ['Amarelo', '#fbf3d5', '#8a5a00'],
  verde: ['Verde', '#e5f3e8', '#1d7a3a'], vermelho: ['Vermelho', '#fbe7e5', '#b3261e'], roxo: ['Roxo', '#ece6f8', '#5e35b1'],
  lilas: ['Lilás', '#f5ecfa', '#8e44ad'], laranja: ['Laranja', '#fdeedd', '#a84f00'],
  coral: ['Coral', '#fdece7', '#c0392b'], terracota: ['Terracota', '#f7ece4', '#9c4221'], 'verde-agua': ['Verde-água', '#e0f4f1', '#0f766e'], petroleo: ['Petróleo', '#e3eef2', '#155e75'], rosa: ['Rosa', '#fcebf3', '#be185d'], creme: ['Creme', '#f8f3e8', '#7c5a2a'], ardosia: ['Ardósia', '#e9edf2', '#475569'],
};
let corFundo = 'padrao';
try { const c = localStorage.getItem('diario-pet-cor'); if (CORES_FUNDO[c]) corFundo = c; } catch (e) { /* ignora */ }
function aplicarCor(c) {
  if (c && c !== 'padrao') document.documentElement.dataset.cor = c;
  else delete document.documentElement.dataset.cor;
}
function renderCores() {
  $('#cores').innerHTML = Object.entries(CORES_FUNDO).map(([k, [nome, fundo, pri]]) => `
    <button type="button" class="cor-opcao" role="radio" aria-checked="${k === corFundo}" data-cor="${k}">
      <span class="cor-amostra" style="background:${fundo};--amostra-pri:${pri}"></span>${nome}
    </button>`).join('');
}
$('#cores').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-cor]');
  if (!b) return;
  corFundo = b.dataset.cor;
  try { localStorage.setItem('diario-pet-cor', corFundo); } catch (e) { /* ignora */ }
  aplicarCor(corFundo);
  renderCores();
});
aplicarCor(corFundo);

/* ---------- App instalável (PWA) ---------- */
const MODO_APP = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  // Os scripts entram depois do banco abrir (js/inicio.js): a página pode já ter terminado de carregar
  const registrarSW = () => { navigator.serviceWorker.register('sw.js').catch(() => {}); };
  if (document.readyState === 'complete') registrarSW(); else window.addEventListener('load', registrarSW);
}
// Pede ao navegador para não apagar os dados quando faltar espaço
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then((ok) => ok || navigator.storage.persist()).catch(() => {});
}
let pedidoInstalacao = null;
function bannerFechado() { try { return localStorage.getItem('diario-pet-banner') === 'fechado'; } catch (e) { return false; } }
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  pedidoInstalacao = ev;
  if (MODO_APP || bannerFechado()) return;
  $('#btn-instalar').hidden = false;
  $('#banner-instalar').hidden = false;
});
const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (IOS && !MODO_APP && !EMBUTIDO && !bannerFechado()) {
  $('#banner-instalar-txt').innerHTML = 'Para instalar no iPhone: toque em <strong>Compartilhar</strong> <span aria-hidden="true">⎋</span> e depois em <strong>Adicionar à Tela de Início</strong>.';
  $('#banner-instalar').hidden = false;
}
$('#btn-instalar').addEventListener('click', async () => {
  if (!pedidoInstalacao) return;
  pedidoInstalacao.prompt();
  try { await pedidoInstalacao.userChoice; } catch (e) { /* ignora */ }
  pedidoInstalacao = null;
  $('#banner-instalar').hidden = true;
});
window.addEventListener('appinstalled', () => { $('#banner-instalar').hidden = true; });
$('#btn-fechar-banner').addEventListener('click', () => {
  $('#banner-instalar').hidden = true;
  try { localStorage.setItem('diario-pet-banner', 'fechado'); } catch (e) { /* ignora */ }
});


/* ---------- Tutorial: aparece na primeira vez que o app é aberto ---------- */
const PASSOS_TUTORIAL = [
  { ic: 'pata', titulo: 'Bem-vindo ao Diário do Pet', texto: `<p>Aqui você acompanha a saúde do seu cão ou gato: peso, ração, vacinas, remédios, sintomas, consultas e gastos.</p>
      <p>Tudo fica guardado só neste aparelho e funciona sem internet. Veja em 1 minuto como usar.</p>` },
  { ic: 'mais', alvo: () => (petAtual() ? '#btn-pets' : '#btn-primeiro-pet'), titulo: 'Adicionar um pet', texto: `<p>Toque na <strong>patinha</strong> no alto da tela (ou em <strong>Cadastrar pet</strong>) para abrir <strong>Meus pets</strong>.</p>
      <ul><li>Preencha o nome, cão ou gato, <strong>macho ou fêmea</strong>, se é castrado(a), a raça e a idade (data de nascimento ou idade aproximada).</li>
      <li>Escolha uma foto ou um ícone e toque em <strong>Adicionar</strong>.</li>
      <li>Na mesma tela você edita ou exclui um pet e cadastra quantos quiser.</li></ul>` },
  { ic: 'pata', alvo: () => (estado.pets.length ? '#pet-atual' : null), titulo: 'Trocar de pet', texto: `<p>Com mais de um pet, escolha aqui qual você está vendo. Todas as abas mostram os dados do pet escolhido.</p>
      <p>Um ponto vermelho no seletor quer dizer que o pet escolhido tem algo atrasado: a lista está na aba <strong>Agenda</strong>.</p>` },
  { ic: 'inicio', alvo: '[data-aba="inicio"]', titulo: 'Início', texto: `<p>O resumo do pet: peso, idade, próxima vacina, gastos do mês, ração por dia e último banho. O anel em volta da foto fica verde (em dia), amarelo (algo perto) ou vermelho (algo atrasado).</p>
      <p>Logo abaixo: os <strong>remédios de hoje</strong> (deslize para a direita para marcar como dado), o relatório para o veterinário, a <strong>retrospectiva do ano</strong>, seus <strong>contatos</strong> (veterinário, emergência 24 h) e <strong>lugares</strong>. Toque no selo de atrasados para ver a lista na Agenda.</p>` },
  { ic: 'agenda', alvo: '[data-aba="agenda"]', titulo: 'Agenda', texto: `<p>O calendário e o <strong>cronograma</strong>: o único lugar com o que está atrasado, para hoje e para os próximos dias — vacinas (inclusive as sugeridas pelo plano de vacinação), vermífugo, retornos, fim da ração e dos remédios, cio previsto e aniversário.</p>
      <p>Anote também banho e tosa, exames ou consultas marcadas, e leve tudo para a agenda do celular com um arquivo só.</p>` },
  { ic: 'peso', alvo: '[data-aba="peso"]', titulo: 'Peso', texto: `<p>Quatro sub-abas no alto da tela:</p>
      <ul><li><strong>Peso:</strong> registre as pesagens e veja o gráfico.</li>
      <li><strong>Corpo (ECC):</strong> avalie o escore corporal e veja o peso ideal, as calorias e as gramas de ração por dia.</li>
      <li><strong>Ração:</strong> leia a embalagem por foto, controle o saco (quando acaba e validade), veja o custo por dia e por ano, configure o alimentador e acompanhe a <strong>areia e o tapete higiênico</strong> (com lista de compras).</li>
      <li><strong>Alimentos:</strong> frutas, verduras e petiscos que ele pode comer, quanto, e o que nunca dar.</li></ul>` },
  { ic: 'saude', alvo: '[data-aba="saude"]', titulo: 'Saúde', texto: `<ul><li><strong>Prevenção:</strong> banho, <strong>plano de vacinação</strong> (calcula as próximas doses pela idade, espécie, raça, sexo e doses anteriores), vacinas, vermífugo e antipulgas.</li>
      <li><strong>Doenças e remédios:</strong> recuperação de cirurgia ou castração (checklist do dia), doença crônica (diabetes, rins, coração) com gráficos, leitura da receita por foto, e remédios com horários, estoque e avisos de dose ou remédio perigoso.</li>
      <li><strong>Raça:</strong> riscos de saúde mais prováveis para o seu pet e os primeiros sinais.</li></ul>` },
  { ic: 'diario', alvo: '[data-aba="diario"]', titulo: 'Diário', texto: `<ul><li><strong>Sintomas:</strong> vômito, coceira, tosse… Se não estiver na lista, escolha <strong>Outro</strong> e escreva qual é. O app avisa quando algo se repete ou é urgente.</li>
      <li><strong>É grave?</strong> Uma triagem rápida diz se é emergência, para hoje ou para observar.</li>
      <li><strong>Consultas:</strong> consultas, retornos e <strong>exames de sangue lidos por foto</strong>, com o que está fora da referência.</li>
      <li><strong>Gastos:</strong> quanto você gasta por mês, com leitura da nota fiscal por foto.</li>
      <li><strong>Passeios</strong> (ou brincadeiras, para gatos): minutos por dia e a meta da semana.</li></ul>` },
  { ic: 'config', alvo: '#btn-config', titulo: 'Configurações e backup', texto: `<p>Na engrenagem você muda a cor e o tema, liga os <strong>avisos no celular</strong> e faz o <strong>backup</strong>: exporte de vez em quando e antes de trocar de celular.</p>
      <p>Este tutorial fica lá também, em <strong>Ver o tutorial de novo</strong>. Cada tela tem ainda um <strong>Como funciona</strong> que abre e fecha.</p>` },
];
let passoTutorial = 0;
let alvoTutorial = null;
function tutorialVisto() { try { return localStorage.getItem('diario-pet-tutorial') === 'visto'; } catch (e) { return true; } }
function mostrarPassoTutorial() {
  const passo = PASSOS_TUTORIAL[passoTutorial];
  const tut = $('#tutorial');
  if (alvoTutorial) alvoTutorial.classList.remove('tutorial-alvo');
  alvoTutorial = null;
  const sel = typeof passo.alvo === 'function' ? passo.alvo() : passo.alvo;
  const el = sel ? $(sel) : null;
  if (el && el.getClientRects().length) {
    alvoTutorial = el;
    el.classList.add('tutorial-alvo');
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'center' });
  }
  const r = alvoTutorial?.getBoundingClientRect();
  tut.classList.toggle('com-alvo', !!alvoTutorial);
  tut.classList.toggle('cartao-baixo', !!r && r.top < innerHeight / 2);
  tut.classList.toggle('cartao-cima', !!r && r.top >= innerHeight / 2);
  $('#tutorial-ic').innerHTML = ic(passo.ic);
  $('#tutorial-titulo').textContent = passo.titulo;
  $('#tutorial-texto').innerHTML = passo.texto;
  $('#tutorial-pontos').innerHTML = PASSOS_TUTORIAL.map((_, i) => `<span class="${i === passoTutorial ? 'atual' : ''}"></span>`).join('');
  $('#tutorial-passo').textContent = `${passoTutorial + 1} de ${PASSOS_TUTORIAL.length}`;
  $('#tutorial-voltar').hidden = passoTutorial === 0;
  const ultimo = passoTutorial === PASSOS_TUTORIAL.length - 1;
  $('#tutorial-proximo').textContent = ultimo ? (estado.pets.length ? 'Concluir' : 'Cadastrar meu pet') : 'Próximo';
  $('#tutorial-pular').hidden = ultimo;
  $('#tutorial-proximo').focus({ preventScroll: true });
}
function abrirTutorial() {
  fecharConfig();
  fecharPainelPets();
  passoTutorial = 0;
  $('#tutorial').hidden = false;
  mostrarPassoTutorial();
}
function fecharTutorial(concluiu = false) {
  if (alvoTutorial) alvoTutorial.classList.remove('tutorial-alvo');
  alvoTutorial = null;
  $('#tutorial').hidden = true;
  try { localStorage.setItem('diario-pet-tutorial', 'visto'); } catch (e) { /* ignora */ }
  if (concluiu && !estado.pets.length) abrirPainelPets();
}
$('#tutorial-proximo').addEventListener('click', () => {
  if (passoTutorial === PASSOS_TUTORIAL.length - 1) { fecharTutorial(true); return; }
  passoTutorial++;
  mostrarPassoTutorial();
});
$('#tutorial-voltar').addEventListener('click', () => { if (passoTutorial > 0) { passoTutorial--; mostrarPassoTutorial(); } });
$('#tutorial-pular').addEventListener('click', () => fecharTutorial());
// Tocar fora do cartão também fecha: o tutorial não pode bloquear os botões do app
$('#tutorial-fundo').addEventListener('click', () => fecharTutorial());
$('#btn-ver-tutorial').addEventListener('click', abrirTutorial);
document.addEventListener('keydown', (ev) => {
  if ($('#tutorial').hidden) return;
  if (ev.key === 'Escape') fecharTutorial();
  if (ev.key === 'ArrowRight') $('#tutorial-proximo').click();
  if (ev.key === 'ArrowLeft') $('#tutorial-voltar').click();
});
window.addEventListener('resize', () => { if (!$('#tutorial').hidden) mostrarPassoTutorial(); });
if (!tutorialVisto()) abrirTutorial();

// iPhone/Android: com o teclado aberto a barra de abas fixa sobe e cobre o campo
if (window.matchMedia && matchMedia('(pointer: coarse)').matches) {
  const ehCampo = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|file|range|color|date|time|month)$/i.test(el.type)));
  document.addEventListener('focusin', (ev) => { if (ehCampo(ev.target)) document.body.classList.add('digitando'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!ehCampo(document.activeElement)) document.body.classList.remove('digitando'); }, 50));
}

/* ---------- Seletor de hora próprio ----------
   A janela de relógio do Android/iOS corta botões em alguns aparelhos ("Definir" some na borda).
   Cada <input type="time"> vira um campo oculto (mesmo id, classe e eventos) + dois menus: hora e minuto. */
const valorNativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function trocarCampoHora(inp) {
  if (inp.dataset.horaPropria) return;
  inp.dataset.horaPropria = '1';
  const caixa = document.createElement('span');
  caixa.className = 'hora-sel';
  const rotulo = inp.closest('label')?.firstChild?.textContent?.trim() || 'Horário';
  const opcoes = (n, passo) => Array.from({ length: n / passo }, (_, i) => String(i * passo).padStart(2, '0'));
  caixa.innerHTML = `<select aria-label="${esc(rotulo)}: hora"><option value="">--</option>${opcoes(24, 1).map((h) => `<option>${h}</option>`).join('')}</select>`
    + '<span aria-hidden="true">:</span>'
    + `<select aria-label="${esc(rotulo)}: minutos"><option value="">--</option>${opcoes(60, 5).map((m) => `<option>${m}</option>`).join('')}</select>`;
  const [selH, selM] = caixa.querySelectorAll('select');
  const mostrar = (v) => {
    const m = /^(\d{2}):(\d{2})/.exec(v || '');
    selH.value = m ? m[1] : '';
    if (m && ![...selM.options].some((o) => o.value === m[2])) selM.add(new Option(m[2], m[2]), 1);
    selM.value = m ? m[2] : '';
  };
  const atual = inp.value;
  inp.dataset.horaPadrao = inp.getAttribute('value') || '';
  inp.type = 'hidden';
  inp.focus = (o) => selH.focus(o);
  Object.defineProperty(inp, 'value', {
    configurable: true,
    get() { return valorNativo.get.call(this); },
    set(v) { valorNativo.set.call(this, v); mostrar(v); },
  });
  inp.after(caixa);
  mostrar(atual);
  caixa.addEventListener('change', () => {
    if (selH.value && !selM.value) selM.value = '00';
    if (!selH.value) selM.value = '';
    valorNativo.set.call(inp, selH.value ? `${selH.value}:${selM.value}` : '');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
document.querySelectorAll('input[type="time"]').forEach(trocarCampoHora);
// form.reset() não mexe em campo oculto: limpa junto (os menus o próprio reset volta para "--")
document.addEventListener('reset', (ev) => {
  ev.target.querySelectorAll?.('[data-hora-propria]').forEach((i) => valorNativo.set.call(i, ''));
});
new MutationObserver((ms) => {
  for (const m of ms) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    if (n.matches('input[type="time"]')) trocarCampoHora(n);
    n.querySelectorAll?.('input[type="time"]').forEach(trocarCampoHora);
  }
}).observe(document.body, { childList: true, subtree: true });
