'use strict';
/* ---------- Saúde: vacinas, vermífugo, antipulgas ---------- */
const TIPOS = {
  vacina: { nome: 'Vacina', ic: 'vacina', sugestoes: { cao: ['V8', 'V10', 'Antirrábica', 'Gripe canina (tosse dos canis)', 'Giárdia', 'Leishmaniose'], gato: ['V3', 'V4', 'V5', 'Antirrábica'] } },
  vermifugo: { nome: 'Vermífugo', ic: 'pilula', sugestoes: { cao: [], gato: [] } },
  antipulgas: { nome: 'Antipulgas', ic: 'escudo', sugestoes: { cao: [], gato: [] } },
};
const AVISO_DIAS = 15; // avisa quando faltarem 15 dias ou menos

// Qual registro "vale" (o mais recente de cada chave). Vermífugo e antipulgas: o produto novo substitui o
// anterior mesmo sendo de outra marca (Drontal → Milbemax). Vacina: agrupa pelo tipo do plano
// ("V10" e "V10 Vanguard Plus" são a mesma múltipla); nome desconhecido fica pelo próprio nome.
function chaveDose(r) {
  if (r.tipo !== 'vacina') return r.tipo;
  const esp = estado.pets.find((p) => p.id === r.petId)?.especie || 'cao';
  const v = (VACINAS_PLANO[esp] || []).find((x) => x.re.test(r.nome));
  return 'vacina|' + (v ? v.id : String(r.nome).trim().toLowerCase());
}

// Mais recente primeiro
function saudeDoPet(petId = estado.petAtual) {
  return estado.saude
    .filter((r) => r.petId === petId)
    .sort((a, b) => (a.data === b.data ? (b.criado || 0) - (a.criado || 0) : a.data < b.data ? 1 : -1));
}

// Só o registro mais recente de cada vacina/produto vale para avisos;
// os anteriores ficam como histórico.
function vigentes(regs) {
  const vistos = new Set();
  const ids = new Set();
  for (const r of regs) {
    const k = chaveDose(r);
    if (!vistos.has(k)) { vistos.add(k); ids.add(r.id); }
  }
  return ids;
}

function statusDose(proxima) {
  if (!proxima) return null;
  const dias = diasEntre(hojeISO(), proxima);
  if (dias < 0) return { nivel: 'atrasada', icone: 'urgente', texto: `Atrasada há ${plural(-dias, 'dia', 'dias')}`, dias };
  if (dias === 0) return { nivel: 'perto', icone: 'alerta', texto: 'Vence hoje', dias };
  if (dias <= AVISO_DIAS) return { nivel: 'perto', icone: 'alerta', texto: `Vence em ${plural(dias, 'dia', 'dias')}`, dias };
  return { nivel: 'ok', icone: 'check', texto: 'Em dia', dias };
}

function alertasDoPet(petId) {
  const regs = saudeDoPet(petId);
  const ids = vigentes(regs);
  return regs
    .filter((r) => ids.has(r.id))
    .map((r) => ({ r, st: statusDose(r.proxima) }))
    .filter((x) => x.st && x.st.nivel !== 'ok')
    .sort((a, b) => a.st.dias - b.st.dias);
}

function tipoSelecionado() {
  return document.querySelector('input[name="saude-tipo"]:checked').value;
}

function atualizarSugestoes() {
  const p = petAtual();
  if (!p) return;
  const tipo = tipoSelecionado();
  const usados = saudeDoPet().filter((r) => r.tipo === tipo).map((r) => r.nome);
  const lista = [...new Set([...usados, ...TIPOS[tipo].sugestoes[p.especie]])];
  $('#sugestoes-saude').innerHTML = lista.map((n) => `<option value="${esc(n)}"></option>`).join('');
  $('#saude-nome').placeholder = tipo === 'vacina' ? (p.especie === 'gato' ? 'ex.: V4, Antirrábica' : 'ex.: V10, Antirrábica') : 'ex.: nome do produto';
}
document.querySelectorAll('input[name="saude-tipo"]').forEach((el) => el.addEventListener('change', atualizarSugestoes));

function limparFormSaude() {
  const tipo = tipoSelecionado();
  $('#form-saude').reset();
  document.querySelector(`input[name="saude-tipo"][value="${tipo}"]`).checked = true;
  $('#saude-id').value = '';
  $('#saude-data').value = hojeISO();
  $('#saude-data').max = hojeISO();
  $('#form-saude-titulo').textContent = 'Registrar vacina, vermífugo ou antipulgas';
  $('#btn-salvar-saude').textContent = 'Salvar';
  $('#btn-cancelar-saude').hidden = true;
  $('#saude-erro').hidden = true;
  $('#saude-proxima').dataset.manual = '';
  $('#saude-proxima').dataset.auto = '';
  $('#saude-proxima-dica').hidden = true;
  atualizarSugestoes();
}

