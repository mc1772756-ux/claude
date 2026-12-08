'use strict';
/* ---------- Carteira de vacinação por foto (OCR no aparelho) ---------- */
// Marcas e nomes comuns nas etiquetas. cat = id em VACINAS_PLANO; nome = como fica registrado.
const CARTEIRA_TERMOS = {
  cao: [
    { cat: 'raiva', re: /raiva|r[aá]bica|rabisin|defensor|rabguard|imrab|rabvac|rai[\s-]?vac|nobivac\s*r(?:abies)?\b|\brabies\b/i },
    { cat: 'gripe', re: /gripe|tosse|bordetel|vanguard\W{0,3}b\b|bronchi|bronquisep|pneumodog|nobivac\s*kc|\bkc\b|intrac/i },
    { cat: 'giardia', re: /gi[aá]rdia/i },
    { cat: 'leish', re: /leish/i },
    { cat: 'multipla', re: /\bv\s?(?:6|7|8|10|11|12)\b|polivalente|m[uú]ltipla|[oó]ctupla|d[eé]ctupla|vanguard|duramune|recombitek|canigen|eurican|biocan|nobivac\s*(?:dhp|puppy|lepto)|vencomax|cinomose|parvo|leptospir/i },
  ],
  gato: [
    { cat: 'raiva', re: /raiva|r[aá]bica|rabisin|defensor|imrab|rabvac|nobivac\s*r(?:abies)?\b|\brabies\b/i },
    { cat: 'felv', re: /felv|leucemia|leucogen/i },
    { cat: 'multipla', re: /\bv\s?[345]\b|tr[ií]plice|qu[aá]drupla|qu[ií]ntupla|polivalente|m[uú]ltipla|felocell|fel[\s-]?o[\s-]?vax|purevax|\w{1,3}evax\b|feligen|tricat|quatricat|panleuco|rinotraq|calici/i },
  ],
};
const ROTULOS_DATA_PROX = /revac|pr[oó]x|retorno|refor[cç]o|validade\s+da\s+vac|repetir/i;

function nomeVacinaCarteira(cat, linha, especie) {
  const n = (linha.match(/\bv\s?(\d{1,2})\b/i) || [])[1];
  if (cat === 'raiva') return 'Antirrábica';
  if (cat === 'gripe') return 'Gripe canina (tosse dos canis)';
  if (cat === 'giardia') return 'Giárdia';
  if (cat === 'leish') return 'Leishmaniose';
  if (cat === 'felv') return 'FeLV';
  if (especie === 'cao') return n && /^(6|7|8|10|11|12)$/.test(n) ? 'V' + n : 'V10';
  if (n && /^[345]$/.test(n)) return 'V' + n;
  // o nome escrito vale mais que o do produto ("Tríplice Felocell" é V3, não V4)
  const t = linha.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/triplice/.test(t)) return 'V3';
  if (/quadrupla/.test(t)) return 'V4';
  if (/quintupla/.test(t)) return 'V5';
  return /felv|leucemia/i.test(linha) ? 'V5' : 'V4';
}

