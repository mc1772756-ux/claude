'use strict';
/* ---------- Gastos ---------- */
const CATEGORIAS = {
  racao: 'Ração', veterinario: 'Veterinário', exames: 'Exames', vacinas: 'Vacinas', remedios: 'Remédios',
  higiene: 'Banho e tosa', petiscos: 'Petiscos e brinquedos', acessorios: 'Acessórios', casa: 'Areia e tapete', outros: 'Outros',
};
const CAT_IC = { racao: 'racao', veterinario: 'estetoscopio', exames: 'frasco', vacinas: 'vacina', remedios: 'pilula', higiene: 'banho', petiscos: 'osso', acessorios: 'etiqueta', casa: 'caixa', outros: 'caixa' };
// Mantém um gasto automático ligado a uma origem (consulta, saco de ração)
function sincronizarGasto(origem, petId, dados) {
  const i = estado.gastos.findIndex((g) => g.origem && g.origem.tipo === origem.tipo && g.origem.id === origem.id);
  if (!dados) { if (i >= 0) estado.gastos.splice(i, 1); return; }
  if (i >= 0) Object.assign(estado.gastos[i], dados);
  else estado.gastos.push({ id: novoId(), petId, origem, criado: Date.now(), ...dados });
}

let escopoGastos = 'pet';
try { escopoGastos = localStorage.getItem('diario-pet-gastos-escopo') === 'todos' ? 'todos' : 'pet'; } catch (e) { /* ignora */ }
document.querySelectorAll('input[name="gastos-escopo"]').forEach((el) => {
  el.checked = el.value === escopoGastos;
  el.addEventListener('change', () => {
    escopoGastos = el.value;
    try { localStorage.setItem('diario-pet-gastos-escopo', escopoGastos); } catch (e) { /* ignora */ }
    renderGastos();
  });
});

function limparFormGasto() {
  $('#form-gasto').reset();
  $('#gasto-id').value = '';
  $('#gasto-data').value = hojeISO();
  $('#gasto-data').max = hojeISO();
  $('#gasto-categoria').innerHTML = Object.entries(CATEGORIAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('#form-gasto-titulo').textContent = 'Adicionar gasto';
  $('#btn-salvar-gasto').textContent = 'Adicionar';
  $('#btn-cancelar-gasto').hidden = true;
  $('#gasto-erro').hidden = true;
}
$('#btn-cancelar-gasto').addEventListener('click', limparFormGasto);

$('#form-gasto').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const erro = $('#gasto-erro');
  const data = $('#gasto-data').value;
  const valor = lerValor($('#gasto-valor').value);
  const categoria = $('#gasto-categoria').value;
  const descricao = $('#gasto-descricao').value.trim();
  let msg = '';
  if (!data) msg = 'Informe a data.';
  else if (data > hojeISO()) msg = 'A data não pode estar no futuro.';
  else if (!(valor > 0)) msg = 'Informe o valor (ex.: 59,90).';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const id = $('#gasto-id').value;
  const existente = id && estado.gastos.find((g) => g.id === id);
  if (existente) Object.assign(existente, { data, valor, categoria, descricao });
  else estado.gastos.push({ id: novoId(), petId: estado.petAtual, data, valor, categoria, descricao, criado: Date.now() });
  salvar();
  limparFormGasto();
  renderTudo();
});

$('#diario-gastos').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-editar-gasto]'))) {
    const g = estado.gastos.find((x) => x.id === b.dataset.editarGasto);
    if (!g) return;
    $('#gasto-id').value = g.id;
    $('#gasto-data').value = g.data;
    $('#gasto-valor').value = g.valor.toFixed(2).replace('.', ',');
    $('#gasto-categoria').value = g.categoria;
    $('#gasto-descricao').value = g.descricao || '';
    $('#form-gasto-titulo').textContent = 'Editar gasto';
    $('#btn-salvar-gasto').textContent = 'Salvar alterações';
    $('#btn-cancelar-gasto').hidden = false;
    abrirAte('#form-gasto');
  }
  if ((b = ev.target.closest('[data-remover-gasto]')) && pedeConfirmacao(b)) {
    if ($('#gasto-id').value === b.dataset.removerGasto) limparFormGasto();
    const fotoG = estado.gastos.find((x) => x.id === b.dataset.removerGasto)?.fotoId;
    estado.gastos = estado.gastos.filter((x) => x.id !== b.dataset.removerGasto);
    if (fotoG && !estado.gastos.some((x) => x.fotoId === fotoG)) FotosDB.apagar(fotoG);
    salvar();
    renderTudo();
  }
});