$('#form-saude').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#saude-erro');
  const tipo = tipoSelecionado();
  const nome = $('#saude-nome').value.trim();
  const data = $('#saude-data').value;
  const proxima = $('#saude-proxima').value || '';
  const obs = $('#saude-obs').value.trim();
  let msg = '';
  if (!nome) msg = 'Informe o nome da vacina ou do produto.';
  else if (!data) msg = 'Informe a data em que foi aplicado.';
  else if (data > hojeISO()) msg = 'A data aplicada não pode estar no futuro.';
  else if (proxima && proxima <= data) msg = 'A próxima dose precisa ser depois da data aplicada.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const id = $('#saude-id').value;
  const existente = id && estado.saude.find((r) => r.id === id);
  if (existente) {
    Object.assign(existente, { tipo, nome, data, proxima, obs });
  } else {
    estado.saude.push({ id: novoId(), petId: estado.petAtual, tipo, nome, data, proxima, obs, criado: Date.now() });
  }
  salvar();
  limparFormSaude();
  renderTudo();
});
$('#btn-cancelar-saude').addEventListener('click', limparFormSaude);

function editarSaude(id) {
  const r = estado.saude.find((x) => x.id === id);
  if (!r) return;
  document.querySelector(`input[name="saude-tipo"][value="${r.tipo}"]`).checked = true;
  atualizarSugestoes();
  $('#saude-id').value = r.id;
  $('#saude-nome').value = r.nome;
  $('#saude-data').value = r.data;
  $('#saude-proxima').value = r.proxima || '';
  $('#saude-proxima').dataset.manual = r.proxima ? '1' : '';
  $('#saude-proxima-dica').hidden = true;
  $('#saude-obs').value = r.obs || '';
  $('#form-saude-titulo').textContent = `Editar ${TIPOS[r.tipo].nome.toLowerCase()}: ${r.nome}`;
  $('#btn-salvar-saude').textContent = 'Salvar alterações';
  $('#btn-cancelar-saude').hidden = false;
  abrirAte('#form-saude', 'center');
}

// Atalho: "Registrar nova dose" já preenche tipo e nome
function novaDose(id) {
  const r = estado.saude.find((x) => x.id === id);
  if (!r) return;
  limparFormSaude();
  document.querySelector(`input[name="saude-tipo"][value="${r.tipo}"]`).checked = true;
  atualizarSugestoes();
  $('#saude-nome').value = r.nome;
  sugerirProximaDose();
  abrirAte('#form-saude', 'center');
  $('#saude-proxima').focus({ preventScroll: true });
}

document.getElementById('aba-saude').addEventListener('click', (ev) => {
  const ed = ev.target.closest('[data-editar-saude]');
  const nd = ev.target.closest('[data-nova-dose]');
  const rm = ev.target.closest('[data-remover-saude]');
  if (ed) editarSaude(ed.dataset.editarSaude);
  if (nd) novaDose(nd.dataset.novaDose);
  const ag = ev.target.closest('[data-agenda]');
  if (ag) baixarICS(estado.saude.find((x) => x.id === ag.dataset.agenda));
  if (rm && pedeConfirmacao(rm)) {
    if ($('#saude-id').value === rm.dataset.removerSaude) limparFormSaude();
    estado.saude = estado.saude.filter((x) => x.id !== rm.dataset.removerSaude);
    salvar();
    renderTudo();
  }
  const rb = ev.target.closest('[data-remover-banho]');
  if (rb && pedeConfirmacao(rb)) {
    estado.banhos = estado.banhos.filter((x) => x.id !== rb.dataset.removerBanho);
    salvar();
    renderTudo();
  }
});

/* ---------- Lembrete na agenda do celular ---------- */
// Dentro do visualizador do claude.ai (iframe) downloads de .ics são bloqueados:
// lá usamos o link do Google Agenda. Como site normal, geramos o .ics.
const EMBUTIDO = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();

