'use strict';
/* Diário do Pet — ler receita do veterinário e resultado de exame de sangue por foto.
   Usa o mesmo leitor de fotos (Tesseract) da embalagem e da nota, no próprio aparelho.
   As fotos não são guardadas. */

/* ---------- Comum ---------- */
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
// número escrito em português: "6,85" → 6.85; "12.500" → 12500; "1.234,5" → 1234.5
function numeroLaudo(t) { // nome próprio: "numeroBR" já existe no leitor de embalagem
  let s = String(t).trim().replace(/\s/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
// Distância de edição (letras trocadas pelo leitor: "Omenrazol" ≈ "Omeprazol")
function distEdicao(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// Nomes simples de cada remédio conhecido (tirados das expressões do banco de remédios)
const NOMES_REMEDIO = typeof REMEDIOS_VET !== 'undefined' ? REMEDIOS_VET.flatMap((r) => r.re.source.split('|').filter((x) => /^[a-z ]{5,}$/.test(x)).map((x) => [x, r])) : [];
function remedioAproximado(txt) {
  const exato = typeof infoRemedio === 'function' ? infoRemedio(txt) : null;
  if (exato) return exato;
  for (const w of normalizar(txt).split(' ').filter((x) => x.length >= 5)) {
    for (const [nome, r] of NOMES_REMEDIO) {
      const lim = nome.length >= 8 ? 2 : 1;
      if (distEdicao(w, nome.slice(0, Math.max(w.length, Math.min(nome.length, w.length + 2)))) <= lim || distEdicao(w, nome) <= lim) return r;
    }
  }
  return null;
}
// Pontilhado de "nome ....... valor" vira letras e números soltos no leitor: troca por espaço
function semPontilhado(l) {
  return l.replace(/[.·•…:«»'"`~_-]{3,}[^\s]*/g, ' ').replace(/\s[.·•:«»]+[a-z1il|]*[.·•:«»]{2,}\S*/gi, ' ').replace(/«\S*/g, ' ').replace(/\s+/g, ' ').trim();
}

async function lerFotoDocumento(arquivo, aoProgresso) {
  aoProgressoOcr = (m) => {
    if (m.status === 'recognizing text') aoProgresso(0.05 + m.progress * 0.9, 'Lendo…');
    else if (/load|initializ/i.test(m.status)) aoProgresso(0.02, 'Preparando o leitor (só na primeira vez demora um pouco)…');
  };
  aoProgresso(0.01, 'Preparando o leitor…');
  try {
    const leitor = await obterLeitor();
    const bruta = await prepararFoto(arquivo, 3000, 1400, { nivelar: true, papel: true });
    // foto deitada (receita ou exame fotografado de lado): gira antes de ler
    const canvas = girarFoto(bruta, await acharGiro(leitor, bruta));
    await leitor.setParameters({ tessedit_pageseg_mode: '6' });
    const { data } = await leitor.recognize(canvas);
    let texto = data.text;
    // segunda passada com outro modo de página quando quase nada foi lido
    if (texto.replace(/\W/g, '').length < 40) {
      await leitor.setParameters({ tessedit_pageseg_mode: '4' });
      const r2 = await leitor.recognize(canvas);
      await leitor.setParameters({ tessedit_pageseg_mode: '6' });
      if (r2.data.text.replace(/\W/g, '').length > texto.replace(/\W/g, '').length) texto = r2.data.text;
    }
    return texto;
  } finally {
    aoProgressoOcr = () => {};
  }
}
function statusDoc(pre, html, classe = '') {
  const el = $(`#${pre}-status`);
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}
// PDF do laboratório (pdf.js, no aparelho): páginas com texto são lidas direto;
// páginas digitalizadas (só imagem) são desenhadas e passam pelo mesmo OCR da foto
let pdfjsPronto = null;
function obterPdfJs() {
  if (!pdfjsPronto) {
    pdfjsPronto = (async () => {
      if (!window.pdfjsLib) await carregarScript(urlOcr('pdf.min.js'));
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = urlOcr('pdf.worker.min.js');
      return window.pdfjsLib;
    })().catch((e) => { pdfjsPronto = null; throw e; });
  }
  return pdfjsPronto;
}
const MAX_PAGINAS_PDF = 10;
function linhasDoPdf(conteudo) {
  const itens = conteudo.items.filter((i) => i.str && i.str.trim());
  itens.sort((a, b) => (b.transform[5] - a.transform[5]) || (a.transform[4] - b.transform[4]));
  const linhas = [];
  for (const it of itens) {
    const y = it.transform[5];
    const ult = linhas[linhas.length - 1];
    if (ult && Math.abs(ult.y - y) < 3) ult.itens.push(it);
    else linhas.push({ y, itens: [it] });
  }
  return linhas.map((l) => {
    l.itens.sort((a, b) => a.transform[4] - b.transform[4]);
    let txt = '';
    let fim = null;
    for (const it of l.itens) {
      const x = it.transform[4];
      if (fim !== null) txt += x - fim > 12 ? '   ' : ' '; // distância grande entre colunas
      txt += it.str.trim();
      fim = x + (it.width || 0);
    }
    return txt;
  }).join('\n');
}
async function lerPdf(arquivo, aoProgresso) {
  aoProgresso(0.01, 'Abrindo o PDF…');
  const pdfjs = await obterPdfJs();
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error('pdf-senha');
    throw e;
  }
  const total = Math.min(doc.numPages, MAX_PAGINAS_PDF);
  const partes = [];
  let leitor = null;
  try {
    for (let n = 1; n <= total; n++) {
      const pagina = await doc.getPage(n);
      let texto = linhasDoPdf(await pagina.getTextContent());
      if (texto.replace(/\W/g, '').length < 40) { // página digitalizada: lê a imagem
        leitor = leitor || (await obterLeitor());
        await leitor.setParameters({ tessedit_pageseg_mode: '6' });
        aoProgressoOcr = (m) => {
          if (m.status === 'recognizing text') aoProgresso((n - 1 + m.progress) / total, `Lendo a página ${n} de ${total}…`);
        };
        const vp1 = pagina.getViewport({ scale: 1 });
        const escala = Math.min(3, 3000 / Math.max(vp1.width, vp1.height));
        const vp = pagina.getViewport({ scale: escala });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        await pagina.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        texto = (await leitor.recognize(girarFoto(canvas, await acharGiro(leitor, canvas)))).data.text;
      }
      partes.push(texto);
      aoProgresso(n / total, `Página ${n} de ${total} lida`);
    }
  } finally {
    aoProgressoOcr = () => {};
    doc.destroy();
  }
  return partes.join('\n');
}

function ligarLeitorDoc(pre, aoLer) {
  let lendo = false;
  for (const sel of [`#${pre}-camera`, `#${pre}-galeria`, `#${pre}-arquivo`]) {
    if (!$(sel)) continue;
    $(sel).addEventListener('change', async (ev) => {
      const arq = ev.target.files[0];
      ev.target.value = '';
      const ehPdf = !!arq && (arq.type === 'application/pdf' || /\.pdf$/i.test(arq.name));
      if (!arq || (!ehPdf && !arq.type.startsWith('image/')) || lendo) return;
      lendo = true;
      const url = ehPdf ? '' : URL.createObjectURL(arq);
      $(`#${pre}-fotos`).innerHTML = ehPdf ? `<span class="secundario">Arquivo: ${esc(arq.name)}</span>` : `<img src="${url}" alt="Foto lida">`;
      $(`#${pre}-resultado`).hidden = true;
      $(`#${pre}-botoes`).querySelectorAll('input').forEach((i) => { i.disabled = true; });
      const progresso = (pct, txt) => statusDoc(pre, `${esc(txt)}<div class="progresso-ocr"><span style="width:${Math.round(pct * 100)}%"></span></div>`);
      try {
        const texto = ehPdf ? await lerPdf(arq, progresso) : await lerFotoDocumento(arq, progresso);
        aoLer(texto);
      } catch (e) {
        if (e && e.message === 'pdf-senha') {
          statusDoc(pre, 'Este PDF tem senha. Salve uma cópia sem senha e tente de novo.', 'erro-leitura');
        } else {
          console.warn('Leitura do documento falhou', e);
          statusDoc(pre, ehPdf ? 'Não foi possível ler esse PDF. Verifique a internet na primeira vez que usar e tente de novo.' : msgFalhaLeitor(e), 'erro-leitura');
        }
      } finally {
        lendo = false;
        $(`#${pre}-botoes`).querySelectorAll('input').forEach((i) => { i.disabled = false; });
        if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    });
  }
}

/* ---------- Receita ---------- */
// Intervalo entre doses (horas) a partir do texto
function intervaloReceita(t) {
  let m;
  if ((m = /a\s*cada\s*(\d{1,2})\s*(?:h\b|hs?\b|horas?)/.exec(t))) return Number(m[1]);
  if ((m = /de\s*(\d{1,2})\s*(?:\/|em)\s*(\d{1,2})\s*(?:h\b|hs?\b|horas?)/.exec(t)) && m[1] === m[2]) return Number(m[1]);
  if ((m = /\b(\d{1,2})\s*(?:\/|em)\s*\1\s*(?:h\b|hs?\b|horas?)/.exec(t))) return Number(m[1]);
  if ((m = /(\d)\s*(?:x|vezes)\s*(?:ao|por|\/)\s*dia/.exec(t))) return Math.round(24 / Number(m[1]));
  if (/uma\s*vez\s*(?:ao|por)\s*dia|1\s*vez\s*(?:ao|por)\s*dia|\bsid\b|a\s*cada\s*24/.test(t)) return 24;
  if (/duas\s*vezes\s*(?:ao|por)\s*dia|\bbid\b/.test(t)) return 12;
  if (/tres\s*vezes\s*(?:ao|por)\s*dia|\btid\b/.test(t)) return 8;
  if (/quatro\s*vezes\s*(?:ao|por)\s*dia|\bqid\b/.test(t)) return 6;
  return 0;
}
function diasReceita(t) {
  let m;
  if (/uso\s*continuo|continuamente|ate\s*segunda\s*ordem|sem\s*interromper/.test(t)) return -1;
  if ((m = /(?:por|durante)\s*(\d{1,3})\s*dias?/.exec(t))) return Number(m[1]);
  if ((m = /(?:por|durante)\s*(\d{1,2})\s*semanas?/.exec(t))) return Number(m[1]) * 7;
  if ((m = /(?:por|durante)\s*(um|uma|dois|duas|tres)\s*semanas?/.exec(t))) return { um: 7, uma: 7, dois: 14, duas: 14, tres: 21 }[m[1]];
  if ((m = /(?:por|durante)\s*(\d{1,2})\s*mes(?:es)?/.exec(t))) return Number(m[1]) * 30;
  return 0;
}
function horasDoIntervalo(h) {
  return { 24: ['08:00'], 12: ['08:00', '20:00'], 8: ['06:00', '14:00', '22:00'], 6: ['00:00', '06:00', '12:00', '18:00'] }[h] || []; // a cada 2 ou 3 dias: sem horário fixo (o lembrete diário daria dose a mais)
}
function extrairReceita(texto) {
  const linhas = texto.split(/\n/).map((l) => semPontilhado(l.replace(/[|_]{2,}/g, ' '))).filter((l) => l.length > 2);
  // blocos: começa um novo a cada linha numerada "1)", "2.", "1 -" ou com nome de remédio conhecido
  const blocos = [];
  for (const l of linhas) {
    const n = semAcento(l).toLowerCase();
    const numerada = /^\(?\d{1,2}\s*[).\-–]\s*\S/.test(l);
    const conhecido = remedioAproximado(l.split(/\s\d/)[0]);
    const ehInstrucao = /^(dar|administrar|aplicar|oferecer|tomar|pingar|usar|passar|uso)\b/.test(n);
    if ((numerada || (conhecido && !ehInstrucao)) && !/^(uso oral|uso topico|uso externo|via oral)/.test(n)) blocos.push([l]);
    else if (blocos.length) blocos[blocos.length - 1].push(l);
  }
  return blocos.map((b) => {
    const cab = b[0].replace(/^\(?\d{1,2}\s*[).\-–]\s*/, '');
    const tudo = semAcento(b.join(' ')).toLowerCase();
    // nome: até a primeira palavra que começa com número (a concentração); "B12" continua no nome
    let nome = cab.split(/\s(?=\d)/)[0].replace(/[!|]$/, 'l').replace(/\s*[-–—:]+\s*$/, '').trim();
    const info = remedioAproximado(nome);
    const mc = /\s(\d+(?:[.,]\d+)?)\s*(m[gqo0]|mcg|ml|ui|%)(?=\s|$|\/)/i.exec(' ' + cab.slice(nome.length));
    const conc = mc ? [null, `${mc[1]} ${/^m[gqo0]$/i.test(mc[2]) ? 'mg' : mc[2].toLowerCase()}`] : null;
    if (info && distEdicao(normalizar(nome), normalizar(info.n)) > 0 && !infoRemedio(nome)) nome = info.n; // nome lido com erro: usa o certo
    if (!nome || nome.length < 3) nome = info ? info.n : cab.slice(0, 40);
    // dose: "dar 1/2 comprimido", "administrar 2 ml", "aplicar 3 gotas"
    const d = /(?:dar|administrar|aplicar|oferecer|tomar|pingar)\s+((?:\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|meio|meia|um|uma|dois|duas)\s*(?:e\s*meio\s*)?(?:comprimidos?|comp\.?|capsulas?|ml|gotas?|sache|pipeta|unidades?|ui|doses?)?)/.exec(tudo);
    let dose = d ? d[1].trim() : '';
    if (dose && conc && /comprim|comp|capsul/.test(dose) && /mg/.test(conc[1])) dose += ' de ' + conc[1];
    const intervalo = intervaloReceita(tudo);
    const dias = diasReceita(tudo);
    return { nome: info && normalizar(nome).length < 4 ? info.n : nome.slice(0, 60), dose: dose.slice(0, 60), intervalo, dias, horas: horasDoIntervalo(intervalo), conhecido: !!info };
  }).filter((r) => r.nome && (r.conhecido || r.dose || r.intervalo));
}
let leituraReceita = [];
function mostrarReceita(texto) {
  const itens = extrairReceita(texto);
  leituraReceita = itens;
  const box = $('#receita-resultado');
  if (!itens.length) {
    statusDoc('receita', texto.replace(/\W/g, '').length < 10 ? 'Não consegui ler texto nessa foto. Tente de novo com a receita reta, inteira e com boa luz.' : 'Li o texto, mas não reconheci os remédios. Adicione pelo formulário abaixo, olhando a receita.', 'erro-leitura');
    box.innerHTML = texto.trim() ? `<details class="historico"><summary>Texto lido</summary><pre class="texto-lido">${esc(texto.trim().slice(0, 3000))}</pre></details>` : '';
    box.hidden = !texto.trim();
    return;
  }
  statusDoc('receita', `Encontrei ${plural(itens.length, 'remédio', 'remédios')}. Confira e corrija antes de adicionar.`, 'ok-leitura');
  const freqTxt = (h) => (h ? (h >= 24 ? (h === 24 ? '1x ao dia' : `a cada ${h / 24} dias`) : `a cada ${h} horas`) : '');
  box.innerHTML = `<ul class="lista itens-receita">${itens.map((r, i) => `<li class="item-receita">
      <label class="check"><input type="checkbox" data-rec-usar="${i}" checked> Adicionar</label>
      <div class="linha"><label>Remédio<input type="text" data-rec="${i}|nome" value="${esc(r.nome)}" maxlength="60"></label><label>Dose<input type="text" data-rec="${i}|dose" value="${esc(r.dose)}" maxlength="60"></label></div>
      <div class="linha"><label>Frequência<input type="text" data-rec="${i}|freq" value="${esc(freqTxt(r.intervalo))}" maxlength="40"></label><label>Por quantos dias<input type="number" min="1" max="365" data-rec="${i}|dias" value="${r.dias > 0 ? r.dias : ''}" placeholder="${r.dias < 0 ? 'uso contínuo' : 'em branco = sem fim'}"></label></div>
      <label>Horários<input type="text" data-rec="${i}|horas" value="${esc(r.horas.join(', '))}" placeholder="ex.: 08:00, 20:00"></label>
    </li>`).join('')}</ul>
    <button type="button" class="btn primario" id="btn-receita-adicionar">Adicionar remédios marcados</button>
    <details class="historico"><summary>Texto lido</summary><pre class="texto-lido">${esc(texto.trim().slice(0, 3000))}</pre></details>`;
  box.hidden = false;
}
ligarLeitorDoc('receita', mostrarReceita);
$('#receita-resultado').addEventListener('click', (ev) => {
  if (!ev.target.closest('#btn-receita-adicionar')) return;
  const p = petAtual();
  if (!p) return;
  const hoje = hojeISO(), novos = [];
  leituraReceita.forEach((r, i) => {
    if (!$(`[data-rec-usar="${i}"]`)?.checked) return;
    const v = (c) => ($(`[data-rec="${i}|${c}"]`)?.value || '').trim();
    const nome = v('nome');
    if (!nome) return;
    const horas = [...new Set(v('horas').split(/[,;\s]+/).map((h) => { const m = /^(\d{1,2})[:h.]?(\d{2})?$/.exec(h); return m && Number(m[1]) < 24 && Number(m[2] || 0) < 60 ? `${m[1].padStart(2, '0')}:${(m[2] || '00')}` : ''; }).filter(Boolean))].sort();
    const dias = Number(v('dias'));
    novos.push({ id: novoId(), petId: p.id, nome, dose: v('dose'), frequencia: v('freq'), horarios: '', inicio: hoje, fim: dias > 0 ? somarDias(hoje, dias - 1) : '',
      doencaId: '', obs: 'Lido da receita', horas, dosesDia: horas.length || (r.intervalo > 24 ? Math.round((24 / r.intervalo) * 100) / 100 : null), estoque: null, estoqueData: '', criado: Date.now() });
  });
  if (!novos.length) { statusDoc('receita', 'Marque pelo menos um remédio com nome.', 'erro-leitura'); return; }
  estado.remedios.push(...novos);
  salvar();
  $('#receita-resultado').hidden = true;
  $('#receita-fotos').innerHTML = '';
  statusDoc('receita', `Adicionado: ${novos.map((r) => esc(r.nome)).join(', ')}. Os horários aparecem no cartão Hoje.`, 'ok-leitura');
  renderTudo();
});

/* ---------- Exame de sangue ---------- */
// Referências gerais (adultos) quando o laudo não traz a do laboratório. Unidades usuais no Brasil.
// Fontes: Merck Veterinary Manual (tabelas de referência) e faixas comuns de laboratórios veterinários brasileiros.
const ANALITOS = [
  { k: 'hemacias', n: 'Hemácias', re: /^(hemacias|eritrocitos|globulos vermelhos|rbc)\b/, un: 'milhões/µL', cao: [5.5, 8.5], gato: [5, 10], escala: 1e6 },
  { k: 'hcm', n: 'HCM', re: /^(hcm|h\.?c\.?m|hemoglobina corpuscular media)\b/, un: 'pg' },
  { k: 'rdw', n: 'RDW', re: /^(rdw|r\.?d\.?w)\b/, un: '%' },
  { k: 'hemoglobina', n: 'Hemoglobina', re: /^(hemoglobina|hgb|hb)\b/, un: 'g/dL', cao: [12, 18], gato: [8, 15] },
  { k: 'hematocrito', n: 'Hematócrito', re: /^(hematocrito|volume globular|vg|ht|hct)\b/, un: '%', cao: [37, 55], gato: [24, 45] },
  { k: 'vcm', n: 'VCM', re: /^(vcm|v\.?c\.?m|mcv|volume corpuscular medio)\b/, un: 'fL', cao: [60, 77], gato: [39, 55] },
  { k: 'chcm', n: 'CHCM', re: /^(chcm|c\.?h\.?c\.?m|mchc|concentracao de hemoglobina corpuscular media)\b/, un: '%', cao: [32, 36], gato: [30, 36] },
  { k: 'leucocitos', n: 'Leucócitos', re: /^(leucocitos( totais)?|globulos brancos|wbc)\b/, un: 'mil/µL', cao: [6, 17], gato: [5.5, 19.5], escala: 1e3 },
  { k: 'neutrofilos', n: 'Neutrófilos', re: /^(neutrofilos( segmentados)?|segmentados)\b/, un: 'mil/µL', cao: [3, 11.5], gato: [2.5, 12.5], escala: 1e3 },
  { k: 'linfocitos', n: 'Linfócitos', re: /^linfocitos\b/, un: 'mil/µL', cao: [1, 4.8], gato: [1.5, 7], escala: 1e3 },
  { k: 'eosinofilos', n: 'Eosinófilos', re: /^eosinofilos\b/, un: 'mil/µL', cao: [0.1, 1.25], gato: [0, 1.5], escala: 1e3 },
  { k: 'monocitos', n: 'Monócitos', re: /^monocitos\b/, un: 'mil/µL', cao: [0.15, 1.35], gato: [0, 0.85], escala: 1e3 },
  { k: 'plaquetas', n: 'Plaquetas', re: /^(plaquetas|plt)\b/, un: 'mil/µL', cao: [200, 500], gato: [300, 800], escala: 1e3 },
  { k: 'bastonetes', n: 'Bastonetes', re: /^bastonetes\b/, un: 'mil/µL', escala: 1e3 },
  { k: 'basofilos', n: 'Basófilos', re: /^basofilos\b/, un: 'mil/µL', escala: 1e3 },
  { k: 'amilase', n: 'Amilase', re: /^amilase\b/, un: 'U/L' },
  { k: 'lipase', n: 'Lipase', re: /^lipase\b/, un: 'U/L' },
  { k: 'ck', n: 'CK (creatinoquinase)', re: /^(ck|cpk|creatinoquinase|creatina ?quinase)\b/, un: 'U/L' },
  { k: 'ferro', n: 'Ferro', re: /^ferro\b/, un: 'µg/dL' },
  { k: 'ureia', n: 'Ureia', re: /^(ureia|bun)\b/, un: 'mg/dL', cao: [21, 60], gato: [42, 65] },
  { k: 'creatinina', n: 'Creatinina', re: /^(creatinina|crea)\b/, un: 'mg/dL', cao: [0.5, 1.5], gato: [0.8, 1.8] },
  { k: 'sdma', n: 'SDMA', re: /^sdma\b/, un: 'µg/dL', cao: [0, 14], gato: [0, 14] },
  { k: 'alt', n: 'ALT (TGP)', re: /^(alt|tgp|al[til1]\s*\(\s*[til1]gp\)?|alanina aminotransferase)\b/, un: 'U/L', cao: [10, 100], gato: [6, 83] },
  { k: 'ast', n: 'AST (TGO)', re: /^(ast|tgo|as[til1]\s*\(\s*[til1]go\)?|aspartato aminotransferase)\b/, un: 'U/L', cao: [10, 60], gato: [26, 43] },
  { k: 'fa', n: 'Fosfatase alcalina', re: /^(fosfatase alcalina|fa|alp|falc)\b/, un: 'U/L', cao: [20, 150], gato: [25, 93] },
  { k: 'ggt', n: 'GGT', re: /^(ggt|gama ?gt|gama glutamil)\b/, un: 'U/L', cao: [1, 10], gato: [1, 5] },
  { k: 'proteinas', n: 'Proteínas totais', re: /^(proteinas totais|proteina total|pt)\b/, un: 'g/dL', cao: [5.4, 7.7], gato: [5.4, 7.8] },
  { k: 'albumina', n: 'Albumina', re: /^(albumina|alb)\b/, un: 'g/dL', cao: [2.3, 4], gato: [2.1, 3.3] },
  { k: 'globulinas', n: 'Globulinas', re: /^(globulinas?|glob)\b/, un: 'g/dL', cao: [2.7, 4.4], gato: [2.6, 5.1] },
  { k: 'glicose', n: 'Glicose', re: /^(glicose|glicemia|glu)\b/, un: 'mg/dL', cao: [70, 120], gato: [73, 134] },
  { k: 'colesterol', n: 'Colesterol', re: /^(colesterol( total)?|col)\b/, un: 'mg/dL', cao: [135, 270], gato: [75, 220] },
  { k: 'triglicerideos', n: 'Triglicerídeos', re: /^(triglicerideos|triglicerides|trig)\b/, un: 'mg/dL', cao: [20, 150], gato: [10, 114] },
  { k: 'fosforo', n: 'Fósforo', re: /^(fosforo|fosfato)\b/, un: 'mg/dL', cao: [2.6, 6.2], gato: [3, 7] },
  { k: 'calcio', n: 'Cálcio', re: /^(calcio( total)?|ca)\b/, un: 'mg/dL', cao: [9, 11.3], gato: [8, 11] },
  { k: 'potassio', n: 'Potássio', re: /^(potassio|k)\b/, un: 'mEq/L', cao: [3.5, 5.8], gato: [3.7, 5.8] },
  { k: 'sodio', n: 'Sódio', re: /^(sodio|na)\b/, un: 'mEq/L', cao: [140, 155], gato: [145, 157] },
  { k: 'bilirrubina', n: 'Bilirrubina total', re: /^(bilirrubina( total)?|bt)\b/, un: 'mg/dL', cao: [0.1, 0.5], gato: [0.1, 0.4] },
  { k: 't4', n: 'T4 total', re: /^(t4( total)?|tiroxina)\b/, un: 'µg/dL', cao: [1, 4], gato: [0.8, 4.7] },
];
const NUM = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)';
// unidade logo depois do valor ("mg/dL" lido como "mo/dL", "U/L" como "UML")
const UNID_EXAME = /^\s*(%|m[gqo0]\s*\/\s*d[li1]|g\s*\/\s*d[li1]|u\s*\/\s*[li1]?|um[li1]|u[li1]\b|\/\s*mm|\/\s*[uµ]\s*[li1]|milh|mil\b|mmol|meq|f[li1]\b|[uµ]g\s*\/\s*d[li1]|x\s*10)/i;
// número com letras trocadas pelo leitor: B2 → 82, O → 0, S → 5, l → 1
function consertaNumero(tok) {
  if (!/\d/.test(tok) || !/^[0-9OoBSsIl.,]+$/.test(tok)) return tok;
  return tok.replace(/[Oo]/g, '0').replace(/B/g, '8').replace(/[Ss]/g, '5').replace(/[Il]/g, '1');
}
function extrairExame(texto, p) {
  const out = [], vistos = new Set();
  let data = '';
  const md = /(?:coleta|colhido|data)\D{0,20}(\d{2})[/.-](\d{2})[/.-](\d{2,4})/i.exec(semAcento(texto));
  if (md) { const a = md[3].length === 2 ? '20' + md[3] : md[3]; const iso = `${a}-${md[2]}-${md[1]}`; if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(iso) && somarDias(iso, 0) === iso && iso <= hojeISO() && iso > '2000') data = iso; }
  let anunciado = null; // layout "TGO ( AST )" numa linha e "Resultado ...: 47 U/L" na seguinte
  for (const bruta of texto.split(/\n/)) {
    const l = semPontilhado(semAcento(bruta)).replace(/\S+/g, consertaNumero).toLowerCase().replace(/[;=_]+/g, ' ').replace(/\/\s*mm\s*[3³]\b/g, '/mm').replace(/(\d):(\d)/g, '$1.$2').replace(/\s+/g, ' ').trim();
    if (l.length < 2) continue;
    let a = ANALITOS.find((x) => x.re.test(l));
    if (!a && anunciado && /^resultado\b/.test(l)) { a = anunciado; anunciado = null; }
    if (a && !/\d/.test(l)) { anunciado = a; continue; } // só o nome do exame, o valor vem na linha de baixo
    if (!a || vistos.has(a.k)) continue;
    const resto = l.replace(a.re, '');
    // percentual de diferencial ("neutrófilos 65 % 5.200"): pega o valor absoluto se houver
    const nums = [...resto.matchAll(new RegExp(NUM, 'g'))].map((m) => ({ v: numeroLaudo(m[1]), i: m.index, t: m[1] }));
    if (!nums.length) continue;
    const faixa = new RegExp(`${NUM}\\s*(?:a|-|–|ate)\\s*${NUM}`).exec(resto);
    let ref = null;
    if (faixa) ref = [numeroLaudo(faixa[1]), numeroLaudo(faixa[2])];
    let candidatos = nums.filter((n) => !faixa || n.i < faixa.index);
    if (!candidatos.length) continue;
    // o valor é o número seguido da unidade; sem unidade, o primeiro número
    const comUnidade = candidatos.find((n) => UNID_EXAME.test(resto.slice(n.i + n.t.length)));
    let valor = (comUnidade || candidatos[0]).v;
    if (comUnidade) candidatos = candidatos.slice(candidatos.indexOf(comUnidade));
    // leucograma: 1º número é o % do diferencial, 2º é o absoluto (/mm³), que é o que se compara com a faixa
    const absoluto = a.escala === 1e3 && candidatos.length >= 2;
    if (absoluto) valor = candidatos[1].v;
    // só o % do diferencial ("Neutrófilos 52,2 %" ou "52,2  34,0-74,0 %"): não é contagem; o absoluto costuma vir em outra linha
    const escolhido = comUnidade || candidatos[0];
    const emPct = /^\s*%/.test(resto.slice(escolhido.i + escolhido.t.length)) || (faixa && /^\s*%/.test(resto.slice(faixa.index + faixa[0].length)));
    if (!absoluto && a.un !== '%' && emPct) continue;
    if (!Number.isFinite(valor)) continue;
    // unidades: /mm³ (12.500) → mil/µL (12,5); hemácias em /mm³ (6.850.000) → milhões/µL
    const geral = a[p.especie] || a.cao || null; // sem faixa geral: só com a do laboratório
    // sem faixa geral (basófilos, bastonetes): decide pela faixa do laboratório ("0-300" é /mm³, "0,01-0,10" já é mil/µL)
    const emMm3 = (v) => (geral ? v > geral[1] * 50 : (ref ? ref[1] : v) > 50);
    const ajusta = (v) => (a.escala && emMm3(v) ? v / a.escala : v);
    valor = absoluto ? valor / a.escala : ajusta(valor); // coluna absoluta vem sempre em /mm³
    if (ref) ref = ref.map(ajusta);
    if (ref && !(ref[0] < ref[1] && (!geral || ref[1] < geral[1] * 20) && ref[0] >= 0)) ref = null;
    if (!ref && !geral) continue; // faixa lida estranha: usa a geral
    // vírgula que sumiu ("2,4" lido como "24"): muito acima da referência e plausível dividido por 10
    const base = ref || geral;
    let conferir = false;
    if (valor > base[1] * 6 && valor / 10 >= base[0] / 4 && valor / 10 <= base[1] * 4 && !a.escala) { valor /= 10; conferir = true; }
    vistos.add(a.k);
    const [min, max] = ref || geral;
    out.push({ chave: a.k, nome: a.n, valor, un: a.un, min, max, fonte: ref ? 'lab' : 'geral', conferir });
  }
  return { data, itens: out };
}
let leituraExame = null;
function marcaFaixa(it) { return it.valor < it.min ? 'baixo' : it.valor > it.max ? 'alto' : ''; }
function mostrarExame(texto) {
  const p = petAtual();
  const r = extrairExame(texto, p);
  leituraExame = r;
  const box = $('#exame-resultado');
  if (!r.itens.length) {
    statusDoc('exame', texto.replace(/\W/g, '').length < 10 ? 'Não consegui ler texto nessa foto. Tente de novo com a folha reta e com boa luz.' : 'Li o texto, mas não reconheci os exames. Tente uma foto mais próxima, só da tabela de resultados.', 'erro-leitura');
    box.innerHTML = texto.trim() ? `<details class="historico"><summary>Texto lido</summary><pre class="texto-lido">${esc(texto.trim().slice(0, 3000))}</pre></details>` : '';
    box.hidden = !texto.trim();
    return;
  }
  const fora = r.itens.filter(marcaFaixa);
  statusDoc('exame', `Li ${plural(r.itens.length, 'valor', 'valores')}${fora.length ? `; ${plural(fora.length, 'fora da referência', 'fora da referência')}` : ', todos dentro da referência'}. Confira os números com a folha antes de salvar.`, fora.length ? '' : 'ok-leitura');
  box.innerHTML = `<label>Data da coleta<input type="date" id="exame-data" value="${r.data || hojeISO()}" max="${hojeISO()}"></label>
    <table class="tabela-exame"><thead><tr><th>Exame</th><th>Valor</th><th>Referência</th></tr></thead><tbody>
    ${r.itens.map((it, i) => `<tr class="${marcaFaixa(it)}"><td>${esc(it.nome)}${it.conferir ? ' <span class="selo perto">confira</span>' : ''}</td><td><input type="text" inputmode="decimal" data-ex-valor="${i}" value="${esc(String(Math.round(it.valor * 1000) / 1000).replace('.', ','))}" aria-label="${esc(it.nome)}"> <span class="delta">${esc(it.un)}</span></td>
      <td>${fmtNum(it.min, it.min % 1 ? 2 : 0)}–${fmtNum(it.max, it.max % 1 ? 2 : 0)}${it.fonte === 'geral' ? '*' : ''} ${marcaFaixa(it) ? `<span class="selo ${marcaFaixa(it) === 'alto' ? 'atrasada' : 'perto'}">${marcaFaixa(it)}</span>` : ''}</td></tr>`).join('')}
    </tbody></table>
    ${r.itens.some((it) => it.fonte === 'geral') ? '<p class="nota">* Referência geral para a espécie (não achei a do laboratório nesta linha). Vale a do laudo.</p>' : ''}
    <button type="button" class="btn primario" id="btn-exame-salvar">Salvar exame</button>
    <p class="nota">Valor fora da referência nem sempre é doença: quem interpreta é o veterinário, junto com o exame clínico.</p>
    <details class="historico"><summary>Texto lido</summary><pre class="texto-lido">${esc(texto.trim().slice(0, 3000))}</pre></details>`;
  box.hidden = false;
}
ligarLeitorDoc('exame', mostrarExame);
$('#exame-resultado').addEventListener('click', (ev) => {
  if (!ev.target.closest('#btn-exame-salvar') || !leituraExame) return;
  const p = petAtual();
  if (!p) return;
  const data = $('#exame-data').value && $('#exame-data').value <= hojeISO() ? $('#exame-data').value : hojeISO();
  const itens = leituraExame.itens.map((it, i) => { const { conferir, ...resto } = it; return { ...resto, valor: lerNumero($(`[data-ex-valor="${i}"]`).value) }; }).filter((it) => Number.isFinite(it.valor));
  if (!itens.length) return;
  estado.exames.push({ id: novoId(), petId: p.id, data, itens, criado: Date.now() });
  salvar();
  leituraExame = null;
  $('#exame-resultado').hidden = true;
  $('#exame-fotos').innerHTML = '';
  statusDoc('exame', `Exame de ${fmtData(data)} salvo.${itens.some((it) => ['creatinina', 'sdma'].includes(it.chave)) ? ' Creatinina e SDMA também aparecem em Saúde → Doença crônica (renal).' : ''}`, 'ok-leitura');
  renderTudo();
});
function renderExames() {
  const p = petAtual(), ul = $('#lista-exames');
  if (!p || !ul) return;
  const lista = estado.exames.filter((e) => e.petId === p.id).sort((a, b) => b.data.localeCompare(a.data));
  ul.innerHTML = lista.length ? lista.map((e) => {
    const fora = (e.itens || []).filter(marcaFaixa);
    // comparação com o exame anterior do mesmo item
    const ant = lista.find((x) => x.data < e.data);
    const var_ = (it) => { const a = ant && (ant.itens || []).find((x) => x.chave === it.chave); return a && a.valor ? ` <span class="delta">(antes ${fmtNum(a.valor, a.valor % 1 ? 2 : 0)})</span>` : ''; };
    return `<li class="item-exame"><span class="ic-lista${fora.length ? ' perto-ic' : ' ok-ic'}">${ic('gota')}</span><div class="info">
      <div class="principal">Exame de ${fmtData(e.data)}</div>
      <div class="secundario">${plural((e.itens || []).length, 'valor', 'valores')}${fora.length ? ` · fora: ${fora.map((it) => `${esc(it.nome)} ${marcaFaixa(it)}`).join(', ')}` : ' · todos na referência'}</div>
      <details class="historico"><summary>Ver valores</summary><table class="tabela-exame"><tbody>${(e.itens || []).map((it) => `<tr class="${marcaFaixa(it)}"><td>${esc(it.nome)}</td><td>${fmtNum(it.valor, it.valor % 1 ? 2 : 0)} ${esc(it.un)}${var_(it)}</td><td>${fmtNum(it.min, it.min % 1 ? 2 : 0)}–${fmtNum(it.max, it.max % 1 ? 2 : 0)}</td></tr>`).join('')}</tbody></table></details>
      </div><button type="button" class="btn pequeno perigo" data-remover-exame="${e.id}">Excluir</button></li>`;
  }).join('') : `<li class="vazio">${vazioIlustrado('gota', 'Nenhum exame salvo. Fotografe o resultado: o app marca o que está fora da referência e mostra a evolução.', '', '')}</li>`;
}
$('#lista-exames').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-remover-exame]');
  if (b && pedeConfirmacao(b, 'Excluir?')) { estado.exames = estado.exames.filter((x) => x.id !== b.dataset.removerExame); salvar(); renderTudo(); }
});
renderTudo();
