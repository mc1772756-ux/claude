'use strict';
/* Diário do Pet — areia e tapete, custo da ração, lugares, doença crônica, triagem de sintomas,
   informações de remédios e retrospectiva do ano. */

/* ---------- Gráfico de linha simples (qualquer medida) ---------- */
// pts: [{ data, v }] em ordem; faixa: { min, max } (opcional, área verde); un: unidade para a dica
function graficoSimples(cont, pts, { faixa = null, un = '', casas = 0, rotulo = '' } = {}) {
  if (pts.length < 2) {
    cont.innerHTML = `<p class="vazio">${pts.length ? 'Registre mais uma medição para ver o gráfico.' : 'Sem medições ainda.'}</p>`;
    return;
  }
  const L = Math.max(280, cont.clientWidth || 320), A = 180, m = { t: 12, r: 10, b: 24, l: 40 };
  const w = L - m.l - m.r, h = A - m.t - m.b;
  const xs = pts.map((p) => dataLocal(p.data).getTime() + (p.hora ? Number(p.hora.slice(0, 2)) * 36e5 + Number(p.hora.slice(3, 5)) * 6e4 : 0));
  const ys = pts.map((p) => p.v);
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 864e5; x1 += 864e5; }
  let y0 = Math.min(...ys, faixa ? faixa.min : Infinity), y1 = Math.max(...ys, faixa ? faixa.max : -Infinity);
  const folga = Math.max((y1 - y0) * 0.12, Math.abs(y1) * 0.02, 0.1);
  y0 = Math.max(0, y0 - folga); y1 += folga;
  const passos = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  const passo = passos.find((p) => (y1 - y0) / p <= 5) || 10000;
  const ticks = [];
  for (let v = Math.ceil(y0 / passo) * passo; v <= y1 + 1e-9; v += passo) ticks.push(Math.round(v * 100) / 100);
  const px = (t) => m.l + ((t - x0) / (x1 - x0)) * w;
  const py = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * h;
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)},${py(ys[i]).toFixed(1)}`).join('');
  const datas = [...new Set([pts[0].data, pts[Math.floor(pts.length / 2)].data, pts[pts.length - 1].data])];
  cont.innerHTML = `<svg viewBox="0 0 ${L} ${A}" role="img" aria-label="${esc(rotulo || 'Gráfico')}: de ${fmtNum(ys[0], casas)} ${un} a ${fmtNum(ys[ys.length - 1], casas)} ${un}">
    ${faixa ? `<rect class="faixa-raca" x="${m.l}" y="${py(Math.min(faixa.max, y1))}" width="${w}" height="${Math.max(1, py(Math.max(faixa.min, y0)) - py(Math.min(faixa.max, y1)))}"/>` : ''}
    ${ticks.map((v) => `<line class="grade" x1="${m.l}" x2="${L - m.r}" y1="${py(v)}" y2="${py(v)}"/><text class="eixo" x="${m.l - 6}" y="${py(v) + 4}" text-anchor="end">${fmtNum(v, passo < 1 ? 1 : 0)}</text>`).join('')}
    ${datas.map((iso, k) => `<text class="eixo" x="${Math.min(Math.max(px(dataLocal(iso).getTime()), m.l), L - m.r)}" y="${A - 6}" text-anchor="${k === 0 ? 'start' : k === datas.length - 1 ? 'end' : 'middle'}">${fmtDataCurta(iso)}</text>`).join('')}
    <path class="linha-serie" d="${d}"/>
    ${pts.length <= 60 ? xs.map((x, i) => `<circle class="ponto${faixa && (ys[i] < faixa.min || ys[i] > faixa.max) ? ' fora' : ''}" cx="${px(x)}" cy="${py(ys[i])}" r="3.5"><title>${fmtData(pts[i].data)}${pts[i].hora ? ' ' + pts[i].hora : ''}: ${fmtNum(ys[i], casas)} ${un}</title></circle>`).join('') : ''}
  </svg>`;
}
// Barras verticais simples: itens [{ rot, v }]
function barrasSimples(itens, fmt = (v) => String(v)) {
  const max = Math.max(1, ...itens.map((i) => i.v));
  return `<div class="barras-v">${itens.map((i) => `<div class="bv"><span class="bv-v">${i.v ? fmt(i.v) : ''}</span><span class="bv-b" style="height:${Math.max(2, (i.v / max) * 100).toFixed(0)}%"></span><span class="bv-r">${esc(i.rot)}</span></div>`).join('')}</div>`;
}
const lerDecimal = (t) => { const n = Number(String(t || '').trim().replace(/\./g, (m, i, s) => (/,/.test(s) ? '' : '.')).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const agoraHora = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/* ---------- Areia e tapete higiênico (da casa, não de um pet) ---------- */
const SUPRIMENTOS = {
  areia: { nome: 'Areia', un: 'kg', ic: 'caixa', casas: 1 },
  tapete: { nome: 'Tapete higiênico', un: 'unidades', ic: 'caixa', casas: 0 },
};
// Consumo inicial (antes de o app aprender com os pacotes): por pet que usa, por dia
function consumoPadrao(tipo, pets) {
  if (!pets.length) pets = [{ especie: tipo === 'areia' ? 'gato' : 'cao' }];
  return pets.reduce((t, p) => {
    if (tipo === 'areia') return t + (p.especie === 'gato' ? 0.3 : 0.5); // areia aglomerante: ~7 a 10 kg por gato por mês
    const meses = idadeEmMeses(p.nascimento);
    return t + (p.especie === 'gato' ? 2 : meses !== null && meses < 12 ? 5 : 3); // filhote faz mais vezes
  }, 0);
}
function petsDoSuprimento(s) { return (s.petIds || []).map((id) => estado.pets.find((p) => p.id === id)).filter(Boolean); }
function situacaoSuprimento(tipo) {
  const regs = estado.suprimentos.filter((s) => s.tipo === tipo && s.qtd > 0 && s.data).sort((a, b) => a.data.localeCompare(b.data) || (a.criado || 0) - (b.criado || 0));
  if (!regs.length) return null;
  const atual = regs[regs.length - 1];
  // Aprende: um pacote "acabou" quando o seguinte foi aberto
  const taxas = [];
  for (let i = 1; i < regs.length; i++) {
    const dias = diasEntre(regs[i - 1].data, regs[i].data);
    if (dias >= 2 && dias <= 120) taxas.push(regs[i - 1].qtd / dias);
  }
  const ult = taxas.slice(-3);
  const aprendido = ult.length > 0;
  const taxa = aprendido ? ult.reduce((a, b) => a + b, 0) / ult.length : consumoPadrao(tipo, petsDoSuprimento(atual));
  const desde = Math.max(0, diasEntre(atual.data, hojeISO()));
  const duracao = Math.max(1, Math.round(atual.qtd / taxa));
  const restante = Math.max(0, atual.qtd - taxa * desde);
  const diasRestantes = Math.round(restante / taxa);
  const acaba = somarDias(atual.data, duracao);
  const precos = regs.filter((r) => r.preco > 0);
  const custoDia = atual.preco > 0 ? atual.preco / duracao : precos.length ? (precos[precos.length - 1].preco / precos[precos.length - 1].qtd) * taxa : null;
  return { atual, regs, taxa, aprendido, nAprendido: ult.length, desde, duracao, restante, diasRestantes, acaba, custoDia };
}
function renderSuprimentos() {
  const box = $('#suprimentos-resumo');
  if (!box) return;
  const itens = Object.keys(SUPRIMENTOS).map((k) => [k, situacaoSuprimento(k)]).filter(([, s]) => s);
  box.innerHTML = itens.length ? itens.map(([k, s]) => {
    const t = SUPRIMENTOS[k], pct = Math.min(100, (s.restante / s.atual.qtd) * 100);
    const quem = petsDoSuprimento(s.atual).map((p) => esc(p.nome)).join(', ');
    return `<div class="sup-item">
      <div class="sup-cab"><strong>${t.nome}</strong><span class="selo ${s.diasRestantes <= 0 ? 'atrasada' : s.diasRestantes <= 3 ? 'perto' : 'ok'}">${s.diasRestantes <= 0 ? 'deve ter acabado' : `~${plural(s.diasRestantes, 'dia', 'dias')}`}</span></div>
      <div class="barra-estoque${s.diasRestantes <= 3 ? ' baixo' : ''}"><span style="width:${pct.toFixed(0)}%"></span></div>
      <p class="estoque-txt">Pacote de ${fmtNum(s.atual.qtd, t.casas)} ${t.un} aberto em ${fmtData(s.atual.data)}${quem ? ` · usa: ${quem}` : ''}. Dura cerca de ${plural(s.duracao, 'dia', 'dias')}: acaba por volta de <strong>${fmtData(s.acaba)}</strong>.</p>
      <p class="nota">${s.aprendido ? `Calculado com ${plural(s.nAprendido, 'pacote anterior', 'pacotes anteriores')} (${fmtNum(s.taxa, t.casas ? 2 : 1)} ${t.un} por dia).` : `Estimativa inicial (${fmtNum(s.taxa, 1)} ${t.un} por dia). Fica mais certa a partir do segundo pacote.`}${s.custoDia ? ` Custo: ~${fmtReais(s.custoDia * 30.4)} por mês.` : ''}</p>
    </div>`;
  }).join('') : vazioIlustrado('caixa', 'Registre quando abrir um pacote de areia ou de tapete: o app aprende quanto dura e avisa antes de acabar.', 'Registrar pacote', 'peso|racao|#sup-qtd');
  // pets do formulário: marcados por padrão os que costumam usar
  const marcados = new Set([...$('#sup-pets').querySelectorAll('input:checked')].map((i) => i.value));
  const tipo = $('#sup-tipo').value;
  const ultimo = situacaoSuprimento(tipo)?.atual;
  $('#sup-pets').innerHTML = estado.pets.map((p) => {
    const on = marcados.size ? marcados.has(p.id) : $('#sup-id').value ? false : ultimo ? (ultimo.petIds || []).includes(p.id) : (tipo === 'areia' ? p.especie === 'gato' : p.especie === 'cao');
    return `<label class="check"><input type="checkbox" value="${p.id}"${on ? ' checked' : ''}> ${esc(p.nome)}</label>`;
  }).join('');
  // todos os pacotes, para corrigir ou excluir um registro errado
  const pacotes = [...estado.suprimentos].filter((s) => SUPRIMENTOS[s.tipo]).sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
  $('#det-pacotes').hidden = !pacotes.length;
  $('#lista-pacotes').innerHTML = listaLimitada('pacotes', pacotes, (s) => {
    const t2 = SUPRIMENTOS[s.tipo];
    return `<li><div class="info"><div class="principal">${t2.nome} · ${fmtNum(s.qtd, t2.casas)} ${t2.un}</div><div class="secundario">Aberto em ${fmtData(s.data)}${s.preco ? ' · ' + fmtReais(s.preco) : ''}</div></div>
      <button type="button" class="btn pequeno" data-editar-sup="${s.id}">Editar</button>
      <button type="button" class="btn pequeno perigo" data-remover-sup="${s.id}">Excluir</button></li>`;
  });
}
const gastosDoSuprimento = (id) => estado.gastos.filter((g) => g.origem && g.origem.tipo === 'sup' && String(g.origem.id).startsWith(id + '-'));
function limparFormSuprimento() {
  $('#sup-id').value = '';
  $('#sup-qtd').value = ''; $('#sup-preco').value = '';
  $('#sup-data').value = hojeISO();
  $('#sup-erro').hidden = true;
  $('#sup-titulo').textContent = 'Abri um pacote novo';
  $('#btn-salvar-sup').textContent = 'Salvar';
  $('#btn-cancelar-sup').hidden = true;
  marcarPetsSup([]);
}
function rotulosSuprimento() {
  const t = SUPRIMENTOS[$('#sup-tipo').value];
  $('#sup-qtd-rot').textContent = `Quantidade (${t.un === 'kg' ? 'kg' : 'unidades'})`;
  $('#sup-qtd').placeholder = t.un === 'kg' ? 'ex.: 4' : 'ex.: 30';
}
function marcarPetsSup(ids) { $('#sup-pets').querySelectorAll('input').forEach((i) => { i.checked = ids.includes(i.value); }); }
$('#sup-tipo').addEventListener('change', () => {
  rotulosSuprimento();
  if (!$('#sup-id').value) marcarPetsSup([]);
  renderSuprimentos();
});
$('#sup-data').value = hojeISO();
$('#sup-data').max = hojeISO();
$('#form-suprimento').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const tipo = $('#sup-tipo').value, qtd = lerDecimal($('#sup-qtd').value), data = $('#sup-data').value, erro = $('#sup-erro');
  const preco = $('#sup-preco').value.trim() ? lerValor($('#sup-preco').value) : 0; // reais: "1.500" = mil e quinhentos
  const petIds = [...$('#sup-pets').querySelectorAll('input:checked')].map((i) => i.value);
  let msg = '';
  if (!SUPRIMENTOS[tipo]) msg = 'Escolha o tipo.';
  else if (!(qtd > 0 && qtd <= (tipo === 'areia' ? 100 : 1000))) msg = tipo === 'areia' ? 'Informe os kg do pacote (ex.: 4).' : 'Informe quantas unidades (ex.: 30).';
  else if (!data || data > hojeISO()) msg = 'Escolha a data em que abriu (até hoje).';
  else if (Number.isNaN(preco) || preco < 0) msg = 'Preço inválido (ex.: 39,90).';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  erro.hidden = true;
  const idAtual = $('#sup-id').value;
  const existente = idAtual && estado.suprimentos.find((s) => s.id === idAtual);
  if (idAtual && !existente) { limparFormSuprimento(); erro.textContent = 'Este pacote foi excluído. Registre de novo, se quiser.'; erro.hidden = false; return; }
  const id = existente ? existente.id : novoId();
  const petDoGasto = gastosDoSuprimento(id)[0]?.petId; // pacote sem "quem usa": o gasto continua no mesmo pet
  if (existente) {
    Object.assign(existente, { tipo, qtd, data, preco: preco || 0, petIds });
    const velhos = new Set(gastosDoSuprimento(id));
    estado.gastos = estado.gastos.filter((g) => !velhos.has(g));
  } else estado.suprimentos.push({ id, tipo, qtd, data, preco: preco || 0, petIds, criado: Date.now() });
  // gasto dividido entre os pets que usam (ou o pet escolhido no topo)
  if (preco > 0) {
    const alvo = petIds.length ? petIds : [petDoGasto || estado.petAtual].filter(Boolean);
    const cent = Math.round(preco * 100), parte = Math.floor(cent / alvo.length);
    alvo.forEach((pid, i) => {
      const v = (i === alvo.length - 1 ? cent - parte * (alvo.length - 1) : parte) / 100;
      sincronizarGasto({ tipo: 'sup', id: id + '-' + i }, pid, { data, valor: v, categoria: 'casa', descricao: `${SUPRIMENTOS[tipo].nome} ${fmtNum(qtd, SUPRIMENTOS[tipo].casas)} ${SUPRIMENTOS[tipo].un}${alvo.length > 1 ? ` (dividido entre ${alvo.length})` : ''}` });
    });
  }
  salvar();
  limparFormSuprimento();
  $('#det-suprimento').open = false;
  renderTudo();
});
$('#btn-cancelar-sup').addEventListener('click', () => { limparFormSuprimento(); $('#det-suprimento').open = false; renderSuprimentos(); });
$('#lista-pacotes').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-editar-sup]'))) {
    const s = estado.suprimentos.find((x) => x.id === b.dataset.editarSup);
    if (!s) return;
    $('#sup-id').value = s.id;
    $('#sup-tipo').value = s.tipo;
    rotulosSuprimento();
    $('#sup-qtd').value = String(s.qtd).replace('.', ',');
    $('#sup-data').value = s.data;
    $('#sup-preco').value = s.preco ? s.preco.toFixed(2).replace('.', ',') : '';
    marcarPetsSup(s.petIds || []);
    $('#sup-erro').hidden = true;
    $('#sup-titulo').textContent = 'Editar pacote';
    $('#btn-salvar-sup').textContent = 'Salvar alterações';
    $('#btn-cancelar-sup').hidden = false;
    abrirAte('#form-suprimento');
  } else if ((b = ev.target.closest('[data-remover-sup]')) && pedeConfirmacao(b, 'Excluir?')) {
    const id = b.dataset.removerSup, velhos = new Set(gastosDoSuprimento(id));
    if ($('#sup-id').value === id) limparFormSuprimento();
    estado.suprimentos = estado.suprimentos.filter((x) => x.id !== id);
    estado.gastos = estado.gastos.filter((g) => !velhos.has(g));
    salvar(); renderTudo();
  }
});
// Lista de compras: o que acaba nos próximos 7 dias (ração, areia, tapete, remédios)
function itensParaComprar() {
  const hoje = hojeISO(), lim = somarDias(hoje, 7), out = [];
  const donos = new Set();
  for (const p of estado.pets) {
    const dono = sacoDono(p);
    if (donos.has(dono.id)) continue;
    donos.add(dono.id);
    const e = estoqueRacao(p);
    if (e && e.acaba && e.acaba <= lim) out.push({ txt: `Ração${racaoDoPet(dono.id)?.marca ? ' ' + esc(racaoDoPet(dono.id).marca) : ''} (${esc(dono.nome)}${estado.pets.some((x) => x.sacoDe === dono.id) ? ' e outros' : ''})`, quando: e.acaba });
  }
  for (const k of Object.keys(SUPRIMENTOS)) {
    const s = situacaoSuprimento(k);
    if (s && s.acaba <= lim) out.push({ txt: `${SUPRIMENTOS[k].nome} (pacote de ${fmtNum(s.atual.qtd, SUPRIMENTOS[k].casas)} ${SUPRIMENTOS[k].un})`, quando: s.acaba });
  }
  for (const r of estado.remedios.filter((x) => remedioAtivo(x))) {
    const e = estoqueRemedio(r);
    if (e && e.acaba <= lim && (!r.fim || e.acaba < r.fim)) out.push({ txt: `${esc(r.nome)} (${esc(nomePet(r.petId))})`, quando: e.acaba });
  }
  return out.sort((a, b) => a.quando.localeCompare(b.quando));
}
$('#btn-lista-compras').addEventListener('click', () => {
  const box = $('#lista-compras');
  if (!box.hidden) { box.hidden = true; return; }
  const itens = itensParaComprar();
  const hoje = hojeISO();
  box.innerHTML = itens.length ? `<ul class="lista">${itens.map((i) => `<li><span class="ic-lista">${ic('caixa')}</span><div class="info"><div class="principal">${i.txt}</div><div class="secundario">${i.quando <= hoje ? 'já deve ter acabado' : `acaba ${fmtData(i.quando)}`}</div></div></li>`).join('')}</ul>
      <div class="linha-botoes"><button type="button" class="btn pequeno" id="btn-compras-copiar">Copiar lista</button>${navigator.share ? '<button type="button" class="btn pequeno" id="btn-compras-enviar">Enviar</button>' : ''}</div>`
    : '<p class="vazio-texto">Nada acabando nos próximos 7 dias.</p>';
  box.hidden = false;
});
$('#lista-compras').addEventListener('click', async (ev) => {
  const txt = 'Comprar para os pets:\n' + itensParaComprar().map((i) => '• ' + i.txt.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")).join('\n');
  if (ev.target.closest('#btn-compras-copiar')) {
    try { await navigator.clipboard.writeText(txt); ev.target.textContent = 'Copiada ✓'; } catch (e) { ev.target.textContent = 'Não deu para copiar'; }
  } else if (ev.target.closest('#btn-compras-enviar')) {
    try { await navigator.share({ text: txt }); } catch (e) { /* cancelado */ }
  }
});

/* ---------- Custo da ração ---------- */
// Marca que o pet comia numa data (pelo histórico de trocas)
function marcaNaData(petId, data) {
  const muds = estado.mudancasRacao.filter((m) => m.petId === petId).sort((a, b) => a.data.localeCompare(b.data));
  const antes = muds.filter((m) => m.data <= data);
  if (antes.length) return antes[antes.length - 1].para;
  if (muds.length) return muds[0].de;
  return racaoDoPet(petId)?.marca || '';
}
function comprasDeRacao(p) {
  const dono = sacoDono(p);
  const ids = new Set([p.id, dono.id, ...estado.pets.filter((x) => x.sacoDe === dono.id).map((x) => x.id)]);
  const vistos = new Set();
  return estado.gastos.filter((g) => g.categoria === 'racao' && ids.has(g.petId) && g.valor > 0)
    .map((g) => {
      const m = /(\d+(?:[.,]\d+)?)\s*kg\b/i.exec(g.descricao || '');
      const kg = m ? lerDecimal(m[1]) : NaN;
      return kg > 0.2 && kg <= 60 ? { data: g.data, kg, valor: g.valor, porKg: g.valor / kg, marca: (g.marca || marcaNaData(dono.id, g.data) || 'Marca não informada').trim(), id: g.id } : null;
    })
    .filter((c) => c && !vistos.has(c.id) && vistos.add(c.id))
    .sort((a, b) => a.data.localeCompare(b.data));
}
function renderCustoRacao() {
  const box = $('#custo-racao'), p = petAtual();
  if (!box || !p) return;
  const compras = comprasDeRacao(p);
  const r = racaoDoPet(p.id);
  const gDia = r ? totalDia(r.refeicoes) : 0;
  if (!compras.length) {
    box.innerHTML = `<p class="vazio-texto">Informe o preço ao registrar o saco (Estoque de ração, acima) ou leia a nota fiscal com o peso do saco: o custo por kg, por dia e por ano aparece aqui.</p>`;
    return;
  }
  const ult = compras[compras.length - 1];
  const porMarca = {};
  for (const c of compras) (porMarca[normalizar(c.marca)] ||= { marca: c.marca, lista: [] }).lista.push(c);
  const marcas = Object.values(porMarca).map((m) => ({ ...m, media: m.lista.reduce((t, c) => t + c.porKg, 0) / m.lista.length, ultima: m.lista[m.lista.length - 1] }))
    .sort((a, b) => a.media - b.media);
  const custoDia = gDia ? (gDia / 1000) * ult.porKg : null;
  const mesmo = porMarca[normalizar(ult.marca)].lista;
  const variacao = mesmo.length >= 2 ? ((ult.porKg - mesmo[0].porKg) / mesmo[0].porKg) * 100 : null;
  const barata = marcas[0];
  const economia = custoDia && marcas.length > 1 && normalizar(barata.marca) !== normalizar(ult.marca) ? ((ult.porKg - barata.media) * gDia * 365) / 1000 : 0;
  box.innerHTML = `
    <div class="fatos fatos-3">
      <div><dt>Por kg (último)</dt><dd><span class="un">R$</span><span class="num">${fmtNum(ult.porKg, 2)}</span></dd></div>
      <div><dt>Por dia</dt><dd>${custoDia ? `<span class="un">R$</span><span class="num">${fmtNum(custoDia, 2)}</span>` : '<span class="num txt">—</span>'}</dd>${gDia ? `<small>${fmtG(gDia)} por dia</small>` : '<small>informe as refeições</small>'}</div>
      <div><dt>Por ano</dt><dd>${custoDia ? `<span class="un">R$</span><span class="num">${fmtInt(custoDia * 365)}</span>` : '<span class="num txt">—</span>'}</dd><small>${custoDia ? `~${fmtReais(custoDia * 30.4)} por mês` : ''}</small></div>
    </div>
    ${variacao !== null ? `<p>Preço por kg de ${esc(ult.marca)}: <strong>${variacao > 0 ? '+' : ''}${fmtNum(variacao, 1)}%</strong> desde ${fmtData(mesmo[0].data)}.</p>` : ''}
    <h3>Compras por marca</h3>
    <ul class="lista">${marcas.map((m) => `<li><span class="ic-lista">${ic('saco')}</span><div class="info"><div class="principal">${esc(m.marca)}</div>
      <div class="secundario">${plural(m.lista.length, 'compra', 'compras')} · média ${fmtReais(m.media)}/kg · última ${fmtData(m.ultima.data)}</div></div><span class="quando">${fmtReais(m.ultima.porKg)}/kg</span></li>`).join('')}</ul>
    ${economia > 1 ? `<p class="nota">Com ${esc(barata.marca)} pelo preço médio, a mesma quantidade sairia ~${fmtReais(economia)} mais barata por ano. Atenção: rações diferentes têm calorias diferentes — compare também a porção indicada na embalagem antes de trocar, e troque aos poucos (7 a 10 dias).</p>` : ''}`;
}

/* ---------- Lugares ---------- */
const TIPOS_LUGAR = {
  veterinario: ['Veterinário', 'estetoscopio'], emergencia: ['Emergência 24 h', 'urgente'], petshop: ['Pet shop', 'saco'],
  banho: ['Banho e tosa', 'banho'], parque: ['Parque / passeio', 'folha'], praia: ['Praia', 'sol'],
  hotel: ['Hotel / creche', 'inicio'], restaurante: ['Café ou restaurante que aceita pets', 'tigela'], outro: ['Outro', 'alvo'],
};
$('#lugar-tipo').innerHTML = Object.entries(TIPOS_LUGAR).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('');
let coordsLugar = null;
function linkMapa(l) {
  const q = l.lat != null && l.lng != null ? `${l.lat},${l.lng}` : [l.nome, l.endereco].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
function renderLugares() {
  const ul = $('#lista-lugares');
  if (!ul) return;
  const ordem = Object.keys(TIPOS_LUGAR);
  const lista = [...estado.lugares].sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo) || String(a.nome).localeCompare(String(b.nome)));
  ul.innerHTML = lista.length ? lista.map((l) => {
    const [tn, ti] = TIPOS_LUGAR[l.tipo] || TIPOS_LUGAR.outro;
    return `<li><span class="ic-lista${l.tipo === 'emergencia' ? ' alerta-ic' : ''}">${ic(ti)}</span>
      <div class="info"><div class="principal">${esc(l.nome)}${l.estrelas ? ` <span class="estrelas" aria-label="${l.estrelas} de 5">${'★'.repeat(l.estrelas)}</span>` : ''}</div>
      <div class="secundario">${esc(tn)}${l.endereco ? ' · ' + esc(l.endereco) : ''}${l.nota ? ' · ' + esc(l.nota) : ''}</div></div>
      <div class="acoes-contato">
        <a class="btn pequeno" href="${esc(linkMapa(l))}" target="_blank" rel="noopener">${ic('alvo')}Abrir no mapa</a>
        <button type="button" class="btn pequeno" data-editar-lugar="${l.id}">Editar</button>
        <button type="button" class="btn pequeno perigo" data-remover-lugar="${l.id}">Excluir</button>
      </div></li>`;
  }).join('') : `<li class="vazio">${vazioIlustrado('alvo', 'Salve o parque preferido, a praia que aceita cães, o pet shop e a clínica 24 h, com notas.', 'Adicionar lugar', '||#btn-novo-lugar')}</li>`;
}
function abrirFormLugar(l) {
  $('#form-lugar').hidden = false;
  $('#btn-novo-lugar').hidden = true;
  $('#lugar-id').value = l ? l.id : '';
  $('#lugar-tipo').value = l && TIPOS_LUGAR[l.tipo] ? l.tipo : 'parque';
  $('#lugar-nome').value = l ? l.nome : '';
  $('#lugar-endereco').value = l ? l.endereco || '' : '';
  $('#lugar-nota').value = l ? l.nota || '' : '';
  $('#lugar-estrelas').value = l && l.estrelas ? String(l.estrelas) : '';
  coordsLugar = l && l.lat != null ? { lat: l.lat, lng: l.lng } : null;
  $('#lugar-coords-txt').hidden = !coordsLugar;
  $('#lugar-coords-txt').textContent = coordsLugar ? `Localização salva (${fmtNum(coordsLugar.lat, 5)}, ${fmtNum(coordsLugar.lng, 5)}).` : '';
  $('#form-lugar-titulo').textContent = l ? 'Editar lugar' : 'Novo lugar';
  $('#lugar-erro').hidden = true;
  $('#form-lugar').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#lugar-nome').focus({ preventScroll: true });
}
function fecharFormLugar() { $('#form-lugar').hidden = true; $('#btn-novo-lugar').hidden = false; }
$('#btn-novo-lugar').addEventListener('click', () => abrirFormLugar(null));
$('#btn-cancelar-lugar').addEventListener('click', fecharFormLugar);
$('#btn-lugar-aqui').addEventListener('click', () => {
  const t = $('#lugar-coords-txt');
  t.hidden = false;
  if (!navigator.geolocation) { t.textContent = 'Este navegador não informa a localização.'; return; }
  t.textContent = 'Pegando a localização…';
  navigator.geolocation.getCurrentPosition((pos) => {
    coordsLugar = { lat: Math.round(pos.coords.latitude * 1e6) / 1e6, lng: Math.round(pos.coords.longitude * 1e6) / 1e6 };
    t.textContent = `Localização salva (precisão de ~${fmtInt(pos.coords.accuracy)} m).`;
  }, (e) => {
    t.textContent = e.code === 1 ? 'Sem permissão de localização. Libere nas configurações do navegador ou digite o endereço.' : 'Não consegui a localização agora. Digite o endereço.';
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});
$('#form-lugar').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const nome = $('#lugar-nome').value.trim(), erro = $('#lugar-erro');
  if (!nome) { erro.textContent = 'Informe o nome do lugar.'; erro.hidden = false; return; }
  const dados = { tipo: $('#lugar-tipo').value, nome, endereco: $('#lugar-endereco').value.trim(), nota: $('#lugar-nota').value.trim(), estrelas: Number($('#lugar-estrelas').value) || 0,
    lat: coordsLugar ? coordsLugar.lat : null, lng: coordsLugar ? coordsLugar.lng : null };
  const id = $('#lugar-id').value, l = id && estado.lugares.find((x) => x.id === id);
  if (l) Object.assign(l, dados); else estado.lugares.push({ id: novoId(), ...dados, criado: Date.now() });
  salvar(); fecharFormLugar(); renderTudo();
});
$('#lista-lugares').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-editar-lugar]'))) abrirFormLugar(estado.lugares.find((x) => x.id === b.dataset.editarLugar));
  else if ((b = ev.target.closest('[data-remover-lugar]')) && pedeConfirmacao(b, 'Excluir?')) {
    estado.lugares = estado.lugares.filter((x) => x.id !== b.dataset.removerLugar); salvar(); renderTudo();
  }
});

/* ---------- Doença crônica: diabetes, doença renal, doença cardíaca ---------- */
// Referências: AAHA Diabetes Management Guidelines (2018); IRIS Staging of CKD (2023);
// frequência respiratória dormindo para cães e gatos com doença cardíaca (ACVIM 2019: acima de 30/min, avisar o veterinário).
const CRONICAS = {
  diabetes: {
    nome: 'Diabetes', ic: 'gota', principal: 'glicemia',
    campos: [
      { k: 'glicemia', rot: 'Glicemia', un: 'mg/dL', min: 10, max: 800, casas: 0 },
      { k: 'insulina', rot: 'Insulina aplicada', un: 'UI', min: 0, max: 80, casas: 1 },
      { k: 'agua', rot: 'Água em 24 h', un: 'ml', min: 0, max: 10000, casas: 0 },
    ],
    faixa: (p) => (p.especie === 'gato' ? { min: 80, max: 300 } : { min: 100, max: 250 }),
    nota: 'Faixa da curva glicêmica nas diretrizes da AAHA (2018): cães 100 a 250 mg/dL, gatos 80 a 300 mg/dL. O alvo do seu pet é o que o veterinário definir. Nunca mude a dose de insulina por conta própria.',
    alerta(r) {
      if (r.glicemia != null && r.glicemia < 60) return { nivel: 'atrasada', txt: 'Glicemia muito baixa (hipoglicemia): passe um pouco de mel ou xarope de glicose na gengiva (sem forçar a engolir) e procure o veterinário agora. Não aplique a próxima insulina sem falar com ele.' };
      if (r.glicemia != null && r.glicemia > 400) return { nivel: 'perto', txt: 'Glicemia muito alta: avise o veterinário. Não aumente a insulina por conta própria.' };
      return null;
    },
  },
  renal: {
    nome: 'Doença renal', ic: 'gota', principal: 'creatinina',
    campos: [
      { k: 'creatinina', rot: 'Creatinina', un: 'mg/dL', min: 0.1, max: 30, casas: 1 },
      { k: 'sdma', rot: 'SDMA', un: 'µg/dL', min: 1, max: 200, casas: 0 },
      { k: 'fosforo', rot: 'Fósforo', un: 'mg/dL', min: 0.5, max: 30, casas: 1 },
      { k: 'agua', rot: 'Água em 24 h', un: 'ml', min: 0, max: 10000, casas: 0 },
    ],
    faixa: (p) => ({ min: 0.5, max: p.especie === 'gato' ? 1.6 : 1.4 }),
    nota: 'Estágios da IRIS (2023), pela creatinina e pelo SDMA. O estágio de verdade é dado pelo veterinário, com o pet estável e hidratado e pelo menos dois exames.',
    alerta(r, p) {
      const kg = ultimoPesoKg(p);
      if (r.agua != null && kg && r.agua / kg > 100) return { nivel: 'perto', txt: `Bebeu ${fmtInt(r.agua / kg)} ml por kg em 24 h (acima de 100 ml/kg é muito): conte ao veterinário.` };
      return null;
    },
  },
  cardiaco: {
    nome: 'Doença cardíaca', ic: 'pulmao', principal: 'frpm',
    campos: [
      { k: 'frpm', rot: 'Respirações por minuto (dormindo)', un: 'rpm', min: 4, max: 150, casas: 0 },
    ],
    faixa: () => ({ min: 10, max: 30 }),
    nota: 'Conte as respirações com o pet dormindo ou bem relaxado (cada subida e descida do peito = 1). Abaixo de 30 por minuto é o esperado. Acima de 30 repetidas vezes, avise o veterinário: pode ser o primeiro sinal de líquido no pulmão.',
    alerta(r) {
      if (r.frpm != null && r.frpm >= 40) return { nivel: 'atrasada', txt: `${r.frpm} respirações por minuto em repouso: procure o veterinário hoje. Se a gengiva estiver roxa ou ele respirar de boca aberta, é emergência.` };
      if (r.frpm != null && r.frpm > 30) return { nivel: 'perto', txt: `${r.frpm} respirações por minuto em repouso (acima de 30): meça de novo daqui a pouco e, se continuar, ligue para o veterinário.` };
      return null;
    },
  },
};
function ultimoPesoKg(p) {
  const ps = estado.pesos.filter((r) => r.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
  return ps.length ? ps[ps.length - 1].kg : null;
}
const cronicasDoPet = (p) => (Array.isArray(p.cronicas) ? p.cronicas.filter((k) => CRONICAS[k]) : []);
function estagioIRIS(p, creat, sdma) {
  const gato = p.especie === 'gato';
  const porCreat = creat == null ? 0 : creat < (gato ? 1.6 : 1.4) ? 1 : creat <= 2.8 ? 2 : creat <= 5 ? 3 : 4;
  const porSdma = sdma == null ? 0 : sdma < 18 ? 1 : gato ? (sdma <= 25 ? 2 : sdma <= 38 ? 3 : 4) : (sdma <= 35 ? 2 : sdma <= 54 ? 3 : 4);
  return Math.max(porCreat, porSdma);
}
// Medições: as anotadas aqui e, para a doença renal, as dos exames lidos/salvos
function medicoesCronica(p, tipo) {
  const regs = estado.cronicos.filter((r) => r.petId === p.id && r.tipo === tipo).map((r) => ({ ...r }));
  if (tipo === 'renal') {
    for (const ex of estado.exames.filter((e) => e.petId === p.id)) {
      const v = {};
      for (const it of ex.itens || []) if (['creatinina', 'sdma', 'fosforo'].includes(it.chave) && Number.isFinite(it.valor)) v[it.chave] = it.valor;
      if (Object.keys(v).length) regs.push({ id: 'ex-' + ex.id, petId: p.id, tipo, data: ex.data, hora: '', ...v, doExame: true });
    }
  }
  return regs.sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
}
let contadorResp = null; // { fim, n, timer }
function renderCronica() {
  const p = petAtual(), box = $('#cron-conteudo');
  if (!p || !box) return;
  const ativas = cronicasDoPet(p);
  $('#cron-condicoes').innerHTML = Object.entries(CRONICAS).map(([k, c]) =>
    `<button type="button" class="btn pequeno${ativas.includes(k) ? ' primario' : ''}" aria-pressed="${ativas.includes(k)}" data-cronica="${k}">${ativas.includes(k) ? '✓ ' : ''}${c.nome}</button>`).join('');
  if (!ativas.length) { box.innerHTML = '<p class="vazio-texto">Toque numa condição acima para começar a acompanhar.</p>'; return; }
  // medição que está sendo digitada (mesmo pet): sobrevive ao redesenho da tela
  const digitado = {};
  if (box.dataset.pet === p.id) {
    box.querySelectorAll('[data-form-cron]').forEach((f) => {
      const k = f.dataset.formCron, v = {};
      f.querySelectorAll('[data-campo]').forEach((c) => { v[c.dataset.campo] = c.value; });
      if (CRONICAS[k].campos.some((x) => v[x.k])) digitado[k] = v;
    });
  }
  box.dataset.pet = p.id;
  box.innerHTML = ativas.map((k) => {
    const c = CRONICAS[k], regs = medicoesCronica(p, k);
    const princ = c.campos.find((x) => x.k === c.principal);
    const comPrinc = regs.filter((r) => r[c.principal] != null);
    const ult = comPrinc[comPrinc.length - 1];
    const al = regs.length ? c.alerta(regs[regs.length - 1], p) : null;
    let extra = '';
    if (k === 'renal') {
      const uc = [...regs].reverse().find((r) => r.creatinina != null), us = [...regs].reverse().find((r) => r.sdma != null);
      const est = estagioIRIS(p, uc?.creatinina, us?.sdma);
      if (est) extra = `<p><span class="selo ${est >= 3 ? 'atrasada' : est === 2 ? 'perto' : 'ok'}">Estágio IRIS ${est} (estimado)</span> pela ${[uc ? `creatinina ${fmtNum(uc.creatinina, 1)}` : '', us ? `SDMA ${fmtNum(us.sdma, 0)}` : ''].filter(Boolean).join(' e ')}.</p>`;
      const agua = [...regs].reverse().find((r) => r.agua != null), kg = ultimoPesoKg(p);
      if (agua && kg) extra += `<p class="nota">Água: ${fmtInt(agua.agua)} ml em 24 h = ${fmtInt(agua.agua / kg)} ml por kg (até ~60 é o comum; acima de 100 é muito).</p>`;
    }
    const f = c.faixa(p);
    return `<div class="cron-bloco" data-bloco-cron="${k}">
      <h3>${ic(c.ic)} ${c.nome}</h3>
      ${ult ? `<div class="meta-semana"><span class="meta-num">${fmtNum(ult[c.principal], princ.casas)}</span><span class="meta-de">${princ.un} · ${esc(princ.rot.toLowerCase())} em ${fmtData(ult.data)}${ult.hora ? ' ' + esc(ult.hora) : ''}</span></div>` : ''}
      ${al ? `<p class="${al.nivel === 'atrasada' ? 'urgente' : 'nota-raca'}">${ic(al.nivel === 'atrasada' ? 'urgente' : 'alerta')} ${esc(al.txt)}</p>` : ''}
      ${extra}
      <div class="grafico" id="graf-cron-${k}"></div>
      ${k === 'cardiaco' ? `<div class="contador-resp" id="contador-resp"><button type="button" class="btn" data-contar-resp>${ic('relogio')}Contar por 30 segundos</button></div>` : ''}
      <form class="form-cron" data-form-cron="${k}" novalidate>
        <div class="linha campos-cron">${c.campos.map((x) => `<label>${esc(x.rot)} (${x.un})<input type="text" inputmode="decimal" data-campo="${x.k}" placeholder="${x.k === c.principal ? 'obrigatório' : 'opcional'}"></label>`).join('')}</div>
        <div class="linha"><label>Data<input type="date" data-campo="data" value="${hojeISO()}" max="${hojeISO()}"></label><label>Hora<input type="time" data-campo="hora" value="${agoraHora()}"></label></div>
        <p class="erro" role="alert" hidden></p>
        <button type="submit" class="btn primario">Anotar medição</button>
      </form>
      ${regs.length ? `<details class="historico"><summary>Medições (${regs.length})</summary><ul class="lista">${[...regs].reverse().slice(0, 30).map((r) => `<li><div class="info"><div class="principal">${c.campos.filter((x) => r[x.k] != null).map((x) => `${esc(x.rot)}: ${fmtNum(r[x.k], x.casas)} ${x.un}`).join(' · ')}</div>
        <div class="secundario">${fmtData(r.data)}${r.hora ? ' ' + esc(r.hora) : ''}${r.doExame ? ' · do exame salvo' : ''}</div></div>${r.doExame ? '' : `<button type="button" class="btn pequeno perigo" data-remover-cron="${r.id}">Excluir</button>`}</li>`).join('')}</ul></details>` : ''}
      <p class="nota">${esc(c.nota)} Referência no gráfico: ${fmtNum(f.min, princ.casas)} a ${fmtNum(f.max, princ.casas)} ${princ.un}.</p>
    </div>`;
  }).join('');
  for (const [k, v] of Object.entries(digitado)) {
    box.querySelectorAll(`[data-form-cron="${k}"] [data-campo]`).forEach((c) => {
      if (c.type === 'time' || c.dataset.horaPropria) trocarCampoHora(c); // os menus de hora precisam existir antes do valor
      c.value = v[c.dataset.campo] || '';
    });
  }
  for (const k of ativas) {
    const c = CRONICAS[k], princ = c.campos.find((x) => x.k === c.principal);
    const pts = medicoesCronica(p, k).filter((r) => r[c.principal] != null).slice(-60).map((r) => ({ data: r.data, hora: r.hora, v: r[c.principal] }));
    graficoSimples($('#graf-cron-' + k), pts, { faixa: c.faixa(p), un: princ.un, casas: princ.casas, rotulo: princ.rot });
  }
}
$('#cron-condicoes').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-cronica]'), p = petAtual();
  if (!b || !p) return;
  const s = new Set(cronicasDoPet(p));
  if (s.has(b.dataset.cronica)) s.delete(b.dataset.cronica); else s.add(b.dataset.cronica);
  p.cronicas = [...s];
  salvar(); renderCronica();
});
$('#cartao-cronica').addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-form-cron]');
  if (!f) return;
  ev.preventDefault();
  const k = f.dataset.formCron, c = CRONICAS[k], p = petAtual(), erro = f.querySelector('.erro');
  const val = (nome) => f.querySelector(`[data-campo="${nome}"]`).value.trim();
  const reg = { id: novoId(), petId: p.id, tipo: k, data: val('data'), hora: val('hora'), criado: Date.now() };
  for (const x of c.campos) {
    const t = val(x.k);
    if (!t) continue;
    const n = lerDecimal(t);
    if (!(n >= x.min && n <= x.max)) { erro.textContent = `${x.rot}: use um número entre ${fmtNum(x.min, x.casas)} e ${fmtNum(x.max, x.casas)}.`; erro.hidden = false; return; }
    reg[x.k] = n;
  }
  if (!c.campos.some((x) => reg[x.k] != null)) { erro.textContent = 'Preencha pelo menos uma medição.'; erro.hidden = false; return; }
  if (!reg.data || reg.data > hojeISO()) { erro.textContent = 'Escolha uma data até hoje.'; erro.hidden = false; return; }
  estado.cronicos.push(reg);
  f.querySelectorAll('[data-campo]').forEach((x) => { x.value = ''; }); // já salvo: o formulário volta limpo
  salvar(); renderTudo();
});
$('#cartao-cronica').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-remover-cron]')) && pedeConfirmacao(b, 'Excluir?')) {
    estado.cronicos = estado.cronicos.filter((x) => x.id !== b.dataset.removerCron); salvar(); renderTudo();
  } else if (ev.target.closest('[data-contar-resp]')) {
    // 30 segundos: toque a cada respiração; o resultado (×2) vai para o campo
    clearInterval(contadorResp?.timer);
    contadorResp = { fim: Date.now() + 30000, n: 0 };
    const pinta = () => {
      const box = $('#contador-resp');
      if (!box) { clearInterval(contadorResp.timer); return; }
      const resta = Math.max(0, Math.ceil((contadorResp.fim - Date.now()) / 1000));
      box.innerHTML = resta ? `<button type="button" class="btn primario toque-resp" data-toque-resp>Toque a cada respiração<br><strong>${contadorResp.n}</strong></button><p class="nota">${resta} s</p>`
        : `<p>${contadorResp.n} em 30 s = <strong>${contadorResp.n * 2} por minuto</strong></p><button type="button" class="btn pequeno" data-contar-resp>Contar de novo</button>`;
      if (!resta) {
        clearInterval(contadorResp.timer);
        const campo = document.querySelector('[data-form-cron="cardiaco"] [data-campo="frpm"]');
        if (campo) { campo.value = String(contadorResp.n * 2); campo.focus(); }
      }
    };
    contadorResp.timer = setInterval(pinta, 250);
    pinta();
  } else if (ev.target.closest('[data-toque-resp]') && contadorResp && Date.now() < contadorResp.fim) {
    contadorResp.n++;
    if (navigator.vibrate) navigator.vibrate(8);
    const s = ev.target.closest('[data-toque-resp]').querySelector('strong');
    if (s) s.textContent = contadorResp.n;
  }
});

/* ---------- Triagem de sintomas: é emergência, é para hoje ou dá para observar? ---------- */
// Baseada nos sinais de alerta usados em pronto-atendimento veterinário (ex.: VECCS, AAHA, PDSA "when to call the vet").
// Não diagnostica: só ajuda a decidir a urgência.
const NIVEIS_TRIAGEM = ['obs', 'breve', 'hoje', 'emerg'];
const RESULTADO_TRIAGEM = {
  emerg: { titulo: 'Emergência: vá ao veterinário agora', cls: 'urgente', txt: 'Ligue para a clínica no caminho, para eles se prepararem. Não dê remédio nem comida e não espere melhorar.' },
  hoje: { titulo: 'Procure o veterinário hoje', cls: 'nota-raca', txt: 'Não é para esperar até amanhã. Ligue e marque para hoje; se piorar no caminho, vá direto ao pronto-atendimento.' },
  breve: { titulo: 'Marque uma consulta nos próximos 1 a 2 dias', cls: 'nota-raca', txt: 'Não parece urgente, mas precisa de avaliação. Se aparecer algum sinal de alerta, vá antes.' },
  obs: { titulo: 'Dá para observar em casa', cls: 'comparacao ok', txt: 'Acompanhe pelas próximas 24 horas. Se piorar ou aparecer algum sinal de alerta, procure o veterinário.' },
};
const ALARMES_TRIAGEM = [
  'Respira com dificuldade, de boca aberta (gato) ou faz barulho para respirar',
  'Gengiva ou língua pálida, branca, azulada ou roxa',
  'Convulsão, desmaio, ou não consegue ficar em pé',
  'Sangramento que não para em 5 minutos',
  'Barriga inchada e dura, com ânsia de vômito sem conseguir vomitar',
  'Comeu ou lambeu algo tóxico (remédio de gente, veneno, chocolate, uva, xilitol, lírio para gato)',
  'Foi atropelado, caiu de altura ou levou mordida funda',
  'Faz força para fazer xixi e não sai nada (principalmente gato macho)',
  'Vômito ou diarreia com muito sangue',
  'Muito ofegante e quente depois de calor ou exercício (insolação)',
  'Em trabalho de parto, fazendo força há mais de 30 minutos sem nascer filhote',
  'Dor forte: grita ao ser tocado, fica encolhido ou não deixa encostar',
];
// Cada pergunta: [texto, [[resposta, nível], ...]]. Algumas dependem da espécie.
const TRIAGEM = {
  vomito: { nome: 'Vômito', sintoma: 'vomito', perguntas: (p) => [
    ['Quantas vezes vomitou nas últimas 24 horas?', [['1 ou 2', 'obs'], ['3 ou mais', 'hoje']]],
    ['Consegue beber água sem vomitar?', [['Sim', 'obs'], ['Não', 'hoje']]],
    ['Tem sangue (vermelho ou parecendo borra de café)?', [['Não', 'obs'], ['Sim', 'hoje']]],
    ['Pode ter engolido algo (brinquedo, osso, pano, meia, linha)?', [['Não', 'obs'], ['Sim', 'hoje']]],
    ['Está com energia normal?', [['Sim', 'obs'], ['Mais parado que o normal', 'breve'], ['Muito abatido', 'hoje']]],
  ], observar: 'Deixe água fresca à vontade, em pouca quantidade de cada vez. Na próxima refeição, ofereça uma porção menor. Não dê remédio de gente. Vá ao veterinário se vomitar de novo várias vezes, parar de beber água ou ficar abatido.' },
  diarreia: { nome: 'Diarreia', sintoma: 'diarreia', perguntas: () => [
    ['Tem sangue, ou as fezes estão pretas como piche?', [['Não', 'obs'], ['Um pouco de sangue vivo', 'breve'], ['Pretas como piche', 'hoje']]],
    ['Está vomitando também?', [['Não', 'obs'], ['Sim', 'hoje']]],
    ['Está comendo e com energia normal?', [['Sim', 'obs'], ['Não', 'hoje']]],
    ['Há quanto tempo está com diarreia?', [['Menos de 24 horas', 'obs'], ['1 a 2 dias', 'breve'], ['Mais de 2 dias', 'hoje']]],
  ], observar: 'Mantenha água fresca sempre. Ofereça porções menores. Fique de olho na cor das fezes e no ânimo. Vá ao veterinário se passar de 2 dias, aparecer sangue, vômito ou apatia.' },
  apetite: { nome: 'Não quer comer', sintoma: 'apetite', perguntas: (p) => [
    ['Há quanto tempo não come?', p.especie === 'gato'
      ? [['Pulou uma refeição', 'obs'], ['Quase 1 dia', 'breve'], ['Mais de 1 dia', 'hoje']]
      : [['Pulou uma refeição', 'obs'], ['1 a 2 dias', 'breve'], ['Mais de 2 dias', 'hoje']]],
    ['Está bebendo água?', [['Sim', 'obs'], ['Não', 'hoje']]],
    ['Tem vômito, diarreia, barriga dolorida ou apatia junto?', [['Não', 'obs'], ['Sim', 'hoje']]],
  ], observar: 'Ofereça a comida de sempre em horário normal, sem trocar de ração agora. Gato sem comer por mais de 1 dia corre risco de problema no fígado: não espere. Cão: procure o veterinário se passar de 2 dias.' },
  mancando: { nome: 'Mancando', sintoma: 'mancando', perguntas: () => [
    ['Apoia a pata no chão?', [['Sim, manca pouco', 'obs'], ['Apoia pouco', 'breve'], ['Não apoia nada', 'hoje']]],
    ['Tem inchaço, ferida, ou o osso parece torto?', [['Não', 'obs'], ['Inchaço ou ferida', 'hoje'], ['Osso torto / fora do lugar', 'emerg']]],
    ['Chora ou reage quando você toca?', [['Não', 'obs'], ['Sim', 'breve']]],
    ['Há quanto tempo?', [['Até 2 dias', 'obs'], ['Mais de 2 dias', 'breve']]],
  ], observar: 'Repouso: sem correr, pular ou subir escada, passeios curtos na guia. Olhe entre os dedos e as unhas (espinho, corte). Não dê remédio de gente para dor (é tóxico). Se não melhorar em 1 a 2 dias, consulta.' },
  coceira: { nome: 'Coceira ou pele', sintoma: 'coceira', perguntas: () => [
    ['O rosto, focinho ou os olhos incharam de repente, ou apareceram placas pelo corpo?', [['Não', 'obs'], ['Sim', 'hoje']]],
    ['Tem ferida aberta, sangramento, pus ou cheiro ruim?', [['Não', 'obs'], ['Sim', 'breve']]],
    ['Está se coçando a ponto de não dormir ou se machucar?', [['Não', 'obs'], ['Sim', 'breve']]],
  ], observar: 'Confira pulgas e carrapatos e se o antipulgas está em dia. Evite banhos seguidos. Se passar de uma semana ou piorar, consulta.' },
  olho: { nome: 'Olho', sintoma: 'olho', perguntas: () => [
    ['O olho mudou de cor (azulado, branco, com sangue dentro) ou parece saltado?', [['Não', 'obs'], ['Sim', 'emerg']]],
    ['Está fechado, piscando muito ou com dor?', [['Não', 'obs'], ['Sim', 'hoje']]],
    ['Tem secreção?', [['Não ou transparente', 'obs'], ['Amarela ou verde', 'breve']]],
  ], observar: 'Limpe com gaze e soro fisiológico, de dentro para fora. Não use colírio de gente. Olho com dor ou fechado não espera: consulta no mesmo dia.' },
  respiracao: { nome: 'Tosse ou espirros', sintoma: 'tosse', perguntas: (p) => [
    ['Está comendo e com energia normal?', [['Sim', 'obs'], ['Não', 'hoje']]],
    ['Tem doença do coração, ou é filhote ou idoso?', [['Não', 'obs'], ['Sim', 'hoje']]],
    ['Há quanto tempo?', [['Menos de 3 dias', 'obs'], ['3 dias ou mais', 'breve']]],
    ['Secreção no nariz amarela, verde ou com sangue?', [['Não', 'obs'], ['Sim', 'breve']]],
    ...(p.especie === 'gato' ? [['Está respirando de boca aberta em algum momento?', [['Não', 'obs'], ['Sim', 'emerg']]]] : []),
  ], observar: 'Evite fumaça, perfume e coleira apertada (use peitoral). Conte as respirações dormindo: acima de 30 por minuto, consulta no mesmo dia.' },
  xixi: { nome: 'Xixi', sintoma: 'xixi', perguntas: (p) => [
    ['Faz força e sai pouco ou nada?', [['Não', 'obs'], ['Sim', p.especie === 'gato' || p.sexo === 'macho' ? 'emerg' : 'hoje']]],
    ['Tem sangue ou faz muitas vezes, pouquinho de cada vez?', [['Não', 'obs'], ['Sim', p.especie === 'gato' ? 'hoje' : 'breve']]],
    ['Está bebendo e fazendo muito mais xixi que o normal?', [['Não', 'obs'], ['Sim', 'breve']]],
  ], observar: 'Anote quantas vezes faz xixi e a cor. Deixe água fresca à vontade. Gato macho fazendo força sem sair xixi é emergência.' },
  apatia: { nome: 'Abatido / parado', sintoma: 'apatia', perguntas: () => [
    ['Consegue andar e responde quando você chama?', [['Sim', 'obs'], ['Pouco', 'hoje'], ['Não', 'emerg']]],
    ['A gengiva está rosada como sempre?', [['Sim', 'obs'], ['Pálida, branca ou amarelada', 'emerg']]],
    ['Está comendo?', [['Sim', 'obs'], ['Não', 'breve']]],
    ['Há quanto tempo está assim?', [['Menos de 1 dia', 'obs'], ['Mais de 1 dia', 'breve']]],
  ], observar: 'Deixe num lugar calmo, com água. Observe se come, bebe, faz xixi e cocô. Se piorar ou passar de 1 dia, consulta.' },
  outro: { nome: 'Outra coisa', sintoma: 'outro', perguntas: () => [
    ['Como ele está?', [['Bem disposto, só algo diferente', 'obs'], ['Piorando aos poucos', 'breve'], ['Piorando rápido ou muito estranho', 'hoje']]],
  ], observar: 'Anote o que viu (com foto ou vídeo, se der) e o horário: ajuda muito na consulta.' },
};
let triagem = null; // { passo: 'inicio' | 'alarmes' | 'sintoma' | 'perguntas' | 'resultado', alarmes: [], sintoma, i, respostas: [] }
function nivelMax(a, b) { return NIVEIS_TRIAGEM.indexOf(a) >= NIVEIS_TRIAGEM.indexOf(b) ? a : b; }
function contatosUrgencia() {
  const cs = estado.contatos.filter((c) => c.tipo === 'emergencia' || c.tipo === 'veterinario' || c.tipo === 'clinica').sort((a, b) => (a.tipo === 'emergencia' ? -1 : 0) - (b.tipo === 'emergencia' ? -1 : 0));
  const ls = estado.lugares ? estado.lugares.filter((l) => l.tipo === 'emergencia' || l.tipo === 'veterinario') : [];
  return (cs.length || ls.length) ? `<div class="contatos-triagem">${cs.slice(0, 3).map((c) => { const lig = numeroLigar(c.tel); return lig.replace("+", "").length >= 8 ? `<a class="btn primario" href="tel:${lig}">${ic('celular')}Ligar: ${esc(c.nome)}</a>` : ''; }).join('')}
    ${ls.slice(0, 2).map((l) => `<a class="btn" href="${esc(linkMapa(l))}" target="_blank" rel="noopener">${ic('alvo')}Mapa: ${esc(l.nome)}</a>`).join('')}</div>`
    : '<p class="nota">Dica: cadastre o veterinário e uma emergência 24 h em Contatos (Início) para ligar daqui com um toque.</p>';
}
function renderTriagem() {
  const box = $('#triagem-conteudo'), p = petAtual();
  if (!box || !p) return;
  if (triagem && triagem.petId !== p.id) triagem = null; // trocou de pet: as perguntas mudam (gato tem uma a mais)
  const t = triagem;
  if (!t || t.passo === 'inicio') {
    box.innerHTML = `<p class="intro">Responda algumas perguntas para saber se ${esc(p.nome)} precisa ir ao veterinário agora, hoje ou se dá para observar. Não substitui o veterinário: na dúvida, ligue.</p>
      <button type="button" class="btn primario" data-triagem="comecar">Começar triagem</button>`;
    return;
  }
  if (t.passo === 'alarmes') {
    box.innerHTML = `<h3>Algum destes sinais agora?</h3>
      <ul class="checklist">${ALARMES_TRIAGEM.map((a, i) => `<li><label><input type="checkbox" data-alarme="${i}"${t.alarmes.includes(i) ? ' checked' : ''}><span>${esc(a)}</span></label></li>`).join('')}</ul>
      <div class="linha-botoes"><button type="button" class="btn primario" data-triagem="alarmes-ok">Continuar</button><button type="button" class="btn" data-triagem="cancelar">Cancelar</button></div>`;
    return;
  }
  if (t.passo === 'sintoma') {
    box.innerHTML = `<h3>O que está acontecendo?</h3><div class="opcoes-triagem">${Object.entries(TRIAGEM).map(([k, x]) => `<button type="button" class="btn" data-sintoma-triagem="${k}">${esc(x.nome)}</button>`).join('')}</div>
      <button type="button" class="btn pequeno" data-triagem="cancelar" style="margin-top:8px">Cancelar</button>`;
    return;
  }
  if (t.passo === 'perguntas') {
    const qs = TRIAGEM[t.sintoma].perguntas(p), [q, ops] = qs[t.i];
    box.innerHTML = `<p class="delta">${esc(TRIAGEM[t.sintoma].nome)} · pergunta ${t.i + 1} de ${qs.length}</p><h3>${esc(q)}</h3>
      <div class="opcoes-triagem">${ops.map(([r], j) => `<button type="button" class="btn" data-resposta="${j}">${esc(r)}</button>`).join('')}</div>
      <button type="button" class="btn pequeno" data-triagem="voltar" style="margin-top:8px">Voltar</button>`;
    return;
  }
  // resultado
  const r = RESULTADO_TRIAGEM[t.nivel];
  const meses = idadeEmMeses(p.nascimento);
  box.innerHTML = `<div class="resultado-triagem ${t.nivel}"><p class="${r.cls}"><strong>${r.titulo}</strong><br>${esc(r.txt)}</p>
    ${t.motivos.length ? `<p class="nota">Por causa de: ${t.motivos.map(esc).join('; ')}.</p>` : ''}
    ${t.ajuste ? `<p class="nota">${esc(t.ajuste)}</p>` : ''}
    ${t.nivel === 'obs' && t.sintoma ? `<p>${esc(TRIAGEM[t.sintoma].observar)}</p>` : ''}
    ${t.nivel !== 'obs' ? contatosUrgencia() : ''}
    <div class="linha-botoes" style="margin-top:10px">${t.sintoma ? '<button type="button" class="btn pequeno" data-triagem="registrar">Registrar no diário</button>' : ''}<button type="button" class="btn pequeno" data-triagem="cancelar">Recomeçar</button></div>
    <p class="nota">Triagem geral, não é diagnóstico${meses !== null && meses < 6 ? '; filhotes pioram rápido' : ''}. Na dúvida, ligue para o veterinário.</p></div>`;
}
$('#cartao-triagem').addEventListener('click', (ev) => {
  const p = petAtual();
  if (!p) return;
  if (triagem && triagem.petId !== p.id) triagem = null;
  let b;
  if ((b = ev.target.closest('[data-triagem]'))) {
    const a = b.dataset.triagem;
    if (a === 'comecar') triagem = { petId: p.id, passo: 'alarmes', alarmes: [], respostas: [], motivos: [] };
    else if (a === 'cancelar') triagem = null;
    else if (a === 'alarmes-ok') {
      if (triagem.alarmes.length) triagem = { ...triagem, passo: 'resultado', nivel: 'emerg', sintoma: '', motivos: triagem.alarmes.map((i) => ALARMES_TRIAGEM[i].toLowerCase()) };
      else triagem.passo = 'sintoma';
    } else if (a === 'voltar') {
      if (triagem.i > 0) { triagem.i--; triagem.respostas.pop(); } else triagem.passo = 'sintoma';
    } else if (a === 'registrar') {
      const nomes = { emerg: 'emergência', hoje: 'veterinário hoje', breve: 'consulta em 1 a 2 dias', obs: 'observar em casa' };
      estado.sintomas.push({ id: novoId(), petId: p.id, tipo: TRIAGEM[triagem.sintoma].sintoma, outroNome: triagem.sintoma === 'outro' ? 'Avaliado na triagem' : '', fotoId: '', data: hojeISO(), hora: agoraHora(), intensidade: triagem.nivel === 'obs' ? 'leve' : triagem.nivel === 'breve' ? 'moderada' : 'forte',
        obs: `Triagem: ${nomes[triagem.nivel]}. ${triagem.motivos.join('; ')}`.slice(0, 300), criado: Date.now() });
      salvar(); triagem = null; renderTudo();
      $('#cartao-triagem').insertAdjacentHTML('beforeend', '<p class="leitura-status ok-leitura" id="triagem-ok">Registrado nos sintomas ✓</p>');
      setTimeout(() => $('#triagem-ok')?.remove(), 4000);
      return;
    }
    renderTriagem();
    $('#cartao-triagem').scrollIntoView({ block: 'nearest' });
    return;
  }
  if ((b = ev.target.closest('[data-sintoma-triagem]'))) {
    triagem = { ...triagem, passo: 'perguntas', sintoma: b.dataset.sintomaTriagem, i: 0, respostas: [], motivos: [] };
    renderTriagem();
    return;
  }
  if ((b = ev.target.closest('[data-resposta]'))) {
    const qs = TRIAGEM[triagem.sintoma].perguntas(p);
    triagem.respostas.push(Number(b.dataset.resposta));
    triagem.i++;
    if (triagem.i >= qs.length) {
      let nivel = 'obs';
      const motivos = [];
      qs.forEach(([q, ops], k) => {
        const [r, n] = ops[triagem.respostas[k]];
        if (n !== 'obs') motivos.push(`${q.replace(/\?$/, '').toLowerCase()} — ${r.toLowerCase()}`);
        nivel = nivelMax(nivel, n);
      });
      // Filhote, idoso ou doença crônica: um degrau mais cuidadoso quando o caso seria só observar
      const meses = idadeEmMeses(p.nascimento);
      const fragil = (meses !== null && (meses < 6 || meses >= (p.especie === 'gato' ? 132 : 96))) || cronicasDoPet(p).length || estado.doencas.some((d) => d.petId === p.id && d.situacao !== 'curada');
      let ajuste = '';
      if (fragil && nivel === 'obs') { nivel = 'breve'; ajuste = meses !== null && meses < 6 ? 'Filhote: subimos um nível, porque filhotes desidratam e pioram rápido.' : 'Por ser idoso ou ter doença em acompanhamento, subimos um nível.'; }
      triagem = { ...triagem, passo: 'resultado', nivel, motivos, ajuste };
    }
    renderTriagem();
  }
});
$('#cartao-triagem').addEventListener('change', (ev) => {
  const c = ev.target.closest('[data-alarme]');
  if (!c || !triagem) return;
  const i = Number(c.dataset.alarme);
  triagem.alarmes = c.checked ? [...new Set([...triagem.alarmes, i])] : triagem.alarmes.filter((x) => x !== i);
});

/* ---------- Remédios: o que é, cuidados, combinações e conferência da dose ---------- */
// Faixas de dose por administração (mg por kg) das referências veterinárias usuais (Plumb's Veterinary Drug Handbook).
// O app NÃO calcula dose: só confere a que o veterinário receitou e avisa quando foge muito do usual.
const REMEDIOS_VET = [
  { n: 'Meloxicam', re: /meloxicam|maxicam|metacam|movatec|loxicom/, classe: 'Anti-inflamatório (AINE)', aine: true, dose: { cao: [0.1, 0.2], gato: [0.02, 0.05] },
    efeitos: 'vômito, diarreia, fezes escuras, falta de apetite', cuidados: 'Dar com comida. Não juntar com outro anti-inflamatório nem com corticoide. Cuidado com doença renal. Em gatos, só pelo tempo exato receitado.' },
  { n: 'Carprofeno', re: /carprofen|rimadyl|carprodyl|carproflan/, classe: 'Anti-inflamatório (AINE)', aine: true, dose: { cao: [2.2, 4.4] }, soCao: true,
    efeitos: 'vômito, diarreia, fezes escuras, falta de apetite', cuidados: 'Dar com comida. Não juntar com outro anti-inflamatório nem corticoide. Não é indicado para uso repetido em gatos.' },
  { n: 'Firocoxibe', re: /firocox|previcox/, classe: 'Anti-inflamatório (AINE)', aine: true, dose: { cao: [5, 5] }, soCao: true,
    efeitos: 'vômito, diarreia, fezes escuras', cuidados: 'Não juntar com outro anti-inflamatório nem corticoide.' },
  { n: 'Robenacoxibe', re: /robenacox|onsior/, classe: 'Anti-inflamatório (AINE)', aine: true, dose: { cao: [1, 2], gato: [1, 2] },
    efeitos: 'vômito, diarreia', cuidados: 'Não juntar com outro anti-inflamatório nem corticoide.' },
  { n: 'Cetoprofeno', re: /cetoprofen|ketoprofen|ketofen/, classe: 'Anti-inflamatório (AINE)', aine: true, dose: { cao: [1, 1], gato: [1, 1] },
    efeitos: 'vômito, diarreia', cuidados: 'Uso curto. Não juntar com outro anti-inflamatório nem corticoide.' },
  { n: 'Prednisolona / prednisona', re: /predniso|prediderm|meticorten|prelone/, classe: 'Corticoide', cortico: true, dose: { cao: [0.5, 2], gato: [1, 2] },
    efeitos: 'mais sede, mais xixi e mais fome; ofegar', cuidados: 'Não parar de repente depois de vários dias: o veterinário diz como reduzir. Não juntar com anti-inflamatório (AINE).' },
  { n: 'Dexametasona', re: /dexametason|azium|decadron/, classe: 'Corticoide', cortico: true,
    efeitos: 'mais sede, mais xixi e mais fome', cuidados: 'Não juntar com anti-inflamatório (AINE). Não parar de repente depois de uso longo.' },
  { n: 'Amoxicilina + clavulanato', re: /amoxicilina|clavulan|synulox|clavamox|agemoxi/, classe: 'Antibiótico',
    efeitos: 'vômito, diarreia, falta de apetite', cuidados: 'Dar até o fim, mesmo que melhore antes. Com comida incomoda menos o estômago.' },
  { n: 'Cefalexina', re: /cefalexin|rilexine|celesporin|keflex/, classe: 'Antibiótico',
    efeitos: 'vômito, diarreia', cuidados: 'Dar até o fim, mesmo que melhore antes.' },
  { n: 'Metronidazol', re: /metronidaz|flagyl|giardicid/, classe: 'Antibiótico / antiprotozoário', dose: { cao: [7.5, 25], gato: [7.5, 25] },
    efeitos: 'gosto amargo (baba), vômito; em dose alta, andar cambaleante', cuidados: 'Cambalear, tremer ou olhar "dançando" é sinal de excesso: pare e ligue para o veterinário.' },
  { n: 'Doxiciclina', re: /doxicicl|doxifin|vibramicina/, classe: 'Antibiótico', dose: { cao: [5, 10], gato: [5, 10] },
    efeitos: 'vômito, falta de apetite', cuidados: 'Em gatos, dê água ou um petisco logo depois do comprimido: se ficar parado no esôfago, machuca.' },
  { n: 'Enrofloxacino', re: /enrofloxac|baytril|zelotril|flotril/, classe: 'Antibiótico', dose: { cao: [5, 20], gato: [5, 5] },
    efeitos: 'vômito, falta de apetite', cuidados: 'Em gatos, acima de 5 mg/kg por dia pode causar cegueira. Evitar em filhotes de cães em crescimento.' },
  { n: 'Dipirona (metamizol)', re: /dipiron|metamizol|novalgin/, classe: 'Analgésico e antitérmico',
    efeitos: 'baba (gosto amargo), vômito', cuidados: 'Só a dose receitada, principalmente em gatos.' },
  { n: 'Tramadol', re: /tramadol|tramal|cronidor/, classe: 'Analgésico (opioide)',
    efeitos: 'sonolência, baba, prisão de ventre', cuidados: 'Muito amargo para gatos. Não juntar com certos antidepressivos sem orientação.' },
  { n: 'Gabapentina', re: /gabapentin|neurontin/, classe: 'Analgésico (dor de nervo) / calmante',
    efeitos: 'sonolência, andar desequilibrado', cuidados: 'Não use o xarope de farmácia humana: alguns têm xilitol, que é tóxico para cães.' },
  { n: 'Omeprazol', re: /omeprazol|gaviz|peprazol/, classe: 'Protetor gástrico',
    efeitos: 'raros', cuidados: 'Dar antes da refeição.' },
  { n: 'Ondansetrona', re: /ondansetron|vonau|zofran/, classe: 'Antivômito', efeitos: 'prisão de ventre', cuidados: '' },
  { n: 'Maropitant', re: /maropitant|cerenia/, classe: 'Antivômito / enjoo', dose: { cao: [1, 8], gato: [1, 1] }, efeitos: 'baba, sonolência', cuidados: 'Para enjoo de viagem a dose é diferente da de vômito: siga a receita.' },
  { n: 'Furosemida', re: /furosemid|lasix|zalix/, classe: 'Diurético',
    efeitos: 'muito xixi, sede; desidratação', cuidados: 'Água fresca sempre à vontade. Fraqueza ou nada de xixi: ligue para o veterinário.' },
  { n: 'Pimobendan', re: /pimoben|vetmedin|cardisure/, classe: 'Remédio do coração', efeitos: 'falta de apetite, diarreia', cuidados: 'Dar 1 hora antes da comida. Não parar sem orientação.' },
  { n: 'Enalapril / benazepril', re: /enalapril|benazepril|fortekor|lotensin|renitec/, classe: 'Remédio do coração e dos rins', dose: { cao: [0.25, 0.5] }, efeitos: 'fraqueza, falta de apetite', cuidados: 'O veterinário costuma pedir exame de rim depois de começar.' },
  { n: 'Fenobarbital', re: /fenobarbit|gardenal/, classe: 'Anticonvulsivante',
    efeitos: 'sonolência e desequilíbrio nas primeiras semanas, fome, sede', cuidados: 'Nunca parar de repente (pode causar convulsão). Exames de sangue de controle.' },
  { n: 'Levotiroxina', re: /levotirox|puran|synthroid|euthyrox|soloxine/, classe: 'Hormônio da tireoide', dose: { cao: [0.02, 0.02] }, efeitos: 'agitação, sede, perda de peso se a dose estiver alta', cuidados: 'Mesmo horário todo dia.' },
  { n: 'Oclacitinib', re: /oclacitin|apoquel/, classe: 'Antialérgico (coceira)', soCao: true, efeitos: 'vômito, diarreia', cuidados: 'Não indicado para cães com menos de 12 meses.' },
  { n: 'Cetirizina', re: /cetirizin|zyrtec/, classe: 'Antialérgico', efeitos: 'sonolência', cuidados: 'Não use versões com descongestionante (pseudoefedrina): são tóxicas.' },
  { n: 'Ivermectina', re: /ivermectin|ivomec|revectina|mectimax/, classe: 'Antiparasitário', efeitos: 'tremores, desequilíbrio, pupilas dilatadas (sinais de intoxicação)', cuidados: 'Raças com o gene MDR1 (collie, border collie, pastor australiano, pastor de shetland, old english) podem se intoxicar: só com orientação do veterinário.', mdr1: true },
  { n: 'Insulina', re: /insulin|caninsulin|vetsulin|lantus|glargin|nph|humulin/, classe: 'Hormônio (diabetes)', efeitos: 'glicemia baixa: fraqueza, tremor, andar cambaleando, convulsão', cuidados: 'Só aplicar depois de comer. Use a seringa certa (U-40 ou U-100) para a insulina. Nunca mude a dose sozinho.' },
];
// Remédios de gente e produtos que intoxicam (alerta forte)
const PERIGOSOS = [
  { re: /paracetamol|tylenol|acetaminofen|dorflex|cimegripe|resfenol|tandrilax/, txt: 'Paracetamol pode matar um gato com um único comprimido; em cães só é seguro na dose indicada pelo veterinário. Em gatos, sinais podem aparecer com cerca de 10 mg/kg; em cães, com mais de 100 mg/kg. O antídoto (N-acetilcisteína) só o veterinário pode dar.', esp: ['cao', 'gato'] },
  { re: /ibuprofen|advil|alivium|buscofem/, txt: 'Ibuprofeno tem margem de segurança estreita: causa úlcera no estômago e lesão nos rins. Gatos são mais sensíveis que cães (intoxicação com cerca de metade da dose que causa problema no cão). Não dê sem orientação do veterinário. Fonte: Manual Veterinário MSD.', esp: ['cao', 'gato'] },
  { re: /naproxen|flanax/, txt: 'Naproxeno já causou sangramento no intestino em cães: fezes pretas, vômitos frequentes, dor na barriga, fraqueza, gengiva pálida. Gatos podem ser ainda mais sensíveis. Fonte: Manual Veterinário MSD.', esp: ['cao', 'gato'] },
  { re: /diclofenac|cataflam|voltaren/, txt: 'Diclofenaco de farmácia humana é perigoso para cães e gatos (úlcera e lesão renal).', esp: ['cao', 'gato'] },
  { re: /nimesulid|nisulid/, txt: 'Nimesulida de farmácia humana não é segura para cães e gatos.', esp: ['cao', 'gato'] },
  { re: /\baas\b|aspirina|acido acetilsalicilico|melhoral/, txt: 'Aspirina (AAS): doses altas podem matar gatos. Cães toleram melhor, mas o uso prolongado causa úlcera no estômago. Intoxicação causa apatia, febre, respiração rápida e convulsões. Fonte: Manual Veterinário MSD.', esp: ['gato'] },
  { re: /permetrin|advantix|pulvex|scalibor|seresto cao|frontline tri.?act/, txt: 'Produto com permetrina (ou feito para cães): gatos são muito sensíveis à permetrina, e antipulgas de cão aplicado em gato pode matar. Piretroides podem causar salivação, tremores, incoordenação e, em casos graves, convulsões e morte. Em caso de suspeita, procure o veterinário. Fonte: Manual Veterinário MSD (inseticidas).', esp: ['gato'] },
  { re: /pseudoefedrin|descongestion|claritin d|allegra d/, txt: 'Descongestionante (pseudoefedrina) intoxica cães e gatos.', esp: ['cao', 'gato'] },
  { re: /xilitol|xylitol/, txt: 'Xilitol causa queda forte de açúcar no sangue e lesão no fígado em cães.', esp: ['cao'] },
  { re: /\bzinco\b|oxido de zinco|hipogl/, txt: 'Pomadas com óxido de zinco (como as de assadura) causam problema se o pet lamber em grande quantidade. Use só o que o veterinário indicar.', esp: ['cao', 'gato'] },
];
const RACAS_MDR1 = /collie|pastor australiano|australian shepherd|shetland|sheltie|old english|pastor ingles|pastor branco suico|whippet de pelo longo/;
function infoRemedio(nome) { const t = normalizar(nome); return t ? REMEDIOS_VET.find((r) => r.re.test(t)) || null : null; }
function perigoRemedio(nome, p) { const t = normalizar(nome); return t ? PERIGOSOS.find((x) => x.re.test(t) && x.esp.includes(p.especie)) || null : null; }
// mg por dose a partir do texto ("1/2 comprimido de 5 mg", "2,5 mg", "1 comp 50mg")
function mgDaDose(txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ').trim();
  if (/mg\s*\/\s*(kg|ml)/.test(t)) return null; // "10 mg/kg" ou "50 mg/ml" não dizem a quantidade da dose
  const mg = /(\d+(?:\.\d+)?)\s*mg\b/.exec(t);
  if (!mg) return null;
  let mult = 1;
  const q = /^(?:dar\s+)?(1 e meio|um quarto|\d+\s*\/\s*\d+|\d+(?:\.\d+)?|meio|meia|metade)\s*(?:de\s+)?(?:comprimidos?|comp|cp|capsulas?|caps|tabletes?)/.exec(t);
  if (q) {
    const v = q[1].replace(/\s/g, '');
    mult = v === '1emeio' ? 1.5 : v === 'umquarto' ? 0.25 : /meio|meia|metade/.test(v) ? 0.5 : v.includes('/') ? Number(v.split('/')[0]) / Number(v.split('/')[1]) : Number(v);
  }
  const r = Number(mg[1]) * mult;
  return r > 0 && r < 100000 ? r : null;
}
function conferirDose(r, p) {
  const info = infoRemedio(r.nome);
  if (!info || !info.dose || !info.dose[p.especie]) return null;
  const mg = mgDaDose(r.dose);
  const ps = estado.pesos.filter((x) => x.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
  const ult = ps[ps.length - 1];
  if (!mg || !ult || diasEntre(ult.data, hojeISO()) > 180) return null;
  const mgkg = mg / ult.kg, [lo, hi] = info.dose[p.especie];
  const fora = mgkg > hi * 1.25 ? 'acima' : mgkg < lo * 0.6 ? 'abaixo' : '';
  return { info, mg, mgkg, lo, hi, fora, kg: ult.kg };
}
function htmlInfoRemedio(nome, dose, p, outros = []) {
  const info = infoRemedio(nome), perigo = perigoRemedio(nome, p);
  const partes = [];
  if (perigo) partes.push(`<p class="urgente">${ic('urgente')} ${esc(perigo.txt)} Não dê sem falar com o veterinário. Se já deu, ligue agora.</p>`);
  if (info) {
    partes.push(`<p><strong>${esc(info.n)}</strong> · ${esc(info.classe)}</p>`);
    if (info.soCao && p.especie === 'gato') partes.push(`<p class="nota-raca">${ic('alerta')} Remédio feito para cães. Confirme com o veterinário se é para o gato.</p>`);
    if (info.mdr1 && p.especie === 'cao' && RACAS_MDR1.test(normalizar(p.raca))) partes.push(`<p class="urgente">${ic('urgente')} ${esc(p.raca)} pode ter o gene MDR1: ivermectina pode intoxicar. Só com orientação do veterinário.</p>`);
    const c = conferirDose({ nome, dose }, p);
    if (c) partes.push(c.fora
      ? `<p class="nota-raca">${ic('alerta')} ${fmtNum(c.mg, c.mg % 1 ? 2 : 0)} mg para ${fmtKg(c.kg)} = ${fmtNum(c.mgkg, 2)} mg/kg, ${c.fora} da faixa usual de referência veterinária (Plumb's: ${fmtNum(c.lo, 2)} a ${fmtNum(c.hi, 2)} mg/kg por dose). Pode ser intencional: confirme com o veterinário antes de dar.</p>`
      : `<p class="nota">Dose: ${fmtNum(c.mgkg, 2)} mg/kg, dentro da faixa usual de referência veterinária (Plumb's).</p>`);
    const juntos = outros.map((o) => infoRemedio(o.nome)).filter(Boolean);
    if ((info.aine && juntos.some((o) => o.aine && o.n !== info.n)) || (info.aine && juntos.some((o) => o.cortico)) || (info.cortico && juntos.some((o) => o.aine)))
      partes.push(`<p class="urgente">${ic('urgente')} Junto com outro anti-inflamatório ou corticoide em uso: a combinação aumenta muito o risco de úlcera. Confirme com o veterinário.</p>`);
    partes.push(`<p class="nota"><strong>Efeitos comuns:</strong> ${esc(info.efeitos)}.${info.cuidados ? ` <strong>Cuidados:</strong> ${esc(info.cuidados)}` : ''}</p>`);
  }
  return partes.join('');
}
function atualizarInfoRemedio() {
  const p = petAtual(), box = $('#remedio-info');
  if (!p || !box) return;
  const id = $('#remedio-id').value;
  const outros = estado.remedios.filter((r) => r.petId === p.id && r.id !== id && remedioAtivo(r));
  const h = htmlInfoRemedio($('#remedio-nome').value, $('#remedio-dose').value, p, outros);
  box.innerHTML = h;
  box.hidden = !h;
}
for (const sel of ['#remedio-nome', '#remedio-dose']) $(sel).addEventListener('input', atualizarInfoRemedio);
document.addEventListener('click', (ev) => { if (ev.target.closest('[data-editar-remedio], #btn-cancelar-remedio')) setTimeout(atualizarInfoRemedio, 0); });
// Sugestões de nomes no campo do remédio
(() => {
  const dl = document.createElement('datalist');
  dl.id = 'sugestoes-remedio-vet';
  dl.innerHTML = REMEDIOS_VET.map((r) => `<option value="${esc(r.n)}"></option>`).join('');
  document.body.appendChild(dl);
  if (!$('#remedio-nome').getAttribute('list')) $('#remedio-nome').setAttribute('list', 'sugestoes-remedio-vet');
})();