function eventoVacina(r) {
  const tipo = TIPOS[r.tipo].nome.toLowerCase();
  return {
    uid: `${r.id}-${compacto(r.proxima)}`,
    titulo: `${nomePet(r.petId)}: ${tipo} ${r.nome}`,
    detalhes: `Próxima dose de ${tipo} (${r.nome}) de ${nomePet(r.petId)}.\nÚltima aplicação: ${fmtData(r.data)}.${r.obs ? '\nObs.: ' + r.obs : ''}\nRegistrado no Diário do Pet.`,
    data: r.proxima,
    alarmes: ['-P2DT15H', 'PT9H'], // 3 dias antes às 9h e no dia às 9h
  };
}
const linkGoogleAgenda = (r) => linkGoogle(eventoVacina(r));
const textoICS = (r) => arquivoICS([eventoVacina(r)]);
function baixarICS(r) {
  baixarTexto(nomeArquivo(r.tipo, r.nome, nomePet(r.petId)) + '.ics', textoICS(r));
}

// Um botão só: .ics para a agenda do celular (no visualizador do claude.ai, o link do Google Agenda)
function botoesAgenda(r) {
  if (!r.proxima) return '';
  if (EMBUTIDO) return `<a class="btn pequeno" href="${esc(linkGoogleAgenda(r))}" target="_blank" rel="noopener">${ic('agenda')}Pôr na agenda</a>`;
  return `<button type="button" class="btn pequeno" data-agenda="${r.id}">${ic('agenda')}Pôr na agenda</button>`;
}

function seloStatus(st) {
  if (!st) return '<span class="selo neutro">Sem próxima dose</span>';
  return `<span class="selo ${st.nivel}">${ic(st.icone)} ${st.texto}</span>`;
}

function renderSaude() {
  const regs = saudeDoPet();
  const ids = vigentes(regs);
  for (const tipo of Object.keys(TIPOS)) {
    const ul = document.querySelector(`[data-lista-tipo="${tipo}"]`);
    const doTipo = regs.filter((r) => r.tipo === tipo);
    if (!doTipo.length) {
      ul.innerHTML = `<li class="vazio">${vazioIlustrado(TIPOS[tipo].ic, `Nenhum registro de ${TIPOS[tipo].nome.toLowerCase()}.`, `Registrar ${TIPOS[tipo].nome.toLowerCase()}`, `saude|prevencao|#saude-nome|${tipo}`)}</li>`;
      continue;
    }
    // Vigentes primeiro (ordenados pela próxima dose), histórico depois
    const atuais = doTipo.filter((r) => ids.has(r.id))
      .sort((a, b) => (a.proxima || '9999').localeCompare(b.proxima || '9999'));
    const antigos = doTipo.filter((r) => !ids.has(r.id));
    const item = (r, atual) => `
      <li class="item-saude${atual ? '' : ' antigo'}">
        ${miniatura(r.foto)}
        <div class="info">
          <div class="principal">${esc(r.nome)}</div>
          <div class="secundario">Aplicada em ${fmtData(r.data)}${r.proxima ? ` · próxima: <strong>${fmtData(r.proxima)}</strong>` : ''}${r.obs ? ' · ' + esc(r.obs) : ''}</div>
          ${atual ? seloStatus(statusDose(r.proxima)) : '<span class="selo neutro">Dose anterior</span>'}
          <div class="acoes">
            ${atual ? `<button type="button" class="btn pequeno" data-nova-dose="${r.id}">+ Nova dose</button>` : ''}
            ${menuAcoes(`${atual ? botoesAgenda(r) : ''}
              <button type="button" class="btn pequeno" data-editar-saude="${r.id}">Editar</button>
              <button type="button" class="btn pequeno perigo" data-remover-saude="${r.id}">Excluir</button>`)}
          </div>
        </div>
      </li>`;
    ul.innerHTML = atuais.map((r) => item(r, true)).join('') + antigos.map((r) => item(r, false)).join('');
    carregarFotos(ul);
  }
  renderBanho();
  atualizarSugestoes();
  renderPlanoVacinas();
}

