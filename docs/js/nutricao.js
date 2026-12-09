'use strict';
/* ---------- Calculadora ECC (escore de condição corporal 1–9) ---------- */
// Referências: diretrizes nutricionais WSAVA; RER = 70 × peso^0,75;
// cada ponto de ECC acima de 5 ≈ 10% de excesso de peso.
const ECC_DESC = {
  1: ['Muito magro', 'Costelas, coluna e ossos do quadril visíveis à distância. Sem gordura. Perda de músculo evidente.'],
  2: ['Muito magro', 'Costelas, coluna e quadril facilmente visíveis. Sem gordura palpável. Alguma perda de músculo.'],
  3: ['Magro', 'Costelas fáceis de sentir e podem estar visíveis. Topo da coluna visível. Cintura e barriga recolhida bem marcadas.'],
  4: ['Abaixo do ideal', 'Costelas fáceis de sentir, com pouca gordura. Cintura bem visível de cima. Barriga recolhida.'],
  5: ['Ideal', 'Costelas sentidas sem excesso de gordura. Cintura visível de cima, atrás das costelas. Barriga recolhida vista de lado.'],
  6: ['Acima do ideal', 'Costelas sentidas com leve excesso de gordura. Cintura visível de cima, mas pouco marcada.'],
  7: ['Sobrepeso', 'Costelas difíceis de sentir sob a gordura. Gordura na lombar e na base da cauda. Cintura quase ausente.'],
  8: ['Obeso', 'Costelas só sentidas com pressão forte. Muita gordura na lombar e na cauda. Sem cintura; barriga pode ficar saliente.'],
  9: ['Obesidade grave', 'Grandes depósitos de gordura no peito, coluna, cauda, pescoço e patas. Sem cintura; barriga distendida.'],
};

const FASES = {
  cao: [['adulto', 'Adulto'], ['filhote4', 'Filhote até 4 meses'], ['filhote12', 'Filhote 4–12 meses']],
  gato: [['adulto', 'Adulto'], ['filhote12', 'Filhote até 12 meses']],
};

function idadeEmMeses(nasc) {
  if (!nasc) return null;
  const [a1, m1, d1] = nasc.split('-').map(Number);
  const [a2, m2, d2] = hojeISO().split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}
function faseSugerida(p) {
  const m = idadeEmMeses(p.nascimento);
  if (m === null || m >= 12) return 'adulto';
  if (p.especie === 'cao' && m < 4) return 'filhote4';
  return 'filhote12';
}

const RER = (kg) => 70 * Math.pow(kg, 0.75);

function fatorManutencao(especie, fase, castrado, atividade) {
  // Fêmeas: fim da gestação e amamentação (varia com o tamanho da ninhada)
  if (fase === 'gestante') return especie === 'cao' ? 3.0 : 2.0;
  if (fase === 'lactante') return 4.0;
  if (especie === 'cao') {
    if (fase === 'filhote4') return 3.0;
    if (fase === 'filhote12') return 2.0;
    if (atividade === 'baixa') return 1.4;
    if (atividade === 'alta') return 2.0;
    return castrado ? 1.6 : 1.8;
  }
  if (fase === 'filhote12') return 2.5;
  if (atividade === 'baixa') return 1.0;
  if (atividade === 'alta') return 1.6;
  return castrado ? 1.2 : 1.4;
}

// Cálculo puro (sem DOM) — testável isoladamente
function calcularNutricao({ especie, peso, ecc, fase, castrado, atividade, kcalKg }) {
  const filhote = fase !== 'adulto';
  const fator = fatorManutencao(especie, fase, castrado, atividade);
  const r = { filhote, fator };
  if (filhote) {
    r.objetivo = fase === 'gestante' ? 'gestacao' : fase === 'lactante' ? 'lactacao' : 'crescer';
    r.kcalMeta = r.kcalManter = RER(peso) * fator;
  } else {
    r.pesoIdeal = peso / (1 + (ecc - 5) * 0.1);
    r.difPct = (ecc - 5) * 10; // + excesso, − falta
    r.kcalManter = RER(r.pesoIdeal) * fator;
    if (ecc >= 6) {
      r.objetivo = 'perder';
      r.kcalMeta = RER(r.pesoIdeal) * (especie === 'gato' ? 0.8 : 1.0);
      // perda segura de ~1% do peso por semana
      r.semanas = Math.ceil(Math.log(r.pesoIdeal / peso) / Math.log(0.99));
      r.kgSemana = peso * 0.01;
    } else if (ecc <= 4) {
      r.objetivo = 'ganhar';
      r.kcalMeta = r.kcalManter;
    } else {
      r.objetivo = 'manter';
      r.kcalMeta = r.kcalManter;
    }
  }
  if (kcalKg) {
    r.gMeta = (r.kcalMeta / kcalKg) * 1000;
    r.gManter = (r.kcalManter / kcalKg) * 1000;
  }
  return r;
}

// Aceita "3800", "3.800", "3,800", "3800 kcal/kg"
function lerKcal(txt) {
  let t = String(txt).trim().toLowerCase().replace(/kcal.*$/, '').replace(/\s/g, '');
  if (/^\d{1,2}[.,]\d{3}$/.test(t)) t = t.replace(/[.,]/, '');
  return lerNumero(t);
}

let eccEscolhido = 5;

function ultimaAvaliacao(petId = estado.petAtual) {
  return estado.ecc
    .filter((r) => r.petId === petId)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0))[0] || null;
}

function renderEscala() {
  $('#ecc-escala').innerHTML = Object.keys(ECC_DESC).map((n) => `
    <button type="button" class="nota-ecc nivel-${n < 4 ? 'baixo' : n <= 5 ? 'ideal' : n <= 6 ? 'acima' : 'alto'}" role="radio"
      aria-checked="${Number(n) === eccEscolhido}" data-ecc="${n}" aria-label="ECC ${n}: ${ECC_DESC[n][0]}">${n}</button>`).join('');
  const [nome, desc] = ECC_DESC[eccEscolhido];
  $('#ecc-descricao').innerHTML = `<strong>${eccEscolhido} — ${nome}.</strong> ${desc}`;
}

function preencherFormEcc() {
  const p = petAtual();
  if (!p) return;
  const nutri = p.nutri || {};
  const pesos = pesosDoPet();
  $('#ecc-peso').value = pesos.length ? String(pesos[pesos.length - 1].kg).replace('.', ',') : '';
  eccEscolhido = ultimaAvaliacao()?.escore || 5;
  const meses = idadeEmMeses(p.nascimento);
  const fases = [...FASES[p.especie], ...(femeaInteira(p) && (meses === null || meses >= 6) ? [['gestante', 'Gestante (último terço)'], ['lactante', 'Amamentando filhotes']] : [])];
  $('#ecc-fase').innerHTML = fases.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  $('#ecc-fase').value = faseSugerida(p);
  const cast = p.castrado ?? nutri.castrado;
  $('#ecc-castrado').value = cast === false ? 'nao' : cast === true ? 'sim' : '';
  $('#ecc-castrado-rot').textContent = p.sexo === 'femea' ? 'Castrada?' : p.sexo === 'macho' ? 'Castrado?' : 'Castrado(a)?';
  $('#ecc-atividade').value = nutri.atividade || 'normal';
  $('#ecc-kcal').value = nutri.kcalKg ? String(nutri.kcalKg) : '';
  renderEscala();
  renderEcc();
}