// "R$" pequeno e o número inteiro numa linha só (sem quebrar "189,9" / "0")
// n: caracteres do maior valor da linha, para os blocos terem o mesmo tamanho de letra
const partesReais = (v) => /^(\D*?)\s*(-?[\d.,]+)$/.exec(fmtReais(v).replace(/\u00a0/g, ' ').trim());
function reaisBloco(v, n) {
  const m = partesReais(v);
  return m ? `<span class="moeda">${esc(m[1] || 'R$')}</span> <span class="valor" style="--n:${Math.max(n || 0, m[2].length)}">${esc(m[2])}</span>` : `<span class="valor">${esc(fmtReais(v))}</span>`;
}
// Painel do ano: previsão do total do ano, 12 meses e categorias em 12 meses
function painelGastosAno(regs) {
  const hoje = hojeISO(), ano = hoje.slice(0, 4), mesN = Number(hoje.slice(5, 7));
  const soma = (l) => l.reduce((s, g) => s + g.valor, 0);
  const meses12 = [];
  for (let i = 11; i >= 0; i--) { const d = dataLocal(hoje); d.setDate(1); d.setMonth(d.getMonth() - i); meses12.push(mesDe(paraISO(d))); }
  const tot12 = meses12.map((m) => [m, soma(regs.filter((g) => mesDe(g.data) === m))]);
  const max12 = Math.max(...tot12.map(([, v]) => v), 1);
  const doAno = soma(regs.filter((g) => g.data.startsWith(ano)));
  // ritmo: média dos meses completos com registro (até 12), contando também os meses vazios entre eles
  const completos = tot12.slice(0, 11);
  const primeiro = completos.findIndex(([, v]) => v > 0);
  const base = primeiro >= 0 ? completos.slice(primeiro) : [];
  const ritmo = base.length ? base.reduce((s, [, v]) => s + v, 0) / base.length : 0;
  const doMesAtual = tot12[11][1];
  const previsao = doAno + Math.max(0, ritmo - doMesAtual) + ritmo * (12 - mesN);
  const ini12 = meses12[0] + '-01';
  const ult12 = regs.filter((g) => g.data >= ini12);
  const total12 = soma(ult12);
  const cat12 = Object.keys(CATEGORIAS).map((k) => [k, soma(ult12.filter((g) => g.categoria === k))]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return `<details class="historico painel-gastos"><summary>Painel do ano e previsão</summary>
    <dl class="fatos">
      <div><dt>Gasto em ${ano} até agora</dt><dd>${fmtReais(doAno)}</dd></div>
      ${ritmo ? `<div><dt>Previsão para ${ano}</dt><dd>${fmtReais(previsao)}</dd></div>
      <div><dt>Ritmo mensal</dt><dd>${fmtReais(ritmo)}</dd></div>` : ''}
    </dl>
    ${ritmo ? `<p class="dica-campo">A previsão soma o que já foi gasto em ${ano} com a média dos meses anteriores (${plural(base.length, 'mês', 'meses')}) para o que falta do ano.</p>` : `<p class="dica-campo">A previsão aparece depois do primeiro mês completo com gastos.</p>`}
    <h3>Últimos 12 meses</h3>
    <ul class="barras">${tot12.map(([m, v]) => `
      <li class="${m === tot12[11][0] ? 'atual' : ''}"><span class="rot">${fmtMes(m)}</span>
        <span class="trilho"><span class="barra" style="width:${v ? Math.max(2, (v / max12) * 100) : 0}%"></span></span>
        <span class="val">${fmtReais(v)}</span></li>`).join('')}</ul>
    ${cat12.length ? `<h3>Por categoria em 12 meses</h3>
    <ul class="barras categorias">${cat12.map(([k, v]) => `
      <li><span class="rot">${CATEGORIAS[k]}</span>
        <span class="trilho"><span class="barra" style="width:${Math.max(2, (v / cat12[0][1]) * 100)}%"></span></span>
        <span class="val">${fmtReais(v)} <span class="delta">${Math.round((v / total12) * 100)}%</span></span></li>`).join('')}</ul>` : ''}
  </details>`;
}
function renderGastos() {
  const p = petAtual();
  $('#gastos-escopo-pet').textContent = p.nome;
  const todos = escopoGastos === 'todos';
  const regs = estado.gastos.filter((g) => todos || g.petId === p.id)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
  const mesAtual = mesDe(hojeISO());
  const meses = [];
  for (let i = 5; i >= 0; i--) { const d = dataLocal(hojeISO()); d.setDate(1); d.setMonth(d.getMonth() - i); meses.push(mesDe(paraISO(d))); }
  const somaMes = (m) => regs.filter((g) => mesDe(g.data) === m).reduce((s, g) => s + g.valor, 0);
  const totais = meses.map((m) => [m, somaMes(m)]);
  const atual = somaMes(mesAtual), anterior = totais[4][1];
  const media = totais.reduce((s, [, v]) => s + v, 0) / 6;
  const max = Math.max(...totais.map(([, v]) => v), 1);
  const doMes = regs.filter((g) => mesDe(g.data) === mesAtual);
  const porCat = Object.keys(CATEGORIAS).map((k) => [k, doMes.filter((g) => g.categoria === k).reduce((s, g) => s + g.valor, 0)])
    .filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const mesAnt = totais[4][0];
  const antCat = (k) => regs.filter((g) => mesDe(g.data) === mesAnt && g.categoria === k).reduce((s, g) => s + g.valor, 0);
  const deltaCat = (k, v) => {
    const a = antCat(k);
    if (!a) return '<span class="delta">novo</span>';
    const pct = Math.round(((v - a) / a) * 100);
    return `<span class="delta">${pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '= '}${pct}%</span>`;
  };

  const nMax = Math.max(...[atual, anterior, media].map((v) => partesReais(v)?.[2].length || 0));
  $('#gastos-resumo').innerHTML = regs.length ? `
    <dl class="fatos fatos-3">
      <div><dt>Este mês</dt><dd>${reaisBloco(atual, nMax)}</dd></div>
      <div><dt>Mês passado</dt><dd>${reaisBloco(anterior, nMax)}</dd></div>
      <div><dt>Média 6 meses</dt><dd>${reaisBloco(media, nMax)}</dd></div>
    </dl>
    <h3>Últimos 6 meses</h3>
    <ul class="barras">${totais.map(([m, v]) => `
      <li class="${m === mesAtual ? 'atual' : ''}"><span class="rot">${fmtMes(m)}</span>
        <span class="trilho"><span class="barra" style="width:${v ? Math.max(2, (v / max) * 100) : 0}%"></span></span>
        <span class="val">${fmtReais(v)}</span></li>`).join('')}</ul>
    ${porCat.length ? `<h3>Este mês por categoria</h3>
    <ul class="barras categorias">${porCat.map(([k, v]) => `
      <li><span class="rot">${CATEGORIAS[k]}</span>
        <span class="trilho"><span class="barra" style="width:${Math.max(2, (v / porCat[0][1]) * 100)}%"></span></span>
        <span class="val">${fmtReais(v)} ${deltaCat(k, v)}</span></li>`).join('')}</ul>
    <p class="dica-campo">▲▼ comparam cada categoria com o mês passado.</p>` : ''}
    ${painelGastosAno(regs)}`
    : vazioIlustrado('moedas', 'Nenhum gasto ainda. Consultas com valor e sacos de ração com preço entram sozinhos.', 'Adicionar gasto', 'diario|gastos|#gasto-valor');

  const item = (g) => {
    const auto = g.origem ? (g.origem.tipo === 'consulta' ? 'veio de Consultas' : g.origem.tipo === 'sup' ? 'veio de Areia e tapete' : 'veio do estoque de ração') : '';
    return `
      <li>
        <span class="ic-lista">${ic(CAT_IC[g.categoria] || 'caixa')}</span>
        <div class="info">
          <div class="principal">${fmtReais(g.valor)} <span class="delta">${CATEGORIAS[g.categoria] || g.categoria}</span></div>
          <div class="secundario">${fmtData(g.data)}${g.descricao ? ' · ' + esc(g.descricao) : ''}${todos ? ' · ' + esc(nomePet(g.petId)) : ''}${auto ? ` · <em>${auto}</em>` : ''}</div>
        </div>
        ${auto ? '' : `<button type="button" class="btn pequeno" data-editar-gasto="${g.id}">Editar</button>
        <button type="button" class="btn pequeno perigo" data-remover-gasto="${g.id}">Excluir</button>`}
        ${miniatura(g.fotoId)}
      </li>`;
  };
  const antigos = regs.filter((g) => mesDe(g.data) !== mesAtual);
  $('#lista-gastos').innerHTML = doMes.length ? doMes.map(item).join('') : '<li class="vazio">Nenhum gasto neste mês.</li>';
  $('#det-gastos-antigos').hidden = !antigos.length;
  $('#lista-gastos-antigos').innerHTML = $('#det-gastos-antigos').open ? listaLimitada('gastos-antigos', antigos, item) : '';
  carregarFotos($('#diario-gastos'));
}

$('#det-gastos-antigos').addEventListener('toggle', () => { if ($('#det-gastos-antigos').open && petAtual()) renderGastos(); });

/* ---------- Sintomas ---------- */
const SINTOMAS = {
  vomito: { nome: 'Vômito', ic: 'estomago' },
  diarreia: { nome: 'Diarreia', ic: 'estomago' },
  coceira: { nome: 'Coceira', ic: 'coceira' },
  tosse: { nome: 'Tosse', ic: 'vento' },
  espirro: { nome: 'Espirros', ic: 'vento' },
  apetite: { nome: 'Sem apetite', ic: 'tigela' },
  apatia: { nome: 'Apatia / cansaço', ic: 'lua' },
  mancando: { nome: 'Mancando', ic: 'curativo' },
  olho: { nome: 'Olho vermelho ou com secreção', ic: 'olho' },
  xixi: { nome: 'Xixi alterado', ic: 'gota', urgente: 'Gato macho que tenta urinar e não sai nada é emergência: vá ao veterinário agora.' },
  cio: { nome: 'Cio (sangramento ou vulva inchada)', ic: 'gota', sexo: 'femea', inteira: true },
  vulva: { nome: 'Secreção na vulva', ic: 'gota', sexo: 'femea', urgente: 'Secreção com pus ou sangue na vulva (principalmente 1 a 2 meses depois do cio), com sede, apatia ou barriga inchada, pode ser piometra (infecção no útero): procure o veterinário hoje.' },
  mamas: { nome: 'Caroço ou inchaço nas mamas', ic: 'alerta', sexo: 'femea' },
  testiculo: { nome: 'Inchaço no testículo ou no pênis', ic: 'alerta', sexo: 'macho' },
  sangue: { nome: 'Sangue nas fezes, urina ou vômito', ic: 'gota', urgente: 'Sangue no vômito, nas fezes ou na urina: procure o veterinário hoje.' },
  convulsao: { nome: 'Convulsão', ic: 'raio', urgente: 'Durante a crise, afaste objetos e não coloque a mão na boca dele. Cronometre. Mais de 5 minutos ou crises seguidas: emergência.' },
  respiracao: { nome: 'Dificuldade para respirar', ic: 'pulmao', urgente: 'Respiração difícil, gato respirando de boca aberta ou gengiva azulada: emergência.' },
  outro: { nome: 'Outro', ic: 'papel' },
};
const INTENSIDADES = { leve: 'leve', moderada: 'moderada', forte: 'forte' };

function sintomasDoPet(petId = estado.petAtual) {
  return estado.sintomas.filter((s) => s.petId === petId)
    .sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')) || (b.criado || 0) - (a.criado || 0));
}
// Texto de urgência ajustado ao pet (espécie e sexo)
function urgenteSintoma(tipo, p) {
  const t = SINTOMAS[tipo];
  if (!t?.urgente) return '';
  if (tipo === 'xixi') {
    if (p?.especie === 'gato' && p.sexo === 'macho') return 'Gato macho que tenta urinar e não sai nada é emergência (obstrução): vá ao veterinário agora.';
    if (p?.especie === 'gato' && !p.sexo) return t.urgente;
    if (p?.especie === 'cao' && p.sexo === 'macho' && p.castrado === false) return 'Se fizer força e não sair xixi, ou tiver sangue, procure o veterinário hoje (em machos não castrados a próstata pode ser a causa).';
    return 'Se fizer força e não sair xixi, ou tiver sangue, procure o veterinário hoje.';
  }
  return t.urgente;
}
// Sintomas oferecidos para este pet (alguns só para fêmeas, fêmeas não castradas ou machos)
function sintomasDoSexo(p, atual = '') {
  return Object.entries(SINTOMAS).filter(([k, v]) => k === atual
    || ((!v.sexo || !p?.sexo || v.sexo === p.sexo) && !(v.inteira && p?.castrado === true)));
}
// Nome exibido: em "Outro", o que foi digitado
function nomeSintoma(s) {
  if (s.tipo === 'outro' && s.outroNome) return s.outroNome;
  return (SINTOMAS[s.tipo] || SINTOMAS.outro).nome;
}
function atualizarAlertaSintoma() {
  const tipo = $('#sintoma-tipo').value;
  const txt = urgenteSintoma(tipo, petAtual());
  $('#sintoma-alerta').hidden = !txt;
  $('#sintoma-alerta').innerHTML = txt ? ic('urgente') + ' ' + esc(txt) : '';
  const outro = tipo === 'outro';
  const campo = $('#sintoma-outro-campo');
  if (outro && campo.hidden) {
    const usados = [...new Set(estado.sintomas.filter((s) => s.petId === estado.petAtual && s.tipo === 'outro' && s.outroNome).map((s) => s.outroNome))];
    $('#sugestoes-sintoma-outro').innerHTML = usados.map((n) => `<option value="${esc(n)}"></option>`).join('');
  }
  campo.hidden = !outro;
}
function opcoesSintoma(atual = '') {
  $('#sintoma-tipo').innerHTML = sintomasDoSexo(petAtual(), atual).map(([k, v]) => `<option value="${k}">${v.nome}</option>`).join('');
}
// Doenças já cadastradas para o vínculo do sintoma (opcional)
function opcoesDoencaSintoma(atual = '') {
  const ds = petAtual() ? doencasDoPet() : [];
  $('#sintoma-doenca').innerHTML = '<option value="">Não vincular</option>' +
    ds.map((d) => `<option value="${esc(d.id)}">${esc(d.nome)}${d.situacao === 'curada' ? ' (curada)' : ''}</option>`).join('');
  $('#sintoma-doenca').value = ds.some((d) => d.id === atual) ? atual : '';
}
function limparFormSintoma() {
  $('#form-sintoma').reset();
  $('#sintoma-id').value = '';
  opcoesSintoma();
  opcoesDoencaSintoma();
  $('#sintoma-data').value = hojeISO();
  $('#sintoma-data').max = hojeISO();
  $('#sintoma-hora').value = agoraHHMM();
  $('#sintoma-foto-nome').textContent = '';
  $('#form-sintoma-titulo').textContent = 'Registrar sintoma';
  $('#btn-salvar-sintoma').textContent = 'Registrar';
  $('#btn-cancelar-sintoma').hidden = true;
  $('#sintoma-erro').hidden = true;
  atualizarAlertaSintoma();
}
$('#sintoma-tipo').addEventListener('change', () => {
  atualizarAlertaSintoma();
  if ($('#sintoma-tipo').value === 'outro') $('#sintoma-outro').focus();
});
$('#btn-cancelar-sintoma').addEventListener('click', limparFormSintoma);
for (const campo of ['sintoma', 'consulta']) {
  $(`#${campo}-foto`).addEventListener('change', (ev) => {
    $(`#${campo}-foto-nome`).textContent = ev.target.files[0] ? '✓ foto escolhida' : '';
  });
}

$('#form-sintoma').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const erro = $('#sintoma-erro');
  const tipo = $('#sintoma-tipo').value;
  const data = $('#sintoma-data').value;
  const hora = $('#sintoma-hora').value || '';
  const intensidade = document.querySelector('input[name="sintoma-intensidade"]:checked').value;
  const obs = $('#sintoma-obs').value.trim();
  const outroNome = tipo === 'outro' ? $('#sintoma-outro').value.trim() : '';
  let msg = '';
  if (!SINTOMAS[tipo]) msg = 'Escolha o sintoma.';
  else if (tipo === 'outro' && !outroNome) msg = 'Escreva qual é o sintoma.';
  else if (!data) msg = 'Informe a data.';
  else if (data > hojeISO()) msg = 'A data não pode estar no futuro.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const btn = $('#btn-salvar-sintoma');
  btn.disabled = true;
  try {
    const id = $('#sintoma-id').value;
    const existente = id && estado.sintomas.find((s) => s.id === id);
    const novoIdSintoma = existente ? existente.id : novoId();
    let fotoId = existente?.fotoId || '';
    try {
      const f = await guardarFotoDoCampo($('#sintoma-foto'), 'sin-' + novoIdSintoma + '-' + Date.now());
      if (f) { if (fotoId) FotosDB.apagar(fotoId); fotoId = f; }
    } catch (e) {
      erro.textContent = 'Não foi possível guardar a foto neste navegador. O sintoma foi salvo sem foto.';
      erro.hidden = false;
    }
    const doencaId = $('#sintoma-doenca').value || '';
    const dados = { tipo, outroNome, data, hora, intensidade, obs, fotoId, doencaId };
    if (existente) Object.assign(existente, dados);
    else estado.sintomas.push({ id: novoIdSintoma, petId: estado.petAtual, ...dados, criado: Date.now() });
    salvar();
    const erroVisivel = !erro.hidden;
    limparFormSintoma();
    if (erroVisivel) erro.hidden = false;
    renderTudo();
  } finally { btn.disabled = false; }
});

