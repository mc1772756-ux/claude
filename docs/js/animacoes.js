'use strict';
/* Diário do Pet — animações leves. Tudo some quando o celular pede "reduzir movimento". */
const semMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Onda no toque dos botões ---------- */
document.addEventListener('pointerdown', (ev) => {
  if (semMovimento() || ev.button > 0) return;
  const b = ev.target.closest('.btn, .aba-btn, .subaba');
  if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), tam = Math.max(r.width, r.height) * 2;
  const onda = document.createElement('span');
  onda.className = 'onda';
  onda.setAttribute('aria-hidden', 'true');
  onda.style.cssText = `width:${tam}px;height:${tam}px;left:${ev.clientX - r.left - tam / 2}px;top:${ev.clientY - r.top - tam / 2}px`;
  b.appendChild(onda);
  onda.addEventListener('animationend', () => onda.remove());
  setTimeout(() => onda.remove(), 800);
}, { passive: true });

/* ---------- Check verde (e vibração curta) ao salvar um formulário ---------- */
let formEnviado = null;
document.addEventListener('submit', (ev) => { formEnviado = ev.target; setTimeout(() => { if (formEnviado === ev.target) formEnviado = null; }, 1000); }, true);
const salvarOriginal = salvar;
salvar = function (...args) { // eslint-disable-line no-global-assign
  const r = salvarOriginal.apply(this, args);
  const f = formEnviado;
  formEnviado = null;
  if (f) comemorarSalvo(f);
  return r;
};
function comemorarSalvo(form) {
  try { navigator.vibrate?.(18); } catch (e) { /* ignora */ }
  let el = $('#check-salvo');
  if (!el) {
    el = document.createElement('div');
    el.id = 'check-salvo';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.innerHTML = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg><span>Salvo</span>';
  el.classList.remove('mostra'); void el.offsetWidth; el.classList.add('mostra');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('mostra'), 1300);
  const vacina = (form.id === 'form-saude' && document.querySelector('input[name="saude-tipo"]:checked')?.value === 'vacina')
    || (form.id === 'form-lote' && document.querySelector('input[name="lote-tipo"]:checked')?.value === 'vacina');
  if (vacina) patinhas();
}

/* ---------- Patinhas ao registrar vacina ---------- */
function patinhas() {
  if (semMovimento()) return;
  const caixa = document.createElement('div');
  caixa.className = 'chuva-patas';
  caixa.setAttribute('aria-hidden', 'true');
  const pata = (typeof IC !== 'undefined' && IC.pata) || '';
  for (let i = 0; i < 14; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.innerHTML = pata;
    s.style.left = (5 + Math.random() * 90) + '%';
    s.style.animationDelay = (Math.random() * 0.5) + 's';
    s.style.setProperty('--giro', (Math.random() * 80 - 40) + 'deg');
    s.style.setProperty('--tam', (18 + Math.random() * 16) + 'px');
    caixa.appendChild(s);
  }
  document.body.appendChild(caixa);
  setTimeout(() => caixa.remove(), 2200);
}

/* ---------- A aba acompanha o dedo; "elástico" quando não há para onde ir ---------- */
function podeDeslizar(passo) {
  const visivel = (el) => el.getClientRects().length > 0;
  const listas = [...document.querySelectorAll('#aba-' + abaAtual + ' .subabas')].filter(visivel)
    .map((l) => [...l.querySelectorAll(':scope > .subaba')].filter(visivel));
  for (const l of listas) {
    const j = l.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    if (j >= 0 && l[j + passo]) return true;
  }
  const i = ABAS.indexOf(abaAtual) + passo;
  return i >= 0 && i < ABAS.length;
}
let arrasto = null;
document.addEventListener('touchstart', (ev) => {
  arrasto = null;
  if (semMovimento() || ev.touches.length !== 1) return;
  // o app.js decide se o toque pode trocar de aba (toqueAba); conferimos no primeiro movimento
  arrasto = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, painel: null, decidido: false };
}, { passive: true });
document.addEventListener('touchmove', (ev) => {
  const a = arrasto;
  if (!a || !toqueAba) return;
  const dx = ev.touches[0].clientX - a.x, dy = ev.touches[0].clientY - a.y;
  if (!a.decidido) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    a.decidido = true;
    if (Math.abs(dx) < Math.abs(dy) * 1.5) { arrasto = null; return; }
    a.painel = $('#aba-' + abaAtual);
  }
  if (!a.painel) return;
  const livre = podeDeslizar(dx < 0 ? 1 : -1);
  const desloc = livre ? dx * 0.35 : Math.sign(dx) * Math.min(40, Math.abs(dx) * 0.15);
  a.painel.style.transition = 'none';
  a.painel.style.transform = `translateX(${desloc}px)`;
  a.painel.style.opacity = livre ? String(1 - Math.min(0.4, Math.abs(dx) / 600)) : '';
}, { passive: true });
function soltarArrastoAba() {
  const a = arrasto; arrasto = null;
  if (!a || !a.painel) return;
  const p = a.painel;
  p.style.transition = 'transform .25s cubic-bezier(.2,1.4,.4,1), opacity .2s';
  p.style.transform = ''; p.style.opacity = '';
  setTimeout(() => { p.style.transition = ''; }, 260);
}
// roda antes do touchend do app.js (que troca a aba), para a nova aba não herdar o deslocamento
document.addEventListener('touchend', soltarArrastoAba, { passive: true, capture: true });
document.addEventListener('touchcancel', soltarArrastoAba, { passive: true, capture: true });

/* ---------- Tópicos recolhidos: altura suave e itens em sequência ---------- */
document.addEventListener('click', (ev) => {
  const sum = ev.target.closest('main details > summary');
  if (!sum || semMovimento()) return;
  const det = sum.parentElement;
  if (det.classList.contains('menu-acoes') || det._animando) return;
  ev.preventDefault();
  const inicio = det.offsetHeight;
  det._animando = true;
  det.style.overflow = 'hidden';
  const fim = () => { det.style.height = ''; det.style.overflow = ''; det._animando = false; };
  if (det.open) {
    const anim = det.animate({ height: [inicio + 'px', sum.offsetHeight + 'px'] }, { duration: 200, easing: 'ease-out' });
    anim.onfinish = () => { det.open = false; fim(); };
  } else {
    det.open = true;
    const alvo = det.offsetHeight;
    [...det.children].filter((c) => c !== sum).slice(0, 12).forEach((c, i) => {
      c.animate({ opacity: [0, 1], transform: ['translateY(6px)', 'none'] }, { duration: 220, delay: 40 + i * 45, easing: 'ease-out', fill: 'backwards' });
    });
    const anim = det.animate({ height: [inicio + 'px', alvo + 'px'] }, { duration: 220, easing: 'ease-out' });
    anim.onfinish = fim;
  }
});

/* ---------- Menu "⋯": não deixa a lista sair da tela em celulares estreitos ---------- */
document.addEventListener('toggle', (ev) => {
  const d = ev.target;
  if (!d.classList?.contains('menu-acoes') || !d.open) return;
  const lista = d.querySelector('.menu-acoes-lista');
  if (!lista) return;
  lista.style.left = ''; lista.style.right = '';
  const r = lista.getBoundingClientRect(), W = document.documentElement.clientWidth;
  if (r.right > W - 8) { lista.style.left = 'auto'; lista.style.right = '0'; }
  if (lista.getBoundingClientRect().left < 8) { lista.style.right = 'auto'; lista.style.left = (8 - d.getBoundingClientRect().left) + 'px'; }
}, true);