// Lê o formulário; devolve { entrada } ou { erro }
function lerFormEcc() {
  const p = petAtual();
  const peso = lerNumero($('#ecc-peso').value);
  const kcalTxt = $('#ecc-kcal').value.trim();
  const kcalKg = kcalTxt ? lerKcal(kcalTxt) : null;
  if (!(peso >= 0.05 && peso <= 150)) return { erro: 'Informe o peso atual em kg (ex.: 6,2).' };
  if (kcalTxt && !(kcalKg >= 500 && kcalKg <= 6000)) {
    return { erro: kcalKg >= 50 && kcalKg < 600
      ? `${kcalTxt} parece estar em kcal por 100 g. Multiplique por 10 (ex.: ${Math.round(kcalKg * 10)}).`
      : 'Energia da ração: informe em kcal/kg (ração seca costuma ter entre 3.000 e 4.500).' };
  }
  return { entrada: {
    especie: p.especie, peso, ecc: eccEscolhido, fase: $('#ecc-fase').value,
    castrado: $('#ecc-castrado').value !== 'nao', atividade: $('#ecc-atividade').value, kcalKg,
  } };
}

// Guarda castração, atividade e energia da ração no cadastro do pet
function salvarPreferenciasNutri() {
  const p = petAtual();
  if (!p) return;
  const kcalTxt = $('#ecc-kcal').value.trim();
  const kcal = kcalTxt ? lerKcal(kcalTxt) : null;
  // "Não sei" não vira "castrado": isso mudaria riscos, sintomas e vacinas de fêmeas inteiras
  const v = $('#ecc-castrado').value;
  if (v) p.castrado = v === 'sim'; else delete p.castrado;
  p.nutri = {
    castrado: v ? p.castrado : undefined,
    atividade: $('#ecc-atividade').value,
    kcalKg: kcal >= 500 && kcal <= 6000 ? Math.round(kcal) : (p.nutri?.kcalKg || null),
  };
  salvar();
}

$('#form-ecc').addEventListener('submit', (ev) => ev.preventDefault());
$('#form-ecc').addEventListener('input', renderEcc);
// 'change' só guarda as preferências: o resultado já é redesenhado a cada 'input'. Redesenhar aqui
// trocaria o botão "Salvar" no meio do toque (o campo perde o foco ao tocar) e o toque se perderia.
$('#form-ecc').addEventListener('change', (ev) => {
  if (['ecc-castrado', 'ecc-atividade', 'ecc-kcal'].includes(ev.target.id)) salvarPreferenciasNutri();
});
$('#ecc-escala').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-ecc]');
  if (!b) return;
  eccEscolhido = Number(b.dataset.ecc);
  renderEscala();
  renderEcc();
});

const fmtKcal = (n) => fmtInt(n) + ' kcal';
const fmtGInt = (n) => fmtInt(n) + ' g';

function renderEcc() {
  const out = $('#ecc-resultado');
  const { entrada, erro } = lerFormEcc();
  if (erro) { out.innerHTML = `<p class="erro">${esc(erro)}</p>`; return; }
  const r = calcularNutricao(entrada);
  const racao = racaoDoPet();
  const nRef = racao?.refeicoes.length || 2;
  const temKcal = !!entrada.kcalKg;

  const objetivoTxt = { perder: 'para emagrecer', ganhar: 'para ganhar peso', manter: 'para manter', crescer: 'crescimento', gestacao: 'gestação', lactacao: 'amamentação' }[r.objetivo];
  const ideal = r.filhote
    ? ['Peso ideal', '—', r.objetivo === 'crescer' ? 'filhote em crescimento' : r.objetivo === 'gestacao' ? 'gestante: não fazer dieta' : 'amamentando: não fazer dieta']
    : ['Peso ideal', fmtKg(r.pesoIdeal), r.difPct > 0 ? `${r.difPct}% acima do ideal` : r.difPct < 0 ? `${-r.difPct}% abaixo do ideal` : 'está no peso ideal'];
  const tiles = [
    ideal,
    ['Meta calórica', fmtKcal(r.kcalMeta) + '/dia', objetivoTxt],
    ['Ração por dia', temKcal ? fmtGInt(r.gMeta) : '—', temKcal ? `≈ ${fmtGInt(r.gMeta / nRef)} × ${nRef} refeições` : 'informe a energia da ração'],
  ];

  let plano = '';
  const g = (v) => (temKcal ? ` ≈ <strong>${fmtGInt(v)}/dia</strong>` : '');
  if (r.objetivo === 'perder') {
    plano = `
      <li><strong>1. Emagrecer até ${fmtKg(r.pesoIdeal)}:</strong> ${fmtKcal(r.kcalMeta)}/dia${g(r.gMeta)}.
        Perda segura de cerca de 1% do peso por semana (≈ ${fmtNum(r.kgSemana * 1000, 0)} g/semana): por volta de <strong>${plural(r.semanas, 'semana', 'semanas')}</strong>.</li>
      <li><strong>2. Depois, para manter ${fmtKg(r.pesoIdeal)}:</strong> ${fmtKcal(r.kcalManter)}/dia${g(r.gManter)}.</li>`;
  } else if (r.objetivo === 'ganhar') {
    plano = `
      <li><strong>Ganhar até ${fmtKg(r.pesoIdeal)}:</strong> ${fmtKcal(r.kcalMeta)}/dia${g(r.gMeta)}. Aumente aos poucos e pese a cada 2 semanas.</li>
      <li><strong>Para manter ${fmtKg(r.pesoIdeal)}:</strong> a mesma quantidade${g(r.gManter)}.</li>
      <li>Magreza pode ter causa médica (vermes, dentes, doenças). Vale uma consulta.</li>`;
  } else if (r.objetivo === 'manter') {
    plano = `<li><strong>Manter ${fmtKg(r.pesoIdeal)}:</strong> ${fmtKcal(r.kcalManter)}/dia${g(r.gManter)}. Reavalie o ECC a cada 1–2 meses.</li>`;
  } else if (r.objetivo === 'gestacao') {
    plano = `<li><strong>Gestação:</strong> ${fmtKcal(r.kcalMeta)}/dia${g(r.gMeta)} nas últimas semanas. Até lá, a quantidade normal de adulta; aumente aos poucos a partir da 2ª metade da gestação.</li>
      <li>Ofereça ração de filhote (mais energia e cálcio na medida certa) dividida em várias refeições. Não dê suplemento de cálcio por conta própria. Acompanhe com o veterinário.</li>`;
  } else if (r.objetivo === 'lactacao') {
    plano = `<li><strong>Amamentação:</strong> cerca de ${fmtKcal(r.kcalMeta)}/dia${g(r.gMeta)}. Com ninhada grande pode precisar de mais: deixe ração de filhote à vontade e água sempre fresca.</li>
      <li>O pico de necessidade é 3 a 4 semanas após o parto. Se ela emagrecer muito, tremer ou ficar agitada, procure o veterinário (risco de eclampsia).</li>`;
  } else {
    plano = `<li><strong>Crescimento:</strong> ${fmtKcal(r.kcalMeta)}/dia${g(r.gMeta)} com o peso de hoje. Recalcule a cada pesagem: a necessidade muda rápido.</li>
      <li>Use ração própria para filhotes. Para ECC fora de 4–5, converse com o veterinário antes de mudar a quantidade.</li>`;
  }

  let comparacao = '';
  if (temKcal && racao && racao.refeicoes.length) {
    const atual = totalDia(racao.refeicoes);
    const dif = ((atual - r.gMeta) / r.gMeta) * 100;
    const txt = Math.abs(dif) <= 5 ? 'dentro da meta'
      : `${fmtNum(Math.abs(dif), 0)}% ${dif > 0 ? 'acima' : 'abaixo'} da meta (${dif > 0 ? '+' : '−'}${fmtGInt(Math.abs(atual - r.gMeta))})`;
    comparacao = `<p class="comparacao ${Math.abs(dif) <= 5 ? 'ok' : 'perto'}">Hoje o alimentador libera <strong>${fmtG(atual)}/dia</strong>: ${txt}.</p>`;
  }

  out.innerHTML = `
    <dl class="fatos fatos-3">${tiles.map(([rot, val, sub]) => `<div><dt>${rot}</dt><dd>${val}<small>${sub}</small></dd></div>`).join('')}</dl>
    <ul class="plano">${plano}</ul>
    ${comparacao}
    <div class="linha-botoes acoes-ecc">
      ${temKcal ? `<button type="button" class="btn" id="btn-aplicar-alimentador">Programar ${fmtGInt(r.gMeta)}/dia no alimentador</button>` : ''}
      <button type="button" class="btn primario" id="btn-salvar-ecc">Salvar avaliação</button>
    </div>
    <p class="nota">Estimativa (energia de repouso = 70 × peso<sup>0,75</sup>; fator ${fmtNum(r.fator, 1)}${r.objetivo === 'perder' ? `; emagrecimento: ${entrada.especie === 'gato' ? '0,8' : '1,0'} × repouso no peso ideal` : ''}). Petiscos entram na conta: no máximo 10% das calorias. Confirme o plano com o veterinário${entrada.especie === 'gato' ? '. Gatos nunca devem ficar em jejum nem ter corte brusco de comida (risco de lipidose hepática)' : ''}.</p>
    <p class="fontes">Fontes: <a href="${F.merck[1]}" target="_blank" rel="noopener">fatores de energia (Manual Merck)</a> · <a href="${F.aaha[1]}" target="_blank" rel="noopener">10% de excesso por ponto de ECC (AAHA 2021)</a> · <a href="https://wsava.org/global-guidelines/global-nutrition-guidelines/" target="_blank" rel="noopener">escala de ECC (WSAVA)</a></p>`;
}