// Datas dd/mm/aa(aa) de até 25 anos atrás e até 3 anos à frente
function datasDaLinha(l, nasc = '') {
  const hoje = hojeISO();
  const out = [];
  if (/licen|minist|agricult|fabr|venc|part\b/i.test(l)) return out; // datas impressas no selo
  if (/nasc|nascido|nascim/i.test(l)) return out; // data de nascimento do cabeçalho não é vacina
  // separador "/", "." ou "-"; à mão o leitor às vezes perde um deles e lê espaço ("24-02 26"): aceita, se o outro existir
  const re = /(\d{1,2})(\s?[\/.\-]\s?|\s)(\d{1,2})(\s?[\/.\-]\s?|\s)(\d{4}|\d{2})(?!\d)/g;
  let m;
  while ((m = re.exec(l))) {
    if (!/[\/.\-]/.test(m[2] + m[4])) { re.lastIndex = m.index + 1; continue; }
    if (m.index > 0 && /\d/.test(l[m.index - 1])) continue; // fim de um número maior (lote "816112 05/2025")
    const tAno = m[5];
    const d = Number(m[1]), mes = Number(m[3]);
    const ano = tAno.length === 2 ? 2000 + Number(tAno) : Number(tAno);
    if (d < 1 || d > 31 || mes < 1 || mes > 12) continue;
    // ano de 2 dígitos colado em lixo ("03/03/20]") é ano de 4 dígitos cortado pelo OCR: não serve
    const curta = tAno.length === 2;
    if (curta && /^[\]\[)(}{?!'"`´^~a-zA-Z]/.test(l.slice(m.index + m[0].length))) continue;
    const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (iso > somarDias(hoje, 3 * 365) || iso < somarDias(hoje, -25 * 365)) continue;
    if (nasc && iso <= nasc) continue; // no dia ou antes do nascimento do pet: não é vacina
    out.push({ iso, curta, prox: ROTULOS_DATA_PROX.test(l.slice(Math.max(0, m.index - 25), m.index)) });
  }
  return out;
}

// Cada trecho lido tem posição (x, y de 0 a 1 na foto). Etiquetas próximas viram uma vacina;
// cada data vai para a etiqueta mais próxima que esteja acima dela ou na mesma altura.
const PRIORIDADE_CAT = { '': 0, multipla: 1 };
function extrairCarteira(trechos, p) {
  const termos = CARTEIRA_TERMOS[p.especie] || CARTEIRA_TERMOS.cao;
  const hits = [];
  const datas = [];
  const rotulos = [];
  for (const t of trechos) {
    if (t.mao && p.nascimento && t.mao[0].iso < p.nascimento) continue;
    if (t.mao) { datas.push({ iso: t.mao[0].iso, cands: t.mao, x: t.x, y: t.y, mao: true }); continue; }
    const l = limparTextoOcr(t.texto);
    const achou = termos.find((x) => x.re.test(l));
    // linha de tabela (nome e data na mesma linha): é uma vacina por linha, não junta com a de cima
    if (achou) hits.push({ cat: achou.cat, texto: l, x: t.x, y: t.y, linha: !t.girado && datasDaLinha(l, p.nascimento || '').length > 0 });
    else if (/vacina\s+(viva|inativada|atenuada|recombinante)|nobiva|zoetis|boehringer|\bmsd\b/i.test(l)) hits.push({ cat: '', texto: l, x: t.x, y: t.y });
    if (t.girado) continue;
    const dl = datasDaLinha(l, p.nascimento || '');
    if (!dl.length && /revac|refor[cç]o|pr[oó]xima/i.test(l)) rotulos.push({ prox: true, x: t.x, y: t.y });
    else if (!dl.length && /vacinad|aplicad|^data\b/i.test(l)) rotulos.push({ prox: false, x: t.x, y: t.y });
    for (const d of dl) if (!datas.some((o) => o.iso === d.iso && Math.abs(o.x - t.x) < 0.05 && Math.abs(o.y - t.y) < 0.03)) datas.push({ ...d, cands: [{ iso: d.iso, p: 1 }], x: t.x, y: t.y });
  }
  // data logo abaixo de "Revacinar em" é a próxima dose; abaixo de "Vacinado em", a aplicada
  for (const d of datas) {
    let r = null, dist = Infinity;
    for (const o of rotulos) {
      const dy = d.y - o.y, dx = Math.abs(d.x - o.x);
      if (dy < -0.01 || dy > 0.07 || dx > 0.1) continue;
      if (dy + dx < dist) { dist = dy + dx; r = o; }
    }
    if (r && !d.prox) { d.prox = r.prox; d.aplic = !r.prox; }
  }
  // a mesma data lida duas vezes (pedaços sobrepostos) com anos diferentes (ex.: 2025 lido como 2027)
  const hojeC = hojeISO();
  for (let i = datas.length - 1; i >= 0; i--) {
    const d = datas[i];
    if (d.mao) continue;
    // ano futuro sem rótulo de próxima dose, ou ano de 2 dígitos, perde para leitura gêmea de 4 dígitos
    if (!((!d.prox && d.iso > hojeC) || d.curta)) continue;
    const gemea = datas.some((e) => e !== d && !e.mao && !e.curta && e.iso <= hojeC && e.iso !== d.iso && e.iso.slice(5) === d.iso.slice(5)
      && Math.abs(e.x - d.x) < 0.1 && Math.abs(e.y - d.y) < 0.03);
    if (gemea) datas.splice(i, 1);
  }
  // leituras gêmeas de 4 dígitos com anos diferentes (8 lido como 7): fica a que tem
  // a próxima dose (mesmo dia e mês, ano seguinte) em outra coluna da mesma linha
  const anoDe = (x) => Number(x.iso.slice(0, 4));
  const temProx = (c) => datas.some((e) => e.iso.slice(5) === c.iso.slice(5) && anoDe(e) === anoDe(c) + 1
    && Math.abs(e.y - c.y) < 0.03 && Math.abs(e.x - c.x) >= 0.1);
  for (let i = datas.length - 1; i >= 0; i--) {
    const d = datas[i];
    if (d.mao || d.prox) continue;
    const gemeas = datas.filter((e) => e !== d && !e.mao && !e.prox && e.iso !== d.iso && e.iso.slice(5) === d.iso.slice(5)
      && Math.abs(e.x - d.x) < 0.1 && Math.abs(e.y - d.y) < 0.03);
    if (gemeas.length && !temProx(d) && gemeas.some(temProx)) datas.splice(i, 1);
  }
  // junta etiquetas da mesma caixa (selos lado a lado, linhas da mesma etiqueta)
  const grupos = [];
  for (const h of hits.sort((a, b) => a.y - b.y)) {
    const g = grupos.find((x) => Math.abs(x.y - h.y) < 0.06 && Math.abs(x.x - h.x) < 0.25 && !(x.linha && h.linha && Math.abs(x.y - h.y) > 0.01)
      && (x.cat === h.cat || x.cat === '' || h.cat === '' || x.cat === 'multipla' || h.cat === 'multipla'));
    if (!g) { grupos.push({ ...h, textos: [h.texto] }); continue; }
    g.textos.push(h.texto);
    if ((PRIORIDADE_CAT[h.cat] ?? 2) > (PRIORIDADE_CAT[g.cat] ?? 2)) g.cat = h.cat;
  }
  for (const d of datas) {
    let melhor = null, nota = Infinity;
    for (const g of grupos) {
      const dy = d.y - g.y, dx = Math.abs(d.x - g.x);
      const mesmaLinha = Math.abs(dy) <= 0.04 && dx <= 0.6, abaixo = dy > 0 && dy <= 0.16 && dx <= 0.12;
      if (!mesmaLinha && !abaixo) continue;
      const n = Math.abs(dy) * 2 + dx;
      if (n < nota) { nota = n; melhor = g; }
    }
    if (melhor) { (melhor.datas = melhor.datas || []).push(d); d.g = melhor; }
  }
  // data sem selo por perto: vai junto da data logo acima (mesma coluna) ou à esquerda (mesma linha)
  for (const d of datas) {
    if (d.g) continue;
    const viz = datas.find((e) => e.g && e !== d && e.g.datas.length < 2
      && ((Math.abs(e.x - d.x) < 0.06 && d.y - e.y > 0 && d.y - e.y < 0.12) || (Math.abs(e.y - d.y) < 0.03 && d.x - e.x > 0 && d.x - e.x < 0.3)));
    if (viz) { viz.g.datas.push(d); d.g = viz.g; }
  }
  // data bem lida numa caixa "Vacinado/Revacinar em" sem selo reconhecido: vira uma vacina sem nome
  for (const d of datas) {
    if (d.g || (d.prox === undefined && d.aplic === undefined) || (d.cands[0].conf ?? 1) < 0.8) continue;
    const viz = grupos.find((g) => g.orfao && Math.abs(g.y - d.y) < 0.04 && Math.abs(g.x - d.x) < 0.3 && g.datas.length < 2);
    if (viz) { viz.datas.push(d); d.g = viz; continue; }
    const g = { cat: '', textos: [], x: d.x, y: d.y, orfao: true, datas: [d] };
    grupos.push(g); d.g = g;
  }
  // página só de antirrábica ("VACINAÇÃO ANTIRRÁBICA", "Vaccination against Rabies"): selo sem nome ou
  // só com a marca (Eurican LT, Epivax) é da raiva; selo com "V8/V10", "polivalente" continua múltipla
  const titulo = (t) => !t.mao && t.y < 0.25 && /vacina[cç][aã]o\s+anti-?\s?r+[aá]bica|vacina[cç][aã]o\s+contra\s+(a\s+)?raiva|vaccination\s+against\s+rabies|tollwutimpfung/i.test(t.texto || '');
  const outraPagina = trechos.some((t) => !t.mao && /polivalente|m[uú]ltipla|other\s+vaccinations|sonstige\s+impfungen|\bv\s?(?:8|10)\b/i.test(t.texto || ''));
  if (trechos.some(titulo) && !outraPagina) {
    for (const g of grupos) {
      if (g.cat === '' || (g.cat === 'multipla' && !/\bv\s?\d|polivalente|m[uú]ltipla|[oó]ctupla|d[eé]ctupla/i.test(g.textos.join(' ')))) g.cat = 'raiva';
    }
  }
  const hoje = hojeISO();
  return grupos.map((g) => {
    const txt = g.textos.join(' ');
    let nome = g.cat ? nomeVacinaCarteira(g.cat, txt, p.especie) : '';
    if (p.especie === 'gato' && g.cat === 'felv' && termos.find((x) => x.cat === 'multipla').re.test(txt) && /\bv\s?5\b|qu[ií]ntupla/i.test(txt)) nome = 'V5';
    const { data, proxima } = escolherDatas(g.datas || [], hoje, p.nascimento || '');
    return { cat: g.cat, nome, data, proxima, x: g.x, y: g.y, orfao: !!g.orfao };
  }).sort((a, b) => (Math.abs(a.x - b.x) > 0.3 ? a.x - b.x : a.y - b.y));
}

// Escolhe a data aplicada e a próxima entre as leituras da caixa. A revacinação costuma ser
// no mesmo dia e mês do ano seguinte: um par assim vale muito mais (corrige dígitos mal lidos).
function escolherDatas(ds, hoje, nasc = '') {
  let melhor = { data: '', proxima: '', s: 0 };
  const vazio = { cands: [{ iso: '', p: 1 }] };
  const tenta = (A, B) => {
    for (const a of A.cands) for (const b of B.cands) {
      if (a.iso && a.iso > hoje) continue;
      if (a.iso && b.iso && b.iso <= a.iso) continue;
      if (!a.iso && !b.iso) continue;
      if (nasc && ((a.iso && a.iso < nasc) || (b.iso && b.iso <= nasc))) continue; // antes de o pet nascer
      const umAno = a.iso && b.iso && a.iso.slice(4) === b.iso.slice(4) && Number(b.iso.slice(0, 4)) - Number(a.iso.slice(0, 4)) === 1;
      // letra de mão: sozinha só vale com leitura bem segura; em par que bate, basta média
      const minimo = umAno ? 0.45 : 0.8;
      if ((a.iso && (a.conf ?? 1) < minimo) || (b.iso && (b.conf ?? 1) < minimo)) continue;
      let s = a.p * b.p;
      if (a.iso && b.iso) {
        s *= umAno ? 20 : diasEntre(a.iso, b.iso) <= 400 ? 1.5 : 0.3;
      } else s *= 0.6;
      if (A.prox) s *= 0.2;
      if (B.aplic) s *= 0.2;
      if (s > melhor.s) melhor = { data: a.iso, proxima: b.iso, s };
    }
  };
  for (const A of ds) { tenta(A, vazio); tenta(vazio, A); for (const B of ds) if (A !== B) tenta(A, B); }
  return melhor;
}

// Trechos lidos com a posição do centro (0 a 1) na foto original
function trechosDoResultado(data, w, h, giro = 0) {
  const out = [];
  for (const b of data.blocks || []) for (const pa of b.paragraphs || []) for (const l of pa.lines || []) {
    if (!l.text || !l.bbox) continue;
    const cx = (l.bbox.x0 + l.bbox.x1) / 2, cy = (l.bbox.y0 + l.bbox.y1) / 2;
    // giro 1: foto girada 90° no sentido horário; -1: anti-horário (w, h = tamanho da original)
    const x = giro === 1 ? cy : giro === -1 ? w - cy : cx;
    const y = giro === 1 ? h - cx : giro === -1 ? cx : cy;
    out.push({ texto: l.text.trim(), x: x / w, y: y / h, girado: !!giro, bb: giro ? null : [l.bbox.x0 / w, l.bbox.y0 / h, l.bbox.x1 / w, l.bbox.y1 / h] });
  }
  return out;
}
function girarCanvas(c, dir) {
  const o = document.createElement('canvas');
  o.width = c.height; o.height = c.width;
  const ctx = o.getContext('2d');
  ctx.translate(o.width / 2, o.height / 2);
  ctx.rotate(dir * Math.PI / 2);
  ctx.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

/* ---------- Datas escritas à mão ----------
   Rede pequena treinada com dígitos manuscritos (MNIST) + a barra "/", roda no aparelho.
   Isola a tinta de caneta (azul/roxa), separa os caracteres, lê cada um e monta a data. */
let redeDigitos = null;
function obterRedeDigitos() {
  if (!redeDigitos) {
    redeDigitos = fetch(urlOcr('digitos.json')).then((r) => r.json()).then((j) => {
      const P = {};
      for (const [k, v] of Object.entries(j)) {
        const bin = atob(v.dados);
        const a = new Float32Array(bin.length);
        for (let i = 0; i < bin.length; i++) { const b = bin.charCodeAt(i); a[i] = (b > 127 ? b - 256 : b) * v.escala; }
        P[k] = a;
      }
      return P;
    });
    redeDigitos.catch(() => { redeDigitos = null; });
  }
  return redeDigitos;
}

function convRelu(x, H, W, C, w, b, k, pad, O) {
  const out = new Float32Array(H * W * O);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const o0 = (y * W + xx) * O;
    for (let o = 0; o < O; o++) out[o0 + o] = b[o];
    for (let i = 0; i < k; i++) {
      const yy = y + i - pad;
      if (yy < 0 || yy >= H) continue;
      for (let j = 0; j < k; j++) {
        const xj = xx + j - pad;
        if (xj < 0 || xj >= W) continue;
        const xi = (yy * W + xj) * C, wi = (i * k + j) * C;
        for (let c = 0; c < C; c++) {
          const v = x[xi + c];
          if (!v) continue;
          const wr = (wi + c) * O;
          for (let o = 0; o < O; o++) out[o0 + o] += v * w[wr + o];
        }
      }
    }
    for (let o = 0; o < O; o++) if (out[o0 + o] < 0) out[o0 + o] = 0;
  }
  return out;
}
function pool2(x, H, W, C) {
  const h = H / 2, w = W / 2, out = new Float32Array(h * w * C);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) for (let c = 0; c < C; c++) {
    const a = (i, j) => x[((2 * y + i) * W + 2 * xx + j) * C + c];
    out[(y * w + xx) * C + c] = Math.max(a(0, 0), a(0, 1), a(1, 0), a(1, 1));
  }
  return out;
}
function densa(x, w, b, O, relu) {
  const out = Float32Array.from(b);
  for (let i = 0; i < x.length; i++) { const v = x[i]; if (!v) continue; const r = i * O; for (let o = 0; o < O; o++) out[o] += v * w[r + o]; }
  if (relu) for (let o = 0; o < O; o++) if (out[o] < 0) out[o] = 0;
  return out;
}
// Devolve a probabilidade de cada classe (0–9 e 10 = "/")
function classificarCaractere(P, img28) {
  let a = convRelu(img28, 28, 28, 1, P.c1w, P.c1b, 5, 2, 16);
  a = pool2(a, 28, 28, 16);
  a = convRelu(a, 14, 14, 16, P.c2w, P.c2b, 3, 1, 32);
  a = pool2(a, 14, 14, 32);
  a = densa(a, P.f1w, P.f1b, 64, true);
  const z = densa(a, P.f2w, P.f2b, 11, false);
  const m = Math.max(...z);
  let s = 0;
  const p = Array.from(z, (v) => { const e = Math.exp(v - m); s += e; return e; });
  return p.map((v) => v / s);
}

// Igual ao treino: lado maior = 20 px e centro de massa no meio de 28×28
function normalizar28(bin, w, h) {
  const k = 20 / Math.max(w, h);
  const nw = Math.max(1, Math.round(w * k)), nh = Math.max(1, Math.round(h * k));
  const src = document.createElement('canvas');
  src.width = w; src.height = h;
  const sc = src.getContext('2d');
  const id = sc.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = bin[i] ? 255 : 0; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  sc.putImageData(id, 0, 0);
  const dst = document.createElement('canvas');
  dst.width = nw; dst.height = nh;
  const dc = dst.getContext('2d', { willReadFrequently: true });
  dc.imageSmoothingQuality = 'high';
  dc.drawImage(src, 0, 0, nw, nh);
  const px = dc.getImageData(0, 0, nw, nh).data;
  let tot = 0, sx = 0, sy = 0;
  const b = new Float32Array(nw * nh);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const v = px[(y * nw + x) * 4]; b[y * nw + x] = v; tot += v; sx += v * x; sy += v * y; }
  const ox = Math.round(14 - (tot ? sx / tot : nw / 2)), oy = Math.round(14 - (tot ? sy / tot : nh / 2));
  const out = new Float32Array(784);
  for (let y = 0; y < nh; y++) {
    const yy = y + oy;
    if (yy < 0 || yy >= 28) continue;
    for (let x = 0; x < nw; x++) { const xx = x + ox; if (xx >= 0 && xx < 28) out[yy * 28 + xx] = b[y * nw + x] / 255; }
  }
  return out;
}