/* ---------- Plano de vacinação (calendário futuro) ---------- */
// Baseado nas diretrizes WSAVA 2024 (Squires et al., J Small Anim Pract 65:277–316) e no
// calendário usual no Brasil (reforço anual das múltiplas; antirrábica a partir de 3 meses, cartaz do Ministério da Saúde).
// Filhotes: doses a cada 3–4 semanas a partir de 6–8 semanas, até uma dose com 16 semanas ou mais;
// reforço entre 6 meses (26 semanas, WSAVA) e 1 ano; depois anual. Adultos sem histórico: 2 doses
// com 3–4 semanas (as múltiplas brasileiras têm leptospirose, que precisa de 2 doses iniciais).
// A data marcada pelo veterinário no registro sempre vale mais que a sugestão.
const VACINAS_PLANO = {
  cao: [
    { id: 'multipla', nome: 'Múltipla (V8 / V10)', sugestao: 'V10', essencial: true, serie: 'filhote', re: /\bv\s?(6|7|8|10|11|12)\b|polivalente|m[uú]ltipla|[oó]ctupla|d[eé]ctupla/i,
      inicioSem: 6, intervalo: 21, serieAte: 16, adultoDoses: 2, reiniciaDias: 548,
      txt: 'Cinomose, parvovirose, hepatite, leptospirose e outras. Essencial para todos os cães.' },
    { id: 'raiva', nome: 'Antirrábica', sugestao: 'Antirrábica', essencial: true, serie: 'doses', re: /raiva|r[aá]bica/i, reforcoConfirmar: true,
      inicioSem: 12, intervalo: 0, doses: 1,
      txt: 'A partir de 3 meses de idade, com reforço a cada 12 meses (Instituto Pasteur/SES-SP, 2025). Gratuita pelo SUS nas campanhas. Na cidade de São Paulo, a prefeitura informa que a vacinação anual é obrigatória por lei; em outras cidades, confira a regra local. Se a bula indicar outro intervalo, siga o veterinário.' },
    { id: 'gripe', nome: 'Gripe / tosse dos canis', sugestao: 'Gripe canina (tosse dos canis)', serie: 'doses', re: /gripe|tosse|bordetel|\bkc\b|pneumo|bronchi|parainfl/i,
      inicioSem: 8, intervalo: 21, doses: 2, reiniciaDias: 548,
      txt: 'Para quem frequenta creche, hotel, banho e tosa, parques ou convive com muitos cães. Injetável: 2 doses; oral ou nasal: 1 dose (siga a bula). Reforço anual.' },
    { id: 'giardia', nome: 'Giárdia', sugestao: 'Giárdia', serie: 'doses', re: /gi[aá]rdia/i,
      inicioSem: 8, intervalo: 21, doses: 2, reiniciaDias: 548,
      txt: 'Opcional, para cães em canis, creches ou com giardíase repetida. 2 doses com 2–4 semanas e reforço anual.' },
    { id: 'leish', nome: 'Leishmaniose', sugestao: 'Leishmaniose', serie: 'doses', re: /leish/i,
      inicioSem: 17, intervalo: 21, doses: 3, reiniciaDias: 400,
      txt: 'Para regiões com leishmaniose. A partir de 4 meses, só com teste negativo antes: 3 doses com 21 dias e reforço anual. Não substitui a coleira repelente. Confira com o veterinário se a vacina está disponível.' },
  ],
  gato: [
    { id: 'multipla', nome: 'Múltipla (V3 / V4 / V5)', sugestao: 'V4', essencial: true, serie: 'filhote', re: /\bv\s?(3|4|5)\b|tr[ií]plice|qu[aá]drupla|qu[ií]ntupla|polivalente|m[uú]ltipla/i,
      inicioSem: 8, intervalo: 21, serieAte: 16, adultoDoses: 2, reiniciaDias: 730,
      txt: 'Panleucopenia, rinotraqueíte e calicivirose (a V4 inclui clamidiose; a V5, também a FeLV). Essencial para todos os gatos.' },
    { id: 'raiva', nome: 'Antirrábica', sugestao: 'Antirrábica', essencial: true, serie: 'doses', re: /raiva|r[aá]bica/i, reforcoConfirmar: true,
      inicioSem: 12, intervalo: 0, doses: 1,
      txt: 'A partir de 3 meses de idade, também para gatos que não saem de casa, com reforço a cada 12 meses (Instituto Pasteur/SES-SP, 2025). Na cidade de São Paulo, a prefeitura informa que a vacinação anual é obrigatória por lei; em outras cidades, confira a regra local.' },
    { id: 'felv', nome: 'Leucemia felina (FeLV)', sugestao: 'FeLV', serie: 'doses', re: /felv|leucemia|\bv\s?5\b|qu[ií]ntupla/i,
      inicioSem: 8, intervalo: 21, doses: 2, reiniciaDias: 730, essencialSe: (p, meses) => meses !== null && meses < 12,
      txt: 'Faça o teste de FeLV antes. Indicada para gatos com menos de 1 ano e para os que saem de casa ou convivem com gatos que saem. 2 doses com 3–4 semanas, reforço com 1 ano e depois conforme o risco.' },
  ],
};
const RACAS_PEQUENAS = ['jack-russell', 'fox-paulistinha', 'yorkshire', 'shih-tzu', 'spitz-alemao', 'pinscher', 'bulldog-frances', 'maltes', 'lhasa-apso', 'dachshund', 'pug'];
const RE_RISCO_PARVO = /rottweiler|dobermann?|pit ?bull|staff|pastor alem|labrador/i;