$('#ecc-resultado').addEventListener('click', (ev) => {
  const { entrada } = lerFormEcc();
  if (!entrada) return;
  const r = calcularNutricao(entrada);
  if (ev.target.closest('#btn-salvar-ecc')) {
    salvarPreferenciasNutri();
    estado.ecc.push({
      id: novoId(), petId: estado.petAtual, data: hojeISO(), escore: entrada.ecc, peso: Math.round(entrada.peso * 100) / 100,
      pesoIdeal: r.filhote ? null : Math.round(r.pesoIdeal * 100) / 100,
      kcalMeta: Math.round(r.kcalMeta), gMeta: r.gMeta ? Math.round(r.gMeta) : null, criado: Date.now(),
    });
    marcarAjuda('ecc'); marcarAjuda('kcal');
    salvar();
    renderTudo();
    const b = $('#btn-salvar-ecc');
    if (b) { b.textContent = 'Avaliação salva ✓'; b.disabled = true; }
  }
  const ap = ev.target.closest('#btn-aplicar-alimentador');
  if (ap && r.gMeta && pedeConfirmacao(ap, `Trocar as gramas do alimentador por ${fmtGInt(r.gMeta)}/dia?`)) {
    salvarPreferenciasNutri();
    const atual = racaoDoPet();
    const horas = atual && atual.refeicoes.length ? atual.refeicoes.map((x) => x.hora) : ['08:00', '18:00'];
    const porRef = Math.round(r.gMeta / horas.length);
    const refeicoes = horas.map((hora) => ({ hora, g: porRef }));
    if (atual) Object.assign(atual, { refeicoes, atualizado: hojeISO() });
    else estado.racoes.push({ id: 'rac-' + estado.petAtual, petId: estado.petAtual, marca: '', refeicoes, atualizado: hojeISO(), criado: Date.now() });
    salvar();
    preencherFormRacao();
    renderTudo();
  }
});

$('#lista-ecc').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-remover-ecc]');
  if (b && pedeConfirmacao(b)) {
    estado.ecc = estado.ecc.filter((x) => x.id !== b.dataset.removerEcc);
    salvar();
    renderTudo();
  }
});

function renderListaEcc() {
  const regs = estado.ecc.filter((r) => r.petId === estado.petAtual)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
  $('#lista-ecc').innerHTML = regs.length ? regs.map((r) => `
    <li>
      <div class="info">
        <div class="principal">ECC ${r.escore} — ${ECC_DESC[r.escore][0]}</div>
        <div class="secundario">${fmtData(r.data)} · ${fmtKg(r.peso)}${r.pesoIdeal ? ' · ideal ' + fmtKg(r.pesoIdeal) : ''} · ${fmtInt(r.kcalMeta)} kcal/dia${r.gMeta ? ' · ' + fmtInt(r.gMeta) + ' g/dia' : ''}</div>
      </div>
      <button type="button" class="btn pequeno perigo" data-remover-ecc="${r.id}">Excluir</button>
    </li>`).join('') : '<li class="vazio">Nenhuma avaliação salva. Escolha o escore e toque em "Salvar avaliação".</li>';
}