async function fotoColorida(arquivo, W, H) {
  const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(arquivo));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  return c;
}

// Interpreta uma sequência de caracteres (cada um com as probabilidades) como datas possíveis
function datasPossiveis(chars) {
  let feixe = [{ s: '', p: 1 }];
  for (const c of chars) {
    let op = [{ s: '/', p: 1 }];
    if (!c.sep) {
      // "/" e "1" se confundem na letra de mão: cada um vale um pouco como o outro
      const q = c.p.slice();
      q[10] = Math.max(c.p[10], 0.35 * c.p[1]);
      q[1] = Math.max(c.p[1], 0.35 * c.p[10]);
      op = q.map((p, i) => ({ s: i === 10 ? '/' : String(i), p })).sort((a, b) => b.p - a.p).slice(0, 4);
    }
    const novo = [];
    for (const f of feixe) for (const o of op) if (o.p > 0.02) novo.push({ s: f.s + o.s, p: f.p * o.p });
    feixe = novo.sort((a, b) => b.p - a.p).slice(0, 150);
  }
  const hoje = hojeISO(), min = somarDias(hoje, -18 * 365), max = somarDias(hoje, 3 * 365);
  const res = new Map();
  const valida = (d, m, a) => {
    if (a < 100) a += 2000;
    const dt = new Date(a, m - 1, d);
    if (dt.getFullYear() !== a || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return iso >= min && iso <= max ? iso : null;
  };
  for (const f of feixe) {
    const g = f.s.split('/').filter(Boolean);
    const digs = g.join('');
    const tent = [];
    if (g.length === 3 && g[0].length <= 2 && g[1].length <= 2 && (g[2].length === 2 || g[2].length === 4)) tent.push([g[0], g[1], g[2]]);
    if (digs.length === 6) tent.push([digs.slice(0, 2), digs.slice(2, 4), digs.slice(4)]);
    if (digs.length === 8) tent.push([digs.slice(0, 2), digs.slice(2, 4), digs.slice(4)]);
    if (digs.length === 5) { tent.push([digs.slice(0, 1), digs.slice(1, 3), digs.slice(3)]); tent.push([digs.slice(0, 2), digs.slice(2, 3), digs.slice(3)]); }
    for (const [d, m, a] of tent) {
      const iso = valida(Number(d), Number(m), Number(a));
      if (iso) { res.set(iso, (res.get(iso) || 0) + f.p); break; }
    }
  }
  return [...res].map(([iso, p]) => ({ iso, p })).sort((a, b) => b.p - a.p).slice(0, 12);
}

// Acha as linhas escritas com caneta colorida e devolve trechos com datas possíveis
function datasManuscritas(cor, P, dbg = null) {
  const W = cor.width, H = cor.height;
  const px = cor.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const tinta = new Uint8Array(W * H);
  for (let i = 0, j = 0; j < tinta.length; i += 4, j++) if (px[i + 2] - Math.max(px[i], px[i + 1] * 0.9) > 20) tinta[j] = 1;
  // fecha falhas de 1–2 px no traço (caneta falhando)
  const maxMin = (src, max) => {
    const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; const a = x > 0 ? src[i - 1] : src[i], b = x < W - 1 ? src[i + 1] : src[i]; t[i] = max ? (src[i] | a | b) : (src[i] & a & b); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; const a = y > 0 ? t[i - W] : t[i], b = y < H - 1 ? t[i + W] : t[i]; o[i] = max ? (t[i] | a | b) : (t[i] & a & b); }
    return o;
  };
  tinta.set(maxMin(maxMin(tinta, true), false));
  // componentes conectados
  const rot = new Int32Array(W * H);
  const comps = [];
  const pilha = new Int32Array(W * H);
  for (let i0 = 0; i0 < tinta.length; i0++) {
    if (!tinta[i0] || rot[i0]) continue;
    const id = comps.length + 1;
    let topo = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, area = 0;
    pilha[topo++] = i0; rot[i0] = id;
    while (topo) {
      const i = pilha[--topo], x = i % W, y = (i - x) / W;
      area++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const k = yy * W + xx;
        if (tinta[k] && !rot[k]) { rot[k] = id; pilha[topo++] = k; }
      }
    }
    comps.push({ ids: [id], x0, y0, x1, y1, area });
  }
  const cs = comps.filter((c) => {
    const h = c.y1 - c.y0 + 1, w = c.x1 - c.x0 + 1;
    return c.area >= 6 && h <= 0.07 * H && w <= 0.08 * W  && !(c.area > 0.55 * w * h && w > 0.6 * h && h > 0.012 * H); // mancha cheia e larga = faixa do selo
  });
  // agrupa em linhas (da esquerda para a direita)
  cs.sort((a, b) => a.x0 - b.x0);
  const linhas = [];
  for (const c of cs) {
    const cy = (c.y0 + c.y1) / 2, h = c.y1 - c.y0 + 1;
    let melhor = null, dist = Infinity;
    for (const l of linhas) {
      const lh = l.h, gap = c.x0 - l.x1;
      if (Math.abs(cy - l.cy) > 0.6 * Math.max(lh, h) || gap > 1.3 * lh || gap < -0.6 * lh) continue;
      if (gap < dist) { dist = gap; melhor = l; }
    }
    if (melhor) {
      melhor.cs.push(c); melhor.x1 = Math.max(melhor.x1, c.x1);
      if (h > 0.4 * melhor.h) { melhor.cy = (melhor.cy * 3 + cy) / 4; melhor.h = Math.max(melhor.h * 0.8, Math.min(h, melhor.h * 1.5)); }
    } else linhas.push({ cs: [c], x1: c.x1, cy, h: Math.max(h, 0.012 * H) });
  }
  const out = [];
  for (const l of linhas) {
    if (l.cs.length < 4 || l.cs.length > 16) continue;
    const alts = l.cs.map((c) => c.y1 - c.y0 + 1).sort((a, b) => a - b);
    const lh = alts[Math.floor(alts.length * 0.7)];
    if (lh < 0.008 * H) continue;
    // junta pedaços do mesmo caractere (sobrepostos na horizontal)
    const chars = [];
    for (const c of l.cs) {
      const ult = chars[chars.length - 1];
      const ov = ult ? Math.min(ult.x1, c.x1) - Math.max(ult.x0, c.x0) : -1;
      const pequeno = (k) => k.y1 - k.y0 + 1 < 0.35 * lh && k.x1 - k.x0 + 1 < 0.5 * lh;
      if (ult && ov > 0.5 * Math.min(ult.x1 - ult.x0 + 1, c.x1 - c.x0 + 1) && !pequeno(c) && !pequeno(ult)) {
        ult.ids.push(...c.ids); ult.x0 = Math.min(ult.x0, c.x0); ult.x1 = Math.max(ult.x1, c.x1); ult.y0 = Math.min(ult.y0, c.y0); ult.y1 = Math.max(ult.y1, c.y1);
      } else chars.push({ ...c, ids: [...c.ids] });
    }
    const lidos = [];
    for (const c of chars) {
      const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
      if (h < 0.35 * lh && w < 0.5 * lh) { lidos.push({ sep: true }); continue; } // ponto ou vírgula
      if (h < 0.25 * lh) { lidos.push({ sep: true }); continue; }                     // traço
      const bin = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = rot[(c.y0 + y) * W + c.x0 + x]; if (r && c.ids.includes(r)) bin[y * w + x] = 1; }
      // dígitos encostados: testa inteiro, cortado em 2 e em 3 (no ponto com menos tinta) e fica com a leitura mais segura
      const recorta = (a0, a1) => { const ww = a1 - a0, pb = new Uint8Array(ww * h); for (let y = 0; y < h; y++) for (let x = 0; x < ww; x++) pb[y * ww + x] = bin[y * w + a0 + x]; return [pb, ww, h]; };
      const vale = (a0, a1) => { let corte = a0 + 1, menor = Infinity; for (let x = Math.round(a0 + (a1 - a0) * 0.3); x < a0 + (a1 - a0) * 0.7; x++) { let s2 = 0; for (let y = 0; y < h; y++) s2 += bin[y * w + x]; if (s2 < menor) { menor = s2; corte = x; } } return corte; };
      const opcoes = [];
      const ref = Math.max(h, 0.7 * lh);
      if (w <= 1.25 * ref) opcoes.push([[bin, w, h]]);                       // largo demais para 1 dígito
      if (w > 0.75 * lh && w <= 2.3 * ref) { const c1 = vale(0, w); opcoes.push([recorta(0, c1), recorta(c1, w)]); }
      if (w > 1.6 * ref) { const c1 = vale(0, Math.round(w * 0.6)), c2 = vale(Math.round(w * 0.4), w); if (c2 > c1 + 2) opcoes.push([recorta(0, c1), recorta(c1, c2), recorta(c2, w)]); }
      if (!opcoes.length) opcoes.push([[bin, w, h]]);
      let partes = opcoes[0], melhorConf = -1, melhorP = null;
      for (const op of opcoes) {
        const ps = op.map(([bb, ww, hh]) => classificarCaractere(P, normalizar28(bb, ww, hh)));
        const conf = Math.pow(ps.reduce((m, q) => m * Math.max(...q), 1), 1 / ps.length) * (op.length > 1 ? 0.97 : 1);
        if (conf > melhorConf) { melhorConf = conf; partes = op; melhorP = ps; }
      }
      partes.forEach(([b, ww, hh], k) => { if (dbg && dbg.imgs) dbg.imgs.push([l.cy / H, normalizar28(b, ww, hh)]); lidos.push({ p: melhorP[k] }); });
    }
    const n = lidos.filter((c) => !c.sep).length;
    if (dbg) dbg.push(`${((l.cs[0].x0 + l.x1) / 2 / W).toFixed(2)},${(l.cy / H).toFixed(2)} ${lidos.map((c) => (c.sep ? '.' : (() => { const i = c.p.indexOf(Math.max(...c.p)); return (i === 10 ? '/' : i) + (c.p[i] < 0.6 ? '?' : ''); })())).join('')} -> ${datasPossiveis(lidos).slice(0, 2).map((d) => d.iso + ':' + d.p.toExponential(1)).join(' ')}`);
    if (n < 5 || n > 10) continue;
    const cands = datasPossiveis(lidos);
    if (!cands.length || Math.pow(cands[0].p, 1 / n) < 0.35) continue;
    const x0 = l.cs[0].x0;
    for (const c of cands) c.conf = Math.pow(c.p, 1 / n); // certeza média por caractere
    out.push({ texto: '', x: (x0 + l.x1) / 2 / W, y: l.cy / H, mao: cands });
  }
  return out;
}