$('#diario-sintomas').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-editar-sintoma]'))) {
    const s = estado.sintomas.find((x) => x.id === b.dataset.editarSintoma);
    if (!s) return;
    $('#sintoma-id').value = s.id;
    opcoesSintoma(s.tipo);
    $('#sintoma-tipo').value = s.tipo;
    $('#sintoma-outro').value = s.outroNome || '';
    $('#sintoma-data').value = s.data;
    $('#sintoma-hora').value = s.hora || '';
    document.querySelector(`input[name="sintoma-intensidade"][value="${s.intensidade}"]`).checked = true;
    $('#sintoma-obs').value = s.obs || '';
    opcoesDoencaSintoma(s.doencaId || '');
    $('#sintoma-foto-nome').textContent = s.fotoId ? 'já tem foto (escolha outra para trocar)' : '';
    $('#form-sintoma-titulo').textContent = 'Editar sintoma';
    $('#btn-salvar-sintoma').textContent = 'Salvar alterações';
    $('#btn-cancelar-sintoma').hidden = false;
    atualizarAlertaSintoma();
    abrirAte('#form-sintoma');
  }
  if ((b = ev.target.closest('[data-remover-sintoma]')) && pedeConfirmacao(b)) {
    const s = estado.sintomas.find((x) => x.id === b.dataset.removerSintoma);
    if ($('#sintoma-id').value === s?.id) limparFormSintoma();
    if (s?.fotoId) FotosDB.apagar(s.fotoId);
    estado.sintomas = estado.sintomas.filter((x) => x.id !== b.dataset.removerSintoma);
    salvar();
    renderTudo();
  }
});