/* ---------- Valores em reais ---------- */
// Aceita "189,90", "R$ 1.234,56", "59.9"
function lerValor(txt) {
  let t = String(txt || '').replace(/r\$/i, '').replace(/\s/g, '');
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // "1.500" = mil e quinhentos
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
const fmtReais = (n) => formato('brl', { style: 'currency', currency: 'BRL' }).format(n);
const mesDe = (iso) => iso.slice(0, 7);
function somarDias(iso, n) { const d = dataLocal(iso); d.setDate(d.getDate() + n); return paraISO(d); }
const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmtMes = (ym) => `${NOMES_MES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;

/* ---------- Fotos (IndexedDB: cabe muito mais que o localStorage) ---------- */
const FotosDB = (() => {
  let conexao = null;
  function abrir() {
    if (!conexao) {
      conexao = new Promise((ok, falha) => {
        try {
          const req = indexedDB.open('diario-pet-fotos', 1);
          req.onupgradeneeded = () => req.result.createObjectStore('fotos');
          req.onsuccess = () => ok(req.result);
          req.onerror = () => { conexao = null; falha(req.error); };
          req.onblocked = () => { conexao = null; falha(new Error('bloqueado')); };
        } catch (e) { conexao = null; falha(e); }
      });
    }
    return conexao;
  }
  async function operar(modo, fn) {
    const db = await abrir();
    return new Promise((ok, falha) => {
      const tx = db.transaction('fotos', modo);
      const req = fn(tx.objectStore('fotos'));
      tx.oncomplete = () => ok(req ? req.result : undefined);
      tx.onerror = () => falha(tx.error);
      tx.onabort = () => falha(tx.error || new Error('abortada'));
    });
  }
  return {
    salvar: (id, url) => operar('readwrite', (st) => st.put(url, id)),
    ler: (id) => operar('readonly', (st) => st.get(id)),
    apagar: (id) => operar('readwrite', (st) => st.delete(id)).catch(() => {}),
  };
})();
const cacheFotos = new Map();

// Reduz a foto antes de guardar (celulares tiram fotos de vários MB)
function comprimirImagem(arquivo, max = 1024, qualidade = 0.78, quadrado = false) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight, sx = 0, sy = 0, sw = w, sh = h;
      if (quadrado) { const lado = Math.min(w, h); sx = (w - lado) / 2; sy = (h - lado) / 2; sw = sh = w = h = lado; }
      const f = Math.min(1, max / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * f); c.height = Math.round(h * f);
      c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', qualidade));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('imagem inválida')); };
    img.src = url;
  });
}

// Preenche <img data-foto="id"> depois de desenhar a lista
function carregarFotos(raiz) {
  raiz.querySelectorAll('img[data-foto]').forEach((img) => {
    const id = img.dataset.foto;
    if (cacheFotos.has(id)) { img.src = cacheFotos.get(id); return; }
    FotosDB.ler(id).then((url) => { if (url) { cacheFotos.set(id, url); img.src = url; } }).catch(() => {});
  });
}
const miniatura = (fotoId) => (fotoId ? `<button type="button" class="foto-mini" data-ver-foto="${fotoId}" aria-label="Ver foto"><img data-foto="${fotoId}" alt=""></button>` : '');

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-ver-foto]');
  if (b) {
    const img = b.querySelector('img');
    if (img && img.src) { $('#visor-foto img').src = img.src; $('#visor-foto').hidden = false; }
  }
});
$('#visor-foto').addEventListener('click', () => { $('#visor-foto').hidden = true; });

async function guardarFotoDoCampo(campo, idFoto, max = 1024) {
  const arquivo = campo.files && campo.files[0];
  if (!arquivo) return null;
  const url = await comprimirImagem(arquivo, max);
  await FotosDB.salvar(idFoto, url);
  cacheFotos.set(idFoto, url);
  return idFoto;
}

/* ---------- Avatar do pet: foto ou ícone de raça ---------- */
const PALAVRAS_ICONE = [
  ['caramelo', 'cao-caramelo'], ['yorkshire', 'cao-yorkshire'], ['york', 'cao-yorkshire'], ['shih', 'cao-shih-tzu'], ['shitzu', 'cao-shih-tzu'], ['shitsu', 'cao-shih-tzu'], ['shi tzu', 'cao-shih-tzu'],
  ['poodle', 'cao-poodle'], ['labrador', 'cao-labrador'], ['golden', 'cao-golden'], ['pinscher', 'cao-pinscher'],
  ['dachshund', 'cao-dachshund'], ['salsicha', 'cao-dachshund'], ['teckel', 'cao-dachshund'], ['bulldog', 'cao-bulldog-frances'],
  ['buldogue', 'cao-bulldog-frances'], ['pug', 'cao-pug'], ['carlino', 'cao-pug'], ['spitz', 'cao-spitz'], ['lulu', 'cao-spitz'], ['beagle', 'cao-beagle'],
  ['border', 'cao-border-collie'], ['husky', 'cao-husky'], ['jack', 'cao-jack-russell'], ['paulistinha', 'cao-fox-paulistinha'],
  ['terrier brasileiro', 'cao-fox-paulistinha'], ['maltes', 'cao-maltes'], ['lhasa', 'cao-lhasa'], ['lasa', 'cao-lhasa'], ['preto', 'cao-srd-preto'],
  ['siames', 'gato-siames'], ['persa', 'gato-persa'], ['maine', 'gato-maine-coon'], ['angora', 'gato-angora'], ['frajola', 'gato-frajola'],
  ['escaminha', 'gato-escaminha'], ['preto', 'gato-preto'], ['branco', 'gato-branco'], ['laranja', 'gato-laranja'], ['cinza', 'gato-cinza'],
];
function iconePadrao(p) {
  const txt = normalizar(p.raca);
  for (const [palavra, id] of PALAVRAS_ICONE) if (txt.includes(palavra) && ICONES[id].especie === p.especie) return id;
  return p.especie === 'gato' ? 'gato-laranja' : 'cao-caramelo';
}
function avatarHTML(p, tam = 48) {
  // só aceita foto em data:image (a foto pode ter vindo de outro aparelho pela sincronização)
  if (typeof p.foto === 'string' && FOTO_SEGURA.test(p.foto)) return `<img class="foto-pet" src="${p.foto}" alt="" width="${tam}" height="${tam}">`;
  const id = p.icone && ICONES[p.icone]?.especie === p.especie ? p.icone : iconePadrao(p);
  return svgIcone(id, tam);
}

let fotoForm = '';
let iconeForm = '';
let corForm = ''; // cor do pet escolhida no formulário ('' = automática)
function atualizarPreviaAvatar() {
  const especie = $('#pet-especie').value;
  if (iconeForm && ICONES[iconeForm]?.especie !== especie) iconeForm = '';
  const previa = { especie, raca: $('#pet-raca').value, foto: fotoForm, icone: iconeForm };
  $('#pet-avatar-previa').innerHTML = avatarHTML(previa, 72);
  $('#btn-remover-foto').hidden = !fotoForm;
  const escolhido = fotoForm ? null : (iconeForm || iconePadrao(previa));
  $('#galeria-icones').innerHTML = Object.entries(ICONES).filter(([, o]) => o.especie === especie).map(([id, o]) => `
    <button type="button" class="opcao-icone" role="radio" aria-checked="${id === escolhido}" data-icone="${id}" title="${o.nome}">
      ${svgIcone(id, 44)}<span>${o.nome}</span>
    </button>`).join('');
}
$('#galeria-icones').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-icone]');
  if (!b) return;
  iconeForm = b.dataset.icone;
  fotoForm = '';
  atualizarPreviaAvatar();
});
$('#pet-foto').addEventListener('change', async (ev) => {
  const arquivo = ev.target.files[0];
  if (!arquivo) return;
  try {
    fotoForm = await comprimirImagem(arquivo, 256, 0.82, true);
    atualizarPreviaAvatar();
  } catch (e) {
    $('#pet-erro').textContent = 'Não foi possível abrir essa imagem. Tente outra foto.';
    $('#pet-erro').hidden = false;
  }
  ev.target.value = '';
});
$('#btn-remover-foto').addEventListener('click', () => { fotoForm = ''; atualizarPreviaAvatar(); });
$('#pet-especie').addEventListener('change', atualizarPreviaAvatar);
$('#pet-raca').addEventListener('input', atualizarPreviaAvatar);

/* ---------- Agenda: eventos genéricos (.ics e Google Agenda) ---------- */
const escICS = (t) => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function dobrarICS(linha) {
  const partes = [];
  let atual = '';
  for (const ch of linha) {
    if (new TextEncoder().encode(atual + ch).length > 73) { partes.push(atual); atual = ' '; }
    atual += ch;
  }
  partes.push(atual);
  return partes.join('\r\n');
}
const compacto = (iso) => iso.replace(/-/g, '');
function inicioFimHora(ev) {
  const [h, m] = ev.hora.split(':').map(Number);
  const fim = dataLocal(ev.data);
  fim.setHours(h, m + (ev.duracaoMin || 10));
  const hm = (d) => `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  return [`${compacto(ev.data)}T${ev.hora.replace(':', '')}00`, `${compacto(paraISO(fim))}T${hm(fim)}`];
}
// ev: { uid, titulo, detalhes, data, hora?, rrule?, alarmes? }
function veventICS(ev) {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const l = ['BEGIN:VEVENT', `UID:${ev.uid}@diario-do-pet`, `DTSTAMP:${agora}`];
  if (ev.hora) { const [ini, fim] = inicioFimHora(ev); l.push(`DTSTART:${ini}`, `DTEND:${fim}`); }
  else l.push(`DTSTART;VALUE=DATE:${compacto(ev.data)}`, `DTEND;VALUE=DATE:${compacto(somarDias(ev.data, 1))}`);
  if (ev.rrule) l.push(`RRULE:${ev.rrule}`);
  l.push(`SUMMARY:${escICS(ev.titulo)}`, `DESCRIPTION:${escICS(ev.detalhes)}`);
  for (const t of ev.alarmes || []) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escICS(ev.titulo)}`, `TRIGGER:${t}`, 'END:VALARM');
  l.push('END:VEVENT');
  return l;
}
function arquivoICS(eventos) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Diario do Pet//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...eventos.flatMap(veventICS), 'END:VCALENDAR', ''].map(dobrarICS).join('\r\n');
}
function linkGoogle(ev) {
  const dates = ev.hora ? inicioFimHora(ev).join('/') : `${compacto(ev.data)}/${compacto(somarDias(ev.data, 1))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: ev.titulo, dates, details: ev.detalhes });
  if (ev.rrule) q.set('recur', 'RRULE:' + ev.rrule);
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
const nomeArquivo = (...partes) => partes.join('-').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function baixarTexto(nome, texto, tipo = 'text/calendar;charset=utf-8') {
  const url = URL.createObjectURL(texto instanceof Blob ? texto : new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
// Um só jeito de pôr na agenda: como site (ou app instalado), um arquivo .ics com todos os horários,
// que abre na agenda do celular. No visualizador do claude.ai o .ics não baixa: lá vai o link do Google Agenda
// (um por horário, porque o link só leva um evento).
const EVENTOS = new Map();
function botoesEvento(chave, eventos) {
  EVENTOS.set(chave, eventos);
  if (!EMBUTIDO) return `<button type="button" class="btn pequeno" data-agenda-evento="${chave}">${ic('agenda')}Pôr na agenda</button>`;
  return eventos.map((ev) => `<a class="btn pequeno" href="${esc(linkGoogle(ev))}" target="_blank" rel="noopener">${ic('agenda')}Pôr na agenda${eventos.length > 1 && ev.hora ? ' · ' + esc(ev.hora) : ''}</a>`).join('');
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-agenda-evento]');
  if (!b) return;
  const evs = EVENTOS.get(b.dataset.agendaEvento);
  if (evs) baixarTexto(nomeArquivo('lembrete', evs[0].titulo) + '.ics', arquivoICS(evs));
});
const nomePet = (petId) => estado.pets.find((p) => p.id === petId)?.nome || 'Pet';