let lendoCarteira = false;
let arquivoCarteira = null;
function statusCarteira(html, classe = '') {
  const el = $('#carteira-status');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}
function limparCarteira() {
  arquivoCarteira = null;
  $('#carteira-fotos').innerHTML = '';
  $('#carteira-resultado').hidden = true;
  $('#carteira-resultado').innerHTML = '';
  statusCarteira('');
}

async function lerCarteira(arquivo) {
  if (lendoCarteira) return;
  const p = petAtual();
  if (!p) return;
  lendoCarteira = true;
  arquivoCarteira = arquivo;
  $('#carteira-fotos').innerHTML = `<img src="${URL.createObjectURL(arquivo)}" alt="Foto da carteira">`;
  $('#carteira-resultado').hidden = true;
  $('#carteira-botoes').querySelectorAll('input').forEach((i) => { i.disabled = true; });
  const progresso = (pct, txt) => statusCarteira(`${esc(txt)}<div class="progresso-ocr"><span style="width:${Math.round(pct * 100)}%"></span></div>`);
  let etapa = 'Lendo a carteira…';
  aoProgressoOcr = (m) => {
    if (m.status === 'recognizing text') progresso(0.05 + m.progress * 0.9, etapa);
    else if (/load|initializ/i.test(m.status)) progresso(0.02, 'Preparando o leitor (só na primeira vez demora um pouco)…');
  };
  progresso(0.01, 'Preparando o leitor…');
  try {
    const leitor = await obterLeitor();
    const bruta = await prepararFoto(arquivo, 3000, 1500, { nivelar: true });
    // carteira fotografada de lado: gira antes de ler (os selos de lado são tratados à parte)
    // carteira fotografada torta (alguns graus): endireita antes de ler, senão as linhas e datas se misturam
    const canvas = endireitar(girarFoto(bruta, await acharGiro(leitor, bruta)));
    const W = canvas.width, H = canvas.height;
    // modo "texto esparso": a carteira é uma grade de caixas, com selos e datas soltos
    await leitor.setParameters({ tessedit_pageseg_mode: '11' });
    // selos colados de lado: lê a foto girada (só os nomes das vacinas)
    etapa = 'Procurando selos de lado…';
    let { data } = await leitor.recognize(girarCanvas(canvas, 1), {}, { text: true, blocks: true });
    let texto = data.text;
    const trechos = trechosDoResultado(data, W, H, 1);
    // a foto inteira é lida em 4 pedaços ampliados (letra miúda dos selos)
    for (let i = 0; i < 4; i++) {
      etapa = `Lendo em detalhes (parte ${i + 1} de 4)…`;
      // pedaços bem sobrepostos: uma data no meio da foto cabe inteira em pelo menos um deles
      const fx0 = Math.max(0, (i % 2) / 2 - 0.17), fy0 = Math.max(0, Math.floor(i / 2) / 2 - 0.1);
      const fx1 = Math.min(1, (i % 2 + 1) / 2 + 0.17), fy1 = Math.min(1, (Math.floor(i / 2) + 1) / 2 + 0.1);
      const pw = (fx1 - fx0) * W, ph = (fy1 - fy0) * H;
      const cv = document.createElement('canvas');
      const esc = Math.min(2, 2600 / Math.max(pw, ph));
      cv.width = Math.round(pw * esc); cv.height = Math.round(ph * esc);
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, fx0 * W, fy0 * H, pw, ph, 0, 0, cv.width, cv.height);
      ({ data } = await leitor.recognize(cv, {}, { text: true, blocks: true }));
      for (const t of trechosDoResultado(data, cv.width, cv.height)) trechos.push({ ...t, x: fx0 + t.x * (fx1 - fx0), y: fy0 + t.y * (fy1 - fy0), bb: t.bb && [fx0 + t.bb[0] * (fx1 - fx0), fy0 + t.bb[1] * (fy1 - fy0), fx0 + t.bb[2] * (fx1 - fx0), fy0 + t.bb[3] * (fy1 - fy0)] });
      texto += '\n----\n' + data.text;
    }
    try {
      progresso(0.97, 'Lendo as datas escritas à mão…');
      const rede = await obterRedeDigitos();
      trechos.push(...datasManuscritas(await fotoColorida(arquivo, W, H), rede));
    } catch (e) { console.warn('datas à mão', e); }
    // releitura só dos dígitos nas linhas com data: corrige o ano (ex.: 2025 lido como 2020)
    try {
      await leitor.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789/' });
      const comData = trechos.filter((t) => t.bb && !t.mao && /\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{2}/.test(t.texto)).slice(0, 12);
      for (const t of comData) {
        const x0 = Math.max(0, t.bb[0] - 0.01) * W, y0 = Math.max(0, t.bb[1] - 0.01) * H;
        const w = Math.min(W - x0, (t.bb[2] - t.bb[0]) * W + 0.02 * W), h = Math.min(H - y0, (t.bb[3] - t.bb[1]) * H + 0.02 * H);
        const f = Math.min(3, 1800 / w);
        const cv = document.createElement('canvas');
        cv.width = Math.round(w * f); cv.height = Math.round(h * f);
        const ctx = cv.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, x0, y0, w, h, 0, 0, cv.width, cv.height);
        const { data: d2 } = await leitor.recognize(cv);
        const antes = t.texto.match(/\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{2,4}/g) || [];
        const depois = (d2.text.match(/\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{2,4}/g) || []);
        if (antes.length && antes.length === depois.length) {
          let k = 0;
          // só completa ano lido pela metade ("12/03/20"): dia e mês têm de bater com a primeira leitura
          const dm = (x) => x.replace(/\s/g, '').split('/').slice(0, 2).map(Number).join('/');
          t.texto = t.texto.replace(/\d{1,2}\s?\/\s?\d{1,2}\s?\/\s?\d{2,4}/g, (a) => {
            const b = depois[k++].replace(/\s/g, '');
            return dm(a) === dm(b) && !/\/\s?\d{4}$/.test(a) && /\/\d{4}$/.test(b) ? b : a;
          });
        }
      }
    } catch (e) { console.warn('releitura das datas', e); }
    await leitor.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
    let itens = extrairCarteira(trechos, p);
    // carteira em grade de caixas com bordas: o modo "texto esparso" (11) quase não lê o que fica dentro das
    // caixas. Se nenhuma vacina foi reconhecida, lê a foto inteira de novo no modo "página" (3), que lida bem com tabelas.
    if (!itens.some((it) => it.cat)) {
      etapa = 'Lendo de novo como tabela…';
      await leitor.setParameters({ tessedit_pageseg_mode: '3' });
      ({ data } = await leitor.recognize(canvas, {}, { text: true, blocks: true }));
      trechos.push(...trechosDoResultado(data, W, H));
      texto += '\n---- tabela ----\n' + data.text;
      itens = extrairCarteira(trechos, p);
    }
    // selo achado sem nome (letras pequenas): amplia esse pedaço da foto e lê de novo
    const semNome = itens.filter((it) => !it.cat && !it.orfao).slice(0, 4);
    for (const [n, it] of semNome.entries()) {
      etapa = `Ampliando selo ${n + 1} de ${semNome.length}…`;
      const x0 = Math.max(0, it.x - 0.13) * W, y0 = Math.max(0, it.y - 0.06) * H;
      const w = Math.min(W - x0, 0.26 * W), h = Math.min(H - y0, 0.12 * H);
      const f = Math.min(3, 1800 / w);
      const cv = document.createElement('canvas');
      cv.width = Math.round(w * f); cv.height = Math.round(h * f);
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, x0, y0, w, h, 0, 0, cv.width, cv.height);
      let lido = '';
      const termosSelo = CARTEIRA_TERMOS[p.especie] || CARTEIRA_TERMOS.cao;
      for (const psm of ['11', '6', '3']) {
        await leitor.setParameters({ tessedit_pageseg_mode: psm });
        lido += '\n' + (await leitor.recognize(cv)).data.text;
        if (psm === '6' && termosSelo.some((x) => x.re.test(limparTextoOcr(lido)))) break;
      }
      texto += '\n---- selo ampliado ----\n' + lido;
      // vacina oral ou nasal de cão = tosse dos canis (Bordetella)
      if (p.especie === 'cao' && /\boral\b|intra\s?nasal/i.test(lido)) lido += '\nbordetella';
      for (const l of lido.split('\n')) if (l.trim()) trechos.push({ texto: l.trim(), x: it.x, y: it.y, girado: true });
    }
    if (semNome.length) itens = extrairCarteira(trechos, p);
    // vacina achada sem data (a célula ficou ilegível no OCR): lê só a faixa da linha, na coluna "Data"
    const semData = itens.filter((it) => it.cat && !it.data && !it.orfao).slice(0, 6);
    if (semData.length) {
      await leitor.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '0123456789/.' });
      for (const [n, it] of semData.entries()) {
        etapa = `Lendo a data da vacina ${n + 1} de ${semData.length}…`;
        const x0 = 0.3 * W, y0 = Math.max(0, it.y - 0.035) * H;
        const w = 0.62 * W, h = Math.min(H - y0, 0.07 * H);
        const f = Math.min(3, 2400 / w);
        const cv = document.createElement('canvas');
        cv.width = Math.round(w * f); cv.height = Math.round(h * f);
        const ctx = cv.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, x0, y0, w, h, 0, 0, cv.width, cv.height);
        const { data: d3 } = await leitor.recognize(cv);
        const m = /(\d{1,2})\s?\/\s?(\d{1,2})\s?\/\s?(\d{4})/.exec(d3.text);
        if (m) trechos.push({ texto: `${m[1]}/${m[2]}/${m[3]}`, x: 0.5, y: it.y });
      }
      await leitor.setParameters({ tessedit_char_whitelist: '' });
      itens = extrairCarteira(trechos, p);
    }
    await leitor.setParameters({ tessedit_pageseg_mode: '6' });
    try { if (localStorage.getItem('diario-pet-depurar') === '1') window.__leituraCarteira = { trechos, itens, W, H }; } catch (e) { /* ignora */ }
    mostrarCarteira(itens, texto.trim(), p);
    marcarAjuda('carteira');
  } catch (e) {
    console.warn('OCR da carteira falhou', e);
    statusCarteira(msgFalhaLeitor(e), 'erro-leitura');
  } finally {
    lendoCarteira = false;
    aoProgressoOcr = () => {};
    $('#carteira-botoes').querySelectorAll('input').forEach((i) => { i.disabled = false; });
  }
}
for (const sel of ['#carteira-camera', '#carteira-galeria']) {
  $(sel).addEventListener('change', (ev) => {
    const arq = ev.target.files[0];
    ev.target.value = '';
    if (arq && arq.type.startsWith('image/')) lerCarteira(arq);
  });
}