function dosesDaVacina(v, petId) {
  return estado.saude.filter((r) => r.petId === petId && r.tipo === 'vacina' && v.re.test(r.nome))
    .sort((a, b) => a.data.localeCompare(b.data) || (a.criado || 0) - (b.criado || 0));
}

// Calcula a próxima dose. regs: registros dessa vacina em ordem de data. Devolve
// { proxima, rotulo, fonte: 'registro' | 'plano' | null, situacao: 'sem-registro' | 'agenda' | 'atrasada-reinicia' }
function planejarVacina(v, p, regs) {
  const hoje = hojeISO();
  const nasc = p.nascimento || '';
  const sem = (iso) => (nasc ? diasEntre(nasc, iso) / 7 : 999);
  const datas = regs.map((r) => r.data);
  const n = datas.length;
  const ult = datas[n - 1];
  const idadeHoje = sem(hoje);
  const inicio = nasc ? somarDias(nasc, v.inicioSem * 7) : hoje;
  const ultReg = regs[n - 1];
  if (ultReg?.proxima) return { proxima: ultReg.proxima, rotulo: 'data marcada no registro', fonte: 'registro' };
  if (!n) {
    if (!nasc) return { proxima: null, rotulo: 'sem registro: informe a idade ou registre a última dose', fonte: null, situacao: 'sem-registro' };
    if (idadeHoje < v.inicioSem) return { proxima: inicio, rotulo: `1ª dose (com ${v.inicioSem} semanas)`, fonte: 'plano' };
    if (idadeHoje < 26) return { proxima: hoje, rotulo: '1ª dose: já pode tomar', fonte: 'plano' };
    const qtd = v.serie === 'filhote' ? v.adultoDoses : v.doses;
    return { proxima: null, rotulo: `sem registro. Se nunca tomou: ${qtd > 1 ? `${qtd} doses com 3–4 semanas de intervalo` : '1 dose'}, depois ${v.reforcoConfirmar ? 'reforço no intervalo indicado pelo veterinário' : 'reforço anual'}`, fonte: null, situacao: 'sem-registro' };
  }
  // Atrasada há muito tempo: recomeçar o esquema inicial
  if (v.reiniciaDias && diasEntre(ult, hoje) > v.reiniciaDias && idadeHoje >= 26) {
    const qtd = v.serie === 'filhote' ? v.adultoDoses : v.doses;
    return { proxima: somarMeses(ult, 12), rotulo: `reforço atrasado: ${qtd > 1 ? `pode ser preciso recomeçar com ${qtd} doses` : 'aplicar assim que possível'}`, fonte: 'plano', situacao: 'atrasada-reinicia' };
  }
  if (v.serie === 'filhote') {
    const serieAte = v.serieAte + (v.id === 'multipla' && p.especie === 'cao' && RE_RISCO_PARVO.test(p.raca || '') ? 2 : 0);
    const deFilhote = datas.filter((d) => sem(d) < serieAte);
    const depois = datas.filter((d) => sem(d) >= serieAte);
    if (!depois.length) {
      // série do filhote em andamento
      const prox = [somarDias(ult, v.intervalo), inicio].sort().pop();
      return { proxima: prox, rotulo: sem(prox) >= serieAte ? `${n + 1}ª dose: última da série (com ${serieAte} semanas ou mais)` : `${n + 1}ª dose do filhote`, fonte: 'plano' };
    }
    if (deFilhote.length && depois.length === 1 && sem(ult) < 26) {
      const prox = [somarDias(ult, 28), somarDias(nasc, 26 * 7)].sort().pop();
      return { proxima: prox, rotulo: 'reforço entre 6 meses e 1 ano de idade', fonte: 'plano' };
    }
    // Adulto com uma dose só: na maioria das vezes é o último reforço anual registrado
    const talvezPrimeira = !deFilhote.length && n === 1 && diasEntre(ult, hoje) <= 60;
    // Primeira dose da vida tomada já adulto: a 2ª vem 3 a 4 semanas depois (se a 1ª já era reforço, é só ignorar)
    if (talvezPrimeira) return { proxima: somarDias(ult, 28), rotulo: '2ª dose: 3 a 4 semanas depois da 1ª (se a 1ª já era reforço, ignore e registre a próxima)', fonte: 'plano' };
    return { proxima: somarMeses(ult, 12), rotulo: 'reforço anual', fonte: 'plano' };
  }
  // Vacinas de N doses iniciais e reforço anual
  let serie = 1;
  for (let i = n - 1; i > 0 && diasEntre(datas[i - 1], datas[i]) <= 60; i--) serie++;
  if (serie < v.doses) return { proxima: somarDias(ult, v.intervalo), rotulo: `${serie + 1}ª dose do esquema inicial`, fonte: 'plano' };
  // Antirrábica: no Brasil o Instituto Pasteur (Informe Técnico 01/2025, SES-SP) recomenda revacinar a cada 12 meses;
  // a bula de algumas vacinas permite intervalo maior (MSD cita 3 anos nos EUA). Passada a data, não acusa atraso.
  if (v.reforcoConfirmar) return { proxima: somarMeses(ult, 12), rotulo: 'reforço anual (Instituto Pasteur/SP); confirme com o veterinário se a bula indicar outro intervalo', fonte: 'plano' };
  return { proxima: somarMeses(ult, 12), rotulo: 'reforço anual', fonte: 'plano' };
}