/* ---------- Remédios: estoque e lembretes ---------- */
function estoqueRemedio(r) {
  if (!(r.estoque > 0) || !(r.dosesDia > 0)) return null;
  const base = r.estoqueData && r.estoqueData > r.inicio ? r.estoqueData : r.inicio;
  const diasUso = Math.max(0, diasEntre(base, hojeISO()));
  const restante = Math.max(0, Math.round((r.estoque - r.dosesDia * diasUso) * 10) / 10);
  const diasRestantes = Math.floor(restante / r.dosesDia);
  return { restante, diasRestantes, acaba: somarDias(hojeISO(), diasRestantes) };
}
function eventosRemedio(r) {
  const ate = r.fim ? `;UNTIL=${compacto(r.fim)}T235959` : '';
  const inicio = r.inicio > hojeISO() ? r.inicio : hojeISO();
  return (r.horas || []).map((hora) => ({
    uid: `rem-${r.id}-${hora.replace(':', '')}`,
    titulo: `${nomePet(r.petId)}: ${r.nome}${r.dose ? ` (${r.dose})` : ''}`,
    detalhes: `Dar ${r.nome}${r.dose ? ', ' + r.dose : ''}${r.horarios ? '. ' + r.horarios : ''}.\nRegistrado no Diário do Pet.`,
    data: inicio, hora, rrule: 'FREQ=DAILY' + ate, alarmes: ['PT0M'],
  }));
}

/* ---------- Estoque de ração (um saco pode ser dividido entre pets) ---------- */
// Quem guarda o saco: o próprio pet, ou o pet com quem ele divide
function sacoDono(p) {
  if (p?.sacoDe) { const d = estado.pets.find((x) => x.id === p.sacoDe); if (d) return d; }
  return p;
}
function petsDoSaco(dono) { return [dono, ...estado.pets.filter((x) => x.id !== dono.id && x.sacoDe === dono.id)]; }
function consumoDoPet(id) { const r = racaoDoPet(id); return r && r.refeicoes.length ? totalDia(r.refeicoes) : 0; }
function estoqueRacao(p) {
  const dono = sacoDono(p);
  const s = dono?.saco;
  if (!s || !(s.kg > 0)) return null;
  const partes = petsDoSaco(dono).map((x) => ({ pet: x, g: consumoDoPet(x.id) }));
  const consumo = Math.round(partes.reduce((t, x) => t + x.g, 0) * 10) / 10;
  const total = s.kg * 1000;
  const restanteG = Math.max(0, total - consumo * Math.max(0, diasEntre(s.abertura, hojeISO())));
  const diasRestantes = consumo ? Math.floor(restanteG / consumo) : null;
  return {
    consumo, partes, dono, restanteG, diasRestantes, pct: restanteG / total,
    acaba: diasRestantes !== null ? somarDias(hojeISO(), diasRestantes) : null,
    duracao: consumo ? Math.floor(total / consumo) : null,
    custoDia: s.preco && consumo ? s.preco / (total / consumo) : null,
  };
}

function preencherFormSaco() {
  const p = petAtual();
  if (!p) return;
  const dono = sacoDono(p);
  const s = dono.saco;
  // Dividir com outros pets
  const outros = estado.pets.filter((x) => x.id !== dono.id);
  $('#saco-dividir').hidden = !outros.length;
  $('#saco-dividir-lista').innerHTML = outros.map((x) => `<label class="check"><input type="checkbox" data-dividir="${x.id}"${x.sacoDe === dono.id ? ' checked' : ''}> ${esc(x.nome)}${x.saco && x.sacoDe !== dono.id ? ' <small class="dica-campo">(deixa de usar o saco próprio)</small>' : ''}</label>`).join('');
  $('#saco-kg').value = s ? String(s.kg).replace('.', ',') : '';
  $('#saco-abertura').value = s ? s.abertura : hojeISO();
  $('#saco-abertura').max = hojeISO();
  $('#saco-preco').value = s && s.preco ? String(s.preco.toFixed(2)).replace('.', ',') : '';
  $('#saco-validade').value = s?.validade || '';
  $('#saco-erro').hidden = true;
  $('#btn-salvar-saco').textContent = s ? 'Salvar alterações do saco' : 'Salvar saco';
}

function salvarSaco(p, kg, abertura, preco, novo, validade = '') {
  const id = novo || !p.saco?.id ? novoId() : p.saco.id;
  p.saco = { id, kg, abertura, preco: preco || null, validade: validade || '' };
  sincronizarGasto({ tipo: 'saco', id }, p.id, preco ? { data: abertura, valor: preco, categoria: 'racao', descricao: `Saco de ração ${fmtNum(kg, kg % 1 ? 1 : 0)} kg`, marca: racaoDoPet(p.id)?.marca || '' } : null);
}