function jaRegistrada(p, cat, nome, data) {
  if (!data) return false;
  const v = VACINAS_PLANO[p.especie].find((x) => x.id === cat);
  return estado.saude.some((r) => r.petId === p.id && r.tipo === 'vacina' && r.data === data
    && (v ? v.re.test(r.nome) : normalizar(r.nome) === normalizar(nome)));
}

// Próxima dose sugerida pelo plano para uma dose lida da carteira (vazio se não houver vacina conhecida)
function sugerirProxima(nome, data, p) {
  const v = VACINAS_PLANO[p.especie].find((x) => x.re.test(nome));
  if (!v || !data) return '';
  const regs = [...dosesDaVacina(v, p.id).filter((r) => r.data <= data), { data, criado: Date.now() }]
    .sort((a, b) => a.data.localeCompare(b.data));
  const sug = planejarVacina(v, p, regs.map((r) => ({ data: r.data, criado: r.criado })));
  return sug.proxima && sug.proxima > data ? sug.proxima : '';
}

function linhaCarteira(it, i, p) {
  const dup = jaRegistrada(p, it.cat, it.nome, it.data);
  // linha sem nome ou sem data não vem marcada: senão impede salvar as outras doses
  const incompleta = !it.nome || !it.data;
  const desmarcar = dup || incompleta;
  const prox = it.proxima || sugerirProxima(it.nome, it.data, p);
  const hoje = hojeISO();
  return `<div class="carteira-item${desmarcar ? ' desmarcado' : ''}" data-carteira-item="${i}">
    <label class="check"><input type="checkbox" data-carteira-ok${desmarcar ? '' : ' checked'}> Registrar esta dose</label>
    <label>Vacina<input type="text" data-c="nome" maxlength="60" list="sugestoes-saude" value="${esc(it.nome || '')}" placeholder="ex.: V10, Antirrábica"></label>
    <div class="linha">
      <label>Data aplicada<input type="date" data-c="data" max="${hoje}" value="${it.data || ''}"></label>
      <label>Próxima dose<input type="date" data-c="proxima" value="${prox}"></label>
    </div>
    ${dup ? '<p class="dica-campo">Já registrada no app com essa data.</p>' : it.x !== undefined && !it.nome ? '<p class="dica-campo">Achei um selo, mas não o nome da vacina: digite olhando a carteira.</p>' : !it.data && it.nome ? '<p class="dica-campo">Data não lida (escrita à mão?): preencha olhando a carteira.</p>' : ''}
  </div>`;
}