// Sintomas repetidos nos últimos 7 dias ("Outro" conta separado pelo que foi digitado)
function repeticoesSintomas(petId) {
  const limite = somarDias(hojeISO(), -6);
  const cont = {};
  for (const s of estado.sintomas) {
    if (s.petId !== petId || s.data < limite || s.tipo === 'cio') continue;
    const k = s.tipo === 'outro' && s.outroNome ? 'outro:' + normalizar(s.outroNome) : s.tipo;
    if (!cont[k]) cont[k] = { nome: nomeSintoma(s), ic: (SINTOMAS[s.tipo] || SINTOMAS.outro).ic, n: 0 };
    cont[k].n++;
  }
  return cont;
}

function renderSintomas() {
  const regs = sintomasDoPet();
  const limite30 = somarDias(hojeISO(), -29);
  const recentes = regs.filter((s) => s.data >= limite30);
  const antigos = regs.filter((s) => s.data < limite30);
  const cont = repeticoesSintomas(estado.petAtual);
  const chips = Object.values(cont).sort((a, b) => b.n - a.n);
  $('#sintomas-resumo').innerHTML = chips.length ? `
    <p class="dica-campo">Últimos 7 dias:</p>
    <ul class="motivos chips-sintomas">${chips.map((c) => `<li class="${c.n >= 3 ? 'repetido' : ''}">${esc(c.nome)} ×${c.n}</li>`).join('')}</ul>
    ${chips.some((c) => c.n >= 3) ? '<p class="nota-raca">Sintoma repetido 3 vezes ou mais em uma semana: vale marcar uma consulta. Mostre este diário ao veterinário.</p>' : ''}` : '';
  const item = (s) => {
    const t = SINTOMAS[s.tipo] || SINTOMAS.outro;
    return `
      <li class="item-sintoma">
        <span class="ic-lista">${ic(t.ic)}</span>
        <div class="info">
          <div class="principal">${esc(nomeSintoma(s))} <span class="delta">${INTENSIDADES[s.intensidade] || ''}</span></div>
          <div class="secundario">${fmtData(s.data)}${s.hora ? ' às ' + esc(s.hora) : ''}${s.doencaId && estado.doencas.some((d) => d.id === s.doencaId) ? ' · doença: ' + esc(estado.doencas.find((d) => d.id === s.doencaId).nome) : ''}${s.obs ? ' · ' + esc(s.obs) : ''}</div>
          <div class="acoes">
            <button type="button" class="btn pequeno" data-editar-sintoma="${s.id}">Editar</button>
            <button type="button" class="btn pequeno perigo" data-remover-sintoma="${s.id}">Excluir</button>
          </div>
        </div>
        ${miniatura(s.fotoId)}
      </li>`;
  };
  $('#lista-sintomas').innerHTML = recentes.length ? recentes.map(item).join('') : `<li class="vazio">${vazioIlustrado('check', 'Nenhum sintoma nos últimos 30 dias. Que bom!', '', '')}</li>`;
  $('#det-sintomas-antigos').hidden = !antigos.length;
  $('#lista-sintomas-antigos').innerHTML = $('#det-sintomas-antigos').open ? listaLimitada('sintomas-antigos', antigos, item) : '';
  carregarFotos($('#diario-sintomas'));
}

