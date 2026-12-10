'use strict';
/* Diário do Pet — botão flutuante "+": registrar algo em dois toques.
   1º toque abre a folha de atalhos; 2º leva ao formulário certo, já aberto e com o 1º campo em foco.
   Os formulários das abas ficam recolhidos e só abrem por aqui, pelo título ou ao editar. */
const ATALHOS_RAPIDOS = [
  { id: 'peso', ic: 'peso', txt: 'Peso', aba: 'peso', sub: 'registro', campo: '#peso-kg' },
  { id: 'vacina', ic: 'vacina', txt: 'Vacina, vermífugo, antipulgas', aba: 'saude', sub: 'prevencao', campo: '#saude-nome' },
  { id: 'sintoma', ic: 'alerta', txt: 'Sintoma', aba: 'saude', sub: 'sintomas', campo: '#sintoma-tipo' },
  { id: 'consulta', ic: 'estetoscopio', txt: 'Consulta ou exame', aba: 'saude', sub: 'consultas', campo: '#consulta-data' },
  { id: 'remedio', ic: 'pilula', txt: 'Remédio', aba: 'saude', sub: 'clinico', campo: '#remedio-nome' },
  { id: 'gasto', ic: 'moedas', txt: 'Gasto', aba: 'diario', sub: 'gastos', campo: '#gasto-valor' },
  { id: 'compromisso', ic: 'agenda', txt: 'Compromisso', aba: 'agenda', campo: '#comp-data' },
  { id: 'banho', ic: 'banho', txt: 'Banho ou tosa', aba: 'saude', sub: 'prevencao', campo: '#banho-data' },
  { id: 'passeio', ic: 'relogio', txt: 'Passeio', aba: 'diario', sub: 'passeios', campo: '#passeio-rapidos', semFoco: true },
];

