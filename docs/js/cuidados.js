'use strict';
/* ---------- Banho ---------- */
function banhosDoPet() {
  return estado.banhos
    .filter((r) => r.petId === estado.petAtual)
    .sort((a, b) => (a.data === b.data ? (b.criado || 0) - (a.criado || 0) : a.data < b.data ? 1 : -1));
}
function textoHaDias(iso) {
  const d = diasEntre(iso, hojeISO());
  return d === 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`;
}

$('#form-banho').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const data = $('#banho-data').value;
  const erro = $('#banho-erro');
  if (!data) { erro.textContent = 'Informe a data do banho.'; erro.hidden = false; return; }
  if (data > hojeISO()) { erro.textContent = 'A data do banho não pode estar no futuro.'; erro.hidden = false; return; }
  erro.hidden = true;
  estado.banhos.push({ id: novoId(), petId: estado.petAtual, data, tipo: $('#banho-tipo').value || 'banho', criado: Date.now() });
  salvar();
  $('#banho-data').value = hojeISO();
  renderTudo();
});

/* ---------- Banho e tosa por raça, idade e espécie ---------- */
// Pelagem reconhecida pelo texto da raça (já sem acento). Só raças de pelo que cresce sem parar
// precisam de tosa periódica; as de dupla camada não devem ser tosadas (só escovadas).
const PELAGEM = {
  cao: [
    { id: 'continuo', nome: 'pelo que cresce sem parar', banho: 21, tosa: 42,
      re: /poodle|shih ?tzu|shitzu|yorkshire|yorkie|maltes|bichon|lhasa|schnauzer|bolognese|bolonhes|havanes|westie|west highland|scottish|cocker|pequines|airedale|kerry|tibetan|lulu de|coton/,
      nota: 'Pelo que não para de crescer: tosa de manutenção a cada 6 semanas (4 a 8, conforme o corte) e escovação várias vezes por semana para não embolar.' },
    { id: 'dupla', nome: 'dupla camada de pelo', banho: 30, tosa: 0,
      re: /golden|labrador|husky|malamute|spitz|pomerania|lulu|akita|pastor|border collie|collie|corgi|samoyed|chow|terra nova|newfoundland|sao bernardo|shetland|setter|retriever|bernes/,
      nota: 'Não precisa de tosa periódica e não deve ser tosado rente (a pelagem protege do calor e do sol e pode não crescer igual). Escove 2 a 3 vezes por semana, todos os dias na troca de pelo; só tosa higiênica (patas, barriga).' },
    { id: 'curto', nome: 'pelo curto', banho: 30, tosa: 0,
      re: /pug|bulldog|boxer|beagle|pit ?bull|staffordshire|american staff|dachshund|salsicha|chihuahua|doberman|dalmata|rottweiler|jack russell|jrt|parson|fox paulistinha|paulistinha|terrier brasileiro|whippet|greyhound|shar ?pei|pinscher|basset|bull terrier|weimaraner|pointer|boston terrier|fila|mastim|rhodesian|galgo|american bully|boiadeiro/,
      nota: 'Não precisa de tosa. Uma escovação semanal com luva de borracha basta. Em raças com dobras de pele (pug, bulldog) limpe e seque as dobras depois de cada banho.' },
    { id: 'padrao', nome: 'sem raça definida ou não reconhecida', banho: 30, tosa: 0,
      re: /$^/, nota: 'Sem raça reconhecida, o app não agenda tosa. Se o pelo crescer a ponto de embolar ou cobrir os olhos, faça tosa higiênica e registre aqui.' },
  ],
  gato: [
    { id: 'longo', nome: 'pelo longo', banho: 45, tosa: 0,
      re: /persa|himalaio|maine coon|ragdoll|angora|birman|noruegues|siberiano|balines|ragamuffin|selkirk|exotico de pelo longo/,
      nota: 'Escovação diária evita nós e bolas de pelo. Banho a cada 4 a 8 semanas ajuda. A tosa só é indicada em caso de nós ou pelo emaranhado (higiênica, com profissional).' },
    { id: 'sem-pelo', nome: 'sem pelo', banho: 14, tosa: 0,
      re: /sphynx|esfinge|peterbald|donskoy|elf/,
      nota: 'Gatos sem pelo acumulam oleosidade na pele: banho a cada 1 a 2 semanas costuma ser necessário. Não há tosa.' },
    { id: 'curto', nome: 'pelo curto', banho: 0, tosa: 0,
      re: /siames|bengal|abissinio|russo azul|british|bombay|burmes|oriental|savannah|manx|devon rex|cornish|exotico|mau egipcio/,
      nota: 'Gatos se limpam sozinhos: banho de rotina não é necessário, só se sujar de algo ou por orientação do veterinário. Escovação semanal. Sem tosa.' },
    { id: 'padrao', nome: 'sem raça definida ou não reconhecida', banho: 0, tosa: 0,
      re: /$^/, nota: 'Gatos se limpam sozinhos: banho só se sujar ou por orientação do veterinário. Escove com mais frequência se o pelo for longo. Sem tosa.' },
  ],
};
const semTosa = (r) => r.tipo !== 'tosa';
const comTosa = (r) => r.tipo === 'tosa' || r.tipo === 'ambos';

// Perfil de banho e tosa do pet: intervalos em dias (0 = não precisa de rotina) e avisos
function perfilBanho(p) {
  const t = ' ' + normalizar(p.raca) + ' ';
  const lista = PELAGEM[p.especie] || PELAGEM.cao;
  const base = lista.find((x) => x.re.test(t)) || lista[lista.length - 1];
  const meses = idadeEmMeses(p.nascimento);
  let banho = base.banho, tosa = base.tosa;
  const notas = [base.nota];
  if (meses !== null && meses < 4) {
    banho = 0; tosa = 0;
    notas.unshift('Filhote: sem banho de rotina. Se precisar, só com produto próprio para filhotes e depois que o veterinário liberar (em geral após o esquema de vacinas).');
  } else if (tosa && meses !== null && meses < 6) {
    tosa = 0;
    notas.unshift('Filhote: a primeira tosa de manutenção costuma ficar para depois dos 6 meses; antes disso, só higiênica.');
  }
  const idoso = meses !== null && meses >= (p.especie === 'gato' ? 132 : 96);
  if (idoso && banho) { banho = Math.round(banho * 1.5); notas.push('Pet idoso: pele mais ressecada, então o intervalo do banho foi aumentado em 50%.'); }
  return { pelagem: base.nome, banho, tosa, notas };
}

function renderBanho() {
  const regs = banhosDoPet();
  const p = petAtual();
  const nomeTipo = (r) => (r.tipo === 'tosa' ? 'Tosa' : r.tipo === 'ambos' ? 'Banho e tosa' : 'Banho');
  const ult = regs.find(semTosa), ultT = regs.find(comTosa);
  $('#banho-ultimo').innerHTML = regs.length
    ? [ult ? `Último banho: <strong>${fmtData(ult.data)}</strong> (${textoHaDias(ult.data)})` : '', ultT ? `Última tosa: <strong>${fmtData(ultT.data)}</strong> (${textoHaDias(ultT.data)})` : ''].filter(Boolean).join('<br>')
    : 'Nenhum banho ou tosa registrado ainda.';
  if (p) {
    const pf = perfilBanho(p);
    const linhas = [`<strong>Pelagem: ${esc(pf.pelagem)}</strong>`];
    const prox = (ultimo, dias) => (ultimo ? ` Próximo: <strong>${fmtData(somarDias(ultimo.data, dias))}</strong>.` : '');
    linhas.push(pf.banho ? `Banho: a cada <strong>${pf.banho} dias</strong>.${prox(ult, pf.banho)}` : 'Banho: sem rotina, só quando sujar ou o veterinário indicar.');
    linhas.push(pf.tosa ? `Tosa: a cada <strong>${pf.tosa} dias</strong>.${prox(ultT, pf.tosa)}` : 'Tosa: <strong>não precisa de tosa periódica</strong> para este pet.');
    $('#banho-plano').innerHTML = linhas.map((l) => `<p>${l}</p>`).join('') + pf.notas.map((n) => `<p class="dica-campo">${esc(n)}</p>`).join('')
      + '<p class="dica-campo">Intervalos de referência: confirme com o veterinário ou o tosador.</p>';
  }
  $('#lista-banho').innerHTML = regs.length
    ? regs.map((r) => `
      <li>
        <div class="info"><div class="principal">${fmtData(r.data)} · ${nomeTipo(r)}</div><div class="secundario">${textoHaDias(r.data)}</div></div>
        <button type="button" class="btn pequeno perigo" data-remover-banho="${r.id}">Excluir</button>
      </li>`).join('')
    : `<li class="vazio">${vazioIlustrado('banho', 'Nenhum banho ou tosa registrado ainda.', 'Registrar banho', 'saude|prevencao|#banho-data')}</li>`;
}

// Próximo banho e próxima tosa na agenda (só depois do primeiro registro de cada um)
function eventosBanho(p, dentro, hoje) {
  const pf = perfilBanho(p);
  const regs = estado.banhos.filter((r) => r.petId === p.id).sort((a, b) => (a.data < b.data ? 1 : -1));
  const out = [];
  const add = (ultimo, dias, titulo, chave) => {
    if (!ultimo || !dias) return;
    const prox = somarDias(ultimo.data, dias);
    const quando = prox < hoje ? hoje : prox;
    if (!dentro(quando)) return;
    out.push({ chave: `${chave}-${p.id}`, data: quando, ic: 'banho', titulo,
      detalhe: prox < hoje ? `atrasado desde ${fmtData(prox)}` : `a cada ${dias} dias · ${pf.pelagem}`,
      nivel: prox < hoje ? 'perto' : '', aba: 'saude', sub: 'prevencao' });
  };
  add(regs.find(semTosa), pf.banho, 'Banho', 'banho-prox');
  add(regs.find(comTosa), pf.tosa, 'Tosa', 'tosa-prox');
  return out;
}

/* ---------- Ração e alimentador ---------- */
function racaoDoPet(petId = estado.petAtual) {
  return estado.racoes.find((r) => r.petId === petId) || null;
}
const fmtG = (n) => formato('max1', { maximumFractionDigits: 1 }).format(n) + ' g';
function totalDia(refeicoes) {
  return Math.round((refeicoes || []).reduce((s, x) => s + (Number(x && x.g) || 0), 0) * 10) / 10;
}
function agoraHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function proximaRefeicao(refeicoes) {
  if (!refeicoes.length) return null;
  const agora = agoraHHMM();
  return refeicoes.find((x) => x.hora > agora) || { ...refeicoes[0], amanha: true };
}

function linhaRefeicao(hora = '', g = '') {
  const li = document.createElement('li');
  li.innerHTML = `
    <label>Horário<input type="time" class="ref-hora" value="${esc(hora)}"></label>
    <label>Gramas<input type="text" class="ref-g" inputmode="decimal" placeholder="ex.: 30" value="${g === '' ? '' : esc(String(g).replace('.', ','))}"></label>
    <button type="button" class="btn icone perigo" data-remover-refeicao aria-label="Remover horário">✕</button>`;
  return li;
}

// Lê as linhas do formulário; devolve { refeicoes, erro }
function lerRefeicoes() {
  const refeicoes = [];
  for (const li of document.querySelectorAll('#racao-refeicoes li')) {
    const hora = li.querySelector('.ref-hora').value;
    const gTxt = li.querySelector('.ref-g').value.trim();
    if (!hora && !gTxt) continue; // linha vazia: ignora
    if (!hora) return { erro: 'Preencha o horário de todas as refeições.' };
    const g = lerNumero(gTxt);
    if (!(g > 0 && g <= 2000)) return { erro: `Informe as gramas da refeição das ${hora}.` };
    refeicoes.push({ hora, g: Math.round(g * 10) / 10 });
  }
  refeicoes.sort((a, b) => (a.hora < b.hora ? -1 : 1));
  for (let i = 1; i < refeicoes.length; i++) {
    if (refeicoes[i].hora === refeicoes[i - 1].hora) return { erro: `O horário ${refeicoes[i].hora} está repetido.` };
  }
  return { refeicoes };
}

function atualizarTotalVivo() {
  const { refeicoes, erro } = lerRefeicoes();
  const el = $('#racao-total');
  if (erro || !refeicoes.length) { el.textContent = 'Total por dia: —'; return; }
  el.innerHTML = `Total por dia: <strong>${fmtG(totalDia(refeicoes))}</strong> em ${plural(refeicoes.length, 'refeição', 'refeições')}`;
}

let caracteristicasForm = null;
function preencherFormRacao() {
  const r = racaoDoPet();
  caracteristicasForm = null;
  $('#racao-erro').hidden = true;
  $('#racao-marca').value = (r && r.marca) || '';
  const ul = $('#racao-refeicoes');
  ul.innerHTML = '';
  const linhas = r && r.refeicoes.length ? r.refeicoes : [{ hora: '08:00', g: '' }, { hora: '18:00', g: '' }];
  for (const x of linhas) ul.appendChild(linhaRefeicao(x.hora, x.g));
  atualizarTotalVivo();
}

$('#racao-refeicoes').addEventListener('input', atualizarTotalVivo);
$('#racao-refeicoes').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-remover-refeicao]');
  if (!b) return;
  b.closest('li').remove();
  atualizarTotalVivo();
});
$('#btn-add-refeicao').addEventListener('click', () => {
  const li = linhaRefeicao();
  $('#racao-refeicoes').appendChild(li);
  li.querySelector('.ref-hora').focus();
});
// Copia as gramas da primeira linha preenchida para todas
$('#btn-igualar').addEventListener('click', () => {
  const campos = [...document.querySelectorAll('#racao-refeicoes .ref-g')];
  const base = campos.find((c) => c.value.trim());
  if (!base) { $('#racao-erro').textContent = 'Preencha as gramas de um horário primeiro.'; $('#racao-erro').hidden = false; return; }
  campos.forEach((c) => (c.value = base.value));
  $('#racao-erro').hidden = true;
  atualizarTotalVivo();
});

$('#form-racao').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erroEl = $('#racao-erro');
  const { refeicoes, erro } = lerRefeicoes();
  const marca = $('#racao-marca').value.trim();
  let msg = erro || '';
  if (!msg && !refeicoes.length) msg = 'Adicione pelo menos um horário com as gramas.';
  if (msg) { erroEl.textContent = msg; erroEl.hidden = false; return; }
  erroEl.hidden = true;
  const atual = racaoDoPet();
  const mesmaRacao = atual && (!atual.marca || normalizar(atual.marca) === normalizar(marca));
  const nova = { petId: estado.petAtual, marca, refeicoes, atualizado: hojeISO(), caracteristicas: caracteristicasForm || (mesmaRacao ? atual.caracteristicas : null) || [] };
  if (atual) Object.assign(atual, nova);
  else estado.racoes.push({ id: 'rac-' + estado.petAtual, ...nova, criado: Date.now() }); // id fixo por pet: os dois celulares geram o mesmo
  salvar();
  preencherFormRacao();
  renderTudo();
  $('#racao-resumo').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

function renderRacao() {
  const r = racaoDoPet();
  const el = $('#racao-resumo');
  if (!r || !r.refeicoes.length) {
    el.innerHTML = '<p class="vazio-texto">Nenhuma alimentação configurada. Preencha a marca e os horários do alimentador abaixo.</p>';
    return;
  }
  const total = totalDia(r.refeicoes);
  const prox = proximaRefeicao(r.refeicoes);
  const pesos = pesosDoPet();
  const porKg = pesos.length ? total / pesos[pesos.length - 1].kg : null;
  el.innerHTML = `
    <div class="total-dia">
      <span class="numero">${fmtG(total)}</span>
      <span class="rot">por dia · ${plural(r.refeicoes.length, 'refeição', 'refeições')}</span>
    </div>
    ${r.marca ? `<p class="marca">${ic('racao')} ${esc(r.marca)}</p>` : ''}
    ${r.caracteristicas?.length ? `<ul class="motivos">${r.caracteristicas.filter((k) => CARACTERISTICAS_RACAO[k]).map((k) => `<li>${CARACTERISTICAS_RACAO[k][0]}</li>`).join('')}</ul>` : ''}
    ${r.caracteristicas?.includes('veterinaria') ? '<p class="nota-raca">Ração terapêutica: siga a quantidade e o tempo de uso indicados pelo veterinário.</p>' : ''}
    <ul class="horarios">
      ${r.refeicoes.map((x) => `
        <li class="${prox && x.hora === prox.hora ? 'proxima' : ''}">
          <span class="hora">${x.hora}</span>
          <span class="g">${fmtG(x.g)}</span>
          ${prox && x.hora === prox.hora ? `<span class="selo ok">Próxima${prox.amanha ? ' (amanhã)' : ''}</span>` : ''}
        </li>`).join('')}
    </ul>
    <p class="nota">${petAtual().nutri?.kcalKg ? `≈ ${fmtInt((total * petAtual().nutri.kcalKg) / 1000)} kcal/dia · ` : ''}${porKg ? `≈ ${formato('max1', { maximumFractionDigits: 1 }).format(porKg)} g por kg de peso · ` : ''}Atualizado em ${fmtData(r.atualizado)}</p>`;
}

/* ---------- Saúde: sub-abas ---------- */
let subabaSaude = 'prevencao';
try {
  const salva = localStorage.getItem('diario-pet-subaba');
  subabaSaude = ['prevencao', 'sintomas', 'consultas', 'clinico'].includes(salva) ? salva : 'prevencao';
} catch (e) { /* ignora */ }
function mostrarSubaba(nome) {
  subabaSaude = nome;
  try { localStorage.setItem('diario-pet-subaba', nome); } catch (e) { /* ignora */ }
  document.querySelectorAll('[data-subaba]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.subaba === nome)));
  $('#saude-prevencao').hidden = nome !== 'prevencao';
  $('#diario-sintomas').hidden = nome !== 'sintomas';
  $('#diario-consultas').hidden = nome !== 'consultas';
  if (nome === 'sintomas' && typeof renderSintomas === 'function') renderSintomas();
  if (nome === 'consultas' && typeof renderConsultas === 'function') renderConsultas();
  $('#saude-clinico').hidden = nome !== 'clinico';
}
document.querySelector('#aba-saude .subabas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-subaba]');
  if (b) mostrarSubaba(b.dataset.subaba);
});

/* ---------- Doenças e condições ---------- */
// Início: lista as doenças que ainda estão em acompanhamento (não curadas)
function renderDoencasAtuais() {
  const card = $('#cartao-doencas-atuais');
  if (!card) return;
  const ativas = petAtual() ? doencasDoPet().filter((d) => d.situacao !== 'curada') : [];
  $('#lista-doencas-atuais').innerHTML = ativas.length ? ativas.map((d) => `<li class="item-saude doenca-faixa" data-sit="${esc(d.situacao || 'observacao')}"><strong>${esc(d.nome)}</strong><div class="secundario">${esc(SITUACOES[d.situacao]?.nome || 'Sem situação')}${d.diagnostico ? ' · diagnóstico em ' + esc(fmtData(d.diagnostico)) : ''}</div></li>`).join('') : '<li class="vazio">Nenhuma doença em acompanhamento.</li>';
}
$('#btn-ver-doencas').addEventListener('click', () => irPara('saude', 'clinico'));
const SITUACOES = {
  tratamento: { nome: 'Em tratamento', classe: 'perto' },
  controlada: { nome: 'Controlada', classe: 'ok' },
  observacao: { nome: 'Em observação', classe: 'neutro' },
  curada: { nome: 'Curada / resolvida', classe: 'neutro' },
};
const SUGESTOES_DOENCA = {
  cao: ['Dermatite atópica', 'Alergia alimentar', 'Otite', 'Doença periodontal', 'Luxação de patela', 'Artrose', 'Obesidade',
    'Doença valvar mitral (cardiopatia)', 'Doença renal crônica', 'Epilepsia', 'Hipotireoidismo', 'Erliquiose (doença do carrapato)', 'Giardíase'],
  gato: ['Doença renal crônica', 'Doença do trato urinário inferior (DTUIF)', 'Doença periodontal', 'Hipertireoidismo', 'Diabetes mellitus',
    'Obesidade', 'Rinotraqueíte', 'FIV', 'FeLV', 'Dermatite alérgica'],
};

function doencasDoPet() {
  return estado.doencas
    .filter((r) => r.petId === estado.petAtual)
    .sort((a, b) => (b.diagnostico || '').localeCompare(a.diagnostico || '') || (b.criado || 0) - (a.criado || 0));
}

function limparFormDoenca() {
  $('#form-doenca').reset();
  $('#doenca-id').value = '';
  $('#doenca-data').max = hojeISO();
  $('#form-doenca-titulo').textContent = 'Adicionar doença ou condição';
  $('#btn-salvar-doenca').textContent = 'Adicionar';
  $('#btn-cancelar-doenca').hidden = true;
  $('#doenca-erro').hidden = true;
}

$('#form-doenca').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#doenca-erro');
  const nome = $('#doenca-nome').value.trim();
  const diagnostico = $('#doenca-data').value || '';
  const situacao = $('#doenca-situacao').value;
  const obs = $('#doenca-obs').value.trim();
  let msg = '';
  if (!nome) msg = 'Informe o nome da doença ou condição.';
  else if (diagnostico && diagnostico > hojeISO()) msg = 'A data do diagnóstico não pode estar no futuro.';
  else if (!SITUACOES[situacao]) msg = 'Escolha a situação.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const id = $('#doenca-id').value;
  const existente = id && estado.doencas.find((r) => r.id === id);
  if (existente) Object.assign(existente, { nome, diagnostico, situacao, obs });
  else estado.doencas.push({ id: novoId(), petId: estado.petAtual, nome, diagnostico, situacao, obs, criado: Date.now() });
  salvar();
  limparFormDoenca();
  renderTudo();
});
$('#btn-cancelar-doenca').addEventListener('click', limparFormDoenca);

function editarDoenca(id) {
  const r = estado.doencas.find((x) => x.id === id);
  if (!r) return;
  $('#cartao-doenca-retratil').open = true; // abre o cartão ao editar
  $('#doenca-id').value = r.id;
  $('#doenca-nome').value = r.nome;
  $('#doenca-data').value = r.diagnostico || '';
  $('#doenca-situacao').value = r.situacao;
  $('#doenca-obs').value = r.obs || '';
  $('#form-doenca-titulo').textContent = `Editar: ${r.nome}`;
  $('#btn-salvar-doenca').textContent = 'Salvar alterações';
  $('#btn-cancelar-doenca').hidden = false;
  $('#form-doenca').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Remédios ---------- */
function remediosDoPet() {
  return estado.remedios
    .filter((r) => r.petId === estado.petAtual)
    .sort((a, b) => b.inicio.localeCompare(a.inicio) || (b.criado || 0) - (a.criado || 0));
}
const remedioAtivo = (r) => !r.encerrado && (!r.fim || r.fim >= hojeISO());

function statusRemedio(r) {
  const hoje = hojeISO();
  if (r.encerrado) return { classe: 'neutro', texto: `Encerrado em ${fmtData(r.encerrado)}` };
  if (r.inicio > hoje) return { classe: 'neutro', texto: `Começa em ${fmtData(r.inicio)}` };
  if (!r.fim) return { classe: 'ok', texto: 'Uso contínuo' };
  const dias = diasEntre(hoje, r.fim);
  if (dias < 0) return { classe: 'neutro', texto: `Encerrado em ${fmtData(r.fim)}` };
  if (dias === 0) return { classe: 'perto', texto: 'Último dia hoje' };
  if (dias <= 3) return { classe: 'perto', texto: `Termina em ${plural(dias, 'dia', 'dias')}` };
  return { classe: 'ok', texto: `Até ${fmtData(r.fim)}` };
}

const camposHoraRemedio = () => [...document.querySelectorAll('#form-remedio input')].filter((c) => /^remedio-hora\d+$/.test(c.id));
function limparHorasExtras() { document.querySelectorAll('#form-remedio [data-hora-extra]').forEach((x) => x.remove()); }
function limparFormRemedio() {
  limparHorasExtras();
  $('#form-remedio').reset();
  $('#remedio-id').value = '';
  $('#remedio-inicio').value = hojeISO();
  $('#form-remedio-titulo').textContent = 'Adicionar remédio';
  $('#btn-salvar-remedio').textContent = 'Adicionar remédio';
  $('#btn-cancelar-remedio').hidden = true;
  $('#remedio-erro').hidden = true;
  atualizarSelectDoencas();
}

function atualizarSelectDoencas(valor) {
  const sel = $('#remedio-doenca');
  const atual = valor ?? sel.value;
  const ds = doencasDoPet();
  sel.innerHTML = '<option value="">— Nenhuma —</option>' +
    ds.map((d) => `<option value="${d.id}">${esc(d.nome)}${d.situacao === 'curada' ? ' (curada)' : ''}</option>`).join('');
  sel.value = ds.some((d) => d.id === atual) ? atual : '';
}

$('#form-remedio').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#remedio-erro');
  const nome = $('#remedio-nome').value.trim();
  const dose = $('#remedio-dose').value.trim();
  const frequencia = $('#remedio-freq').value.trim();
  const horarios = $('#remedio-horarios').value.trim();
  const inicio = $('#remedio-inicio').value;
  const fim = $('#remedio-fim').value || '';
  const doencaId = $('#remedio-doenca').value || '';
  const obs = $('#remedio-obs').value.trim();
  const horas = [...new Set(camposHoraRemedio().map((c) => c.value).filter(Boolean))].sort();
  const estoqueTxt = $('#remedio-estoque').value.trim();
  const dosesTxt = $('#remedio-doses-dia').value.trim();
  const estoque = estoqueTxt ? lerNumero(estoqueTxt) : null;
  const dosesDia = dosesTxt ? lerNumero(dosesTxt) : null;
  let msg = '';
  if ((estoqueTxt || dosesTxt) && !(estoque >= 0 && dosesDia > 0)) msg = 'Estoque: informe as doses em casa e quantas doses por dia (ex.: 30 e 2).';
  else if (!nome) msg = 'Informe o nome do remédio.';
  else if (!inicio) msg = 'Informe a data de início.';
  else if (fim && fim < inicio) msg = 'O término não pode ser antes do início.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const id = $('#remedio-id').value;
  const existente = id && estado.remedios.find((r) => r.id === id);
  const dados = { nome, dose, frequencia, horarios, inicio, fim, doencaId, obs, horas, dosesDia: dosesDia || null };
  // Estoque: só "recomeça a contar" se o número mudou (compra nova ou correção)
  const atualEst = existente ? estoqueRemedio(existente) : null;
  if (estoque === null) { dados.estoque = null; dados.estoqueData = ''; }
  else if (!atualEst || Math.abs(atualEst.restante - estoque) > 0.05 || existente.dosesDia !== dosesDia) { dados.estoque = estoque; dados.estoqueData = hojeISO(); }
  if (estoque !== null) marcarAjuda('estoque-remedio');
  // Término alterado para hoje ou depois (ou em branco) num remédio encerrado: volta a ficar em uso
  if (existente && existente.encerrado && fim !== existente.fim && (!fim || fim >= hojeISO())) dados.encerrado = '';
  if (existente) {
    if (fim !== existente.fim) delete existente.fimAntes; // a data digitada vale mais que a guardada
    Object.assign(existente, dados);
  }
  else estado.remedios.push({ id: novoId(), petId: estado.petAtual, ...dados, criado: Date.now() });
  salvar();
  limparFormRemedio();
  renderTudo();
});
$('#btn-cancelar-remedio').addEventListener('click', limparFormRemedio);

function editarRemedio(id) {
  const r = estado.remedios.find((x) => x.id === id);
  if (!r) return;
  $('#cartao-remedio-retratil').open = true; // abre o cartão ao editar
  $('#remedio-id').value = r.id;
  $('#remedio-nome').value = r.nome;
  $('#remedio-dose').value = r.dose || '';
  $('#remedio-freq').value = r.frequencia || '';
  $('#remedio-horarios').value = r.horarios || '';
  $('#remedio-inicio').value = r.inicio;
  $('#remedio-fim').value = r.fim || '';
  atualizarSelectDoencas(r.doencaId || '');
  $('#remedio-obs').value = r.obs || '';
  // mais de 4 horários (receita lida por foto): cria os campos que faltam, para nenhum se perder ao salvar
  limparHorasExtras();
  for (let n = camposHoraRemedio().length + 1; n <= (r.horas || []).length; n++) {
    const rot = document.createElement('label');
    rot.dataset.horaExtra = '1';
    rot.innerHTML = `${n}º horário<input type="time" id="remedio-hora${n}">`;
    $('#remedio-hora4').closest('label').parentElement.append(rot);
  }
  camposHoraRemedio().forEach((c, i) => { c.value = (r.horas || [])[i] || ''; });
  const est = estoqueRemedio(r);
  $('#remedio-estoque').value = est ? String(est.restante).replace('.', ',') : '';
  $('#remedio-doses-dia').value = r.dosesDia ? String(r.dosesDia).replace('.', ',') : '';
  $('#form-remedio-titulo').textContent = `Editar: ${r.nome}`;
  $('#btn-salvar-remedio').textContent = 'Salvar alterações';
  $('#btn-cancelar-remedio').hidden = false;
  $('#form-remedio').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Encerrar hoje (ex.: tratamento concluído antes do previsto); "Reativar" desfaz
function encerrarRemedio(id) {
  const r = estado.remedios.find((x) => x.id === id);
  if (!r) return;
  const hoje = hojeISO();
  r.encerrado = hoje;
  if ((!r.fim || r.fim >= hoje) && r.inicio <= hoje) { r.fimAntes = r.fim || ''; r.fim = hoje; }
  salvar();
  renderTudo();
}
function reativarRemedio(id) {
  const r = estado.remedios.find((x) => x.id === id);
  if (!r) return;
  r.encerrado = '';
  if (r.fimAntes !== undefined) { r.fim = r.fimAntes && r.fimAntes >= hojeISO() ? r.fimAntes : ''; delete r.fimAntes; }
  else if (r.fim && r.fim < hojeISO()) r.fim = '';
  salvar();
  renderTudo();
}

$('#saude-clinico').addEventListener('click', (ev) => {
  const t = (sel) => ev.target.closest(sel);
  let b;
  if ((b = t('[data-editar-doenca]'))) editarDoenca(b.dataset.editarDoenca);
  if ((b = t('[data-editar-remedio]'))) editarRemedio(b.dataset.editarRemedio);
  if ((b = t('[data-encerrar-remedio]')) && pedeConfirmacao(b, 'Encerrar?')) encerrarRemedio(b.dataset.encerrarRemedio);
  if ((b = t('[data-reativar-remedio]'))) reativarRemedio(b.dataset.reativarRemedio);
  if ((b = t('[data-remover-doenca]')) && pedeConfirmacao(b)) {
    const id = b.dataset.removerDoenca;
    if ($('#doenca-id').value === id) limparFormDoenca();
    estado.doencas = estado.doencas.filter((x) => x.id !== id);
    for (const r of estado.remedios) if (r.doencaId === id) r.doencaId = '';
    salvar();
    renderTudo();
  }
  if ((b = t('[data-remover-remedio]')) && pedeConfirmacao(b)) {
    const id = b.dataset.removerRemedio;
    if ($('#remedio-id').value === id) limparFormRemedio();
    estado.remedios = estado.remedios.filter((x) => x.id !== id);
    salvar();
    renderTudo();
  }
});

function renderClinico() {
  const p = petAtual();
  const ds = doencasDoPet();
  const rs = remediosDoPet();
  const nomeDoenca = (id) => ds.find((d) => d.id === id)?.nome;

  // Remédios
  const itemRemedio = (r, ativo) => {
    const st = statusRemedio(r);
    const linha2 = [r.dose, r.frequencia, r.horarios].filter(Boolean).map(esc).join(' · ');
    const para = nomeDoenca(r.doencaId);
    return `
      <li class="item-saude${ativo ? '' : ' antigo'}">
        <div class="info">
          <div class="principal">${esc(r.nome)}</div>
          ${linha2 ? `<div class="secundario">${linha2}</div>` : ''}
          <div class="secundario">Desde ${fmtData(r.inicio)}${para ? ` · para ${esc(para)}` : ''}${r.obs ? ' · ' + esc(r.obs) : ''}</div>
          <span class="selo ${st.classe}">${st.texto}</span>
          ${ativo && estoqueRemedio(r) ? (() => { const e = estoqueRemedio(r); return `<span class="selo ${e.diasRestantes <= 3 ? 'perto' : 'neutro'}">Restam ~${fmtNum(e.restante, e.restante % 1 ? 1 : 0)} doses (${plural(e.diasRestantes, 'dia', 'dias')})</span>`; })() : ''}
          ${ativo && r.horas && r.horas.length ? `<div class="secundario">${ic('relogio')} Lembrete: ${r.horas.join(', ')}</div>` : ''}
          <div class="acoes">
            ${!ativo ? `<button type="button" class="btn pequeno" data-reativar-remedio="${r.id}">Voltar a usar</button>` : ''}
            ${menuAcoes(`${ativo && r.horas && r.horas.length ? botoesEvento('rem-' + r.id, eventosRemedio(r)) : ''}
              <button type="button" class="btn pequeno" data-editar-remedio="${r.id}">Editar</button>
              ${ativo && r.inicio <= hojeISO() ? `<button type="button" class="btn pequeno" data-encerrar-remedio="${r.id}">Encerrar</button>` : ''}
              <button type="button" class="btn pequeno perigo" data-remover-remedio="${r.id}">Excluir</button>`)}
          </div>
        </div>
      </li>`;
  };
  const ativos = rs.filter(remedioAtivo);
  const antigos = rs.filter((r) => !remedioAtivo(r));
  $('#lista-remedios').innerHTML = ativos.length
    ? ativos.map((r) => itemRemedio(r, true)).join('')
    : `<li class="vazio">${vazioIlustrado('pilula', 'Nenhum remédio em uso.', 'Adicionar remédio', 'saude|clinico|#remedio-nome')}</li>`;
  $('#det-remedios-antigos').hidden = !antigos.length;
  $('#lista-remedios-antigos').innerHTML = antigos.map((r) => itemRemedio(r, false)).join('');
  const cm = $('#contador-remedios');
  cm.hidden = !ativos.length;
  cm.textContent = ativos.length;

  // Doenças
  const itemDoenca = (d) => {
    const sit = SITUACOES[d.situacao] || SITUACOES.observacao;
    const ligados = rs.filter((r) => r.doencaId === d.id && remedioAtivo(r));
    const linhaRemedio = (r) => {
      const dados = [r.dose, r.frequencia].filter(Boolean).map(esc).join(' · ');
      return `<li class="remedio-ligado"><strong>${esc(r.nome)}</strong>${dados ? ' <span class="secundario">' + dados + '</span>' : ''}</li>`;
    };
    return `
      <li class="item-saude doenca-cartao${d.situacao === 'curada' ? ' antigo' : ''}" data-sit="${esc(d.situacao || 'observacao')}">
        <div class="info">
          <div class="doenca-cabeca"><span class="principal">${esc(d.nome)}</span> <span class="selo ${sit.classe}">${sit.nome}</span></div>
          <div class="secundario">${d.diagnostico ? 'Diagnóstico em ' + fmtData(d.diagnostico) : 'Sem data de diagnóstico'}${d.obs ? ' · ' + esc(d.obs) : ''}</div>
          ${ligados.length ? `<ul class="remedios-ligados">${ligados.map(linhaRemedio).join('')}</ul>` : ''}
          <div class="acoes">
            <button type="button" class="btn pequeno" data-editar-doenca="${d.id}">Editar</button>
            <button type="button" class="btn pequeno perigo" data-remover-doenca="${d.id}">Excluir</button>
          </div>
        </div>
      </li>`;
  };
  const abertas = ds.filter((d) => d.situacao !== 'curada');
  const curadas = ds.filter((d) => d.situacao === 'curada');
  $('#lista-doencas').innerHTML = abertas.length ? abertas.map(itemDoenca).join('') : `<li class="vazio">${vazioIlustrado('saude', 'Nenhuma doença registrada. Que bom!', 'Registrar doença', 'saude|clinico|#doenca-nome')}</li>`;
  $('#det-doencas-curadas').hidden = !curadas.length;
  $('#lista-doencas-curadas').innerHTML = curadas.map(itemDoenca).join('');

  // Sugestões e lista de doenças do formulário de remédio
  const usadas = ds.map((d) => d.nome);
  $('#sugestoes-doenca').innerHTML = [...new Set([...usadas, ...SUGESTOES_DOENCA[p.especie]])]
    .map((n) => `<option value="${esc(n)}"></option>`).join('');
  atualizarSelectDoencas();
}

/* ---------- Guia de cuidados por raça ---------- */
// Predisposições descritas na literatura veterinária. Ter predisposição
// não significa que o pet terá a doença: é o que vale a pena checar.
// Cada item: primeiros sinais (o que dá para notar em casa), sinal de urgência,
// o que fazer, idade típica e fontes consultadas.
const F = {
  vetcompassPatela: ['O\'Neill et al., 2016 (VetCompass)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4898461/'],
  pll: ['Farias et al., 2010 (luxação do cristalino em terriers)', 'https://pubmed.ncbi.nlm.nih.gov/20375329/'],
  ataxiaJrt: ['Ataxia hereditária em Russell terriers (2016)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5057501/'],
  perthes: ['Revisão: Legg-Calvé-Perthes em cães', 'https://www.sciencedirect.com/science/article/abs/pii/S1286011520301211'],
  respiracao: ['VCA: contagem de respirações em casa', 'https://vcahospitals.com/know-your-pet/home-breathing-rate-evaluation'],
  merck: ['Manual Merck: necessidades nutricionais', 'https://www.merckvetmanual.com/management-and-nutrition/nutrition-small-animals/nutritional-requirements-of-small-animals'],
  pkd: ['UC Davis VGL: PKD em gatos', 'https://vgl.ucdavis.edu/test/pkd1-cat'],
  persaOlhos: ['Revisão: saúde do gato Persa', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6748978/'],
  dermatofitose: ['Dermatologia veterinária: dermatofitose', 'https://open.lib.umn.edu/animaldermatology/chapter/dermatophytosis-dogs-and-cats/'],
  cmhMaine: ['UC Davis VGL: CMH no Maine Coon', 'https://vgl.ucdavis.edu/test/maine-coon-hcm'],
  displasiaMaine: ['Loder & Todhunter, 2018 (displasia no Maine Coon)', 'https://catvets.com/publication/demographics-of-hip-dysplasia-in-the-maine-coon-cat/'],
  ame: ['Fyfe et al., 2006 (AME felina)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1557767/'],
  asma: ['Adamama-Moraitou et al., 2004 (doença das vias aéreas)', 'https://pubmed.ncbi.nlm.nih.gov/15265478/'],
  amiloidose: ['UFAW: amiloidose no Siamês', 'https://www.ufaw.org.uk/cats/siamese---amyloidosis'],
  praSiames: ['UC Davis VGL: atrofia de retina rdAc', 'https://vgl.ucdavis.edu/test/pra-rdac'],
  esporotricose: ['Montenegro et al., 2014 (esporotricose em SP)', 'https://link.springer.com/article/10.1186/s12917-014-0269-5'],
  esporotricoseSP: ['Secretaria da Saúde de SP: esporotricose', 'https://www.saude.sp.gov.br/resources/coordenadoria-de-defesa-e-saude-animal/homepage/acesso-rapido/acesso-rapido-zoonoses/esporotricose_serie_zoonoses.pdf'],
  vetcompassYork: ['VetCompass: Yorkshire Terriers no Reino Unido', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12344897/'],
  shunt: ['Tobias & Rohrbach, 2003 (shunt por raça)', 'https://pubmed.ncbi.nlm.nih.gov/14664452/'],
  hipoglicemia: ['Fuchs et al., 2024 (UNESP): hipoglicemia neonatal em cães', 'https://doi.org/10.3389/fvets.2024.1345933'],
  msdPancreasCao: ['Manual Veterinário MSD: doenças do pâncreas em cães (sinais de açúcar baixo)', 'https://www.msdvetmanual.com/dog-owners/hormonal-disorders-of-dogs/disorders-of-the-pancreas-in-dogs'],
  msdMiiase: ['Manual Veterinário MSD: moscas e miíase (bicheira e berne) em cães', 'https://www.msdvetmanual.com/dog-owners/skin-disorders-of-dogs/flies-and-mosquitoes-of-dogs'],
  msdLeishmaniose: ['Manual Veterinário MSD: leishmaniose em cães (versão para tutores)', 'https://www.msdvetmanual.com/dog-owners/disorders-affecting-multiple-body-systems-of-dogs/leishmaniosis-visceral-leishmaniasis-in-dogs'],
  msdDirofilariose: ['Manual Veterinário MSD: dirofilariose (verme do coração) em cães', 'https://www.msdvetmanual.com/dog-owners/heart-and-blood-vessel-disorders-of-dogs/heartworm-disease-in-dogs'],
  msdTraqueia: ['Manual Veterinário MSD: colapso de traqueia em cães', 'https://www.msdvetmanual.com/dog-owners/lung-and-airway-disorders-of-dogs/tracheal-collapse-in-dogs'],
  msdDentesCao: ['Manual Veterinário MSD: doenças dos dentes em cães', 'https://www.msdvetmanual.com/dog-owners/digestive-disorders-of-dogs/dental-disorders-of-dogs'],
  msdSurdezCao: ['Manual Veterinário MSD: surdez em cães', 'https://www.msdvetmanual.com/dog-owners/ear-disorders-of-dogs/deafness-in-dogs'],
  msdAlergiaCao: ['Manual Veterinário MSD: alergias em cães', 'https://www.msdvetmanual.com/dog-owners/skin-disorders-of-dogs/allergies-in-dogs'],
  msdValvaCao: ['Manual Veterinário MSD: doenças adquiridas do coração em cães', 'https://www.msdvetmanual.com/dog-owners/heart-and-blood-vessel-disorders-of-dogs/acquired-heart-and-blood-vessel-disorders-in-dogs'],
  msdErliquiose: ['Manual Veterinário MSD: erliquiose e infecções relacionadas em cães', 'https://www.msdvetmanual.com/dog-owners/disorders-affecting-multiple-body-systems-of-dogs/ehrlichiosis-and-related-infections-in-dogs'],
  msdOtite: ['Manual Veterinário MSD: otite externa em cães', 'https://www.msdvetmanual.com/dog-owners/ear-disorders-of-dogs/ear-infections-and-otitis-externa-in-dogs'],
  msdRetinaCao: ['Manual Veterinário MSD: doenças da retina em cães', 'https://www.msdvetmanual.com/dog-owners/eye-disorders-of-dogs/disorders-of-the-retina-choroid-and-optic-disk-ocular-fundus-in-dogs'],
  msdDisplasia: ['Manual Veterinário MSD: displasia de quadril', 'https://www.msdvetmanual.com/dog-owners/bone-joint-and-muscle-disorders-of-dogs/hip-dysplasia'],
  msdCruzado: ['Manual Veterinário MSD: outras doenças das articulações em cães', 'https://www.msdvetmanual.com/dog-owners/bone-joint-and-muscle-disorders-of-dogs/other-joint-disorders-in-dogs'],
  msdLinfoma: ['Manual Veterinário MSD: linfoma em cães', 'https://www.msdvetmanual.com/dog-owners/blood-disorders-of-dogs/malignant-lymphoma-in-dogs'],
  msdTireoideCao: ['Manual Veterinário MSD: doenças da tireoide em cães', 'https://www.msdvetmanual.com/dog-owners/hormonal-disorders-of-dogs/disorders-of-the-thyroid-gland-in-dogs'],
  msdColuna: ['Manual Veterinário MSD: doenças da coluna em cães', 'https://www.msdvetmanual.com/dog-owners/brain-spinal-cord-and-nerve-disorders-of-dogs/disorders-of-the-spinal-column-and-cord-in-dogs'],
  msdSurdezGato: ['Manual Veterinário MSD: surdez em gatos', 'https://www.msdvetmanual.com/cat-owners/ear-disorders-of-cats/deafness-in-cats'],
  msdDrc: ['Manual Veterinário MSD: doença renal crônica em gatos', 'https://www.msdvetmanual.com/cat-owners/kidney-and-urinary-tract-disorders-of-cats/chronic-kidney-disease-in-cats'],
  msdCistite: ['Manual Veterinário MSD: cistite estéril em gatos', 'https://www.msdvetmanual.com/cat-owners/kidney-and-urinary-tract-disorders-of-cats/sterile-cystitis-in-cats'],
  msdDentesGato: ['Manual Veterinário MSD: doenças dos dentes em gatos', 'https://www.msdvetmanual.com/cat-owners/digestive-disorders-of-cats/dental-disorders-of-cats'],
  msdFelv: ['Manual Veterinário MSD: FeLV (leucemia felina)', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/feline-leukemia-virus-felv'],
  msdFiv: ['Manual Veterinário MSD: FIV (imunodeficiência felina)', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/feline-immunodeficiency-virus-fiv'],
  msdFungosGato: ['Manual Veterinário MSD: infecções por fungos em gatos (esporotricose)', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/fungal-infections-in-cats'],
  msdPiometra: ['Manual Veterinário MSD: doenças reprodutivas de cadelas (piometra)', 'https://www.msdvetmanual.com/dog-owners/reproductive-disorders-of-dogs/reproductive-disorders-of-female-dogs'],
  msdMama: ['Manual Veterinário MSD: tumores de mama em cadelas', 'https://www.msdvetmanual.com/dog-owners/reproductive-disorders-of-dogs/mammary-breast-tumors-in-dogs'],
  msdProstata: ['Manual Veterinário MSD: doenças reprodutivas de cães machos (próstata)', 'https://www.msdvetmanual.com/dog-owners/reproductive-disorders-of-dogs/reproductive-disorders-of-male-dogs'],
  msdTireoideGato: ['Manual Veterinário MSD: doenças da tireoide em gatos', 'https://www.msdvetmanual.com/cat-owners/hormonal-disorders-of-cats/disorders-of-the-thyroid-gland-in-cats'],
  msdAsma: ['Manual Veterinário MSD: bronquite e asma em gatos', 'https://www.msdvetmanual.com/cat-owners/lung-and-airway-disorders-of-cats/tracheobronchitis-bronchitis-bronchial-asthma-in-cats'],
  msdPkd: ['Manual Veterinário MSD: doenças urinárias de nascença em gatos', 'https://www.msdvetmanual.com/cat-owners/kidney-and-urinary-tract-disorders-of-cats/congenital-and-inherited-disorders-of-the-urinary-system-in-cats'],
  msdCorneaGato: ['Manual Veterinário MSD: doenças da córnea em gatos', 'https://www.msdvetmanual.com/cat-owners/eye-disorders-of-cats/disorders-of-the-cornea-in-cats'],
  msdMicoseGato: ['Manual Veterinário MSD: micose (dermatofitose) em gatos', 'https://www.msdvetmanual.com/cat-owners/skin-disorders-of-cats/ringworm-dermatophytosis-in-cats'],
  msdCoracaoGato: ['Manual Veterinário MSD: doenças do coração em gatos', 'https://www.msdvetmanual.com/cat-owners/heart-and-blood-vessel-disorders-of-cats/heart-disease-and-heart-failure-in-cats'],
  msdDiabetesGato: ['Manual Veterinário MSD: diabetes em gatos', 'https://www.msdvetmanual.com/cat-owners/hormonal-disorders-of-cats/disorders-of-the-pancreas-in-cats'],
  msdAnomaliaCollie: ['Manual Veterinário MSD: doenças da retina em cães (anomalia do olho do Collie)', 'https://www.msdvetmanual.com/dog-owners/eye-disorders-of-dogs/disorders-of-the-retina-choroid-and-optic-disk-ocular-fundus-in-dogs'],
  msdCristalino: ['Manual Veterinário MSD: doenças do cristalino em cães', 'https://www.msdvetmanual.com/dog-owners/eye-disorders-of-dogs/disorders-of-the-lens-in-dogs'],
  msdFigadoCao: ['Manual Veterinário MSD: doenças do fígado em cães (shunt)', 'https://www.msdvetmanual.com/dog-owners/digestive-disorders-of-dogs/disorders-of-the-liver-and-gallbladder-in-dogs'],
  msdAmiloidoseGato: ['Manual Veterinário MSD: amiloidose em gatos', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/amyloidosis-in-cats'],
  msdRetinaGato: ['Manual Veterinário MSD: doenças da retina em gatos', 'https://www.msdvetmanual.com/cat-owners/eye-disorders-of-cats/disorders-of-the-retina-choroid-and-optic-disk-ocular-fundus-in-cats'],
  msdParvo: ['Manual Veterinário MSD: doenças do estômago e intestino em cães (parvovirose)', 'https://www.msdvetmanual.com/dog-owners/digestive-disorders-of-dogs/disorders-of-the-stomach-and-intestines-in-dogs'],
  msdCinomose: ['Manual Veterinário MSD: cinomose', 'https://www.msdvetmanual.com/dog-owners/disorders-affecting-multiple-body-systems-of-dogs/canine-distemper-hardpad-disease'],
  msdLepto: ['Manual Veterinário MSD: leptospirose em cães', 'https://www.msdvetmanual.com/dog-owners/disorders-affecting-multiple-body-systems-of-dogs/leptospirosis-in-dogs'],
  msdPanleuco: ['Manual Veterinário MSD: panleucopenia felina', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/feline-panleukopenia'],
  msdGripeGato: ['Manual Veterinário MSD: complexo respiratório felino (rinotraqueíte e calicivirose)', 'https://www.msdvetmanual.com/cat-owners/lung-and-airway-disorders-of-cats/feline-respiratory-disease-complex-feline-viral-rhinotracheitis-feline-calicivirus'],
  msdPif: ['Manual Veterinário MSD: peritonite infecciosa felina (PIF)', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/feline-infectious-peritonitis-fip'],
  msdToxo: ['Manual Veterinário MSD: toxoplasmose em gatos', 'https://www.msdvetmanual.com/cat-owners/disorders-affecting-multiple-body-systems-of-cats/toxoplasmosis-in-cats'],
  msdTosse: ['Manual Veterinário MSD: traqueobronquite e tosse dos canis', 'https://www.msdvetmanual.com/dog-owners/lung-and-airway-disorders-of-dogs/tracheobronchitis-bronchitis-in-dogs'],
  msdBabesia: ['Manual Veterinário MSD: parasitas do sangue em cães (babesiose)', 'https://www.msdvetmanual.com/dog-owners/blood-disorders-of-dogs/blood-parasites-of-dogs'],
  msdCobra: ['Manual Veterinário MSD: picada de cobra', 'https://www.msdvetmanual.com/special-pet-topics/poisoning/snakebite'],
  msdAranha: ['Manual Veterinário MSD: picada de aranha', 'https://www.msdvetmanual.com/special-pet-topics/poisoning/spider-bites'],
  msdSapo: ['Manual Veterinário MSD: intoxicação por sapo', 'https://www.msdvetmanual.com/special-pet-topics/poisoning/toad-poisoning'],
  msdRaticida: ['Manual Veterinário MSD: intoxicação por raticidas', 'https://www.msdvetmanual.com/special-pet-topics/poisoning/rodenticide-poisoning'],
  msdInseticida: ['Manual Veterinário MSD: intoxicação por inseticidas (carbamatos)', 'https://www.msdvetmanual.com/special-pet-topics/poisoning/insecticide-poisoning'],
  anvisaChumbinho: ['Anvisa: chumbinho', 'https://www.gov.br/anvisa/pt-br/acessoainformacao/perguntasfrequentes/agrotoxicos/chumbinho'],
  msdEmergencia: ['Manual Veterinário MSD: o que fazer numa emergência', 'https://www.msdvetmanual.com/special-pet-topics/emergencies/what-to-do-in-a-dog-or-cat-emergency'],
  aaha: ['AAHA 2021: nutrição e controle de peso', 'https://www.aaha.org/resources/2021-aaha-nutrition-and-weight-management-guidelines/weight-reduction-in-the-obese-pet/0/'],
};

const CUIDADOS = {
  'colapso-traqueia': {
    idade: [12, Infinity], peso: true,
    nome: 'Colapso de traqueia',
    sinais: ['Tosse seca e alta, parecida com o som de um ganso ou buzina', 'Piora com agitação, ao puxar a guia, no calor ou ao beber água', 'Cansa rápido nos passeios'],
    urgente: 'Dificuldade para respirar ou gengiva azulada: emergência.',
    prevenir: 'Use peitoral em vez de coleira no pescoço. Mantenha o peso ideal e evite fumaça e perfumes perto dele.',
    inicial: 'Na crise de tosse, acalme-o e leve para lugar fresco e arejado. Não puxe pela coleira. Grave um vídeo da tosse para o veterinário.',
    quando: 'Mais comum na meia-idade, mas pode começar cedo em raças toy.',
    fontes: [F.msdTraqueia],
  },
  shunt: {
    idade: [0, 24],
    nome: 'Shunt portossistêmico (desvio no fígado)',
    sinais: ['Filhote menor que os irmãos ou que não ganha peso', 'Fica "aéreo", anda em círculos ou encosta a cabeça na parede, principalmente depois de comer', 'Baba muito', 'Bebe e urina mais'],
    urgente: 'Convulsão ou desorientação forte: emergência.',
    prevenir: 'Não há prevenção: é de nascença. Fique atento aos sinais na fase de filhote e leve às consultas de rotina.',
    inicial: 'Anote se os sinais aparecem depois das refeições e marque consulta. O diagnóstico é por exame de sangue (ácidos biliares) e imagem.',
    quando: 'Geralmente aparece antes dos 2 anos.',
    fontes: [F.shunt, F.msdFigadoCao],
  },
  hipoglicemia: {
    idade: [0, 4],
    nome: 'Hipoglicemia (açúcar baixo) em filhotes',
    sinais: ['Fraqueza fora do normal', 'Cambaleia ou anda desequilibrado', 'Convulsão ou desmaio'],
    urgente: 'Desmaio ou convulsão: emergência.',
    prevenir: 'Filhotes têm pouca reserva de energia e podem ter o açúcar baixo mesmo depois de pouco tempo sem comer. Não deixe longos períodos sem comida e siga o número de refeições indicado pelo veterinário.',
    inicial: 'Leve ao veterinário imediatamente. Se estiver desacordado, não coloque nada na boca. Pergunte ao veterinário, numa consulta de rotina, o que fazer em casa numa crise.',
    quando: 'Filhotes até cerca de 4 meses.',
    fontes: [F.hipoglicemia, F.msdPancreasCao],
  },
  'dentes-leite': {
    idade: [4, 12],
    nome: 'Dentes de leite que não caem',
    sinais: ['Dois dentes no mesmo lugar, principalmente os caninos (presas)', 'Dentes tortos ou apertados', 'Mau hálito precoce'],
    prevenir: 'Olhe a boca dele entre 4 e 7 meses, quando os dentes de leite deveriam cair.',
    inicial: 'Não tente arrancar. O veterinário costuma remover na castração ou num procedimento rápido.',
    quando: 'Entre 4 e 7 meses de idade.',
    fontes: [F.vetcompassYork, F.msdDentesCao],
  },
  'luxacao-patelar': {
    idade: [4, Infinity], peso: true,
    nome: 'Luxação de patela',
    sinais: ['Dá "pulinhos" com uma pata de trás durante a corrida', 'Corre alguns passos em três patas e logo volta ao normal', 'Estica a pata para trás como se "destravasse" o joelho', 'Manqueira que vai e volta'],
    prevenir: 'Mantenha o peso ideal. Evite pulos de lugares altos (sofá, cama, carro): use rampa ou escada. Piso escorregadio piora; tapetes ajudam.',
    inicial: 'Se ele travar a pata, não force o joelho. Deixe descansar e evite corridas e escadas por alguns dias. Grave um vídeo do episódio para mostrar ao veterinário.',
    quando: 'Desde filhote; mais atenção a partir dos 6 meses.',
    fontes: [F.vetcompassPatela],
  },
  'luxacao-cristalino': {
    idade: [36, 96],
    nome: 'Luxação do cristalino',
    sinais: ['Olho vermelho ou lacrimejando de um lado só', 'Pisca muito ou fica apertando o olho', 'Olho turvo, azulado ou com aspecto diferente do outro'],
    urgente: 'Qualquer um desses sinais é emergência: pode virar glaucoma e cegueira em poucas horas. Vá ao veterinário no mesmo dia.',
    prevenir: 'Não há como evitar, mas como é comum na raça, peça exame dos olhos no check-up anual a partir dos 3 anos.',
    inicial: 'Não esfregue nem aperte o olho e não pingue colírio sem orientação. Impeça que ele coce o olho com a pata (um colar elizabetano ajuda). Vá ao veterinário no mesmo dia.',
    quando: 'Geralmente em adultos, entre 3 e 8 anos.',
    fontes: [F.pll, F.msdCristalino],
  },
  perthes: {
    idade: [4, 12],
    nome: 'Doença de Legg-Calvé-Perthes (quadril)',
    sinais: ['Começa a mancar de uma pata traseira', 'A manqueira piora aos poucos em semanas', 'Reclama ou se afasta quando mexem no quadril', 'Coxa daquele lado fica mais fina'],
    prevenir: 'Não há prevenção conhecida. Leve o filhote às consultas de rotina para notar cedo.',
    inicial: 'Repouso: evite pulos, escadas e brincadeiras de correr. Não dê remédio para dor de uso humano. Marque consulta nos próximos dias.',
    quando: 'Filhotes e jovens, geralmente entre 4 e 12 meses.',
    fontes: [F.perthes],
  },
  'surdez-congenita': {
    idade: [0, 6],
    nome: 'Surdez de nascença',
    sinais: ['Não acorda nem vira a cabeça com barulhos', 'Não atende quando chamado sem ver você', 'Sono muito pesado; se assusta quando tocado', 'Late muito alto'],
    prevenir: 'É de nascença. Ao escolher filhote, observe se reage a sons.',
    inicial: 'Se ele não ouve, ande sempre na guia (não percebe carros). Ensine sinais com a mão e acorde-o tocando de leve, perto da cabeça.',
    quando: 'De nascença; dá para notar nas primeiras semanas.',
    fontes: [F.msdSurdezCao],
  },
  'ataxia-jrt': {
    idade: [2, 18],
    nome: 'Ataxia hereditária (coordenação)',
    sinais: ['Andar desajeitado, patas de trás "duras" ou abertas', 'Tropeça e cai mais que outros filhotes', 'Dificuldade em escadas e para pular', 'Tremores ou espasmos'],
    prevenir: 'É hereditária: ao comprar um filhote, pergunte sobre problemas neurológicos na família.',
    inicial: 'Evite escadas e lugares altos. Use tapetes em piso liso e passeios curtos. Marque consulta para avaliação.',
    quando: 'Geralmente no primeiro ano de vida.',
    fontes: [F.ataxiaJrt],
  },
  atopia: {
    idade: [6, 72],
    nome: 'Alergias de pele (dermatite atópica)',
    sinais: ['Coça muito, principalmente à noite', 'Lambe ou morde as patas (pelo entre os dedos fica avermelhado)', 'Vermelhidão na barriga, axilas e virilha', 'Coça as orelhas ou balança a cabeça; otites que voltam'],
    prevenir: 'Antipulgas sempre em dia. Banhos só com xampu para cães e seque bem entre os dedos e as dobras. Anote o que piora (estação, comida, lugar).',
    inicial: 'Lave as patas com água após o passeio e seque bem. Não use pomadas ou remédios humanos, como corticoide ou antialérgico, sem orientação. Se ele estiver se ferindo de tanto coçar, consulte logo.',
    quando: 'Costuma começar entre 6 meses e 3 anos.',
    fontes: [F.msdAlergiaCao],
  },
  'periodontal-cao': {
    comumNaIdade: true,
    idade: [24, Infinity],
    nome: 'Doença periodontal (dentes e gengiva)',
    sinais: ['Mau hálito', 'Tártaro amarelado ou marrom nos dentes de trás', 'Gengiva vermelha ou que sangra', 'Mastiga de um lado só ou deixa a ração cair'],
    prevenir: 'Escove os dentes, o ideal é todo dia, com pasta para cães (a humana não serve). Use brinquedos de mastigar seguros e faça limpeza quando o veterinário indicar.',
    inicial: 'Dente mole, rosto inchado ou recusa de comida: ofereça ração molhada para amolecer e marque consulta. Não tente arrancar dente nem raspar tártaro em casa.',
    quando: 'A partir dos 2–3 anos.',
    fontes: [F.msdDentesCao],
  },
  'valvar-mitral': {
    idade: [84, Infinity],
    nome: 'Doença da válvula mitral (coração)',
    sinais: ['Tosse, principalmente à noite ou ao acordar', 'Cansa mais rápido nos passeios', 'Respiração acelerada enquanto dorme'],
    urgente: 'Respiração difícil, gengiva azulada ou desmaio: emergência.',
    prevenir: 'Peso ideal e passeios regulares, sem esforço extremo no calor. Ausculta do coração em toda consulta a partir dos 6–7 anos.',
    inicial: 'Com tosse ou cansaço, conte as respirações dormindo e anote. Deixe-o em lugar fresco e em repouso. Respiração difícil ou gengiva azulada: vá direto ao pronto-atendimento.',
    quando: 'Idosos de raças pequenas, a partir dos 7–8 anos.',
    fontes: [F.respiracao, F.msdValvaCao],
  },
  carrapato: {
    idade: [0, Infinity],
    nome: 'Doenças do carrapato (erliquiose e babesiose)',
    sinais: ['Fica quieto e sem vontade de brincar', 'Come menos', 'Febre (focinho e orelhas quentes, corpo mole)', 'Manchinhas roxas na pele, sangramento pelo nariz, gengiva pálida', 'Xixi escuro ou avermelhado, olhos ou gengiva amarelados (babesiose)'],
    prevenir: 'Carrapaticida contínuo (coleira, comprimido ou pipeta) no prazo certo. Revise o corpo após passeios em grama ou mato. Trate o ambiente se aparecerem carrapatos em casa.',
    inicial: 'Para tirar um carrapato, puxe firme com pinça, rente à pele, sem torcer nem esmagar. Não use álcool, fogo ou óleo. Com apatia, febre ou sangramento, consulte no mesmo dia.',
    quando: 'Qualquer idade; mais nos meses quentes.',
    fontes: [F.msdErliquiose, F.msdBabesia],
  },
  miiase: {
    idade: [0, Infinity],
    nome: 'Miíase (bicheira) e berne',
    sinais: ['Ferida que cresce, com cheiro forte e larvas (bichos) se mexendo dentro', 'Lambe, coça ou morde muito um ponto do corpo', 'Berne: caroço de cerca de 1 cm com um furinho no meio, que pode soltar pus', 'Mais comum em feridas, orelhas, focinho, em volta do ânus e sob pelo embolado ou sujo'],
    urgente: 'Bicheira (ferida aberta com larvas) é urgência: as larvas comem o tecido rápido. Vá ao veterinário no mesmo dia.',
    prevenir: 'Mostre ao veterinário qualquer ferida aberta e siga os cuidados indicados. Mantenha o pelo limpo, escovado e sem xixi ou fezes grudados, principalmente em idosos, acamados e de pelo longo. Tampe o lixo, recolha fezes e limpe o canil todo dia nos meses quentes.',
    inicial: 'Cubra a ferida com gaze limpa para afastar moscas e leve ao veterinário: ele limpa, tira as larvas (muitas vezes com sedação) e trata a infecção. Não esprema o caroço do berne, não puxe as larvas e não use creolina, querosene, "mata-bicheira" de gado ou outros produtos caseiros: podem intoxicar o pet e piorar a ferida.',
    quando: 'Qualquer idade; mais nos meses quentes e úmidos e em pets com feridas, pelo sujo ou que ficam muito parados.',
    fontes: [F.msdMiiase],
  },
  leishmaniose: {
    idade: [0, Infinity],
    nome: 'Leishmaniose',
    sinais: ['Queda de pelo e pele descamando, começando na cabeça', 'Feridas crônicas na cabeça e nas pernas', 'Sangramento de feridas nas orelhas', 'Emagrecimento e cansaço', 'Falta de apetite, gânglios inchados, manqueira ou sangramento pelo nariz'],
    prevenir: 'Use inseticida que repele o mosquito-palha, principalmente em áreas onde a doença é comum ou em viagens. Controle os cães errantes e reduza a exposição ao mosquito. Em algumas regiões, incluindo o Brasil, existe vacina: pergunte ao veterinário.',
    inicial: 'Não há cuidado caseiro: com feridas, queda de pelo ou emagrecimento, marque consulta para teste. A doença costuma evoluir devagar, mas precisa de diagnóstico.',
    quando: 'Qualquer idade.',
    fontes: [F.msdLeishmaniose],
  },
  dirofilariose: {
    idade: [0, Infinity],
    nome: 'Dirofilariose (verme do coração)',
    sinais: ['Tosse', 'Cansa para se exercitar', 'Respiração difícil ou acelerada', 'Gengiva e pele arroxeadas ou azuladas (em casos avançados)', 'Pode não ter sinais no início'],
    prevenir: 'A doença é transmitida por mosquitos e é evitável. A prevenção é indicada pelo veterinário, e o risco é maior em cães que vivem ao ar livre. Use repelente e pergunte sobre o preventivo.',
    inicial: 'Com tosse, cansaço ou respiração difícil, deixe o cão em repouso e marque consulta. O tratamento do verme do coração é específico e feito pelo veterinário; não dê vermífugo por conta própria.',
    quando: 'Qualquer idade.',
    fontes: [F.msdDirofilariose],
  },
  'obesidade-cao': {
    idade: [12, Infinity], obesidade: true,
    nome: 'Sobrepeso e obesidade',
    sinais: ['Fica difícil sentir as costelas', 'Some a "cintura" vista de cima', 'Cansa mais nos passeios'],
    prevenir: 'Pese a ração na balança (copo medidor engana). Petiscos até 10% das calorias. Faça passeios diários e reavalie o ECC em Peso → Corpo (ECC).',
    inicial: 'Reduza aos poucos, seguindo a meta de Peso → Corpo (ECC). Não faça jejum nem corte brusco. Troque petiscos por pedaços de cenoura ou da própria ração.',
    quando: 'Mais comum após a castração e na meia-idade.',
    fontes: [F.aaha],
  },

  // ----- cães: raças adicionais -----
  'braquicefalica-cao': {
    idade: [0, Infinity], peso: true,
    nome: 'Síndrome braquicefálica (focinho achatado)',
    sinais: ['Ronco e respiração barulhenta, mesmo acordado', 'Cansa rápido e fica muito ofegante em passeios curtos', 'Engasga ou regurgita espuma depois de comer', 'Dorme sentado ou com a cabeça apoiada no alto'],
    urgente: 'Gengiva roxa, desmaio ou respiração muito barulhenta no calor: emergência (risco de insolação).',
    prevenir: 'Evite passeios e brincadeiras nas horas quentes e use peitoral, nunca coleira no pescoço. Manter o peso ideal ajuda muito a respiração. Pergunte ao veterinário sobre avaliação das narinas e do palato.',
    inicial: 'Se ficar ofegante demais, leve para lugar fresco e molhe patas e barriga com água fresca (não gelada). Se não melhorar em poucos minutos, vá ao veterinário.',
    quando: 'Desde filhote; piora com calor, sobrepeso e idade.',
    fontes: [],
  },
  'olhos-braqui-cao': {
    idade: [0, Infinity],
    nome: 'Úlcera de córnea e olho saltado',
    sinais: ['Olho lacrimejando, vermelho ou semifechado', 'Esfrega o olho com a pata ou no chão', 'Mancha branca ou azulada na superfície do olho'],
    urgente: 'Olho que saiu da órbita, ou que ficou branco ou azul de repente: emergência no mesmo dia.',
    prevenir: 'Mantenha os pelos ao redor dos olhos curtos ou presos e limpe com gaze e soro fisiológico. Cuidado em brincadeiras brutas e com galhos.',
    inicial: 'Não pingue colírio sem orientação (alguns pioram úlceras). Impeça que ele coce (colar elizabetano). Olho saltado: cubra com gaze úmida de soro e vá direto ao veterinário.',
    quando: 'Qualquer idade.',
    fontes: [],
  },
  otite: {
    idade: [6, Infinity],
    nome: 'Otite (inflamação no ouvido)',
    sinais: ['Balança a cabeça ou coça a orelha', 'Cheiro forte ou cera escura no ouvido', 'Orelha vermelha ou quente', 'Inclina a cabeça para um lado'],
    prevenir: 'Seque bem as orelhas depois do banho e de nadar. Limpe só a parte visível, com produto veterinário, quando o veterinário indicar. Otite que volta costuma ter alergia por trás.',
    inicial: 'Não use cotonete no fundo, água oxigenada ou álcool. Não pingue remédio sem exame: se o tímpano estiver rompido, alguns produtos causam surdez. Marque consulta.',
    quando: 'Qualquer idade; mais em cães de orelha caída ou com alergia.',
    fontes: [F.msdOtite],
  },
  'alopecia-x': {
    idade: [12, 120],
    nome: 'Alopecia X (queda de pelo sem coceira)',
    sinais: ['Pelo fica ralo e com aspecto de "lã", começando no tronco, nas coxas e na cauda', 'Falhas sem pelo, sem coceira', 'Pele escurecida nas falhas', 'Pelo não volta depois da tosa'],
    prevenir: 'Não há prevenção comprovada. Evite tosa rente à máquina: no Spitz o pelo pode demorar muito ou não voltar.',
    inicial: 'Proteja as áreas sem pelo do sol e do frio. Marque consulta para descartar tireoide e outros problemas hormonais, que têm sinais parecidos.',
    quando: 'Geralmente entre 1 e 5 anos.',
    fontes: [],
  },
  'catarata-pra': {
    idade: [12, Infinity],
    nome: 'Catarata e atrofia progressiva da retina',
    sinais: ['Olho com aspecto esbranquiçado ou leitoso', 'Esbarra em móveis, principalmente à noite', 'Hesita em escadas ou no escuro', 'Pupilas dilatadas mesmo com luz'],
    prevenir: 'Exame de olhos no check-up anual. Ao comprar filhote, pergunte sobre teste genético de atrofia de retina nos pais.',
    inicial: 'Não mude os móveis de lugar e use luz noturna. Catarata pode ter cirurgia: procure um oftalmologista veterinário. Olho vermelho e dolorido: consulte logo.',
    quando: 'Pode surgir no adulto jovem e piora com a idade.',
    fontes: [F.msdRetinaCao],
  },
  epilepsia: {
    idade: [6, 72],
    nome: 'Epilepsia',
    sinais: ['Crise: cai de lado, fica rígido, "pedala" com as patas, baba', 'Fica confuso ou desorientado por alguns minutos depois', 'Às vezes só tremores no rosto ou "olhar perdido"'],
    urgente: 'Crise de mais de 5 minutos, ou várias seguidas sem acordar entre elas: emergência.',
    prevenir: 'Não há prevenção. Se tiver crises, registre data, hora e duração no Diário (Sintomas) e mostre ao veterinário.',
    inicial: 'Afaste móveis e escadas. Não coloque a mão na boca dele (cão não engole a língua). Cronometre e grave um vídeo. Depois, deixe-o em lugar calmo e com pouca luz.',
    quando: 'A primeira crise costuma aparecer entre 6 meses e 6 anos.',
    fontes: [],
  },
  'displasia-cao': {
    idade: [4, Infinity], peso: true,
    nome: 'Displasia de quadril e de cotovelo',
    sinais: ['Dificuldade para levantar depois de deitado', '"Rebola" ou corre saltitando com as duas patas de trás juntas', 'Evita escadas, pulos ou entrar no carro', 'Manca de uma pata da frente depois do exercício'],
    prevenir: 'Peso ideal desde filhote (é o fator mais importante). Ração própria para filhote de porte grande. Evite excesso de pulos e escadas nos primeiros meses. Natação e passeios regulares fortalecem os músculos.',
    inicial: 'Não dê anti-inflamatório humano. Use tapetes em piso liso e cama macia. Marque consulta para raio-X.',
    quando: 'Sinais podem surgir a partir dos 4–6 meses; a artrose aparece com a idade.',
    fontes: [F.msdDisplasia],
  },
  'ligamento-cruzado': {
    idade: [12, Infinity], peso: true,
    nome: 'Ruptura do ligamento cruzado (joelho)',
    sinais: ['Começa a mancar de uma pata de trás de repente, muitas vezes depois de correr', 'Senta com a pata de trás esticada para o lado', 'Apoia só a ponta da pata no chão'],
    prevenir: 'Peso ideal e exercício regular. Evite o cão "de fim de semana", parado na semana e correndo muito no sábado.',
    inicial: 'Repouso: só passeios curtos na guia, sem correr nem pular, até a consulta. Não dê remédio humano.',
    quando: 'Adultos, principalmente acima do peso.',
    fontes: [F.msdCruzado],
  },
  'cancer-cao': {
    idade: [72, Infinity],
    nome: 'Câncer (linfoma, hemangiossarcoma e outros)',
    sinais: ['Caroço novo ou que está crescendo', 'Ínguas aumentadas no pescoço ou atrás dos joelhos', 'Emagrece sem motivo', 'Fraqueza súbita e gengiva pálida'],
    urgente: 'Fraqueza súbita, gengiva muito pálida e barriga aumentada podem ser sangramento interno: emergência.',
    prevenir: 'Uma vez por mês, apalpe o corpo todo e anote qualquer caroço. Check-up anual, e a cada 6 meses depois dos 7–8 anos.',
    inicial: 'Achou um caroço novo: meça, anote a data e marque consulta. Não espere crescer.',
    quando: 'Principalmente acima dos 6 anos.',
    fontes: [F.msdLinfoma],
  },
  'hipotireoidismo-cao': {
    idade: [24, 120],
    nome: 'Hipotireoidismo',
    sinais: ['Engorda sem comer mais', 'Fica preguiçoso e sente mais frio', 'Pelo ralo, principalmente na cauda ("rabo de rato")', 'Infecções de pele que voltam'],
    prevenir: 'Não há prevenção. Peça exame de sangue se surgirem os sinais.',
    inicial: 'Anote o peso e o apetite e marque consulta. O tratamento costuma ser um comprimido diário.',
    quando: 'Mais comum entre 4 e 10 anos.',
    fontes: [F.msdTireoideCao],
  },
  'hernia-disco': {
    idade: [24, 132], peso: true,
    nome: 'Hérnia de disco (coluna)',
    sinais: ['Dor ao ser pego no colo ou ao tocar nas costas', 'Costas curvadas, anda devagar, treme', 'Não quer subir escadas nem pular', 'Patas de trás fracas, arrastando ou cruzando'],
    urgente: 'Patas de trás paralisadas, ou não consegue fazer xixi: emergência no mesmo dia (quanto antes, melhor o resultado).',
    prevenir: 'Peso ideal. Rampas no sofá e na cama; nada de pular de lugares altos nem subir muitas escadas. Pegue no colo apoiando o peito e o quadril ao mesmo tempo.',
    inicial: 'Repouso absoluto em caixa de transporte ou cercadinho pequeno, sem pular. Não dê remédio humano. Marque consulta logo.',
    quando: 'Em raças como Dachshund, pode acontecer já com 1 a 2 anos; em cães grandes, geralmente depois dos 5 anos.',
    fontes: [F.msdColuna],
  },
  'dobras-pele': {
    idade: [0, Infinity],
    nome: 'Dermatite nas dobras de pele',
    sinais: ['Vermelhidão e mau cheiro nas dobras do rosto, da cauda ou da vulva', 'Umidade ou secreção entre as dobras', 'Coça ou esfrega o rosto no chão'],
    prevenir: 'Limpe as dobras 2 a 3 vezes por semana com gaze ou lenço próprio para pets e seque bem.',
    inicial: 'Limpe com gaze e soro e seque bem. Não use pomada humana. Se houver ferida ou pus, marque consulta.',
    quando: 'Qualquer idade.',
    fontes: [],
  },
  'olho-seco': {
    idade: [12, Infinity],
    nome: 'Olho seco (ceratoconjuntivite seca)',
    sinais: ['Remela grossa, amarelada ou esverdeada', 'Olho opaco, sem brilho', 'Pisca muito e o olho fica vermelho', 'Mancha escura crescendo sobre o olho'],
    prevenir: 'Limpe as remelas todo dia e peça o teste de lágrima (teste de Schirmer) no check-up.',
    inicial: 'Limpe com gaze e soro. Não use colírio humano. Marque consulta: o tratamento costuma ser com colírio contínuo.',
    quando: 'Adultos e idosos.',
    fontes: [],
  },
  mdr1: {
    idade: [0, Infinity],
    nome: 'Sensibilidade a remédios (gene MDR1)',
    sinais: ['Depois de um remédio (por exemplo, ivermectina): baba, tremores, desequilíbrio, pupilas dilatadas', 'Fica muito sonolento ou parece não enxergar de repente'],
    urgente: 'Esses sinais depois de vermífugo, antiparasitário ou outro remédio: emergência.',
    prevenir: 'Avise o veterinário da raça antes de qualquer remédio e pergunte sobre o teste genético MDR1. Nunca use ivermectina de uso em gado ou cavalo.',
    inicial: 'Leve ao veterinário imediatamente, com a embalagem do remédio que ele tomou.',
    quando: 'Qualquer idade.',
    fontes: [],
  },
  'anomalia-olho-collie': {
    idade: [0, Infinity],
    nome: 'Anomalia do olho do Collie',
    sinais: ['Na maioria das vezes não dá sinal nenhum', 'Em casos graves: dificuldade para enxergar ou sangue dentro do olho'],
    prevenir: 'Exame de olhos com oftalmologista veterinário ainda filhote (de preferência com 6–8 semanas). Pergunte ao criador sobre o teste genético dos pais.',
    inicial: 'Se notar dificuldade para enxergar, marque consulta com oftalmologista veterinário.',
    quando: 'De nascença; o exame feito cedo é o mais confiável.',
    fontes: [F.msdAnomaliaCollie],
  },

  'encefalite-pug': {
    idade: [6, 84],
    nome: 'Encefalite do Pug (encefalite necrosante)',
    sinais: ['Convulsões que começam de repente', 'Anda em círculos ou encosta a cabeça na parede', 'Parece confuso ou não reconhece a família', 'Desequilíbrio ou dificuldade para enxergar'],
    urgente: 'Convulsão, ou mudança súbita de comportamento com desequilíbrio: vá ao veterinário no mesmo dia.',
    prevenir: 'Não há prevenção conhecida (é uma doença inflamatória com componente genético). Conheça os sinais e não deixe passar uma primeira convulsão.',
    inicial: 'Durante a crise, afaste móveis e não coloque a mão na boca dele. Cronometre e grave um vídeo. Depois, leve ao veterinário.',
    quando: 'Geralmente em adultos jovens, entre 6 meses e 7 anos.',
    fontes: [],
  },

  // ----- gatos -----
  pkd: {
    idade: [12, Infinity],
    nome: 'Rins policísticos (PKD)',
    sinais: ['Bebe mais água que o normal', 'Caixa de areia com mais xixi (torrões maiores)', 'Emagrece aos poucos', 'Vômitos e pelo sem brilho'],
    prevenir: 'É genética. Água fresca à vontade e sachê ajudam os rins. Faça ultrassom no check-up de Persas e mestiços.',
    inicial: 'Se começar a beber muito, mantenha a água sempre disponível (nunca restrinja) e marque consulta para exames.',
    quando: 'Cistos desde jovem; sinais geralmente após os 7 anos.',
    fontes: [F.pkd, F.msdPkd],
  },
  braquicefalica: {
    idade: [0, Infinity],
    nome: 'Problemas do focinho achatado',
    sinais: ['Respiração barulhenta ou ronco', 'Cansa e respira pela boca no calor', 'Dificuldade para pegar a comida'],
    urgente: 'Respirar de boca aberta em repouso é emergência em gatos.',
    prevenir: 'Ambiente fresco e arejado. Peso ideal. Use comedouro raso e largo.',
    inicial: 'Se cansar, leve para lugar fresco e deixe descansar sem estresse. Não molhe com água gelada. Respiração de boca aberta: vá ao veterinário imediatamente.',
    quando: 'Desde filhote.',
    fontes: [F.persaOlhos],
  },
  'olhos-persa': {
    idade: [0, Infinity],
    nome: 'Lacrimejamento e problemas na córnea',
    sinais: ['Lágrima escorrendo e manchando o pelo do rosto', 'Olho vermelho ou semifechado', 'Mancha marrom ou preta no olho'],
    prevenir: 'Limpe ao redor dos olhos todo dia com gaze e soro fisiológico, uma gaze para cada olho. Mantenha os pelos do rosto curtos.',
    inicial: 'Limpe só a secreção com soro, sem tocar no olho. Não use colírio humano nem chá ou camomila. Olho fechado ou com mancha: consulte em até 1–2 dias.',
    quando: 'Qualquer idade.',
    fontes: [F.persaOlhos, F.msdCorneaGato],
  },
  dermatofitose: {
    idade: [0, Infinity],
    nome: 'Micose de pele (dermatofitose)',
    sinais: ['Falhas de pelo arredondadas', 'Pele descamando', 'Pelos quebradiços', 'Às vezes pouca coceira'],
    prevenir: 'Escove para ver a pele, aspire a casa com frequência e lave as caminhas. Observe gatos novos antes de juntar com os outros.',
    inicial: 'Separe o gato dos outros animais. Use luvas e lave as mãos após manusear. Lave caminhas e cobertas em água quente. Não use pomada humana: marque consulta.',
    quando: 'Mais comum em filhotes. Persas têm formas mais graves e duradouras.',
    fontes: [F.dermatofitose, F.msdMicoseGato],
  },
  cmh: {
    idade: [12, Infinity],
    nome: 'Cardiomiopatia hipertrófica (CMH)',
    sinais: ['Respiração acelerada enquanto dorme', 'Cansa ou ofega depois de brincar', 'Mais quieto e dormindo mais', 'Muitas vezes não há sinal nenhum antes de uma crise'],
    urgente: 'Respirar de boca aberta, ou paralisia súbita das patas de trás com dor e choro: emergência.',
    prevenir: 'Ausculta do coração em toda consulta. Se houver sopro, faça o ecocardiograma que o veterinário indicar. Conte as respirações dormindo uma vez por mês para conhecer o normal dele.',
    inicial: 'Respiração acelerada: deixe em lugar calmo e fresco, sem manipular muito, e vá ao veterinário. Paralisia das patas de trás: emergência. Transporte com cuidado e sem demora.',
    quando: 'Pode surgir a partir de 1 ano.',
    fontes: [F.cmhMaine, F.respiracao, F.msdCoracaoGato],
  },
  'displasia-quadril': {
    idade: [12, Infinity], peso: true,
    nome: 'Displasia de quadril',
    sinais: ['Evita pular em lugares altos', 'Sobe a escada ou entra na caixa de areia com dificuldade', 'Patas de trás rígidas depois de dormir'],
    prevenir: 'Peso ideal. Use degraus ou rampas para lugares altos e caixa de areia com entrada baixa.',
    inicial: 'Ofereça lugares baixos e macios para dormir. Não dê anti-inflamatório humano: é tóxico para gatos. Marque consulta.',
    quando: 'Sinais geralmente em adultos.',
    fontes: [F.displasiaMaine],
  },
  'ame-maine': {
    idade: [2, 8],
    nome: 'Atrofia muscular espinhal (AME)',
    sinais: ['Filhote com tremores nas patas de trás', 'Anda agachado ou "rebolando"', 'Não consegue pular como os irmãos'],
    prevenir: 'É hereditária: ao comprar, pergunte ao criador sobre a saúde dos pais e dos filhotes anteriores.',
    inicial: 'Proteja de quedas: sem lugares altos e com caixa de areia baixa. Marque consulta para avaliação.',
    quando: 'Por volta dos 3–4 meses.',
    fontes: [F.ame],
  },
  asma: {
    idade: [24, 96],
    nome: 'Asma felina',
    sinais: ['Tosse agachado com o pescoço esticado (parece bola de pelo, mas não sai nada)', 'Chiado ao respirar', 'Cansa mais rápido brincando'],
    urgente: 'Respirar de boca aberta ou com esforço da barriga: emergência.',
    prevenir: 'Evite fumaça de cigarro, incenso, perfumes e sprays em casa. Use areia com pouca poeira. Mantenha a casa ventilada e o peso ideal.',
    inicial: 'Durante a crise, deixe-o em lugar calmo e ventilado, longe de fumaça e poeira, e grave um vídeo. Se respirar de boca aberta ou a crise não passar em alguns minutos, vá ao veterinário.',
    quando: 'Geralmente entre 2 e 8 anos.',
    fontes: [F.asma, F.msdAsma],
  },
  amiloidose: {
    idade: [12, 84],
    nome: 'Amiloidose (fígado)',
    sinais: ['Come menos e emagrece', 'Mais quieto', 'Gengiva mais clara que o normal'],
    urgente: 'Fraqueza súbita, gengiva muito pálida ou barriga aumentada podem ser sangramento interno: emergência.',
    prevenir: 'Não há prevenção conhecida. Faça exames de sangue de rotina e trate infecções e inflamações (gengivite, por exemplo).',
    inicial: 'Com fraqueza súbita ou gengiva muito pálida, evite que ele pule ou faça esforço e leve ao veterinário imediatamente.',
    quando: 'Adultos jovens, entre 1 e 7 anos.',
    fontes: [F.amiloidose, F.msdAmiloidoseGato],
  },
  'pra-siames': {
    idade: [6, Infinity],
    nome: 'Atrofia progressiva da retina',
    sinais: ['Hesita ou esbarra em objetos à noite ou no escuro', 'Pupilas grandes mesmo com luz', 'Pula com menos confiança'],
    prevenir: 'Não há prevenção. Exame de olhos no check-up permite planejar a adaptação.',
    inicial: 'Não mude os móveis de lugar. Use luz noturna. Mantenha água, comida e caixa de areia sempre no mesmo lugar. Gato com visão ruim não deve sair à rua.',
    quando: 'Começa em jovens e piora com os anos.',
    fontes: [F.praSiames, F.msdRetinaGato],
  },
  'surdez-branco': {
    idade: [0, 6],
    nome: 'Surdez (gatos brancos de olhos azuis)',
    sinais: ['Não reage a barulhos fora do campo de visão', 'Mia muito alto', 'Se assusta quando tocado dormindo'],
    prevenir: 'É de nascença. Nem todo gato branco de olhos azuis é surdo, mas vale testar a audição.',
    inicial: 'Mantenha dentro de casa. Chame-o com gestos e vibração no chão. Ao acordá-lo, toque de leve.',
    quando: 'De nascença.',
    fontes: [F.msdSurdezGato],
  },
  'bolas-pelo': {
    idade: [0, Infinity],
    nome: 'Bolas de pelo',
    sinais: ['Vomita pelo com frequência', 'Ânsia sem vomitar nada', 'Prisão de ventre'],
    prevenir: 'Escovação regular, água à vontade e fibras se o veterinário indicar.',
    inicial: 'Ânsia ocasional é comum. Vômitos repetidos no mesmo dia, recusa de comida ou barriga dura: consulte. Não dê óleo mineral nem laxante humano.',
    quando: 'Qualquer idade.',
    fontes: [],
  },
  drc: {
    comumNaIdade: true,
    idade: [84, Infinity],
    nome: 'Doença renal crônica',
    sinais: ['Bebe mais água', 'Mais xixi na caixa (torrões maiores)', 'Emagrece aos poucos', 'Mais tarde: falta de apetite, vômitos, feridas na boca, fraqueza', 'Muitas vezes não há sinais até a doença estar avançada'],
    prevenir: 'Água fresca em vários pontos ou fonte; parte da dieta úmida (sachê). Exames anuais a partir dos 7 anos.',
    inicial: 'Se começar a beber muito, nunca restrinja a água. Ofereça sachê para hidratar. Marque consulta para exames de sangue e urina.',
    quando: 'Principalmente acima dos 7 anos.',
    fontes: [F.msdDrc],
  },
  dtuif: {
    idade: [24, 72], peso: true,
    nome: 'Cistite e problemas urinários (DTUIF)',
    sinais: ['Vai várias vezes à caixa e sai pouco xixi', 'Xixi com sangue', 'Faz xixi fora da caixa', 'Lambe muito a região genital'],
    urgente: 'Gato macho que vai à caixa e não sai xixi é emergência: pode ser obstrução.', machoMaisRisco: 'machos têm mais risco de entupir a uretra',
    prevenir: 'Mais água (fonte, sachê). Caixas limpas todo dia, uma por gato e mais uma. Rotina estável, esconderijos e brinquedos para reduzir o estresse. Não castigue: o medo piora o problema.',
    inicial: 'Se for macho e não sair xixi: emergência, vá agora (risco de vida em horas). Com sangue ou idas frequentes, mantenha o gato calmo, ofereça água e marque consulta no mesmo dia.',
    quando: 'Mais comum entre 2 e 6 anos.',
    fontes: [F.msdCistite],
  },
  'dentes-gato': {
    comumNaIdade: true,
    idade: [36, Infinity],
    nome: 'Doença periodontal e reabsorção dentária',
    sinais: ['Mau hálito', 'Baba', 'Mastiga de um lado só ou deixa a comida cair', 'Prefere sachê à ração seca'],
    prevenir: 'Escovação com pasta veterinária, se ele aceitar. Avaliação odontológica anual.',
    inicial: 'Ofereça comida úmida enquanto não consulta. Não use pasta humana: o flúor e o xilitol fazem mal.',
    quando: 'A partir dos 3 anos.',
    fontes: [F.msdDentesGato],
  },
  'obesidade-gato': {
    idade: [12, Infinity], obesidade: true,
    nome: 'Obesidade e diabetes',
    sinais: ['Barriga pendurada, sem cintura', 'Dificuldade para se limpar nas costas', 'Diabetes: bebe e urina muito, come mais e emagrece'],
    prevenir: 'Porções medidas na balança e brincadeiras diárias (varinha, bolinha). Comedouros interativos ajudam.',
    inicial: 'Reduza só um pouco por vez, seguindo a meta de Peso → Corpo (ECC). Nunca deixe sem comer: o jejum causa lipidose hepática. Se ele parar de comer por 1–2 dias, vá ao veterinário.',
    quando: 'Castrados e gatos de apartamento, a partir dos 5 anos.',
    fontes: [F.aaha, F.msdDiabetesGato],
  },
  'fiv-felv': {
    idade: [0, Infinity],
    nome: 'FIV e FeLV',
    sinais: ['Infecções que voltam (gripes, feridas)', 'Gengiva muito inflamada', 'Emagrecimento', 'Gengiva pálida'],
    prevenir: 'Castração (diminui brigas), sem acesso à rua, teste de todo gato novo e vacina de FeLV conforme indicação. O teste pode precisar ser repetido em 30 dias se o risco for alto, e todo ano para gatos que saem de casa ou convivem com gato positivo.',
    inicial: 'Separe o gato suspeito dos outros, com potes e caixa próprios, até sair o resultado do teste.',
    quando: 'Qualquer idade; risco maior com acesso à rua.',
    fontes: [F.msdFelv, F.msdFiv],
  },
  esporotricose: {
    idade: [0, Infinity],
    nome: 'Esporotricose',
    sinais: ['Ferida que não cicatriza, principalmente no focinho, cabeça ou patas', 'Nódulos que abrem e soltam secreção', 'Espirros com ferida no nariz'],
    urgente: 'Passa para pessoas e outros animais por arranhão e mordida: use luvas ao manusear e leve ao veterinário logo.',
    prevenir: 'Gato dentro de casa e castrado. Telas nas janelas.',
    inicial: 'Use luvas sempre. Separe o gato num cômodo e não deixe a ferida em contato com outras pessoas e animais. Não aperte nem esprema a ferida. Leve ao veterinário em caixa de transporte. Se alguém for arranhado, procure um posto de saúde.',
    quando: 'Qualquer idade; mais em machos com acesso à rua.', machoMaisRisco: 'mais comum em machos (brigas)',
    fontes: [F.esporotricose, F.esporotricoseSP, F.msdFungosGato],
  },
  piometra: {
    sexo: 'femea', soInteiro: true,
    idade: [12, Infinity],
    nome: 'Piometra (infecção no útero)',
    sinais: ['Bebe muita água e faz muito xixi', 'Secreção com pus ou sangue na vulva (pode não aparecer)', 'Apatia, falta de apetite, vômito', 'Barriga inchada', 'Costuma aparecer 1 a 2 meses depois do cio'],
    urgente: 'Fêmea não castrada com sede, apatia e barriga inchada depois do cio: procure o veterinário hoje. A piometra pode matar em poucos dias.',
    prevenir: 'A castração elimina o risco. Evite anticoncepcional injetável ("injeção para não dar cio"): aumenta muito o risco.',
    inicial: 'Não espere melhorar sozinha e não dê remédio por conta própria. Ofereça água e leve ao veterinário no mesmo dia.',
    quando: 'Fêmeas não castradas, mais a partir da meia-idade.',
    fontes: [F.msdPiometra],
  },
  'tumor-mama': {
    sexo: 'femea',
    idade: [48, Infinity],
    nome: 'Tumor de mama',
    sinais: ['Caroço ou bolinha nas mamas (passe a mão uma vez por mês)', 'Mama inchada, vermelha ou com ferida', 'Secreção no bico do peito fora da gestação'],
    urgente: 'Em gatas, a maioria dos tumores de mama é maligna: qualquer caroço precisa de consulta logo.',
    prevenir: 'Castração cedo reduz muito o risco (em cadelas, o ideal é antes do 1º cio; em gatas, antes de 1 ano). Não use anticoncepcional injetável.',
    inicial: 'Anote o tamanho e o local do caroço e tire uma foto. Marque consulta sem esperar ele crescer.',
    quando: 'Mais comum acima dos 6 anos; o risco é bem maior em fêmeas não castradas ou castradas tarde.',
    fontes: [F.msdMama],
  },
  prostata: {
    sexo: 'macho', soInteiro: true, especie: 'cao',
    idade: [60, Infinity], comumNaIdade: true,
    nome: 'Aumento da próstata',
    sinais: ['Força para fazer cocô; fezes finas, em fita', 'Gotas de sangue no xixi ou saindo do pênis', 'Xixi em pouca quantidade e muitas vezes', 'Andar duro ou dor na barriga'],
    urgente: 'Febre, dor forte ou não conseguir fazer xixi: procure o veterinário hoje.',
    prevenir: 'A castração previne e trata a maioria dos casos. Exame da próstata no check-up anual de machos inteiros acima de 5 anos.',
    inicial: 'Ofereça água à vontade e comida úmida para amolecer as fezes. Marque consulta.',
    quando: 'Machos não castrados a partir dos 5 anos (muito comum depois dos 6).',
    fontes: [F.msdProstata],
  },
  parvovirose: {
    idade: [0, 12],
    nome: 'Parvovirose',
    sinais: ['Fica quieto e para de comer', 'Febre', 'Vômitos e, em 1 a 2 dias, diarreia com sangue', 'Dor na barriga'],
    urgente: 'Vômito com diarreia com sangue, principalmente em filhote ou cão sem vacina: emergência no mesmo dia. Pode matar em poucas horas.',
    prevenir: 'Vacinação completa do filhote e reforços conforme o veterinário. Até terminar as vacinas, evite chão de rua, praças e contato com cães desconhecidos. O vírus resiste meses (até mais de 1 ano) no ambiente e a muitos desinfetantes comuns.',
    inicial: 'Não dê remédio por conta própria e não espere melhorar. Leve ao veterinário logo. Separe dos outros cães e recolha as fezes: o vírus sai nelas por até 3 semanas.',
    quando: 'Principalmente filhotes e cães adultos sem vacina.',
    fontes: [F.msdParvo],
  },
  cinomose: {
    idade: [0, Infinity],
    nome: 'Cinomose',
    sinais: ['Febre, cansaço e falta de apetite', 'Secreção nos olhos e no nariz', 'Tosse, vômito ou diarreia', 'Pele das almofadas das patas e do focinho endurecida', 'Tremores ou repuxões nos músculos, convulsões com movimentos de mastigar'],
    urgente: 'Convulsão, paralisia ou tremores depois de febre e secreção: emergência no mesmo dia.',
    prevenir: 'A vacinação é a melhor prevenção. Siga o calendário indicado pelo veterinário.',
    inicial: 'Separe dos outros cães (passa por gotículas da respiração) e leve ao veterinário. Não há remédio caseiro: o tratamento é de suporte.',
    quando: 'Qualquer idade, principalmente cães sem vacina.',
    fontes: [F.msdCinomose],
  },
  leptospirose: {
    idade: [0, Infinity],
    nome: 'Leptospirose',
    sinais: ['Prostração, falta de apetite e vômitos', 'Muda o xixi: muito mais ou quase nenhum', 'Dor nas costas, músculos doloridos, não quer andar', 'Gengiva, pele ou olhos amarelados', 'Sangramento pelo nariz ou manchas roxas'],
    urgente: 'Olhos ou gengiva amarelados, pouco ou nenhum xixi, ou sangramentos: emergência no mesmo dia.',
    prevenir: 'Vacina (protege contra os tipos mais comuns, não todos), em geral com reforço anual. Evite que ele beba ou entre em água parada, enchentes e rios, e controle ratos em casa.',
    inicial: 'Passa para pessoas: use luvas para limpar o xixi, lave bem as mãos e deixe que ele urine só em local que dê para lavar e desinfetar. Leve ao veterinário. Se alguém da casa tiver sintomas, procure um médico.',
    quando: 'Qualquer idade; mais depois de chuvas e enchentes.',
    fontes: [F.msdLepto],
  },
  panleucopenia: {
    idade: [0, 12],
    nome: 'Panleucopenia felina',
    sinais: ['Febre, tristeza e falta de apetite', 'Vômitos 1 a 2 dias depois da febre', 'Diarreia (nem sempre)', 'Desidrata rápido; pode ficar parado perto da água sem beber'],
    urgente: 'Filhote com febre e vômitos: emergência no mesmo dia. Filhotes com menos de 5 meses correm mais risco de morrer.',
    prevenir: 'Vacinação do filhote (a primeira dose costuma ser entre 6 e 9 semanas) e reforços conforme o veterinário. O vírus resiste mais de um ano no ambiente sem desinfetante forte.',
    inicial: 'Separe dos outros gatos, com potes e caixa próprios, e leve ao veterinário. Casos graves precisam de internação e soro na veia.',
    quando: 'Principalmente gatos com menos de 1 ano e sem vacina.',
    fontes: [F.msdPanleuco],
  },
  'gripe-felina': {
    idade: [0, Infinity],
    nome: 'Gripe felina (rinotraqueíte e calicivirose)',
    sinais: ['Espirros', 'Secreção nos olhos e no nariz, que fica amarelada', 'Olhos inflamados', 'Baba e feridas na boca', 'Febre e falta de apetite'],
    urgente: 'Respiração difícil, ou filhote ou idoso que parou de comer: procure o veterinário no mesmo dia.',
    prevenir: 'Vacina (V3, V4 ou V5, conforme o veterinário) e menos estresse em casa. Passa por espirros e objetos: lave as mãos depois de pegar um gato doente. O gato que se recupera pode continuar transmitindo por meses, e o estresse pode trazer a doença de volta.',
    inicial: 'Limpe olhos e nariz com gaze e soro. Ofereça comida úmida e morna, que tem mais cheiro. Separe dos outros gatos e marque consulta.',
    quando: 'Qualquer idade; mais grave em filhotes e idosos.',
    fontes: [F.msdGripeGato],
  },
  pif: {
    idade: [6, 24],
    nome: 'Peritonite infecciosa felina (PIF)',
    sinais: ['Barriga crescendo aos poucos (líquido)', 'Febre que vai e volta por semanas', 'Emagrece e come menos', 'Gengiva ou olhos amarelados', 'Respiração difícil, alterações nos olhos ou no andar'],
    urgente: 'Respiração difícil ou barriga crescendo rápido: procure o veterinário no mesmo dia.',
    prevenir: 'O vírus sai nas fezes: limpe a caixa de areia com frequência e tenha caixas suficientes. Gatos com PIF não devem conviver com gatos novos, principalmente filhotes. A vacina contra PIF não é recomendada de rotina.',
    inicial: 'Marque consulta. Há remédios antivirais novos com bons resultados, mas ainda pouco disponíveis: pergunte ao veterinário. Se o gato morrer de PIF, espere 2 meses antes de trazer outro gato.',
    quando: 'Mais comum entre 6 meses e 2 anos; mais em gatos de raça e em casas com muitos gatos.',
    fontes: [F.msdPif],
  },
  toxoplasmose: {
    idade: [0, Infinity],
    nome: 'Toxoplasmose',
    sinais: ['Na maioria dos gatos adultos não há sinal nenhum', 'Em filhotes ou gatos com FIV/FeLV: febre, diarreia, tosse, respiração difícil, olhos amarelados, convulsões'],
    prevenir: 'Não dê carne crua. Limpe a caixa de areia todo dia. Gestantes e pessoas com imunidade baixa não devem limpar a caixa e devem usar luvas na jardinagem. Para pessoas, a principal forma de pegar é comer carne malpassada ou mexer em carne crua: lave bem mãos, facas e tábuas.',
    inicial: 'Com febre, diarreia ou respiração difícil, marque consulta. Se houver gestante em casa, converse também com o médico dela.',
    quando: 'Qualquer idade; mais grave em filhotes e em gatos com a imunidade baixa.',
    fontes: [F.msdToxo],
  },
  'tosse-canis': {
    idade: [0, Infinity],
    nome: 'Tosse dos canis (traqueobronquite infecciosa)',
    sinais: ['Crises de tosse seca e forte', 'Depois da tosse, parece que vai vomitar ou engasga', 'Come um pouco menos'],
    urgente: 'Febre, catarro com pus, prostração ou falta de apetite, principalmente em filhote: pode ser pneumonia ou cinomose. Procure o veterinário no mesmo dia.',
    prevenir: 'Vacina (gripe canina), principalmente para quem vai a creche, hotel ou banho e tosa. Passa rápido entre cães em lugares fechados.',
    inicial: 'Afaste de outros cães. Repouso, boa alimentação e ambiente arejado, sem fumaça. A tosse costuma diminuir em 5 dias e passar em 10 a 20 dias. Marque consulta se não melhorar ou se for filhote ou idoso.',
    quando: 'Qualquer idade; mais grave em filhotes, idosos e cães doentes.',
    fontes: [F.msdTosse],
  },
  hipertireoidismo: {
    comumNaIdade: true,
    idade: [120, Infinity],
    nome: 'Hipertireoidismo',
    sinais: ['Emagrece mesmo comendo muito', 'Agitado, mia mais à noite', 'Vômitos', 'Pelo malcuidado'],
    prevenir: 'Não há prevenção conhecida; exames anuais a partir dos 10 anos permitem descobrir cedo.',
    inicial: 'Anote o peso e o apetite e marque consulta. Mantenha água e comida disponíveis.',
    quando: 'Idosos, acima de 10 anos.',
    fontes: [F.msdTireoideGato],
  },
};

const RACAS = {
  cao: {
    'jack-russell': {
      nome: 'Jack Russell Terrier', apelidos: ['jack russell', 'jack russel', 'jack', 'jrt', 'parson russell'],
      itens: ['luxacao-patelar', 'luxacao-cristalino', 'perthes', 'surdez-congenita', 'ataxia-jrt', 'atopia', 'periodontal-cao'],
    },
    'fox-paulistinha': {
      nome: 'Fox Paulistinha (Terrier Brasileiro)', apelidos: ['fox paulistinha', 'paulistinha', 'terrier brasileiro', 'fox brasileiro'],
      nota: 'Não há estudos de saúde publicados específicos para o Fox Paulistinha. A lista reúne problemas comuns em terriers e cães de porte pequeno.',
      itens: ['luxacao-patelar', 'perthes', 'periodontal-cao', 'atopia', 'valvar-mitral'],
    },
    yorkshire: {
      nome: 'Yorkshire Terrier', apelidos: ['yorkshire', 'yorkshire terrier', 'yorkie', 'york'],
      nota: 'Raça de vida longa (média de 13 a 14 anos). A doença dos dentes é o problema mais comum na raça.',
      itens: ['periodontal-cao', 'dentes-leite', 'luxacao-patelar', 'colapso-traqueia', 'shunt', 'hipoglicemia', 'perthes', 'valvar-mitral'],
    },
    'shih-tzu': {
      nome: 'Shih Tzu', apelidos: ['shih tzu', 'shitzu', 'shitsu', 'shih tsu', 'shi tzu'],
      nota: 'Raça de focinho achatado e olhos saltados: calor e lesões nos olhos merecem atenção especial.',
      itens: ['braquicefalica-cao', 'olhos-braqui-cao', 'periodontal-cao', 'luxacao-patelar', 'atopia', 'otite', 'hernia-disco'],
    },
    'spitz-alemao': {
      nome: 'Spitz Alemão (Lulu da Pomerânia)', apelidos: ['spitz', 'spitz alemao', 'spitz anao', 'lulu', 'lulu da pomerania', 'pomerania', 'pomeranian'],
      itens: ['luxacao-patelar', 'colapso-traqueia', 'alopecia-x', 'periodontal-cao', 'dentes-leite', 'hipoglicemia'],
    },
    poodle: {
      nome: 'Poodle', apelidos: ['poodle', 'poodle toy', 'poodle micro', 'poodle mini', 'poodle medio', 'poodle standard', 'caniche'],
      nota: 'Os riscos mudam com o tamanho: joelho, quadril (Perthes) e traqueia são mais comuns no Toy e no Mini.',
      itens: ['luxacao-patelar', 'periodontal-cao', 'catarata-pra', 'epilepsia', 'perthes', 'colapso-traqueia', 'otite'],
    },
    golden: {
      nome: 'Golden Retriever', apelidos: ['golden', 'golden retriever'],
      nota: 'Raça com taxa alta de câncer na idade adulta: apalpar o corpo todo mês ajuda a descobrir cedo.',
      itens: ['displasia-cao', 'cancer-cao', 'hipotireoidismo-cao', 'atopia', 'otite', 'obesidade-cao'],
    },
    labrador: {
      nome: 'Labrador Retriever', apelidos: ['labrador', 'labrador retriever'],
      nota: 'Muitos Labradores têm uma variação genética que aumenta a fome: pese a ração e controle os petiscos.',
      itens: ['obesidade-cao', 'displasia-cao', 'ligamento-cruzado', 'otite', 'atopia'],
    },
    pinscher: {
      nome: 'Pinscher Miniatura', apelidos: ['pinscher', 'pinscher miniatura', 'pinscher mini', 'pinscher 0', 'pinscher zero', 'pinscher 1'],
      itens: ['luxacao-patelar', 'perthes', 'periodontal-cao', 'dentes-leite', 'hipoglicemia'],
    },
    'bulldog-frances': {
      nome: 'Bulldog Francês', apelidos: ['bulldog frances', 'buldogue frances', 'bulldog', 'buldogue', 'frenchie'],
      nota: 'Raça de focinho achatado: o calor é um risco sério. Passeie só nas horas frescas e nunca o deixe no carro.',
      itens: ['braquicefalica-cao', 'hernia-disco', 'olhos-braqui-cao', 'dobras-pele', 'atopia', 'otite'],
    },
    maltes: {
      nome: 'Maltês', apelidos: ['maltes', 'maltese', 'bichon maltes'],
      itens: ['periodontal-cao', 'luxacao-patelar', 'dentes-leite', 'colapso-traqueia', 'shunt', 'hipoglicemia', 'valvar-mitral'],
    },
    'lhasa-apso': {
      nome: 'Lhasa Apso', apelidos: ['lhasa', 'lhasa apso', 'lasa apso', 'lhasa apsu', 'lasa'],
      itens: ['olho-seco', 'periodontal-cao', 'luxacao-patelar', 'atopia', 'otite'],
    },
    dachshund: {
      nome: 'Dachshund (Teckel, salsicha)', apelidos: ['dachshund', 'daschund', 'dachshound', 'teckel', 'salsicha', 'salsichinha'],
      nota: 'A coluna comprida faz da hérnia de disco o principal risco da raça: cerca de 1 em cada 5 terá algum problema de disco na vida.',
      itens: ['hernia-disco', 'obesidade-cao', 'periodontal-cao', 'luxacao-patelar'],
    },
    'border-collie': {
      nome: 'Border Collie', apelidos: ['border collie', 'border'],
      itens: ['epilepsia', 'anomalia-olho-collie', 'displasia-cao', 'mdr1', 'surdez-congenita'],
    },
    pug: {
      nome: 'Pug', apelidos: ['pug', 'carlino'],
      nota: 'Raça de focinho achatado e olhos saltados: o calor é um risco sério, e o peso ideal faz muita diferença na respiração.',
      itens: ['braquicefalica-cao', 'olhos-braqui-cao', 'dobras-pele', 'obesidade-cao', 'periodontal-cao', 'luxacao-patelar', 'encefalite-pug'],
    },
    srd: { nome: 'Sem raça definida (SRD)', apelidos: ['srd', 'sem raca', 'vira lata', 'viralata', 'mestico', 'misturado'], itens: [] },
  },
  gato: {
    srd: {
      nome: 'Sem raça definida (SRD)', apelidos: ['srd', 'sem raca', 'vira lata', 'viralata', 'mestico', 'comum', 'europeu'],
      nota: 'O gato mais comum no Brasil. Valem os cuidados gerais abaixo.', itens: [],
    },
    persa: {
      nome: 'Persa', apelidos: ['persa', 'persian'],
      itens: ['pkd', 'braquicefalica', 'olhos-persa', 'dermatofitose', 'bolas-pelo'],
    },
    siames: {
      nome: 'Siamês', apelidos: ['siames', 'siamese', 'siamesa'],
      itens: ['asma', 'amiloidose', 'pra-siames'],
    },
    'maine-coon': {
      nome: 'Maine Coon', apelidos: ['maine coon', 'maine'],
      itens: ['cmh', 'displasia-quadril', 'ame-maine', 'bolas-pelo'],
    },
    angora: {
      nome: 'Angorá', apelidos: ['angora', 'angora turco', 'turkish angora'],
      nota: 'No Brasil, "angorá" muitas vezes é um gato de pelo longo sem raça definida; nesse caso valem os cuidados gerais e as bolas de pelo.',
      itens: ['surdez-branco', 'bolas-pelo'],
    },
  },
};
const GERAIS = {
  cao: { titulo: 'Para todos os cães no Brasil', itens: ['tosse-canis', 'parvovirose', 'cinomose', 'leptospirose', 'carrapato', 'miiase', 'leishmaniose', 'dirofilariose', 'periodontal-cao', 'obesidade-cao', 'piometra', 'tumor-mama', 'prostata'] },
  gato: { titulo: 'Para todos os gatos no Brasil', itens: ['pif', 'toxoplasmose', 'panleucopenia', 'gripe-felina', 'drc', 'dtuif', 'dentes-gato', 'obesidade-gato', 'fiv-felv', 'esporotricose', 'miiase', 'hipertireoidismo', 'piometra', 'tumor-mama'] },
};

// Primeiros socorros (cães e gatos): o que fazer até chegar ao veterinário
const SOCORROS = [
  { id: 'cobra', nome: 'Picada de cobra', sinais: 'Inchaço que se espalha a partir da picada, pele escurecendo em minutos, sangue escuro saindo das marcas. Pelos podem esconder as marcas.',
    fazer: 'É emergência: vá ao veterinário agora. Mantenha o pet quieto e com o mínimo de movimento. Se for seguro, leve a cobra morta, sem amassar a cabeça, para identificar.',
    naoFazer: 'Não use gelo, não corte nem chupe o local e não faça torniquete: não ajudam e podem piorar.', fontes: [F.msdCobra] },
  { id: 'aranha', nome: 'Picada de aranha', sinais: 'Viúva-negra: dor e cãibras fortes nos músculos, agitação, respiração rápida, barriga dura. Aranha-marrom: mancha vermelha que vira bolha em 4 a 8 horas e depois ferida que demora a sarar; dias depois pode haver febre, vômito e xixi com sangue.',
    fazer: 'Procure o veterinário, mesmo que a picada pareça pequena: os sinais podem demorar de 30 minutos a 6 horas, e o tratamento cedo funciona melhor.', naoFazer: 'Não espere a ferida crescer para ir à consulta.', fontes: [F.msdAranha] },
  { id: 'sapo', nome: 'Mordeu ou lambeu um sapo', sinais: 'Baba espumosa logo em seguida, balança a cabeça, passa a pata na boca, ânsia e vômito. Casos graves: batimento irregular, respiração difícil, gengiva arroxeada, convulsão.',
    fazer: 'Lave a boca na hora com bastante água corrente, por vários minutos, sem deixar engolir. Depois vá ao veterinário. Não há antídoto: o tratamento é de suporte.', naoFazer: 'Não espere os sinais piorarem.', fontes: [F.msdSapo] },
  { id: 'raticida', nome: 'Comeu veneno de rato ou chumbinho', sinais: 'Raticida comum (anticoagulante): fraqueza, gengiva pálida, sangramentos (nariz, fezes, xixi), às vezes dias depois. Chumbinho é ilegal e muitas vezes contém aldicarbe (um carbamato): baba muito, vômito, diarreia, pupilas pequenas, tremores, convulsões e falta de ar.',
    fazer: 'Vá ao veterinário agora, mesmo sem sinais: o tratamento cedo é o que mais funciona. Leve a embalagem ou uma foto do produto. O raticida anticoagulante tem antídoto (vitamina K1), dado pelo veterinário.', naoFazer: 'Não espere aparecer sangramento e não dê leite, óleo ou remédio caseiro.', fontes: [F.msdRaticida, F.msdInseticida, F.anvisaChumbinho] },
  { id: 'calor', nome: 'Insolação (calor)', sinais: 'Pele quente, ofega muito, baba, vômito, agitação, anda cambaleando, desmaio. Raças de focinho curto podem passar mal até em dias frescos, com estresse ou agitação.',
    fazer: 'Tire do calor na hora. Refresque a cabeça e o corpo com água fresca, bolsas de gelo ou toalhas molhadas, principalmente na barriga; um ventilador ajuda. Depois vá ao veterinário, mesmo que melhore.', naoFazer: 'Não deixe o pet no carro parado nem passeie nas horas mais quentes.', fontes: [F.msdEmergencia] },
];
function renderSocorros() {
  const el = document.getElementById('socorros-lista');
  if (!el || el.childElementCount) return;
  el.innerHTML = SOCORROS.map((x) => `
    <details class="socorro">
      <summary>${x.nome}</summary>
      <div class="cuidado-rot">Sinais</div><p class="cuidado-txt">${x.sinais}</p>
      <div class="cuidado-rot">O que fazer</div><p class="cuidado-txt">${x.fazer}</p>
      <p class="urgente">${ic('urgente')} ${x.naoFazer}</p>
      <p class="fontes">Fonte: ${x.fontes.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' · ')}</p>
    </details>`).join('');
}

const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Reconhece a raça pelo texto cadastrado (apelido mais longo vence: "fox paulistinha" antes de "fox")
function racaReconhecida(p) {
  const txt = ' ' + normalizar(p.raca) + ' ';
  if (!txt.trim()) return null;
  let melhor = null, tam = 0;
  for (const [chave, r] of Object.entries(RACAS[p.especie])) {
    for (const a of r.apelidos) {
      if (txt.includes(' ' + a + ' ') && a.length > tam) { melhor = chave; tam = a.length; }
    }
  }
  return melhor;
}
function racaDoGuia(p) {
  if (p.racaGuia && Object.prototype.hasOwnProperty.call(RACAS[p.especie], p.racaGuia)) return p.racaGuia;
  return racaReconhecida(p);
}

function checagemDe(chave) {
  return estado.checagens.find((c) => c.petId === estado.petAtual && c.chave === chave) || null;
}

function itemCuidado(chave, origem = null, motivos = []) {
  const c = CUIDADOS[chave];
  const ch = checagemDe(chave);
  return `
    <li class="cuidado">
      <div class="cuidado-nome">${c.nome}</div>
      ${motivos.length || origem ? `<ul class="motivos">${origem ? `<li>risco para ${origem}</li>` : ''}${motivos.map((m) => `<li>${m}</li>`).join('')}</ul>` : ''}
      <div class="cuidado-rot">Primeiros sinais</div>
      <ul class="sinais">${c.sinais.map((x) => `<li>${x}</li>`).join('')}</ul>
      ${c.urgente ? `<p class="urgente">${ic('urgente')} ${c.urgente}</p>` : ''}
      <div class="cuidado-rot">Prevenção</div>
      <p class="cuidado-txt">${c.prevenir}</p>
      <div class="cuidado-rot">Até chegar ao veterinário</div>
      <p class="cuidado-txt">${c.inicial}</p>
      <p class="cuidado-quando"><strong>Quando:</strong> ${c.quando}</p>
      ${c.fontes.length ? `<p class="fontes">Fonte: ${c.fontes.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(' · ')}</p>` : ''}
      <div class="cuidado-rodape">
        <span class="selo ${ch ? 'ok' : 'neutro'}">${ch ? `✓ Checado em ${fmtData(ch.data)} (${textoHaDias(ch.data)})` : 'Ainda não checado'}</span>
        <div class="acoes">
          <button type="button" class="btn pequeno" data-checar="${chave}">${ch ? 'Checado de novo hoje' : 'Checado hoje'}</button>
          ${ch ? `<button type="button" class="btn pequeno" data-desfazer-checagem="${chave}">Desmarcar</button>` : ''}
          <button type="button" class="btn pequeno" data-diagnostico="${chave}">Registrar diagnóstico</button>
        </div>
      </div>
    </li>`;
}

const fmtMeses = (m) => (m < 12 ? plural(m, 'mês', 'meses') : plural(Math.round(m / 12), 'ano', 'anos'));

// Vale para este pet? (riscos só de fêmeas, só de machos ou só de não castrados)
function cuidadoAplicavel(chave, p) {
  const c = CUIDADOS[chave];
  if (c.especie && c.especie !== p.especie) return false;
  if (c.sexo && p.sexo && c.sexo !== p.sexo) return false;
  if (c.soInteiro && p.castrado === true) return false;
  return true;
}
// Pontua cada cuidado para este pet: raça + faixa de idade + ECC + sexo/castração
function avaliarCuidado(chave, daRaca, meses, ecc, p = null) {
  const c = CUIDADOS[chave];
  let pontos = daRaca ? 3 : 1;
  const motivos = [daRaca ? 'predisposição da raça' : null];
  if (p && c.sexo) {
    if (!p.sexo) { pontos -= 1; motivos.push(c.sexo === 'femea' ? 'só se for fêmea' : 'só se for macho'); }
    else if (p.castrado === false) { pontos += 2; motivos.push(c.sexo === 'femea' ? 'fêmea não castrada' : 'macho não castrado'); }
    else if (p.castrado === true) { pontos -= 2; motivos.push(`castrad${oa(p)}: risco bem menor`); }
    else motivos.push(c.sexo === 'femea' ? 'fêmea (castração não informada)' : 'macho (castração não informada)');
  }
  if (p && c.machoMaisRisco && p.sexo === 'macho') { pontos += 1; motivos.push(c.machoMaisRisco); }
  if (meses === null) {
    pontos += daRaca ? 1 : 2; // sem idade não dá para descartar: tudo fica em "fique de olho"
  } else {
    const [min, max] = c.idade;
    if (meses >= min && meses <= max) {
      pontos += 2;
      if (c.comumNaIdade) { pontos += 2; motivos.push('muito comum nessa idade'); } else motivos.push('idade de risco');
    }
    else if (meses < min) {
      if (min - meses <= 12) motivos.push(`risco começa por volta de ${fmtMeses(min)}`);
      else { pontos -= 2; motivos.push(`mais comum a partir de ${fmtMeses(min)}`); }
    } else { pontos -= 3; motivos.push('já passou da idade em que costuma aparecer'); }
  }
  if (ecc !== null) {
    if (c.obesidade && ecc >= 6) { pontos += 3; motivos.push(`ECC ${ecc}: já está acima do peso`); }
    else if (c.obesidade && ecc <= 5) { pontos -= 1; motivos.push(`ECC ${ecc}: peso em ordem`); }
    else if (c.peso && ecc >= 6) { pontos += 2; motivos.push(`ECC ${ecc}: excesso de peso aumenta o risco`); }
  }
  return { chave, daRaca, pontos, motivos: motivos.filter(Boolean) };
}

// bloco "Riscos para o pet" (cabeçalho + lista): lembra se ficou aberto ou fechado
let racaCabecalhoAberto = false;
$('#raca-retratil').addEventListener('toggle', (ev) => { if (ev.target === $('#raca-retratil')) racaCabecalhoAberto = ev.target.open; });
function renderRaca() {
  const p = petAtual();
  const chave = racaDoGuia(p);
  const raca = chave ? RACAS[p.especie][chave] : null;
  const sel = $('#raca-guia');
  sel.innerHTML = `<option value="">${racaReconhecida(p) ? 'Pela raça cadastrada' : 'Escolha a raça'}</option>` +
    Object.entries(RACAS[p.especie]).map(([k, r]) => `<option value="${k}">${r.nome}</option>`).join('');
  sel.value = p.racaGuia && Object.prototype.hasOwnProperty.call(RACAS[p.especie], p.racaGuia) ? p.racaGuia : '';

  const meses = idadeEmMeses(p.nascimento);
  const aval = ultimaAvaliacao();
  const ecc = aval ? aval.escore : null;

  // Perfil usado na personalização
  const perfil = [
    raca ? raca.nome : (p.raca ? `${esc(p.raca)} (sem guia)` : 'raça não informada'),
    SEXOS[p.sexo] ? esc(sexoTexto(p)) : 'sexo não informado',
    meses !== null ? (p.nascAprox ? '≈ ' : '') + idadeTexto(p.nascimento) : 'idade não informada',
    ecc !== null ? `ECC ${ecc}/9 (${ECC_DESC[ecc][0].toLowerCase()})` : 'sem avaliação de ECC',
  ];
  const faltando = [];
  if (meses === null) faltando.push('<button type="button" class="link" data-informar-idade-raca>informe a idade</button>');
  if (ecc === null) faltando.push('<button type="button" class="link" data-ir-ecc>faça a avaliação de ECC</button>');
  if (!SEXOS[p.sexo] || p.castrado === undefined) faltando.push('<button type="button" class="link" data-informar-idade-raca>informe o sexo e a castração</button>');

  $('#raca-titulo').textContent = `Riscos para ${p.nome}`;
  $('#raca-retratil').open = racaCabecalhoAberto;
  $('#raca-cabecalho').innerHTML = `
    <p class="intro">Ordenado pelo que é mais provável agora, cruzando raça, idade, peso, sexo e castração.</p>
    <ul class="perfil">${perfil.map((t) => `<li>${t}</li>`).join('')}</ul>
    ${faltando.length ? `<p class="dica-campo">Para personalizar melhor, ${faltando.join(' e ')}.</p>` : ''}
    ${!raca ? `<p class="dica-campo">${p.raca ? `Ainda não há guia para "${esc(p.raca)}".` : 'Raça não informada.'} Escolha abaixo ou veja só os riscos gerais.</p>` : ''}
    ${raca && raca.nota ? `<p class="nota-raca">${raca.nota}</p>` : ''}`;

  const itensRaca = raca ? raca.itens : [];
  const todos = [
    ...itensRaca.filter((k) => cuidadoAplicavel(k, p)).map((k) => avaliarCuidado(k, true, meses, ecc, p)),
    ...GERAIS[p.especie].itens.filter((k) => !itensRaca.includes(k) && cuidadoAplicavel(k, p)).map((k) => avaliarCuidado(k, false, meses, ecc, p)),
  ].sort((a, b) => b.pontos - a.pontos || (b.daRaca - a.daRaca));

  const grupos = [
    ['agora', 'Mais provável agora', (x) => x.pontos >= 5],
    ['olho', 'Fique de olho', (x) => x.pontos >= 3 && x.pontos < 5],
  ];
  const origem = p.especie === 'gato' ? 'todos os gatos' : 'todos os cães';
  const improvaveis = todos.filter((x) => x.pontos < 3);
  $('#grupos-cuidados').innerHTML = grupos.map(([id, titulo, filtro]) => {
    const itens = todos.filter(filtro);
    if (!itens.length) return '';
    return `
      <section class="grupo-risco risco-${id}">
        <h3>${titulo} <span class="qtd">${itens.length}</span></h3>
        <ul class="lista-cuidados">${itens.map((x) => itemCuidado(x.chave, x.daRaca ? null : origem, x.motivos)).join('')}</ul>
      </section>`;
  }).join('') + (improvaveis.length ? `
      <p class="improvaveis"><strong>Fora da lista por serem improváveis agora:</strong>
        ${improvaveis.map((x) => `${CUIDADOS[x.chave].nome} <span>(${x.motivos.filter((m) => m !== 'predisposição da raça').join('; ') || 'baixo risco'})</span>`).join(' · ')}.
        Elas voltam para a lista sozinhas se a idade ou o peso mudarem.</p>` : '');
}

$('#raca-guia').addEventListener('change', (ev) => {
  const p = petAtual();
  p.racaGuia = ev.target.value || '';
  salvar();
  renderRaca();
});

$('#saude-raca').addEventListener('click', (ev) => {
  if (ev.target.closest('[data-informar-idade-raca]')) { abrirPainelPets(); editarPet(estado.petAtual); $('#pet-nasc').focus(); }
  if (ev.target.closest('[data-ir-ecc]')) { irPara('peso', 'corpo'); }
  let b;
  if ((b = ev.target.closest('[data-checar]'))) {
    const chave = b.dataset.checar;
    const ch = checagemDe(chave);
    if (ch) ch.data = hojeISO();
    else estado.checagens.push({ id: novoId(), petId: estado.petAtual, chave, data: hojeISO() });
    salvar();
    renderRaca();
  }
  if ((b = ev.target.closest('[data-desfazer-checagem]'))) {
    const chave = b.dataset.desfazerChecagem;
    estado.checagens = estado.checagens.filter((c) => !(c.petId === estado.petAtual && c.chave === chave));
    salvar();
    renderRaca();
  }
  if ((b = ev.target.closest('[data-diagnostico]'))) {
    limparFormDoenca();
    mostrarSubaba('clinico');
    $('#doenca-nome').value = CUIDADOS[b.dataset.diagnostico].nome;
    $('#doenca-situacao').value = 'tratamento';
    $('#form-doenca').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#doenca-data').focus({ preventScroll: true });
  }
});

// Sugestões de raça no cadastro do pet, conforme a espécie
function atualizarSugestoesRaca() {
  const esp = $('#pet-especie').value;
  $('#sugestoes-raca').innerHTML = Object.values(RACAS[esp] || {})
    .map((r) => `<option value="${r.nome}"></option>`).join('');
}
$('#pet-especie').addEventListener('change', atualizarSugestoesRaca);