$('#form-saco').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const p = petAtual();
  const erro = $('#saco-erro');
  const kg = lerNumero($('#saco-kg').value);
  const abertura = $('#saco-abertura').value;
  const precoTxt = $('#saco-preco').value.trim();
  const preco = precoTxt ? lerValor(precoTxt) : null;
  let msg = '';
  if (!(kg >= 0.1 && kg <= 50)) msg = 'Informe o tamanho do saco em kg (ex.: 10,1).';
  else if (!abertura) msg = 'Informe quando o saco foi aberto.';
  else if (abertura > hojeISO()) msg = 'A data de abertura não pode estar no futuro.';
  else if (precoTxt && !(preco > 0)) msg = 'Preço inválido (ex.: 189,90).';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const dono = sacoDono(p);
  salvarSaco(dono, kg, abertura, preco, false, $('#saco-validade').value);
  // quem divide o saco
  document.querySelectorAll('#saco-dividir-lista [data-dividir]').forEach((cb) => {
    const outro = estado.pets.find((x) => x.id === cb.dataset.dividir);
    if (!outro) return;
    if (cb.checked && outro.sacoDe !== dono.id) {
      for (const seg of estado.pets.filter((x) => x.sacoDe === outro.id)) seg.sacoDe = dono.id; // quem dividia com ele vem junto
      outro.sacoDe = dono.id;
    } else if (!cb.checked && outro.sacoDe === dono.id) delete outro.sacoDe;
  });
  marcarAjuda('saco');
  salvar();
  preencherFormSaco();
  renderTudo();
});

$('#saco-resumo').addEventListener('click', (ev) => {
  const b = ev.target.closest('#btn-saco-novo');
  if (!b || !pedeConfirmacao(b, 'Abri hoje um saco igual?')) return;
  const p = sacoDono(petAtual());
  salvarSaco(p, p.saco.kg, hojeISO(), p.saco.preco, true, '');
  salvar();
  preencherFormSaco();
  renderTudo();
});

function renderSaco() {
  const p = petAtual();
  const el = $('#saco-resumo');
  const e = estoqueRacao(p);
  if (!e) { el.innerHTML = '<p class="vazio-texto">Informe o saco de ração aberto para saber quando vai acabar.</p>'; return; }
  const s = e.dono.saco;
  const dividido = e.partes.length > 1
    ? `<p class="em-uso">${ic('pata')}<span><strong>Saco dividido:</strong> ${e.partes.map((x) => `${esc(x.pet.nome)} ${x.g ? fmtG(x.g) : '(sem alimentador)'}`).join(' + ')} = <strong>${fmtG(e.consumo)}/dia</strong>${e.dono.id !== p.id ? ` · o saco está cadastrado em ${esc(e.dono.nome)}` : ''}</span></p>` : '';
  let linha;
  if (!e.consumo) linha = 'Configure os horários do alimentador abaixo para calcular quando a ração acaba.';
  else if (e.diasRestantes <= 0) linha = '<strong>A ração deste saco já deve ter acabado.</strong> Abriu outro? Toque em "Abri um saco novo".';
  else linha = `Restam cerca de <strong>${fmtNum(e.restanteG / 1000, 1)} kg</strong>: acaba por volta de <strong>${fmtData(e.acaba)}</strong> (${plural(e.diasRestantes, 'dia', 'dias')}).`;
  const nivel = e.diasRestantes !== null && e.diasRestantes <= 5 ? 'baixo' : 'ok';
  el.innerHTML = `
    <div class="barra-estoque ${nivel}" role="img" aria-label="Estoque: ${Math.round(e.pct * 100)}%"><span style="width:${Math.max(2, Math.round(e.pct * 100))}%"></span></div>
    <p class="estoque-txt">${linha}</p>
    ${dividido}
    <p class="nota">Saco de ${fmtNum(s.kg, s.kg % 1 ? 1 : 0)} kg aberto em ${fmtData(s.abertura)}${e.duracao ? ` · dura ~${plural(e.duracao, 'dia', 'dias')}` : ''}${e.custoDia ? ` · ≈ ${fmtReais(e.custoDia)} por dia` : ''}</p>
    <button type="button" class="btn" id="btn-saco-novo">Abri um saco novo hoje</button>`;
}