$('#det-sintomas-antigos').addEventListener('toggle', () => { if ($('#det-sintomas-antigos').open && petAtual()) renderSintomas(); });

/* ---------- Consultas e exames ---------- */
const TIPOS_CONSULTA = {
  consulta: { nome: 'Consulta', ic: 'estetoscopio', categoria: 'veterinario' },
  retorno: { nome: 'Retorno', ic: 'retorno', categoria: 'veterinario' },
  exame: { nome: 'Exame', ic: 'frasco', categoria: 'exames' },
  vacinacao: { nome: 'Vacinação', ic: 'vacina', categoria: 'vacinas' },
  cirurgia: { nome: 'Cirurgia', ic: 'curativo', categoria: 'veterinario' },
  emergencia: { nome: 'Emergência', ic: 'urgente', categoria: 'veterinario' },
};
function consultasDoPet(petId = estado.petAtual) {
  return estado.consultas.filter((c) => c.petId === petId).sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
}
// Retorno ainda pendente: nenhuma outra consulta registrada perto ou depois da data marcada
function retornoPendente(c) {
  if (!c.retorno) return false;
  const limite = somarDias(c.retorno, -7);
  return !estado.consultas.some((o) => o.petId === c.petId && o.id !== c.id && o.data > c.data && o.data >= limite);
}
function eventoRetorno(c) {
  return {
    uid: `ret-${c.id}`,
    titulo: `${nomePet(c.petId)}: retorno${c.clinica ? ' — ' + c.clinica : ''}`,
    detalhes: `Retorno da consulta de ${fmtData(c.data)}${c.motivo ? ' (' + c.motivo + ')' : ''}.\nRegistrado no Diário do Pet.`,
    data: c.retorno, alarmes: ['-PT15H', 'PT8H'],
  };
}

function limparFormConsulta() {
  $('#form-consulta').reset();
  $('#consulta-id').value = '';
  $('#consulta-data').value = hojeISO();
  $('#consulta-data').max = hojeISO();
  $('#consulta-foto-nome').textContent = '';
  $('#form-consulta-titulo').textContent = 'Registrar consulta ou exame';
  $('#btn-salvar-consulta').textContent = 'Registrar';
  $('#btn-cancelar-consulta').hidden = true;
  $('#consulta-erro').hidden = true;
  const clinicas = [...new Set(estado.consultas.map((c) => c.clinica).filter(Boolean))];
  $('#sugestoes-clinica').innerHTML = clinicas.map((c) => `<option value="${esc(c)}"></option>`).join('');
}
$('#btn-cancelar-consulta').addEventListener('click', limparFormConsulta);

$('#form-consulta').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const erro = $('#consulta-erro');
  const data = $('#consulta-data').value;
  const tipo = $('#consulta-tipo').value;
  const clinica = $('#consulta-clinica').value.trim();
  const motivo = $('#consulta-motivo').value.trim();
  const resultado = $('#consulta-resultado').value.trim();
  const valorTxt = $('#consulta-valor').value.trim();
  const valor = valorTxt ? lerValor(valorTxt) : null;
  const retorno = $('#consulta-retorno').value || '';
  let msg = '';
  if (!data) msg = 'Informe a data.';
  else if (data > hojeISO()) msg = 'A data não pode estar no futuro. Para marcar uma consulta futura, use "Retorno em".';
  else if (!motivo && !clinica) msg = 'Informe pelo menos o motivo ou a clínica.';
  else if (valorTxt && !(valor >= 0)) msg = 'Valor inválido (ex.: 180,00).';
  else if (retorno && retorno <= data) msg = 'O retorno precisa ser depois da data da consulta.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const btn = $('#btn-salvar-consulta');
  btn.disabled = true;
  try {
    const id = $('#consulta-id').value;
    const existente = id && estado.consultas.find((c) => c.id === id);
    const idConsulta = existente ? existente.id : novoId();
    let fotoId = existente?.fotoId || '';
    try {
      const f = await guardarFotoDoCampo($('#consulta-foto'), 'con-' + idConsulta + '-' + Date.now(), 1600);
      if (f) { if (fotoId) FotosDB.apagar(fotoId); fotoId = f; }
    } catch (e) {
      erro.textContent = 'Não foi possível guardar a foto neste navegador. A consulta foi salva sem foto.';
      erro.hidden = false;
    }
    const dados = { data, tipo, clinica, motivo, resultado, valor, retorno, fotoId };
    if (existente) Object.assign(existente, dados);
    else estado.consultas.push({ id: idConsulta, petId: estado.petAtual, ...dados, criado: Date.now() });
    sincronizarGasto({ tipo: 'consulta', id: idConsulta }, estado.petAtual, valor > 0 ? {
      data, valor, categoria: TIPOS_CONSULTA[tipo].categoria,
      descricao: [TIPOS_CONSULTA[tipo].nome, clinica].filter(Boolean).join(' — '),
    } : null);
    salvar();
    const erroVisivel = !erro.hidden;
    limparFormConsulta();
    if (erroVisivel) erro.hidden = false;
    renderTudo();
  } finally { btn.disabled = false; }
});