function planoVacinas(p) {
  const meses = idadeEmMeses(p.nascimento);
  return VACINAS_PLANO[p.especie].map((v) => {
    const regs = dosesDaVacina(v, p.id);
    const essencial = v.essencial || !!v.essencialSe?.(p, meses);
    const plano = planejarVacina(v, p, regs);
    const st = plano.proxima ? statusDose(plano.proxima) : null;
    // Dose sugerida ainda não tomada: "em X dias" em vez de "vence"
    // antirrábica: a data é só para conferir o intervalo com o veterinário; passada a data, não acusa atraso
    if (st && plano.fonte === 'plano' && v.reforcoConfirmar && st.dias < 0) Object.assign(st, { nivel: 'perto', icone: 'alerta', texto: 'Conferir com o veterinário' });
    if (st && plano.fonte === 'plano' && st.dias >= 0) st.texto = st.dias === 0 ? 'Hoje' : st.nivel === 'ok' ? 'Programada' : `Em ${plural(st.dias, 'dia', 'dias')}`;
    return { v, regs, essencial, ...plano, st };
  });
}

// Cuidados conforme espécie, raça, porte, idade e sexo
function notasVacina(p) {
  const meses = idadeEmMeses(p.nascimento);
  const pesos = estado.pesos.filter((r) => r.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
  const kg = pesos.length ? pesos[pesos.length - 1].kg : null;
  const raca = racaDoGuia(p);
  const notas = [];
  if (meses !== null && meses < 5) notas.push('Até 1 a 2 semanas depois da última dose do filhote, evite chão de rua, parques e animais desconhecidos.');
  if (p.especie === 'cao' && RE_RISCO_PARVO.test(p.raca || '') && (meses === null || meses < 12)) notas.push('Raça com mais risco de parvovirose: a última dose do filhote foi calculada para 18 semanas ou mais (pergunte ao veterinário sobre uma dose extra).');
  if (p.especie === 'cao' && (RACAS_PEQUENAS.includes(raca) || (kg && kg < 10))) notas.push('Cães pequenos têm um pouco mais de chance de reação: prefira poucas vacinas por visita e observe por 24–48 h (inchaço no rosto, vômito, coceira ou apatia: volte ao veterinário).');
  if (p.especie === 'gato') notas.push('Se surgir um caroço no local da vacina que dure mais de 3 meses, passe de 2 cm ou cresça 1 mês depois, mostre ao veterinário.');
  if (femeaInteira(p) && (meses === null || meses >= 6)) notas.push(`${p.nome} não é castrada: vacinas de vírus vivo não devem ser dadas durante a gestação. O ideal é deixar as vacinas em dia antes do cio ou do cruzamento: a mãe vacinada passa anticorpos aos filhotes pelo colostro.`);
  if (meses !== null && meses >= (p.especie === 'gato' ? 120 : 84)) notas.push('Idosos continuam precisando das vacinas. Aproveite a visita para o check-up anual.');
  const doencas = estado.doencas.filter((d) => d.petId === p.id && d.situacao !== 'curada' && d.situacao !== 'controlada');
  if (doencas.length || estado.remedios.some((r) => r.petId === p.id && remedioAtivo(r) && /pred|cortic|dexa|ciclospor|apoquel|oclacitinib|quimio/i.test(r.nome))) notas.push('Com doença em tratamento ou remédio que baixa a imunidade (corticoide, ciclosporina, quimioterapia), pergunte ao veterinário se é hora de vacinar.');
  return notas;
}

function renderPlanoVacinas() {
  const p = petAtual();
  const el = $('#plano-vacinas');
  if (!p || !el) return;
  const itens = planoVacinas(p);
  const principais = itens.filter((x) => x.essencial || x.regs.length);
  const opcionais = itens.filter((x) => !x.essencial && !x.regs.length);
  const item = (x) => {
    const selo = x.situacao === 'sem-registro' ? '<span class="selo neutro">Sem registro</span>'
      : x.situacao === 'atrasada-reinicia' ? `<span class="selo atrasada">${ic('urgente')} Atrasada</span>` : seloStatus(x.st);
    const ev = x.proxima && x.fonte === 'plano' && x.proxima >= hojeISO() ? eventoPlano(p, x) : null;
    return `
      <li class="item-saude">
        <div class="info">
          <div class="principal">${x.v.nome} ${x.essencial ? '<span class="delta">essencial</span>' : '<span class="delta">opcional</span>'}</div>
          <div class="secundario">${x.proxima ? `Próxima: <strong>${fmtData(x.proxima)}</strong> · ` : ''}${esc(x.rotulo)}${x.regs.length ? ` · ${plural(x.regs.length, 'dose registrada', 'doses registradas')} (última ${fmtData(x.regs[x.regs.length - 1].data)})` : ''}</div>
          ${selo}
          <p class="dica-campo plano-txt">${x.v.txt}</p>
          <div class="acoes">
            <button type="button" class="btn pequeno" data-plano-registrar="${x.v.id}">+ Registrar dose</button>
            ${ev ? botaoAgenda('plano-' + x.v.id, ev) : ''}
          </div>
        </div>
      </li>`;
  };
  const notas = notasVacina(p);
  el.innerHTML = `
    <ul class="perfil">${[ESPECIES[p.especie].nome, idadeDoPet(p) || 'idade não informada', SEXOS[p.sexo] ? sexoTexto(p) : 'sexo não informado', p.raca || 'raça não informada'].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    ${notas.map((t) => `<p class="nota-raca">${esc(t)}</p>`).join('')}
    <ul class="lista">${principais.map(item).join('')}</ul>
    ${opcionais.length ? `<details class="historico"><summary>Vacinas opcionais (conforme o estilo de vida e a região)</summary><ul class="lista">${opcionais.map(item).join('')}</ul></details>` : ''}
    <p class="nota">Sugestão calculada pela idade, espécie, raça, sexo e doses já registradas, seguindo as diretrizes WSAVA 2024 e o calendário usual no Brasil. Cada vacina tem a sua bula: o veterinário pode ajustar as datas. Quando você registra uma dose com a próxima data, vale a data do registro.</p>
    <p class="fontes">Fontes: <a href="https://wsava.org/wp-content/uploads/2024/05/2024-Guidelines-for-the-Vaccination-of-Dogs-and-Cats.pdf" target="_blank" rel="noopener">WSAVA 2024 (vacinação de cães e gatos)</a> · <a href="https://www.leishvet.org/vaccines/" target="_blank" rel="noopener">LeishVet (vacinas)</a></p>`;
}

function eventoPlano(p, x) {
  return {
    uid: `plano-${p.id}-${x.v.id}-${compacto(x.proxima)}`,
    titulo: `${p.nome}: vacina ${x.v.nome}`,
    detalhes: `${x.v.nome} (${x.rotulo}) de ${p.nome}, sugerida pelo plano de vacinação.\nConfirme a data com o veterinário.\nRegistrado no Diário do Pet.`,
    data: x.proxima,
    alarmes: ['-P2DT15H', 'PT9H'],
  };
}

// Plano → eventos do calendário (só as datas calculadas: as do registro já entram pelo próprio registro)
function eventosPlano(p, dentro) {
  const meses = idadeEmMeses(p.nascimento);
  return planoVacinas(p)
    .filter((x) => x.fonte === 'plano' && x.proxima && dentro(x.proxima) && (x.regs.length || (x.essencial && meses !== null && meses < 6)))
    .map((x) => ({ chave: 'plano-' + x.v.id, data: x.proxima, ic: 'vacina', titulo: `Vacina: ${x.v.nome}`, detalhe: x.rotulo + ' (sugestão)',
      nivel: x.st?.nivel === 'atrasada' ? 'alerta' : x.st?.nivel === 'perto' ? 'perto' : '', aba: 'saude', sub: 'prevencao', google: eventoPlano(p, x) }));
}

// Plano → avisos (só para vacinas com dose registrada ou filhotes)
function avisosPlano(p) {
  const meses = idadeEmMeses(p.nascimento);
  return planoVacinas(p)
    .filter((x) => x.fonte === 'plano' && x.st && x.st.nivel !== 'ok' && (x.regs.length || (x.essencial && meses !== null && meses < 6)))
    .map((x) => ({ nivel: x.st.nivel, icone: x.st.icone, aba: 'saude', ordem: x.st.dias,
      html: `<strong>Vacina: ${esc(x.v.nome)}</strong> — ${esc(x.rotulo)}: ${x.st.texto.toLowerCase()} (${fmtData(x.proxima)})` }));
}

// No formulário: sugere a próxima dose pelo plano ao digitar o nome e a data
function proximaPeloHistorico(tipo, nome, data, petId, id) {
  const n = nome.toLowerCase();
  const ant = estado.saude.filter((r) => r.petId === petId && r.id !== id && r.tipo === tipo && r.nome.trim().toLowerCase() === n && r.proxima > r.data && r.data <= data)
    .sort((a, b) => b.data.localeCompare(a.data))[0];
  if (!ant) return null;
  const dias = diasEntre(ant.data, ant.proxima);
  return { proxima: somarDias(data, dias), dias };
}
function sugerirProximaDose() {
  const p = petAtual();
  const dica = $('#saude-proxima-dica');
  const campo = $('#saude-proxima');
  if (!p) { dica.hidden = true; return; }
  const nome = $('#saude-nome').value.trim();
  const data = $('#saude-data').value;
  const v = tipoSelecionado() === 'vacina' ? VACINAS_PLANO[p.especie].find((x) => nome && x.re.test(nome)) : null;
  if (!v) { // fora do plano (vermífugo, antipulgas, outras vacinas): repete o intervalo da dose anterior do mesmo produto
    const h = nome && data && campo.dataset.manual !== '1' ? proximaPeloHistorico(tipoSelecionado(), nome, data, p.id, $('#saude-id').value) : null;
    if (h) {
      campo.value = h.proxima;
      campo.dataset.auto = '1';
      dica.textContent = `Mesmo intervalo da dose anterior (${plural(h.dias, 'dia', 'dias')}). Se o veterinário marcou outra data, troque.`;
      dica.hidden = false;
      return;
    }
  }
  if (!v || !data || campo.dataset.manual === '1') { if (!v) dica.hidden = true; if (!v && campo.dataset.auto === '1') { campo.value = ''; campo.dataset.auto = ''; } return; }
  const id = $('#saude-id').value;
  const regs = [...dosesDaVacina(v, p.id).filter((r) => r.id !== id && r.data <= data), { data, criado: Date.now() }]
    .sort((a, b) => a.data.localeCompare(b.data));
  const sug = planejarVacina(v, p, regs.map((r) => ({ data: r.data, criado: r.criado })));
  if (!sug.proxima || sug.proxima <= data) { dica.hidden = true; return; }
  campo.value = sug.proxima;
  campo.dataset.auto = '1';
  dica.textContent = `Sugerido pelo plano: ${sug.rotulo}. Se o veterinário marcou outra data, troque.`;
  dica.hidden = false;
}
for (const id of ['#saude-nome', '#saude-data']) $(id).addEventListener('input', sugerirProximaDose);
document.querySelectorAll('input[name="saude-tipo"]').forEach((el) => el.addEventListener('change', sugerirProximaDose));
$('#saude-proxima').addEventListener('input', () => { $('#saude-proxima').dataset.manual = '1'; $('#saude-proxima').dataset.auto = ''; $('#saude-proxima-dica').hidden = true; });

$('#plano-vacinas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-plano-registrar]');
  if (b) {
    const p = petAtual();
    const v = VACINAS_PLANO[p.especie].find((x) => x.id === b.dataset.planoRegistrar);
    limparFormSaude();
    document.querySelector('input[name="saude-tipo"][value="vacina"]').checked = true;
    atualizarSugestoes();
    const ultimo = dosesDaVacina(v, p.id).pop();
    $('#saude-nome').value = ultimo ? ultimo.nome : v.sugestao;
    sugerirProximaDose();
    abrirAte('#form-saude', 'center');
    $('#saude-data').focus({ preventScroll: true });
  }
});