/* ---------- Alimentos que o pet pode comer (e quanto) ---------- */
// kcal por 100 g (referência USDA/TACO para alimentos in natura; média de mercado para petiscos)
const ALIMENTOS = [
  // frutas
  { id: 'maca', g: 'frutas', nome: 'Maçã', cao: 1, gato: 0, kcal: 52, un: ['fatia fina', 15, 'fatias finas'], prep: 'sem sementes e sem o miolo', acucar: 1 },
  { id: 'banana', g: 'frutas', nome: 'Banana', cao: 1, gato: 1, kcal: 89, un: ['rodela', 8, 'rodelas'], prep: 'sem casca', acucar: 1 },
  { id: 'melancia', g: 'frutas', nome: 'Melancia', cao: 1, gato: 1, kcal: 30, un: ['cubo de 2 cm', 10, 'cubos de 2 cm'], prep: 'sem sementes e sem casca' },
  { id: 'melao', g: 'frutas', nome: 'Melão', cao: 1, gato: 1, kcal: 34, un: ['cubo de 2 cm', 10, 'cubos de 2 cm'], prep: 'sem sementes e sem casca' },
  { id: 'mamao', g: 'frutas', nome: 'Mamão', cao: 1, gato: 0, kcal: 43, un: ['cubo de 2 cm', 10, 'cubos de 2 cm'], prep: 'sem sementes e sem casca' },
  { id: 'manga', g: 'frutas', nome: 'Manga', cao: 1, gato: 0, kcal: 60, un: ['cubo de 2 cm', 10, 'cubos de 2 cm'], prep: 'sem casca e sem caroço (o caroço engasga)', acucar: 1 },
  { id: 'pera', g: 'frutas', nome: 'Pera', cao: 1, gato: 0, kcal: 57, un: ['fatia fina', 15, 'fatias finas'], prep: 'sem sementes e sem o miolo', acucar: 1 },
  { id: 'morango', g: 'frutas', nome: 'Morango', cao: 1, gato: 1, kcal: 32, un: ['morango', 12, 'morangos'], prep: 'lavado, sem as folhas' },
  { id: 'mirtilo', g: 'frutas', nome: 'Mirtilo (blueberry)', cao: 1, gato: 1, kcal: 57, un: ['frutinha', 1.5, 'frutinhas'], prep: 'lavado' },
  // verduras e legumes
  { id: 'cenoura', g: 'verduras', nome: 'Cenoura', cao: 1, gato: 1, kcal: 41, un: ['rodela', 5, 'rodelas'], prep: 'crua em palitos (cão) ou cozida e amassada (gato)' },
  { id: 'abobrinha', g: 'verduras', nome: 'Abobrinha', cao: 1, gato: 1, kcal: 17, un: ['rodela', 8, 'rodelas'], prep: 'cozida, sem tempero' },
  { id: 'abobora', g: 'verduras', nome: 'Abóbora', cao: 1, gato: 1, kcal: 26, un: ['colher de sopa', 15, 'colheres de sopa'], prep: 'cozida e amassada, sem casca e sem sementes' },
  { id: 'vagem', g: 'verduras', nome: 'Vagem', cao: 1, gato: 1, kcal: 31, un: ['vagem', 5, 'vagens'], prep: 'cozida, em pedaços' },
  { id: 'brocolis', g: 'verduras', nome: 'Brócolis', cao: 1, gato: 0, kcal: 35, un: ['buquê pequeno', 10, 'buquês pequenos'], prep: 'cozido; pouca quantidade (em excesso irrita o intestino)', capKg: 2 },
  { id: 'pepino', g: 'verduras', nome: 'Pepino', cao: 1, gato: 0, kcal: 15, un: ['rodela', 7, 'rodelas'], prep: 'cru, sem casca' },
  { id: 'chuchu', g: 'verduras', nome: 'Chuchu', cao: 1, gato: 0, kcal: 19, un: ['cubo de 2 cm', 8, 'cubos de 2 cm'], prep: 'cozido' },
  { id: 'batatadoce', g: 'verduras', nome: 'Batata-doce', cao: 1, gato: 0, kcal: 86, un: ['colher de sopa', 20, 'colheres de sopa'], prep: 'cozida, sem casca (nunca crua)', acucar: 1 },
  { id: 'ervilha', g: 'verduras', nome: 'Ervilha', cao: 1, gato: 1, kcal: 81, un: ['colher de chá', 5, 'colheres de chá'], prep: 'cozida, sem sal (não use a de lata com salmoura)' },
  // petiscos industrializados
  { id: 'bifinho', g: 'petiscos', nome: 'Bifinho / palitinho de carne', cao: 1, gato: 0, kcal: 300, un: ['bifinho', 7, 'bifinhos'], prep: 'próprio para cães', gordura: 1 },
  { id: 'biscoito', g: 'petiscos', nome: 'Biscoito para cães', cao: 1, gato: 0, kcal: 350, un: ['biscoito', 5, 'biscoitos'], prep: 'próprio para cães' },
  { id: 'dental', g: 'petiscos', nome: 'Petisco dental (tipo dental stick)', cao: 1, gato: 0, kcal: 280, un: ['palito do tamanho do porte', 15, 'palitos do tamanho do porte'], prep: 'do tamanho certo para o porte; sempre com alguém olhando', duro: 1 },
  { id: 'liofilizado', g: 'petiscos', nome: 'Petisco liofilizado (carne pura)', cao: 1, gato: 1, kcal: 350, un: ['pedacinho', 1, 'pedacinhos'], prep: 'sem tempero', proteina: 1 },
  { id: 'crocante-gato', g: 'petiscos', nome: 'Petisco crocante para gatos', cao: 0, gato: 1, kcal: 400, un: ['petisco', 0.6, 'petiscos'], prep: 'próprio para gatos', gordura: 1 },
  { id: 'cremoso-gato', g: 'petiscos', nome: 'Petisco cremoso em sachê (tubinho)', cao: 0, gato: 1, kcal: 50, un: ['tubinho', 14, 'tubinhos'], prep: 'próprio para gatos' },
  // outros
  { id: 'frango', g: 'outros', nome: 'Frango cozido', cao: 1, gato: 1, kcal: 165, un: ['colher de sopa desfiada', 15, 'colheres de sopa (desfiado)'], prep: 'peito sem pele, sem osso e sem tempero', proteina: 1 },
  { id: 'carne', g: 'outros', nome: 'Carne magra cozida', cao: 1, gato: 1, kcal: 190, un: ['colher de sopa', 15, 'colheres de sopa'], prep: 'patinho ou músculo, sem gordura e sem tempero', proteina: 1, gordura: 1 },
  { id: 'peixe', g: 'outros', nome: 'Peixe cozido', cao: 1, gato: 1, kcal: 120, un: ['colher de sopa', 15, 'colheres de sopa'], prep: 'tilápia ou merluza, sem espinhas e sem tempero', proteina: 1 },
  { id: 'ovo', g: 'outros', nome: 'Ovo cozido', cao: 1, gato: 1, kcal: 155, un: ['ovo inteiro', 50, 'ovos inteiros'], prep: 'bem cozido (nunca cru)', proteina: 1, gordura: 1 },
  { id: 'arroz', g: 'outros', nome: 'Arroz cozido', cao: 1, gato: 0, kcal: 130, un: ['colher de sopa', 25, 'colheres de sopa'], prep: 'sem sal e sem óleo' },
  { id: 'iogurte', g: 'outros', nome: 'Iogurte natural', cao: 1, gato: 0, kcal: 61, un: ['colher de sopa', 15, 'colheres de sopa'], prep: 'sem açúcar e sem adoçante (xilitol é veneno)', gordura: 1 },
  { id: 'sache', g: 'outros', nome: 'Sachê / ração úmida', cao: 1, gato: 1, kcal: 85, un: ['sachê', 85, 'sachês'], prep: 'conta como refeição: desconte da ração seca' },
];
const NUNCA_DAR = [
  ['Uva e uva-passa', 'lesão nos rins em cães: mais de 1 uva por 4,5 kg de peso já pode ser risco', 'cao'],
  ['Chocolate, café e energéticos', 'cafeína e teobromina: tremores, arritmia', 'cao gato'],
  ['Cebola, alho, alho-poró e cebolinha', 'destroem as hemácias (anemia), cru ou cozido', 'cao gato'],
  ['Xilitol (adoçante de chiclete, bala, pasta de dente)', 'hipoglicemia e lesão no fígado (só cães: gatos não têm esse risco)', 'cao'],
  ['Macadâmia', 'fraqueza e tremores', 'cao'],
  ['Abacate', 'caroço engasga e obstrui; casca e folhas fazem mal', 'cao gato'],
  ['Ossos cozidos', 'lascam e perfuram o intestino', 'cao gato'],
  ['Massa crua de pão ou pizza', 'fermenta no estômago', 'cao gato'],
  ['Bebida alcoólica', 'intoxicação grave', 'cao gato'],
  ['Comida temperada, salgada ou gordurosa (churrasco, frituras)', 'pancreatite e vômito', 'cao gato'],
  ['Leite de vaca', 'a maioria dos gatos adultos não digere a lactose', 'gato'],
  ['Atum de lata com frequência', 'sal em excesso e mercúrio; só atum causa desequilíbrio nutricional', 'gato'],
  ['Lírios (planta)', 'insuficiência renal em gatos, até o pólen', 'gato'],
  ['Raticidas (veneno de rato)', 'bromethalin: gatos são muito mais sensíveis que cães, e não há antídoto; procure veterinário na hora', 'cao gato'],
  ['Comigo-ninguém-pode, costela-de-adão, jiboia e lírio-da-paz (plantas)', 'dor e queimação na boca e garganta, vômito e inchaço; a planta não deve ficar ao alcance', 'cao gato'],
  ['Sagu (palmeira-sagu, cycas)', 'extremamente tóxico para cães: vômito, lesão no fígado e no sistema nervoso; procure veterinário na hora', 'cao'],
  ['Carne ou peixe crus', 'bactérias e parasitas', 'cao gato'],
];
const RACAS_ENGORDAM = ['labrador', 'golden', 'pug', 'bulldog-frances', 'dachshund', 'beagle', 'shih-tzu'];
const RACAS_BRAQUI = ['pug', 'bulldog-frances', 'shih-tzu', 'persa'];
let grupoAlim = 'frutas';