$('#diario-consultas').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-editar-consulta]'))) {
    const c = estado.consultas.find((x) => x.id === b.dataset.editarConsulta);
    if (!c) return;
    $('#consulta-id').value = c.id;
    $('#consulta-data').value = c.data;
    $('#consulta-tipo').value = c.tipo;
    $('#consulta-clinica').value = c.clinica || '';
    $('#consulta-motivo').value = c.motivo || '';
    $('#consulta-resultado').value = c.resultado || '';
    $('#consulta-valor').value = c.valor ? c.valor.toFixed(2).replace('.', ',') : '';
    $('#consulta-retorno').value = c.retorno || '';
    $('#consulta-foto-nome').textContent = c.fotoId ? 'já tem foto (escolha outra para trocar)' : '';
    $('#form-consulta-titulo').textContent = 'Editar consulta';
    $('#btn-salvar-consulta').textContent = 'Salvar alterações';
    $('#btn-cancelar-consulta').hidden = false;
    $('#retratil-consulta').open = true;
    $('#form-consulta').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if ((b = ev.target.closest('[data-remover-consulta]')) && pedeConfirmacao(b)) {
    const c = estado.consultas.find((x) => x.id === b.dataset.removerConsulta);
    if ($('#consulta-id').value === c?.id) limparFormConsulta();
    if (c?.fotoId) FotosDB.apagar(c.fotoId);
    sincronizarGasto({ tipo: 'consulta', id: c.id }, c.petId, null);
    estado.consultas = estado.consultas.filter((x) => x.id !== c.id);
    salvar();
    renderTudo();
  }
});

function renderConsultas() {
  const regs = consultasDoPet();
  $('#lista-consultas').innerHTML = regs.length ? regs.map((c) => {
    const t = TIPOS_CONSULTA[c.tipo] || TIPOS_CONSULTA.consulta;
    let retorno = '';
    if (c.retorno) {
      const pend = retornoPendente(c);
      const d = diasEntre(hojeISO(), c.retorno);
      const st = !pend ? ['neutro', `Retorno ${fmtData(c.retorno)} (feito)`]
        : d < 0 ? ['atrasada', `Retorno atrasado: era ${fmtData(c.retorno)}`]
        : d === 0 ? ['perto', 'Retorno hoje'] : d <= 7 ? ['perto', `Retorno em ${plural(d, 'dia', 'dias')} (${fmtData(c.retorno)})`]
        : ['ok', `Retorno em ${fmtData(c.retorno)}`];
      retorno = `<span class="selo ${st[0]}">${st[1]}</span>`;
    }
    return `
      <li class="item-consulta">
        <span class="ic-lista">${ic(t.ic)}</span>
        <div class="info">
          <div class="principal">${t.nome}${c.motivo ? ': ' + esc(c.motivo) : ''}</div>
          <div class="secundario">${fmtData(c.data)}${c.clinica ? ' · ' + esc(c.clinica) : ''}${c.valor ? ' · ' + fmtReais(c.valor) : ''}</div>
          ${c.resultado ? `<p class="resultado">${esc(c.resultado)}</p>` : ''}
          ${retorno}
          <div class="acoes">
            ${c.retorno && retornoPendente(c) && c.retorno >= hojeISO() ? botoesEvento('ret-' + c.id, [eventoRetorno(c)]) : ''}
            <button type="button" class="btn pequeno" data-editar-consulta="${c.id}">Editar</button>
            <button type="button" class="btn pequeno perigo" data-remover-consulta="${c.id}">Excluir</button>
          </div>
        </div>
        ${miniatura(c.fotoId)}
      </li>`;
  }).join('') : `<li class="vazio">${vazioIlustrado('estetoscopio', 'Nenhuma consulta registrada.', 'Registrar consulta', 'diario|consultas|#consulta-data')}</li>`;
  carregarFotos($('#diario-consultas'));
}

/* ---------- Sub-abas do Diário ---------- */
let subabaDiario = 'gastos';
try {
  const salva = localStorage.getItem('diario-pet-subaba-diario');
  if (['gastos', 'passeios'].includes(salva)) subabaDiario = salva;
} catch (e) { /* ignora */ }
function mostrarSubabaDiario(nome) {
  subabaDiario = nome;
  try { localStorage.setItem('diario-pet-subaba-diario', nome); } catch (e) { /* ignora */ }
  document.querySelectorAll('[data-subaba-diario]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.subabaDiario === nome)));
  for (const k of ['gastos', 'passeios']) $(`#diario-${k}`).hidden = k !== nome;
  if (nome === 'passeios' && typeof renderPasseios === 'function' && petAtual()) renderPasseios();
}
$('#subabas-diario').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-subaba-diario]');
  if (b) mostrarSubabaDiario(b.dataset.subabaDiario);
});
function renderDiario() {
  renderSintomas();
  renderConsultas();
  renderGastos();
  if (typeof renderPasseios === 'function') { try { renderPasseios(); } catch (e) { console.warn('passeios', e); } }
}

