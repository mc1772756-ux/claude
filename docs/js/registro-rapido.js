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
      <div class="rr-grade">${ATALHOS_RAPIDOS.map((a) => `<button type="button" class="rr-item" data-rr="${a.id}">${ic(a.ic)}<span>${a.txt}</span></button>`).join('')}</div>
    </div>`;
  document.body.append(fab, folha);

  function abrir() {
    const p = petAtual();
    folha.querySelector('#rr-pet').textContent = p ? `· ${p.nome}` : '';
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
      if (el && !a.semFoco) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignora */ } }
    }, 30));
  }

  fab.addEventListener('click', () => (folha.hidden ? abrir() : fechar()));
  folha.addEventListener('click', (ev) => {
    if (ev.target === folha || ev.target.closest('#rr-fechar')) { fechar(); return; }
    const b = ev.target.closest('[data-rr]');
    if (b) ir(ATALHOS_RAPIDOS.find((a) => a.id === b.dataset.rr));
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !folha.hidden) fechar(); });
})();