function perfilAlimentar(p) {
  const meses = idadeEmMeses(p.nascimento);
  const pesos = pesosDoPet();
  const kg = pesos.length ? pesos[pesos.length - 1].kg : null;
  const raca = racaDoGuia(p);
  const ecc = ultimaAvaliacao()?.escore ?? null;
  const filhote = meses !== null && meses < 12;
  const idoso = meses !== null && meses >= (p.especie === 'gato' ? 120 : 84);
  const doencas = estado.doencas.filter((d) => d.petId === p.id && d.situacao !== 'curada').map((d) => normalizar(d.nome)).join(' ');
  const carac = racaoDoPet()?.caracteristicas || [];
  const veterinaria = carac.includes('veterinaria');
  const poucaGordura = carac.includes('lowfat') || /pancreat|hiperlip|gastro|colite|enterit/.test(doencas);
  const diabetes = /diabet/.test(doencas);
  const renal = carac.includes('renal') || /\b(renal|rim|rins)\b/.test(doencas);
  const engorda = RACAS_ENGORDAM.includes(raca) || (ecc !== null && ecc >= 6);
  const braqui = RACAS_BRAQUI.includes(raca);
  // calorias do dia: meta da avaliação ECC ou estimativa pela fórmula de energia
  let kcalDia = ultimaAvaliacao()?.kcalMeta || null;
  if (!kcalDia && kg) kcalDia = RER(kg) * fatorManutencao(p.especie, faseSugerida(p), (p.castrado ?? p.nutri?.castrado) !== false, p.nutri?.atividade || 'normal');
  const pct = filhote || engorda || veterinaria ? 0.05 : 0.10;
  return { kg, meses, filhote, idoso, raca, ecc, veterinaria, poucaGordura, diabetes, renal, engorda, braqui, kcalDia, pct, limite: kcalDia ? kcalDia * pct : null };
}

function quantidadeMax(item, pf, especie) {
  if (!pf.limite || !pf.kg) return null;
  let g = (pf.limite / item.kcal) * 100;
  const capPorKg = item.capKg ?? (item.g === 'frutas' ? (especie === 'gato' ? 1.5 : 4) : item.g === 'verduras' ? (especie === 'gato' ? 2.5 : 8) : item.g === 'outros' ? (especie === 'gato' ? 6 : 10) : 99);
  g = Math.min(g, capPorKg * pf.kg);
  if (item.id === 'sache') g = Math.min(g * 2, 85 * Math.max(1, Math.round(pf.kg / 4))); // é comida, não petisco
  return g < 20 ? Math.max(1, Math.round(g)) : Math.round(g / 5) * 5;
}

function renderAlimentos() {
  const p = petAtual();
  if (!p) return;
  const pf = perfilAlimentar(p);
  const fase = pf.filhote ? 'filhote' : pf.idoso ? 'idoso' : pf.meses !== null ? 'adulto' : 'idade não informada';
  $('#alim-perfil').innerHTML = [ESPECIES[p.especie].nome, pf.kg ? fmtKg(pf.kg) : 'sem peso', fase, pf.raca ? RACAS[p.especie][pf.raca]?.nome : p.raca || '', pf.limite ? `extras até ${Math.round(pf.limite)} kcal/dia` : '']
    .filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('');
  const avisos = [];
  if (pf.veterinaria) avisos.push(`${ic('alerta')} Está em <strong>ração veterinária</strong>: qualquer alimento extra deve ser combinado com o veterinário. As quantidades abaixo já estão reduzidas pela metade.`);
  if (pf.poucaGordura) avisos.push(`${ic('alerta')} Dieta com <strong>pouca gordura</strong>: os itens gordurosos foram marcados para evitar.`);
  if (pf.diabetes) avisos.push(`${ic('alerta')} <strong>Diabetes</strong>: frutas doces e batata-doce foram marcadas para evitar.`);
  if (pf.renal) avisos.push(`${ic('alerta')} <strong>Rins</strong>: carnes, ovo e petiscos de carne só com orientação do veterinário (controle de proteína e fósforo).`);
  if (pf.filhote) avisos.push(`${ic('info')} <strong>Filhote</strong>: a ração de crescimento tem que ser quase tudo; extras só 5% das calorias, um de cada vez.`);
  else if (pf.engorda) avisos.push(`${ic('info')} ${pf.ecc >= 6 ? `ECC ${pf.ecc}: acima do peso` : 'Raça com tendência a engordar'}: extras limitados a 5% das calorias. Prefira verduras.`);
  if (pf.braqui) avisos.push(`${ic('info')} Focinho achatado: corte tudo em pedaços bem pequenos para não engasgar.`);
  if (pf.idoso) avisos.push(`${ic('info')} Idoso: prefira alimentos macios e cozidos.`);
  if (!pf.kg) avisos.push(`${ic('info')} Registre o peso (aba Peso) para ver as quantidades.`);
  if (p.especie === 'gato') avisos.push(`${ic('info')} Gatos são carnívoros: frutas e verduras são opcionais e em quantidade bem pequena.`);
  $('#alim-avisos').innerHTML = avisos.map((a) => `<p class="nota-raca">${a}</p>`).join('');
  document.querySelectorAll('[data-alim]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.alim === grupoAlim)));
  if (grupoAlim === 'nunca') {
    $('#alim-lista').innerHTML = NUNCA_DAR.filter(([, , esp]) => esp.includes(p.especie)).map(([nome, porque]) => `
      <li class="toxico"><span class="ic-lista">${ic('urgente')}</span><div class="info"><div class="principal">${esc(nome)}</div><div class="secundario">${esc(porque)}</div></div></li>`).join('');
    $('#alim-avisos').insertAdjacentHTML('beforeend', '<p class="fontes">Fonte: <a href="https://www.msdvetmanual.com/toxicology/food-hazards/xylitol-toxicosis-in-dogs" target="_blank" rel="noopener">Manual Veterinário MSD: toxicose por xilitol em cães</a> · <a href="https://www.msdvetmanual.com/toxicology/food-hazards/raisin-and-grape-toxicosis-in-dogs" target="_blank" rel="noopener">uva e uva-passa em cães</a> · <a href="https://www.msdvetmanual.com/toxicology/poisonous-plants/houseplants-and-ornamentals" target="_blank" rel="noopener">plantas ornamentais tóxicas</a> · <a href="https://www.msdvetmanual.com/toxicology/rodenticide-poisoning/bromethalin" target="_blank" rel="noopener">bromethalin</a></p>');
    return;
  }
  const itens = ALIMENTOS.filter((a) => a.g === grupoAlim && a[p.especie]);
  $('#alim-lista').innerHTML = itens.map((a) => {
    let evitar = '';
    if (pf.poucaGordura && a.gordura) evitar = 'evite: tem gordura';
    else if (pf.diabetes && a.acucar) evitar = 'evite: tem açúcar';
    else if (pf.filhote && a.duro && pf.meses < 6) evitar = 'só depois dos 6 meses';
    else if (pf.renal && a.proteina) evitar = 'só com orientação';
    const g = evitar ? null : quantidadeMax(a, pf, p.especie);
    const n = g ? Math.floor((g / a.un[1]) * 2) / 2 : 0; // arredonda para baixo, de meia em meia unidade
    const un = g ? (n >= 1 ? `≈ ${fmtNum(n, n % 1 ? 1 : 0)} ${n >= 2 ? a.un[2] : a.un[0]}` : n === 0.5 ? `≈ meia ${a.un[0].split(' ')[0] === 'ovo' ? 'unidade' : a.un[0]}` : `menos de 1 ${a.un[0]}`) : '';
    return `
      <li class="${evitar ? 'evitar' : ''}">
        <span class="ic-lista">${ic({ frutas: 'fruta', verduras: 'folha', petiscos: 'osso', outros: 'tigela' }[a.g])}</span>
        <div class="info"><div class="principal">${esc(a.nome)}</div><div class="secundario">${esc(a.prep)}</div></div>
        <div class="qtd-alim">${evitar ? esc(evitar) : g ? `até ${g} g/dia<small>${esc(un)}</small>` : '—'}</div>
      </li>`;
  }).join('') || '<li class="vazio">Nada neste grupo para a espécie.</li>';
}
$('#alim-abas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-alim]');
  if (!b) return;
  grupoAlim = b.dataset.alim;
  renderAlimentos();
});