/* ---------- Retrospectiva do ano (imprimir ou salvar em PDF) ---------- */
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function anosComDados(p) {
  const anos = new Set([hojeISO().slice(0, 4)]);
  for (const k of ['pesos', 'saude', 'gastos', 'consultas', 'sintomas', 'passeios', 'banhos', 'remedios', 'cirurgias']) {
    for (const r of estado[k]) if (r.petId === p.id) { const d = r.data || r.inicio; if (d) anos.add(String(d).slice(0, 4)); }
  }
  return [...anos].filter((a) => /^\d{4}$/.test(a)).sort();
}
function montarRetrospectiva(p, ano) {
  const no = (lista, campo = 'data') => lista.filter((r) => r.petId === p.id && String(r[campo] || '').startsWith(ano));
  const pesos = no(estado.pesos).sort((a, b) => a.data.localeCompare(b.data));
  const gastos = no(estado.gastos);
  const vac = no(estado.saude).sort((a, b) => a.data.localeCompare(b.data));
  const consultas = no(estado.consultas).sort((a, b) => a.data.localeCompare(b.data));
  const sintomas = no(estado.sintomas);
  const passeios = no(estado.passeios);
  const banhos = no(estado.banhos);
  const remedios = no(estado.remedios, 'inicio');
  const cirurgias = no(estado.cirurgias);
  const totalGasto = gastos.reduce((t, g) => t + (Number(g.valor) || 0), 0);
  const minPasseio = passeios.reduce((t, r) => t + (Number(r.min) || 0), 0);
  const porMes = (lista, val) => MESES_CURTOS.map((rot, i) => ({ rot, v: lista.filter((r) => Number(String(r.data).slice(5, 7)) === i + 1).reduce((t, r) => t + val(r), 0) }));
  const gMes = porMes(gastos, (g) => Number(g.valor) || 0), pMes = porMes(passeios, (r) => Number(r.min) || 0);
  const porCat = {};
  for (const g of gastos) porCat[g.categoria] = (porCat[g.categoria] || 0) + (Number(g.valor) || 0);
  const contSint = {};
  for (const s of sintomas) { const n = nomeSintoma(s); contSint[n] = (contSint[n] || 0) + 1; }
  const melhorPasseio = pMes.reduce((m, x) => (x.v > m.v ? x : m), { v: 0 });
  const maiorGasto = gastos.reduce((m, g) => (g.valor > (m?.valor || 0) ? g : m), null);
  const anos = anosComDados(p);
  const tabela = (cab, linhas) => (linhas.length ? `<table><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="vazio-rel">Nenhum registro no ano.</p>');
  const fato = (v, rot) => `<div><dd><span class="num">${v}</span></dd><dt>${rot}</dt></div>`;
  // aniversário no ano (29/02 vira 28/02 em ano que não é bissexto); "completa" se ainda não chegou
  const diaNiver = p.nascimento ? ano + (p.nascimento.slice(4) === '-02-29' && new Date(Number(ano), 1, 29).getMonth() !== 1 ? '-02-28' : p.nascimento.slice(4)) : '';
  const niver = p.nascimento && !p.nascAprox && Number(ano) > Number(p.nascimento.slice(0, 4)) ? `${esc(p.nome)} ${diaNiver > hojeISO() ? 'completa' : 'completou'} ${plural(Number(ano) - Number(p.nascimento.slice(0, 4)), 'ano', 'anos')} em ${fmtData(diaNiver)}.` : '';
  const destaques = [
    niver,
    melhorPasseio.v ? `Mês com mais passeios: ${melhorPasseio.rot} (${fmtInt(melhorPasseio.v)} min).` : '',
    pesos.length >= 2 ? `Peso: de ${fmtKg(pesos[0].kg)} para ${fmtKg(pesos[pesos.length - 1].kg)} (${pesos[pesos.length - 1].kg >= pesos[0].kg ? '+' : ''}${fmtKg(pesos[pesos.length - 1].kg - pesos[0].kg)}).` : '',
    maiorGasto ? `Maior gasto: ${fmtReais(maiorGasto.valor)} (${esc(maiorGasto.descricao || CATEGORIAS[maiorGasto.categoria] || '')}, ${fmtData(maiorGasto.data)}).` : '',
    cirurgias.length ? `Cirurgia${cirurgias.length > 1 ? 's' : ''}: ${cirurgias.map((c) => `${esc(TIPOS_CIRURGIA[c.tipo] || 'Cirurgia')} em ${fmtData(c.data)}`).join(', ')}.` : '',
  ].filter(Boolean);
  return `<div class="retro-nav no-print">${anos.map((a) => `<button type="button" class="btn pequeno${a === ano ? ' primario' : ''}" data-retro-ano="${a}">${a}</button>`).join('')}</div>
    <div class="retro-cab"><span class="avatar">${avatarHTML(p, 64)}</span><div><h1>${esc(p.nome)} em ${ano}</h1><p>${[ESPECIES[p.especie]?.nome, sexoTexto(p), p.raca].filter(Boolean).map(esc).join(' · ')}</p></div></div>
    <dl class="fatos retro-fatos">
      ${fato(fmtInt(consultas.length), 'consultas e exames')}
      ${fato(fmtInt(vac.length), 'vacinas e preventivos')}
      ${fato(fmtInt(banhos.length), 'banhos e tosas')}
      ${fato(minPasseio >= 60 ? fmtNum(minPasseio / 60, 0) + ' h' : fmtInt(minPasseio) + ' min', 'de passeio')}
      ${fato(fmtReais(totalGasto), 'gastos no ano')}
      ${fato(fmtInt(sintomas.length), 'sintomas anotados')}
    </dl>
    ${destaques.length ? `<h2>Destaques</h2><ul>${destaques.map((d) => `<li>${d}</li>`).join('')}</ul>` : ''}
    ${pesos.length >= 2 ? '<h2>Peso no ano</h2><div class="grafico" id="retro-peso"></div>' : ''}
    ${totalGasto ? `<h2>Gastos por mês</h2>${barrasSimples(gMes, (v) => fmtInt(v))}
      <h2>Gastos por categoria</h2>${tabela(['Categoria', 'Total', '%'], Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => [esc(CATEGORIAS[c] || c), fmtReais(v), fmtNum((v / totalGasto) * 100, 0) + '%']))}` : ''}
    ${minPasseio ? `<h2>Passeios por mês (minutos)</h2>${barrasSimples(pMes, (v) => fmtInt(v))}` : ''}
    <h2>Vacinas, vermífugo e antipulgas</h2>${tabela(['Data', 'Tipo', 'Nome'], vac.map((r) => [fmtData(r.data), esc(TIPOS[r.tipo]?.nome || ''), esc(r.nome)]))}
    <h2>Consultas e exames</h2>${tabela(['Data', 'Tipo', 'Clínica', 'Motivo'], consultas.map((r) => [fmtData(r.data), esc((TIPOS_CONSULTA[r.tipo] || TIPOS_CONSULTA.consulta).nome), esc(r.clinica || ''), esc(r.motivo || '')]))}
    ${remedios.length ? `<h2>Remédios começados no ano</h2>${tabela(['Início', 'Remédio', 'Dose'], remedios.map((r) => [fmtData(r.inicio), esc(r.nome), esc(r.dose || '')]))}` : ''}
    ${Object.keys(contSint).length ? `<h2>Sintomas anotados</h2>${tabela(['Sintoma', 'Vezes'], Object.entries(contSint).sort((a, b) => b[1] - a[1]).map(([n, v]) => [esc(n), String(v)]))}` : ''}
    <p style="color:#666;font-size:.85rem;margin-top:18px">Retrospectiva do Diário do Pet gerada em ${fmtData(hojeISO())}. Só entra o que foi registrado no app.</p>`;
}
let anoRetro = hojeISO().slice(0, 4);
function abrirRetrospectiva(ano = anoRetro) {
  const p = petAtual();
  if (!p) return;
  anoRetro = ano;
  $('#relatorio-conteudo').innerHTML = montarRetrospectiva(p, ano);
  $('#relatorio').hidden = false;
  $('#relatorio').setAttribute('aria-label', `Retrospectiva de ${ano}`);
  document.body.classList.add('imprimindo');
  const g = $('#retro-peso');
  if (g) {
    const pesos = estado.pesos.filter((r) => r.petId === p.id && r.data.startsWith(ano)).sort((a, b) => a.data.localeCompare(b.data));
    requestAnimationFrame(() => graficoSimples(g, pesos.map((r) => ({ data: r.data, v: r.kg })), { un: 'kg', casas: 2, rotulo: 'Peso no ano' }));
  }
  $('#relatorio').scrollTop = 0;
}
$('#btn-retrospectiva').addEventListener('click', () => abrirRetrospectiva(hojeISO().slice(0, 4)));
$('#relatorio').addEventListener('click', (ev) => { const b = ev.target.closest('[data-retro-ano]'); if (b) abrirRetrospectiva(b.dataset.retroAno); });
$('#btn-relatorio').addEventListener('click', () => $('#relatorio').setAttribute('aria-label', 'Relatório para o veterinário'));

/* ---------- Avisos e agenda das partes deste arquivo ---------- */
function avisosExtras2(p) {
  const out = [], hoje = hojeISO();
  // areia e tapete: avisa os pets que usam
  for (const k of Object.keys(SUPRIMENTOS)) {
    const s = situacaoSuprimento(k);
    if (!s || s.diasRestantes > 3) continue;
    const usa = (s.atual.petIds || []).length ? s.atual.petIds.includes(p.id) : (k === 'areia' ? p.especie === 'gato' : p.especie === 'cao');
    if (usa) out.push({ nivel: s.diasRestantes <= 0 ? 'atrasada' : 'perto', icone: 'caixa', aba: 'peso', sub: 'racao', ordem: s.diasRestantes,
      html: `<strong>${SUPRIMENTOS[k].nome}</strong> — ${s.diasRestantes <= 0 ? 'o pacote já deve ter acabado: registre o novo' : `acaba em ~${plural(s.diasRestantes, 'dia', 'dias')}`}` });
  }
  // remédios em uso: perigosos, dose fora do usual e combinações arriscadas
  const ativos = estado.remedios.filter((r) => r.petId === p.id && remedioAtivo(r) && r.inicio <= hoje);
  for (const r of ativos) {
    const perigo = perigoRemedio(r.nome, p);
    if (perigo) out.push({ nivel: 'atrasada', icone: 'urgente', aba: 'saude', sub: 'clinico', ordem: -50, html: `<strong>${esc(r.nome)}</strong> — ${esc(perigo.txt)} Fale com o veterinário.` });
    const c = conferirDose(r, p);
    if (c && c.fora) out.push({ nivel: 'perto', icone: 'pilula', aba: 'saude', sub: 'clinico', ordem: 3, html: `<strong>${esc(r.nome)}</strong> — dose ${c.fora} da faixa usual (${fmtNum(c.mgkg, 2)} mg/kg): confirme com o veterinário` });
  }
  const inf = ativos.map((r) => infoRemedio(r.nome)).filter(Boolean);
  if (inf.filter((i) => i.aine).length >= 2 || (inf.some((i) => i.aine) && inf.some((i) => i.cortico)))
    out.push({ nivel: 'perto', icone: 'pilula', aba: 'saude', sub: 'clinico', ordem: 2, html: '<strong>Anti-inflamatório + corticoide (ou dois anti-inflamatórios)</strong> — aumenta o risco de úlcera: confirme com o veterinário' });
  // doença crônica: a última medição de cada condição (até 2 dias)
  for (const k of cronicasDoPet(p)) {
    const regs = medicoesCronica(p, k).filter((r) => !r.doExame);
    const ult = regs[regs.length - 1];
    if (!ult || diasEntre(ult.data, hoje) > 2) continue;
    const al = CRONICAS[k].alerta(ult, p);
    if (al) out.push({ nivel: al.nivel, icone: CRONICAS[k].ic, aba: 'saude', sub: 'clinico', ordem: al.nivel === 'atrasada' ? -40 : 4, html: `<strong>${CRONICAS[k].nome}</strong> — ${esc(al.txt)}` });
  }
  return out;
}
function eventosExtras2(p, dentro, hoje) {
  const ev = [];
  for (const k of Object.keys(SUPRIMENTOS)) {
    const s = situacaoSuprimento(k);
    if (!s) continue;
    // um evento só na agenda (no primeiro pet que usa), para não repetir um por pet
    const usam = petsDoSuprimento(s.atual);
    const primeiro = usam[0] || estado.pets.find((x) => (k === 'areia' ? x.especie === 'gato' : x.especie === 'cao'));
    const quando = s.acaba < hoje ? hoje : s.acaba;
    if (primeiro && primeiro.id === p.id && dentro(quando)) ev.push({ chave: `sup-fim-${k}`, data: quando, ic: 'caixa', titulo: `${SUPRIMENTOS[k].nome} deve acabar`, detalhe: `pacote de ${fmtNum(s.atual.qtd, SUPRIMENTOS[k].casas)} ${SUPRIMENTOS[k].un}`,
      nivel: s.diasRestantes <= 0 ? 'alerta' : s.diasRestantes <= 3 ? 'perto' : '', aba: 'peso', sub: 'racao' });
  }
  return ev;
}
function renderExtras(aba) {
  if (!petAtual()) return;
  if (aba === 'inicio') renderLugares();
  else if (aba === 'peso') { renderCustoRacao(); renderSuprimentos(); }
  else if (aba === 'saude') { renderCronica(); atualizarInfoRemedio(); renderTriagem(); if (typeof renderExames === 'function') renderExames(); }
}
renderTudo();