(function registroRapido() {
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'rr-fab';
  fab.id = 'rr-fab';
  fab.setAttribute('aria-label', 'Registrar');
  fab.setAttribute('aria-haspopup', 'dialog');
  fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = ic('mais');

  const folha = document.createElement('div');
  folha.className = 'rr-fundo';
  folha.id = 'rr-folha';
  folha.hidden = true;
  folha.innerHTML = `<div class="rr-folha" role="dialog" aria-modal="true" aria-labelledby="rr-titulo">
      <div class="rr-cabeca"><h2 id="rr-titulo">Registrar <span id="rr-pet"></span></h2>
        <button type="button" class="btn icone" id="rr-fechar" aria-label="Fechar">✕</button></div>
      <div class="rr-repetir" id="rr-repetir" hidden><p class="rr-sub">Repetir com um toque</p><div class="rr-chips" id="rr-chips"></div></div>
      <div class="rr-grade">${ATALHOS_RAPIDOS.map((a) => `<button type="button" class="rr-item" data-rr="${a.id}">${ic(a.ic)}<span>${a.txt}</span></button>`).join('')}</div>
    </div>`;
  document.body.append(fab, folha);

  function abrir() {
    const p = petAtual();
    folha.querySelector('#rr-pet').textContent = p ? `· ${p.nome}` : '';
    montarRepetir();
    folha.querySelector('[data-rr="passeio"]').hidden = $('#subaba-passeios')?.hidden === true;
    folha.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    document.body.classList.add('rr-aberta');
    folha.querySelector('.rr-item:not([hidden])').focus({ preventScroll: true });
  }
  function fechar(devolverFoco = true) {
    if (folha.hidden) return;
    folha.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('rr-aberta');
    if (devolverFoco) fab.focus({ preventScroll: true });
  }
  function ir(a) {
    fechar(false);
    irPara(a.aba, a.sub);
    // espera a aba desenhar antes de abrir o formulário
    requestAnimationFrame(() => setTimeout(() => {
      const el = abrirAte(a.campo, 'center');
      preencherUltimos(a.id);
      if (el && !a.semFoco) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignora */ } }
    }, 30));
  }

  // Último registro de cada tipo, para repetir com um toque
  const doPet = (lista) => lista.filter((r) => r.petId === estado.petAtual).sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.criado || 0) - (a.criado || 0))[0];
  function ultimos() {
    return {
      banho: doPet(estado.banhos),
      gasto: doPet(estado.gastos.filter((g) => !g.origem && g.valor > 0)),
      dose: doPet(estado.saude),
    };
  }
  function montarRepetir() {
    const u = ultimos(), hoje = hojeISO(), chips = [];
    const nomeBanho = { banho: 'Banho', tosa: 'Tosa', ambos: 'Banho e tosa' };
    if (u.banho && u.banho.data !== hoje) chips.push(['banho', 'banho', `${nomeBanho[u.banho.tipo] || 'Banho'} hoje`]);
    if (u.gasto) chips.push(['gasto', 'moedas', `${u.gasto.descricao || CATEGORIAS[u.gasto.categoria] || 'Gasto'} · ${fmtReais(u.gasto.valor)}`]);
    if (u.dose) chips.push(['dose', u.dose.tipo === 'vacina' ? 'vacina' : 'escudo', `${u.dose.nome}: nova dose`]);
    folha.querySelector('#rr-chips').innerHTML = chips.map(([id, icone, txt]) => `<button type="button" class="rr-chip" data-rep="${id}">${ic(icone)}<span>${esc(txt)}</span></button>`).join('');
    folha.querySelector('#rr-repetir').hidden = !chips.length;
  }
  function repetir(tipo) {
    const u = ultimos(), hoje = hojeISO();
    fechar();
    if (tipo === 'dose' && u.dose) {
      irPara('saude', 'prevencao');
      requestAnimationFrame(() => setTimeout(() => novaDose(u.dose.id), 30));
      return;
    }
    let novo, lista, msg;
    if (tipo === 'banho' && u.banho) {
      lista = estado.banhos;
      novo = { id: novoId(), petId: estado.petAtual, data: hoje, tipo: u.banho.tipo || 'banho', criado: Date.now() };
      msg = 'Banho registrado hoje.';
    } else if (tipo === 'gasto' && u.gasto) {
      lista = estado.gastos;
      const { data, criado, id, fotoId, ...resto } = u.gasto;
      novo = { ...resto, id: novoId(), data: hoje, criado: Date.now() };
      msg = `Gasto de ${fmtReais(novo.valor)} registrado hoje.`;
    } else return;
    lista.push(novo);
    salvar();
    renderTudo();
    avisoRapido(msg, () => {
      const i = lista.indexOf(novo);
      if (i >= 0) { lista.splice(i, 1); salvar(); renderTudo(); }
    });
  }

  fab.addEventListener('click', () => (folha.hidden ? abrir() : fechar()));
  folha.addEventListener('click', (ev) => {
    if (ev.target === folha || ev.target.closest('#rr-fechar')) { fechar(); return; }
    const rep = ev.target.closest('[data-rep]');
    if (rep) { repetir(rep.dataset.rep); return; }
    const b = ev.target.closest('[data-rr]');
    if (b) ir(ATALHOS_RAPIDOS.find((a) => a.id === b.dataset.rr));
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !folha.hidden) fechar(); });
})();

/* Campos já preenchidos com o último valor usado (só em formulário novo e vazio) */
function preencherUltimos(id) {
  const meus = (lista) => lista.filter((r) => r.petId === estado.petAtual).sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.criado || 0) - (a.criado || 0));
  if (id === 'peso') {
    const u = meus(estado.pesos)[0];
    if (u) $('#peso-kg').placeholder = `último: ${fmtNum(u.kg)}`;
  } else if (id === 'gasto' && !$('#gasto-id').value && !$('#gasto-valor').value) {
    const u = meus(estado.gastos.filter((g) => !g.origem))[0];
    if (u && CATEGORIAS[u.categoria]) $('#gasto-categoria').value = u.categoria;
  } else if (id === 'consulta' && !$('#consulta-id').value && !$('#consulta-clinica').value) {
    const u = meus(estado.consultas).find((c) => c.clinica);
    if (u) $('#consulta-clinica').value = u.clinica;
  } else if (id === 'banho') {
    const u = meus(estado.banhos)[0];
    if (u && u.tipo) $('#banho-tipo').value = u.tipo;
  }
}

/* Aviso curto no rodapé, com "Desfazer" opcional */
function avisoRapido(txt, desfazer) {
  let el = $('#aviso-rapido');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso-rapido';
    el.className = 'aviso-rapido';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  clearTimeout(avisoRapido.t);
  el.innerHTML = `<span>${esc(txt)}</span>${desfazer ? '<button type="button" class="btn pequeno">Desfazer</button>' : ''}`;
  el.hidden = false;
  const b = el.querySelector('button');
  if (b) b.onclick = () => { el.hidden = true; desfazer(); };
  avisoRapido.t = setTimeout(() => { el.hidden = true; }, 6000);
}