let leituraCarteira = null; // última leitura (itens) — usada pelos testes e pela revisão
function mostrarCarteira(itens, texto, p) {
  leituraCarteira = itens;
  const box = $('#carteira-resultado');
  if (!itens.length) {
    statusCarteira(texto.replace(/\W/g, '').length < 10
      ? 'Não consegui ler texto nessa foto. Tente de novo com a carteira reta, perto e com boa luz.'
      : 'Li o texto, mas não reconheci as vacinas. Adicione as doses abaixo olhando a carteira.', 'erro-leitura');
    itens = [{ cat: '', nome: '', data: '', proxima: '' }];
  } else {
    const comData = itens.filter((x) => x.data).length;
    statusCarteira(`Encontrei <strong>${plural(itens.length, 'vacina', 'vacinas')}</strong>${comData < itens.length ? ` (${comData} com data lida)` : ''}. Confira e complete antes de salvar.`, 'ok-leitura');
  }
  box.innerHTML = `<div id="carteira-itens">${itens.map((it, i) => linhaCarteira(it, i, p)).join('')}</div>
    <p class="nota">A próxima dose vazia é preenchida pelo plano de vacinação ao salvar.</p>
    <p class="erro" id="carteira-erro" role="alert" hidden></p>
    <div class="linha-botoes">
      <button type="button" class="btn primario" id="btn-carteira-salvar">Salvar doses marcadas</button>
      <button type="button" class="btn" id="btn-carteira-todas">Marcar / desmarcar todas</button>
      <button type="button" class="btn" id="btn-carteira-mais">Adicionar dose</button>
      <button type="button" class="btn" id="btn-carteira-descartar">Descartar</button>
    </div>
    <details class="historico"><summary>Ver texto lido</summary><pre id="carteira-texto"></pre></details>`;
  $('#carteira-texto').textContent = texto;
  box.hidden = false;
}

