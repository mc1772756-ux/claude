'use strict';
/* Diário do Pet — busca geral: acha qualquer registro digitando (só no aparelho, nada sai daqui) */
(function busca() {
  // coleção -> rótulo, ícone, aba e sub-aba, e o título do item
  const FONTES = {
    saude: { txt: 'Prevenção', ic: 'vacina', aba: 'saude', sub: 'prevencao', tit: (r) => r.nome },
    banhos: { txt: 'Banho e tosa', ic: 'banho', aba: 'saude', sub: 'prevencao', tit: (r) => ({ tosa: 'Tosa', ambos: 'Banho e tosa' })[r.tipo] || 'Banho' },
    sintomas: { txt: 'Sintoma', ic: 'alerta', aba: 'saude', sub: 'sintomas', tit: (r) => nomeSintoma(r) },
    consultas: { txt: 'Consulta', ic: 'estetoscopio', aba: 'saude', sub: 'consultas', tit: (r) => r.motivo || r.clinica || 'Consulta' },
    exames: { txt: 'Exame', ic: 'frasco', aba: 'saude', sub: 'consultas', tit: () => 'Exame' },
    remedios: { txt: 'Remédio', ic: 'pilula', aba: 'saude', sub: 'clinico', tit: (r) => r.nome },
    doencas: { txt: 'Doença', ic: 'saude', aba: 'saude', sub: 'clinico', tit: (r) => r.nome },
    cirurgias: { txt: 'Cirurgia', ic: 'curativo', aba: 'saude', sub: 'clinico', tit: (r) => r.obs || 'Cirurgia' },
    pesos: { txt: 'Peso', ic: 'peso', aba: 'peso', sub: 'registro', tit: (r) => fmtKg(r.kg) },
    gastos: { txt: 'Gasto', ic: 'moedas', aba: 'diario', sub: 'gastos', tit: (r) => `${r.descricao || CATEGORIAS[r.categoria] || 'Gasto'} · ${fmtReais(r.valor || 0)}` },
    passeios: { txt: 'Passeio', ic: 'relogio', aba: 'diario', sub: 'passeios', tit: (r) => r.local || 'Passeio' },
    agenda: { txt: 'Agenda', ic: 'agenda', aba: 'agenda', tit: (r) => r.descricao || 'Compromisso' },
  };
  const IGNORAR = new Set(['id', 'petId', 'fotoId', 'foto', 'criado', 'origem', 'feitos', 'marcas']);
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // junta os textos do registro (inclusive listas e objetos simples, como itens de exame)
  function textoDe(r, extra) {
    const partes = [extra];
    const juntar = (v) => {
      if (v == null) return;
      if (typeof v === 'string' || typeof v === 'number') partes.push(String(v));
      else if (Array.isArray(v)) v.forEach(juntar);
      else if (typeof v === 'object') Object.values(v).forEach(juntar);
    };
    for (const [k, v] of Object.entries(r)) if (!IGNORAR.has(k)) juntar(v);
    if (r.data) partes.push(fmtData(r.data));
    return norm(partes.join(' '));
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn icone';
  btn.id = 'btn-buscar';
  btn.setAttribute('aria-label', 'Buscar registros');
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = ic('lupa');
  $('#btn-pets').before(btn);

  const fundo = document.createElement('div');
  fundo.className = 'rr-fundo busca-fundo';
  fundo.hidden = true;
  fundo.innerHTML = `<div class="rr-folha busca-folha" role="dialog" aria-modal="true" aria-labelledby="busca-titulo">
      <div class="rr-cabeca"><h2 id="busca-titulo">Buscar</h2>
        <button type="button" class="btn icone" id="busca-fechar" aria-label="Fechar">✕</button></div>
      <label class="vis-oculto" for="busca-campo">Buscar em todos os registros</label>
      <input type="search" id="busca-campo" autocomplete="off" placeholder="ex.: vermífugo, Dra. Ana, ração">
      <p class="dica-campo" id="busca-info" role="status" aria-live="polite"></p>
      <ul class="lista busca-lista" id="busca-lista"></ul>
    </div>`;
  document.body.appendChild(fundo);
  const campo = fundo.querySelector('#busca-campo');
  const lista = fundo.querySelector('#busca-lista');
  const info = fundo.querySelector('#busca-info');
  let achados = [];

  function procurar() {
    const termos = norm(campo.value.trim()).split(/\s+/).filter(Boolean);
    achados = [];
    if (termos.length) {
      const pets = new Map(estado.pets.map((p) => [p.id, p]));
      for (const [col, f] of Object.entries(FONTES)) {
        for (const r of estado[col] || []) {
          const pet = pets.get(r.petId);
          if (!pet) continue;
          let tit = '';
          try { tit = f.tit(r) || f.txt; } catch (e) { tit = f.txt; }
          const t = textoDe(r, `${f.txt} ${tit} ${pet.nome}`);
          if (termos.every((x) => t.includes(x))) achados.push({ r, f, tit, pet });
        }
      }
      achados.sort((a, b) => (b.r.data || b.r.inicio || '').localeCompare(a.r.data || a.r.inicio || ''));
    }
    const varios = estado.pets.length > 1;
    const mostrar = achados.slice(0, 50);
    lista.innerHTML = mostrar.map((a, i) => `<li><button type="button" class="busca-item" data-i="${i}">${ic(a.f.ic)}
        <span><strong>${esc(a.tit)}</strong><span class="secundario">${esc(a.f.txt)}${a.r.data || a.r.inicio ? ' · ' + fmtData(a.r.data || a.r.inicio) : ''}${varios ? ' · ' + esc(a.pet.nome) : ''}</span></span></button></li>`).join('');
    info.textContent = !termos.length ? 'Procura em vacinas, remédios, consultas, gastos, sintomas, agenda e mais.'
      : achados.length ? `${plural(achados.length, 'registro encontrado', 'registros encontrados')}${achados.length > 50 ? ' (mostrando os 50 mais recentes)' : ''}.`
        : 'Nada encontrado.';
  }
  function abrir() {
    fundo.hidden = false;
    document.body.classList.add('rr-aberta');
    procurar();
    campo.focus({ preventScroll: true });
    campo.select();
  }
  function fechar(devolver = true) {
    if (fundo.hidden) return;
    fundo.hidden = true;
    document.body.classList.remove('rr-aberta');
    if (devolver) btn.focus({ preventScroll: true });
  }
  let t;
  campo.addEventListener('input', () => { clearTimeout(t); t = setTimeout(procurar, 120); });
  btn.addEventListener('click', abrir);
  fundo.addEventListener('click', (ev) => {
    if (ev.target === fundo || ev.target.closest('#busca-fechar')) { fechar(); return; }
    const b = ev.target.closest('[data-i]');
    if (!b) return;
    const a = achados[Number(b.dataset.i)];
    fechar(false);
    if (a.pet.id !== estado.petAtual) { const sel = $('#pet-atual'); sel.value = a.pet.id; sel.dispatchEvent(new Event('change')); }
    irPara(a.f.aba, a.f.sub);
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !fundo.hidden) fechar(); });
})();
