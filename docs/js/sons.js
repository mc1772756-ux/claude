'use strict';
/* Diário do Pet — sons curtos gerados no navegador (sem arquivos).
   Clique nos botões, "plim" ao salvar, alerta em erro/atrasados, "pop" no menu ⋯ e ao deslizar.
   Liga/desliga em Configurações (ligado por padrão). No iPhone respeita o modo silencioso. */
let sonsLigados = true;
try { sonsLigados = localStorage.getItem('diario-pet-sons') !== '0'; } catch (e) { /* ignora */ }
let ctxSom = null;
function contextoSom() {
  if (!ctxSom) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    // "ambient": segue a chave de silencioso do iPhone e não interrompe a música
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* ignora */ }
    ctxSom = new AC();
  }
  if (ctxSom.state === 'suspended') ctxSom.resume().catch(() => {});
  return ctxSom;
}
// Uma nota: frequência inicial/final, duração (s), volume, forma de onda, atraso (s)
function nota(ctx, f1, f2, dur, vol, tipo, atraso) {
  const t = ctx.currentTime + (atraso || 0);
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = tipo || 'sine';
  osc.frequency.setValueAtTime(f1, t);
  if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
const SONS = {
  clique: (c) => nota(c, 1400, 900, 0.045, 0.06, 'triangle'),
  sucesso: (c) => { nota(c, 880, 880, 0.12, 0.09); nota(c, 1320, 1320, 0.22, 0.08, 'sine', 0.09); },
  alerta: (c) => { nota(c, 660, 660, 0.13, 0.08, 'triangle'); nota(c, 494, 494, 0.18, 0.08, 'triangle', 0.15); },
  pop: (c) => nota(c, 320, 720, 0.07, 0.08)
};
function tocarSom(nome) {
  if (!sonsLigados || !SONS[nome]) return;
  try { const c = contextoSom(); if (c) SONS[nome](c); } catch (e) { /* som é só enfeite */ }
}

/* ---------- Clique nos botões / "pop" no menu ⋯ ---------- */
document.addEventListener('click', (ev) => {
  if (!ev.isTrusted || ev.target.matches('input')) return; // cliques do próprio app e o 2º clique que o rótulo repassa ao rádio não tocam
  const b = ev.target.closest('button, .btn, .seg, .rr-fab');
  if (!b || b.disabled || b.type === 'submit') return; // salvar toca o "plim"
  if (b.matches('details.menu-acoes > summary')) { if (!b.parentElement.open) tocarSom('pop'); return; }
  tocarSom('clique');
}, true);

/* ---------- "Plim" ao salvar ---------- */
if (typeof comemorarSalvo === 'function') {
  const comemorarOriginal = comemorarSalvo;
  comemorarSalvo = function (...args) { tocarSom('sucesso'); return comemorarOriginal.apply(this, args); }; // eslint-disable-line no-global-assign
}

/* ---------- "Pop" ao deslizar entre abas/sub-abas ---------- */
if (typeof animarEntrada === 'function') {
  const animarOriginal = animarEntrada;
  animarEntrada = function (...args) { tocarSom('pop'); return animarOriginal.apply(this, args); }; // eslint-disable-line no-global-assign
}

/* ---------- Alerta: erro no formulário, erro ao salvar, atrasados na Agenda ---------- */
let ultimoAlerta = 0;
function alertaSom() {
  if (Date.now() - ultimoAlerta < 1500) return; // um só, mesmo com vários campos inválidos
  ultimoAlerta = Date.now();
  tocarSom('alerta');
}
document.addEventListener('invalid', alertaSom, true);
// Os formulários mostram o erro num <p class="erro">; confere logo depois de tentar salvar
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  setTimeout(() => {
    const e = f.querySelector?.('.erro:not([hidden])');
    if (e && e.textContent.trim() && e.getClientRects().length) alertaSom();
  }, 0);
}, true);
if (typeof avisoArmazenamento === 'function') {
  const avisoOriginal = avisoArmazenamento;
  avisoArmazenamento = function (...args) { alertaSom(); return avisoOriginal.apply(this, args); }; // eslint-disable-line no-global-assign
}
let alertouAtrasados = false; // uma vez por abertura do app
if (typeof mostrarAba === 'function') {
  const mostrarOriginal = mostrarAba;
  mostrarAba = function (...args) { // eslint-disable-line no-global-assign
    const r = mostrarOriginal.apply(this, args);
    const cont = document.getElementById('contador-agenda');
    if (args[0] === 'agenda' && !alertouAtrasados && cont && !cont.hidden) {
      alertouAtrasados = true;
      setTimeout(alertaSom, 120);
    }
    return r;
  };
}

/* ---------- Configurações ---------- */
const chkSons = document.getElementById('cfg-sons');
if (chkSons) {
  chkSons.checked = sonsLigados;
  chkSons.addEventListener('change', () => {
    sonsLigados = chkSons.checked;
    try { localStorage.setItem('diario-pet-sons', sonsLigados ? '1' : '0'); } catch (e) { /* ignora */ }
    tocarSom('sucesso');
  });
}