let salvandoCarteira = false; // trava: toque duplo não pode salvar as doses duas vezes
async function salvarCarteira() {
  if (salvandoCarteira) return;
  salvandoCarteira = true;
  try { await salvarCarteiraAqui(); } finally { salvandoCarteira = false; }
}
async function salvarCarteiraAqui() {
  const p = petAtual();
  const erro = $('#carteira-erro');
  const hoje = hojeISO();
  const linhas = [...document.querySelectorAll('#carteira-itens [data-carteira-item]')]
    .filter((el) => el.querySelector('[data-carteira-ok]').checked)
    .map((el) => ({ nome: el.querySelector('[data-c="nome"]').value.trim(), data: el.querySelector('[data-c="data"]').value, proxima: el.querySelector('[data-c="proxima"]').value }));
  let msg = '';
  if (!linhas.length) msg = 'Marque pelo menos uma dose.';
  else if (linhas.some((l) => !l.nome)) msg = 'Informe o nome de todas as vacinas marcadas.';
  else if (linhas.some((l) => !l.data)) msg = 'Informe a data aplicada de todas as vacinas marcadas.';
  else if (linhas.some((l) => l.data > hoje)) msg = 'A data aplicada não pode estar no futuro.';
  else if (linhas.some((l) => l.proxima && l.proxima <= l.data)) msg = 'A próxima dose precisa ser depois da data aplicada.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  linhas.sort((a, b) => a.data.localeCompare(b.data));
  // guarda a foto da carteira (compactada) para consultar depois
  let fotoId = '';
  if (arquivoCarteira) {
    try {
      const url = await comprimirImagem(arquivoCarteira, 1024, 0.7);
      fotoId = novoId();
      await FotosDB.salvar(fotoId, url);
      cacheFotos.set(fotoId, url);
    } catch (e) { fotoId = ''; }
  }
  let n = 0;
  for (const l of linhas) {
    const proxima = l.proxima || sugerirProxima(l.nome, l.data, p);
    estado.saude.push({ id: novoId(), petId: p.id, tipo: 'vacina', nome: l.nome, data: l.data, proxima: proxima || '', obs: 'Lida da carteira de vacinação', foto: fotoId, criado: Date.now() + n++ });
  }
  salvar();
  renderSaude();
  limparCarteira();
  statusCarteira(`${plural(n, 'dose salva', 'doses salvas')} nas vacinas de ${esc(p.nome)}.`, 'ok-leitura');
  renderTudo();
}