/* ---------- Avisos do pet (todos os tipos) ---------- */
// nivel: 'atrasada' (vermelho) | 'perto' (amarelo); aba: onde resolver
function avisosDoPet(petId) {
  const p = estado.pets.find((x) => x.id === petId);
  if (!p) return [];
  const hoje = hojeISO();
  const lista = alertasDoPet(petId).map(({ r, st }) => ({
    nivel: st.nivel, icone: st.icone, aba: 'saude', ordem: st.dias,
    html: `<strong>${TIPOS[r.tipo].nome}: ${esc(r.nome)}</strong> — ${st.texto.toLowerCase()} (${fmtData(r.proxima)})`,
  }));
  lista.push(...avisosPlano(p));
  for (const r of estado.remedios.filter((x) => x.petId === petId && remedioAtivo(x) && x.inicio <= hoje)) {
    const e = estoqueRemedio(r);
    if (e && e.diasRestantes <= 3 && (!r.fim || e.acaba < r.fim)) {
      lista.push({ nivel: e.restante <= 0 ? 'atrasada' : 'perto', icone: 'pilula', aba: 'saude', ordem: e.diasRestantes,
        html: `<strong>${esc(r.nome)}</strong> — ${e.restante <= 0 ? 'o estoque acabou' : e.diasRestantes === 0 ? 'acaba hoje' : `acaba em ~${plural(e.diasRestantes, 'dia', 'dias')}`}: compre mais` });
    }
    if (r.fim) {
      const d = diasEntre(hoje, r.fim);
      if (d === 0 || d === 1) lista.push({ nivel: 'perto', icone: 'pilula', aba: 'saude', ordem: d,
        html: `<strong>${esc(r.nome)}</strong> — ${d === 0 ? 'último dia hoje' : 'termina amanhã'}` });
    }
  }
  const er = estoqueRacao(p);
  if (er && er.diasRestantes !== null && er.diasRestantes <= 5) {
    lista.push({ nivel: er.diasRestantes <= 0 ? 'atrasada' : 'perto', icone: 'racao', aba: 'peso', sub: 'racao', ordem: er.diasRestantes,
      html: er.diasRestantes <= 0 ? '<strong>Ração</strong> — o saco já deve ter acabado: registre o novo'
        : `<strong>Ração</strong> — acaba em ~${plural(er.diasRestantes, 'dia', 'dias')} (${fmtData(er.acaba)})` });
  }
  const sacoAv = sacoDono(p).saco;
  if (sacoAv?.validade) {
    const d = diasEntre(hoje, sacoAv.validade);
    if (d <= 15) lista.push({ nivel: d < 0 ? 'atrasada' : 'perto', icone: 'saco', aba: 'peso', sub: 'racao', ordem: d,
      html: `<strong>Validade da ração</strong> — ${d < 0 ? `venceu em ${fmtData(sacoAv.validade)}` : d === 0 ? 'vence hoje' : `vence em ${plural(d, 'dia', 'dias')} (${fmtData(sacoAv.validade)})`}` });
  }
  for (const c of consultasDoPet(petId).filter(retornoPendente)) {
    const d = diasEntre(hoje, c.retorno);
    if (d <= 7 && d >= -30) lista.push({ nivel: d < 0 ? 'atrasada' : 'perto', icone: 'estetoscopio', aba: 'diario', ordem: d,
      html: `<strong>Retorno${c.clinica ? ' — ' + esc(c.clinica) : ''}</strong> — ${d < 0 ? `atrasado (era ${fmtData(c.retorno)})` : d === 0 ? 'hoje' : `em ${plural(d, 'dia', 'dias')} (${fmtData(c.retorno)})`}` });
  }
  const cont = repeticoesSintomas(petId);
  for (const c of Object.values(cont)) {
    if (c.n >= 3) lista.push({ nivel: 'perto', icone: c.ic, aba: 'diario', ordem: 2,
      html: `<strong>${esc(c.nome)}</strong> — ${c.n} vezes em 7 dias: vale consultar o veterinário` });
  }
  const urgente = estado.sintomas.find((s) => s.petId === petId && urgenteSintoma(s.tipo, p) && s.data >= somarDias(hoje, -1));
  if (urgente) lista.push({ nivel: 'atrasada', icone: 'urgente', aba: 'diario', ordem: -99,
    html: `<strong>${esc(nomeSintoma(urgente))}</strong> registrado: ${esc(urgenteSintoma(urgente.tipo, p))}` });
  if (typeof avisosExtras === 'function') { try { lista.push(...avisosExtras(p)); } catch (e) { console.warn('avisos extras', e); } }
  return lista.sort((a, b) => (a.nivel === b.nivel ? a.ordem - b.ordem : a.nivel === 'atrasada' ? -1 : 1));
}

/* ---------- Resumo do pet (topo) ---------- */
function renderResumo() {
  const p = petAtual();
  $('#resumo-emoji').innerHTML = avatarHTML(p, 88);
  $('#resumo-nome').textContent = p.nome;
  $('#resumo-det').innerHTML = [esc(ESPECIES[p.especie].nome), SEXOS[p.sexo] ? esc(sexoTexto(p)) : '<button type="button" class="link" data-informar-sexo>informar sexo</button>', esc(p.raca)].filter(Boolean).join(' · ');

  const pesos = pesosDoPet();
  const banho = banhosDoPet().find(semTosa);
  const idade = idadeDoPet(p);
  const ultPeso = pesos[pesos.length - 1];
  $('#resumo-linha').textContent = [idade, ultPeso ? fmtKg(ultPeso.kg) : ''].filter(Boolean).join(' · ');

  // Anel em volta da foto: vermelho (algo atrasado), amarelo (algo perto) ou verde (tudo em dia)
  const avisos = avisosDoPet(p.id);
  // vacina essencial sem nenhuma dose registrada também conta (aparece no Hoje)
  const semReg = eventosDoPet(p.id, hojeISO(), hojeISO()).filter((e) => /^semreg-/.test(e.chave)).length;
  const nAtras = avisos.filter((a) => a.nivel === 'atrasada').length, nPerto = avisos.length - nAtras + semReg;
  const nivel = nAtras ? 'atrasada' : nPerto ? 'perto' : 'ok';
  $('#resumo-anel').className = 'anel-pet anel-' + nivel;
  // O selo só resume: a lista dos avisos fica na aba Agenda (toque leva até lá)
  const txtStatus = nAtras ? (nAtras === 1 ? '1 item atrasado' : `${nAtras} itens atrasados`) + (nPerto ? ` · ${nPerto} perto` : '')
    : nPerto ? (nPerto === 1 ? '1 item para os próximos dias' : `${nPerto} itens para os próximos dias`) : '';
  $('#resumo-status').innerHTML = txtStatus
    ? `<button type="button" class="selo selo-link ${nivel}" data-ir-agenda aria-label="${txtStatus}: ver na Agenda">${txtStatus} <span aria-hidden="true">›</span></button>`
    : '<span class="selo ok">✓ Tudo em dia</span>';

  // Números grandes: o valor em destaque e a unidade pequena ao lado
  const grande = (txt) => {
    const m = /^(\D*?)(≈\s*)?(\d[\d.,]*)(.*)$/.exec(String(txt));
    return m ? `${m[1] ? `<span class="un">${esc(m[1])}</span>` : ''}<span class="num">${esc((m[2] || '') + m[3])}</span><span class="un">${esc(m[4])}</span>` : `<span class="num txt">${esc(txt)}</span>`;
  };
  const hoje = hojeISO();
  const diasBanho = banho ? diasEntre(banho.data, hoje) : null;
  const proxVac = eventosDoPet(p.id, hoje, somarDias(hoje, 400)).find((e) => e.ic === 'vacina' && !e.feito && !/^semreg-/.test(e.chave));
  const diasVac = proxVac ? diasEntre(hoje, proxVac.data) : null;
  const vacAtrasada = proxVac && /atrasada/.test(proxVac.detalhe || '');
  const mes = hoje.slice(0, 7);
  const gastoMes = estado.gastos.filter((g) => g.petId === p.id && String(g.data || '').startsWith(mes)).reduce((t, g) => t + (Number(g.valor) || 0), 0);
  const fatos = [
    ['Peso', ultPeso ? grande(fmtKg(ultPeso.kg)) : '<span class="num txt">—</span>',
      [ultPeso ? fmtData(ultPeso.data) : '', ultimaAvaliacao() ? `ECC ${ultimaAvaliacao().escore}/9` : ''].filter(Boolean).join(' · ')],
    ['Idade', idade ? grande(idade) : '<button type="button" class="link" data-informar-idade>Informar</button>',
      p.nascimento ? (p.nascAprox ? 'estimada' : 'nasc. ' + fmtData(p.nascimento)) : ''],
    ['Próxima vacina', vacAtrasada ? '<span class="num txt atrasada">Atrasada</span>' : proxVac ? (diasVac === 0 ? '<span class="num txt">Hoje</span>' : grande(plural(diasVac, 'dia', 'dias'))) : '<span class="num txt">—</span>',
      proxVac ? esc(proxVac.titulo.replace(/^[^:]+:\s*/, '')) : 'nenhuma marcada'],
    ['Gastos no mês', grande(fmtReais(gastoMes)), ''],
    ['Ração por dia', racaoDoPet() ? grande(fmtG(totalDia(racaoDoPet().refeicoes))) : '<span class="num txt">—</span>', racaoDoPet() ? plural(racaoDoPet().refeicoes.length, 'refeição', 'refeições') : ''],
    ['Último banho', banho ? (diasBanho === 0 ? '<span class="num txt">Hoje</span>' : grande(plural(diasBanho, 'dia', 'dias'))) : '<span class="num txt">—</span>', banho ? (diasBanho ? 'atrás · ' : '') + fmtData(banho.data) : ''],
  ];
  $('#resumo-fatos').innerHTML = fatos
    .map(([rot, val, sub]) => `<div><dt>${rot}</dt><dd>${val}</dd>${sub ? `<dd><small>${sub}</small></dd>` : ''}</div>`)
    .join('');

  const emUso = estado.remedios.filter((r) => r.petId === p.id && remedioAtivo(r) && r.inicio <= hojeISO());
  $('#resumo-remedios').hidden = !emUso.length;
  $('#resumo-remedios').innerHTML = emUso.length
    ? `${ic('pilula')} <span><strong>Em uso:</strong> ${emUso.map((r) => esc(r.nome) + (r.frequencia ? ` (${esc(r.frequencia)})` : '')).join(', ')}</span>`
    : '';

  // Contador só na aba Agenda: itens atrasados do pet escolhido
  const nAg = avisos.filter((a) => a.nivel === 'atrasada').length;
  const cont = $('#contador-agenda');
  cont.hidden = !nAg;
  cont.textContent = nAg;
  cont.setAttribute('aria-label', nAg === 1 ? '1 atrasado' : `${nAg} atrasados`);
}
$('#resumo-status').addEventListener('click', (ev) => { if (ev.target.closest('[data-ir-agenda]')) irPara('agenda'); });
let resumoAberto = true;
try { resumoAberto = localStorage.getItem('diario-pet-resumo') !== 'fechado'; } catch (e) { /* ignora */ }
function aplicarResumo() {
  $('#resumo-corpo').hidden = !resumoAberto;
  $('#btn-resumo').setAttribute('aria-expanded', String(resumoAberto));
  $('#btn-resumo').textContent = resumoAberto ? 'Recolher' : 'Ver resumo';
}
$('#btn-resumo').addEventListener('click', () => {
  resumoAberto = !resumoAberto;
  try { localStorage.setItem('diario-pet-resumo', resumoAberto ? 'aberto' : 'fechado'); } catch (e) { /* ignora */ }
  aplicarResumo();
});
aplicarResumo();
$('#resumo-det').addEventListener('click', (ev) => {
  if (ev.target.closest('[data-informar-sexo]')) { abrirPainelPets(); editarPet(estado.petAtual); document.querySelector('input[name="pet-sexo"]').focus(); }
});
$('#resumo-fatos').addEventListener('click', (ev) => {
  if (ev.target.closest('[data-informar-idade]')) {
    abrirPainelPets();
    editarPet(estado.petAtual);
    $('#pet-nasc').focus();
  }
});


/* ---------- Sub-abas de Peso: Peso | Corpo (ECC) | Ração | Alimentos ---------- */
const SUBABAS_PESO = ['registro', 'corpo', 'racao', 'alimentos'];
let subabaPeso = 'registro';
try { const s = localStorage.getItem('diario-pet-subaba-peso'); if (SUBABAS_PESO.includes(s)) subabaPeso = s; } catch (e) { /* ignora */ }
function mostrarSubabaPeso(nome) {
  subabaPeso = SUBABAS_PESO.includes(nome) ? nome : 'registro';
  try { localStorage.setItem('diario-pet-subaba-peso', subabaPeso); } catch (e) { /* ignora */ }
  document.querySelectorAll('[data-subaba-peso]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.subabaPeso === subabaPeso)));
  for (const s of SUBABAS_PESO) $('#peso-' + s).hidden = subabaPeso !== s;
  if (!petAtual()) return;
  if (subabaPeso === 'corpo') { preencherFormEcc(); renderListaEcc(); }
  if (subabaPeso === 'registro') desenharGrafico($('#grafico-peso'), pesosDoPet(), ultimaAvaliacao()?.pesoIdeal || null, faixaDoGrafico());
  if (subabaPeso === 'racao') { renderRacao(); renderSaco(); if (typeof renderExtras === 'function') { try { renderExtras('peso'); } catch (e) { console.warn('extras', e); } } }
  if (subabaPeso === 'alimentos') renderAlimentos();
}
$('#subabas-peso').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-subaba-peso]');
  if (b) mostrarSubabaPeso(b.dataset.subabaPeso);
});
// Navegação entre abas (e sub-abas) a partir de avisos, próximos e calendário
function irPara(aba, sub) {
  if (aba === 'racao' || aba === 'alimentos') { sub = aba; aba = 'peso'; } // Ração virou sub-aba de "Peso"
  if (aba === 'peso' && sub) mostrarSubabaPeso(sub);
  if (aba === 'saude' && sub) mostrarSubaba(sub);
  if (aba === 'diario' && (sub === 'sintomas' || sub === 'consultas')) { aba = 'saude'; mostrarSubaba(sub); } // movidos para Saúde
  else if (aba === 'diario' && sub) mostrarSubabaDiario(sub);
  mostrarAba(aba);
  window.scrollTo({ top: 0 });
}

/* ---------- Ajuda recolhível: aberta até o primeiro uso ---------- */
function ajudaVista(chave) { try { return localStorage.getItem('diario-pet-ajuda-' + chave) === '1'; } catch (e) { return false; } }
function marcarAjuda(chave) { try { localStorage.setItem('diario-pet-ajuda-' + chave, '1'); } catch (e) { /* ignora */ } }
document.querySelectorAll('details.ajuda').forEach((d) => {
  d.open = !d.hasAttribute('data-fechada') && !ajudaVista(d.dataset.ajuda); // leitores por foto: começa fechada
  d.addEventListener('toggle', () => { if (!d.open) marcarAjuda(d.dataset.ajuda); });
});