$('#carteira-resultado').addEventListener('click', (ev) => {
  if (ev.target.closest('#btn-carteira-descartar')) { limparCarteira(); return; }
  if (ev.target.closest('#btn-carteira-salvar')) salvarCarteira();
  if (ev.target.closest('#btn-carteira-todas')) {
    // só mexe em doses completas (nome e data); as incompletas continuam desmarcadas
    const completas = [...document.querySelectorAll('#carteira-itens [data-carteira-item]')]
      .filter((el) => el.querySelector('[data-c="nome"]').value.trim() && el.querySelector('[data-c="data"]').value);
    const marcar = completas.some((el) => !el.querySelector('[data-carteira-ok]').checked);
    completas.forEach((el) => {
      el.querySelector('[data-carteira-ok]').checked = marcar;
      el.classList.toggle('desmarcado', !marcar);
    });
    return;
  }
  if (ev.target.closest('#btn-carteira-mais')) {
    const cx = $('#carteira-itens');
    cx.insertAdjacentHTML('beforeend', linhaCarteira({ cat: '', nome: '', data: '', proxima: '' }, cx.children.length, petAtual()));
    cx.lastElementChild.querySelector('[data-c="nome"]').focus();
  }
});
$('#carteira-resultado').addEventListener('change', (ev) => {
  const ok = ev.target.closest('[data-carteira-ok]');
  if (ok) ok.closest('.carteira-item').classList.toggle('desmarcado', !ok.checked);
});
