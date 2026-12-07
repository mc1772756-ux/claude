'use strict';
/* ---------- Ler embalagem da ração (OCR no próprio aparelho) ---------- */
// Tesseract.js e o idioma português ficam hospedados junto do app (pasta ocr/):
// a foto é lida no aparelho, sem enviar para nenhum serviço.
const MAX_FOTOS_EMB = 3;
let fotosEmb = [];        // { arquivo, url }
let leitorOcr = null;     // Promise do worker do Tesseract
let lendoEmb = false;
let cancelarEmb = false;

const urlOcr = (arq) => new URL('ocr/' + arq, document.baseURI).href;

// Baixa os arquivos do leitor em segundo plano, quando o app está parado, para que a
// primeira foto não espere o download. O service worker guarda esses arquivos no aparelho.
// Não faz nada com economia de dados ativa ou conexão lenta.
let leitorAquecido = false;
function aquecerLeitor() {
  if (leitorAquecido) return;
  leitorAquecido = true;
  const c = navigator.connection;
  if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return;
  // Mesmo núcleo que o Tesseract escolhe neste aparelho (com ou sem SIMD)
  const simd = typeof WebAssembly === 'object' && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  const arquivos = ['tesseract.min.js', 'worker.min.js', 'por-traineddata-gz.b64.txt', simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'];
  for (const arq of arquivos) fetch(urlOcr(arq), { cache: 'force-cache' }).then((r) => r.arrayBuffer()).catch(() => {});
}
if ('requestIdleCallback' in window) requestIdleCallback(aquecerLeitor, { timeout: 6000 });
else setTimeout(aquecerLeitor, 3000);

function carregarScript(src) {
  return new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => falha(new Error('script'));
    document.head.appendChild(s);
  });
}

let aoProgressoOcr = () => {};
// Foto que o navegador não abre (arquivo corrompido, formato não suportado) não é falta de internet
function msgFalhaLeitor(e) {
  return e && e.message === 'imagem'
    ? 'Não consegui abrir essa foto (arquivo danificado ou em formato que este navegador não abre). Tire a foto de novo ou escolha outra.'
    : 'Não foi possível carregar o leitor de fotos. Verifique a internet na primeira vez que usar e tente de novo.';
}
async function obterLeitor() {
  if (!leitorOcr) {
    leitorOcr = (async () => {
      // Script do leitor e idioma português baixam juntos (em paralelo)
      const [, resp] = await Promise.all([
        window.Tesseract ? null : carregarScript(urlOcr('tesseract.min.js')),
        fetch(urlOcr('por-traineddata-gz.b64.txt')),
      ]);
      if (!resp.ok) throw new Error('idioma ' + resp.status);
      const b64 = (await resp.text()).trim();
      const bin = atob(b64);
      const dadosIdioma = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) dadosIdioma[i] = bin.charCodeAt(i);
      const idioma = [{ code: 'por', data: dadosIdioma }];
      const base = {
        corePath: new URL('ocr/', document.baseURI).href,
        cacheMethod: 'none',
        logger: (m) => aoProgressoOcr(m),
      };
      try {
        return await Tesseract.createWorker(idioma, 1, { ...base, workerPath: urlOcr('worker.min.js'), workerBlobURL: false });
      } catch (e) {
        return await Tesseract.createWorker(idioma, 1, { ...base, workerPath: urlOcr('worker.min.js'), workerBlobURL: true });
      }
    })();
    leitorOcr.catch(() => { leitorOcr = null; });
  }
  return leitorOcr;
}

// Aumenta e deixa em tons de cinza com mais contraste: o OCR erra menos
// Texto miúdo de embalagem precisa de resolução: leva o lado maior a ~3200 px (no máx. 2× o original)
function prepararFoto(arquivo, alvo = 3200, minMenor = 0, { nivelar = false, papel = false } = {}) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const lado = Math.max(img.naturalWidth, img.naturalHeight);
      const menor = Math.min(img.naturalWidth, img.naturalHeight);
      let f = Math.min(alvo / lado, 2);
      if (minMenor) f = Math.max(f, Math.min(minMenor / menor, 2.5));
      const area = img.naturalWidth * img.naturalHeight * f * f;
      if (area > 16e6) f *= Math.sqrt(16e6 / area);
      let c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
      let ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      // papel sobre mesa/tecido escuro: o fundo escuro faz o leitor devolver texto vazio. Recorta só o papel.
      if (papel) {
        const r = areaDoPapel(cinza(ctx.getImageData(0, 0, c.width, c.height).data), c.width, c.height);
        if (r) {
          const n = document.createElement('canvas');
          n.width = r.w; n.height = r.h;
          const nctx = n.getContext('2d', { willReadFrequently: true });
          nctx.drawImage(c, -r.x, -r.y);
          c = n; ctx = nctx;
        }
      }
      const dados = ctx.getImageData(0, 0, c.width, c.height);
      const px = cinza(dados.data);
      let min = 255, max = 0;
      for (let i = 0; i < px.length; i += 4) { if (px[i] < min) min = px[i]; if (px[i] > max) max = px[i]; }
      if (nivelar) nivelarIluminacao(px, c.width, c.height);
      else {
        const esc_ = max > min ? 255 / (max - min) : 1;
        for (let i = 0; i < px.length; i += 4) { const y = (px[i] - min) * esc_; px[i] = px[i + 1] = px[i + 2] = y; }
      }
      ctx.putImageData(dados, 0, 0);
      ok(endireitar(c));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('imagem')); };
    img.src = url;
  });
}
// Luminância no canal R (os outros canais são preenchidos depois)
function cinza(px) {
  for (let i = 0; i < px.length; i += 4) px[i] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return px;
}
// Acha o papel: a maior região clara (limiar de Otsu numa versão reduzida da foto), cortada nas
// linhas e colunas em que o claro predomina. Só recorta quando há fundo escuro de verdade em volta.
function areaDoPapel(px, w, h) {
  const P = Math.max(2, Math.round(Math.max(w, h) / 500));
  const sw = Math.floor(w / P), sh = Math.floor(h / P), n = sw * sh;
  if (sw < 20 || sh < 20) return null;
  const pq = new Uint8Array(n), hist = new Uint32Array(256);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const v = px[(y * P * w + x * P) * 4] | 0; pq[y * sw + x] = v; hist[v]++; }
  let soma = 0;
  for (let i = 0; i < 256; i++) soma += i * hist[i];
  let sB = 0, wB = 0, melhor = 0, lim = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sB += t * hist[t];
    const v = wB * wF * (sB / wB - (soma - sB) / wF) ** 2;
    if (v > melhor) { melhor = v; lim = t; }
  }
  const claro = new Uint8Array(n);
  for (let i = 0; i < n; i++) claro[i] = pq[i] > lim ? 1 : 0;
  // fecha os buracos das letras (texto escuro dentro do papel) antes de separar as regiões
  const R = 3, dil = new Uint8Array(n);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let c = 0;
    for (let yy = Math.max(0, y - R); yy <= Math.min(sh - 1, y + R) && !c; yy++) for (let xx = Math.max(0, x - R); xx <= Math.min(sw - 1, x + R); xx++) if (claro[yy * sw + xx]) { c = 1; break; }
    dil[y * sw + x] = c;
  }
  const visto = new Uint8Array(n);
  let maior = null;
  for (let i = 0; i < n; i++) {
    if (!dil[i] || visto[i]) continue;
    const pilha = [i]; visto[i] = 1;
    let cnt = 0, x0 = sw, y0 = sh, x1 = 0, y1 = 0;
    while (pilha.length) {
      const k = pilha.pop(), x = k % sw, y = (k - x) / sw;
      cnt++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && dil[k - 1] && !visto[k - 1]) { visto[k - 1] = 1; pilha.push(k - 1); }
      if (x < sw - 1 && dil[k + 1] && !visto[k + 1]) { visto[k + 1] = 1; pilha.push(k + 1); }
      if (y > 0 && dil[k - sw] && !visto[k - sw]) { visto[k - sw] = 1; pilha.push(k - sw); }
      if (y < sh - 1 && dil[k + sw] && !visto[k + sw]) { visto[k + sw] = 1; pilha.push(k + sw); }
    }
    if (!maior || cnt > maior.cnt) maior = { cnt, x0, y0, x1, y1 };
  }
  if (!maior) return null;
  // aperta o retângulo: só linhas/colunas com mais de 60% de claro (as faixas de fundo ficam de fora)
  const predomina = (a, b, fixoIni, fixoFim, coluna) => {
    let ini = -1, fim = -1;
    for (let t = a; t <= b; t++) {
      let cl = 0;
      for (let u = fixoIni; u <= fixoFim; u++) cl += coluna ? claro[u * sw + t] : claro[t * sw + u];
      if (cl / (fixoFim - fixoIni + 1) > 0.6) { if (ini < 0) ini = t; fim = t; }
    }
    return [ini, fim];
  };
  const [cx0, cx1] = predomina(maior.x0, maior.x1, maior.y0, maior.y1, true);
  if (cx0 < 0) return null;
  const [cy0, cy1] = predomina(maior.y0, maior.y1, cx0, cx1, false);
  if (cy0 < 0) return null;
  const fr = ((cx1 - cx0 + 1) * (cy1 - cy0 + 1)) / n;
  // papel ocupa quase a foto toda (nada a recortar) ou é pequeno demais para ser o documento
  if (fr > 0.85 || fr < 0.1) return null;
  // papel sobre a mesa tem fundo em volta (2 lados ou mais); só um lado escuro é objeto na frente (mão, tubo)
  const lados = [cx0 / sw, (sw - 1 - cx1) / sw, cy0 / sh, (sh - 1 - cy1) / sh].filter((m) => m > 0.03).length;
  if (lados < 2) return null;
  // e o que fica de fora precisa ser fundo escuro de verdade: se sobra papel claro fora do recorte
  // (folha atravessada por um objeto, sombra no meio), recortar perderia texto
  let foraClaro = 0, nFora = 0;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    if (x >= cx0 && x <= cx1 && y >= cy0 && y <= cy1) continue;
    foraClaro += claro[y * sw + x]; nFora++;
  }
  if (!nFora || foraClaro / nFora > 0.15) return null;
  const x = (cx0 + 1) * P, y = (cy0 + 1) * P; // 1 bloco para dentro: a borda do papel não entra
  return { x, y, w: Math.max(1, Math.min(w, cx1 * P) - x), h: Math.max(1, Math.min(h, cy1 * P) - y) };
}

// Sombra e luz desigual (papel fotografado com o celular): estima o "branco do papel" em cada
// região (percentil 92 dos blocos, interpolado) e divide por ele. Assim o fundo fica branco em
// toda a foto e o leitor não perde o texto da parte sombreada.
function nivelarIluminacao(px, w, h) {
  const B = Math.max(24, Math.round(Math.max(w, h) / 48));
  const nx = Math.ceil(w / B), ny = Math.ceil(h / B);
  const fundo = new Float32Array(nx * ny);
  const hist = new Uint32Array(256);
  for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) {
    hist.fill(0);
    let n = 0;
    for (let y = by * B; y < Math.min(h, (by + 1) * B); y += 2) for (let x = bx * B; x < Math.min(w, (bx + 1) * B); x += 2) { hist[px[(y * w + x) * 4]]++; n++; }
    let alvo = n * 0.92, v = 0, acc = 0;
    for (; v < 255; v++) { acc += hist[v]; if (acc >= alvo) break; }
    fundo[by * nx + bx] = Math.max(40, v);
  }
  // suaviza o mapa de fundo (blocos sem papel, só texto, puxam para baixo)
  const suave = new Float32Array(nx * ny);
  for (let by = 0; by < ny; by++) for (let bx = 0; bx < nx; bx++) {
    let m = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = by + dy, xx = bx + dx; if (yy >= 0 && yy < ny && xx >= 0 && xx < nx) m = Math.max(m, fundo[yy * nx + xx] * (dy || dx ? 0.97 : 1)); }
    suave[by * nx + bx] = m;
  }
  for (let y = 0; y < h; y++) {
    const fy = Math.min(ny - 1, Math.max(0, (y + 0.5) / B - 0.5)), y0 = Math.floor(fy), y1 = Math.min(ny - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(nx - 1, Math.max(0, (x + 0.5) / B - 0.5)), x0 = Math.floor(fx), x1 = Math.min(nx - 1, x0 + 1), tx = fx - x0;
      const f = (suave[y0 * nx + x0] * (1 - tx) + suave[y0 * nx + x1] * tx) * (1 - ty) + (suave[y1 * nx + x0] * (1 - tx) + suave[y1 * nx + x1] * tx) * ty;
      const i = (y * w + x) * 4;
      // divide pelo fundo e reforça o contraste perto do preto (texto fino e apagado fica mais escuro)
      let v = Math.min(1, px[i] / f);
      v = v < 0.85 ? Math.pow(v / 0.85, 1.25) * 0.85 : v;
      px[i] = px[i + 1] = px[i + 2] = Math.round(v * 255);
    }
  }
}

// Foto torta: acha o ângulo em que as linhas de texto ficam mais "retas"
// (perfil horizontal com picos mais marcados) e gira a imagem.
function anguloDoTexto(c) {
  const esc_ = Math.min(1, 700 / Math.max(c.width, c.height));
  const w = Math.max(1, Math.round(c.width * esc_)), h = Math.max(1, Math.round(c.height * esc_));
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const tc = t.getContext('2d', { willReadFrequently: true });
  tc.drawImage(c, 0, 0, w, h);
  const px = tc.getImageData(0, 0, w, h).data;
  // só bordas de letras (mudança brusca de claro para escuro), ignora fundo e sombras
  const xs = [], ys = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w - 2; x++) {
    const i = (y * w + x) * 4;
    if (Math.abs(px[i] - px[i + 8]) > 45) { xs.push(x - w / 2); ys.push(y); }
  }
  if (xs.length < 200) return 0;
  const passo = Math.max(1, Math.floor(xs.length / 40000));
  let melhor = 0, notaMelhor = -1, notaZero = 0;
  for (let a = -8; a <= 8.001; a += 0.5) {
    const tg = Math.tan((a * Math.PI) / 180);
    const bins = new Float64Array(h + 2 * w);
    for (let i = 0; i < xs.length; i += passo) bins[Math.round(ys[i] - xs[i] * tg) + w]++;
    let nota = 0;
    for (let i = 1; i < bins.length; i++) { const d = bins[i] - bins[i - 1]; nota += d * d; }
    if (Math.abs(a) < 0.01) notaZero = nota;
    if (nota > notaMelhor * 1.0005) { notaMelhor = nota; melhor = a; }
  }
  anguloDoTexto.ganho = notaZero > 0 ? notaMelhor / notaZero : 1;
  return melhor;
}
function endireitar(c) {
  let a;
  try { a = anguloDoTexto(c); } catch (e) { return c; }
  // até ~2° o leitor se vira sozinho; girar suaviza a imagem e pode apagar dígitos frágeis
  if (Math.abs(a) < 2.5 || anguloDoTexto.ganho < 1.3) return c;
  const r = (-a * Math.PI) / 180;
  const cos = Math.abs(Math.cos(r)), sin = Math.abs(Math.sin(r));
  const n = document.createElement('canvas');
  n.width = Math.round(c.width * cos + c.height * sin);
  n.height = Math.round(c.width * sin + c.height * cos);
  const nc = n.getContext('2d');
  nc.fillStyle = '#fff'; nc.fillRect(0, 0, n.width, n.height);
  nc.translate(n.width / 2, n.height / 2);
  nc.rotate(r);
  nc.drawImage(c, -c.width / 2, -c.height / 2);
  return n;
}

// Foto deitada (verso do saco fotografado de lado): gira a imagem no sentido que dá mais palavras
function girarFoto(c, graus) {
  const g = ((graus % 360) + 360) % 360;
  if (!g) return c;
  const r = (g * Math.PI) / 180;
  const cos = Math.abs(Math.cos(r)), sin = Math.abs(Math.sin(r));
  const n = document.createElement('canvas');
  n.width = Math.round(c.width * cos + c.height * sin);
  n.height = Math.round(c.width * sin + c.height * cos);
  const x = n.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, n.width, n.height);
  x.translate(n.width / 2, n.height / 2);
  x.rotate(r);
  x.drawImage(c, -c.width / 2, -c.height / 2);
  return n;
}
// Palavras comuns em português (e em rótulos): texto de lado vira lixo como "ESTES", "FEEEERSAE",
// que também tem 4+ letras; só palavras reais distinguem a leitura certa
const PALAVRAS_REAIS = /\b(?:de|da|do|das|dos|para|com|por|em|na|no|nas|nos|ou|um|uma|que|ao|se|sem|mais|peso|data|total|valor|nome|idade|vacina|dose|lote|alimento|alimentos|ração|racao|cães|caes|cão|cao|gatos?|adultos?|filhotes?|proteína|proteina|umidade|mineral|matéria|materia|fibra|cálcio|calcio|fósforo|fosforo|farinha|milho|carne|frango|aves|óleo|oleo|vitamina|vitaminas|composição|composicao|ingredientes|garantia|kg|mg|g|ml)\b/gi;
function palavrasReais(t) { return (t.match(PALAVRAS_REAIS) || []).length; }
function pontosDeTexto(t) {
  const palavras = (t.match(/[A-Za-zÀ-ú]{4,}/g) || []).length;
  const medidas = (t.match(/\d+[,.]?\d*\s*(%|g|kg|kcal|mg)/gi) || []).length;
  return palavras + medidas * 3 + palavrasReais(t) * 3;
}
async function acharGiro(leitor, canvas) {
  const f = Math.min(1, 1100 / Math.max(canvas.width, canvas.height));
  const pequena = document.createElement('canvas');
  pequena.width = Math.round(canvas.width * f); pequena.height = Math.round(canvas.height * f);
  pequena.getContext('2d').drawImage(canvas, 0, 0, pequena.width, pequena.height);
  // a foto como veio conta como base: só gira se outra posição achar bem mais texto
  // (sem isso, uma foto certa com pouco texto podia ser girada por ruído do leitor)
  const tBase = (await leitor.recognize(pequena)).data.text;
  const notaBase = pontosDeTexto(tBase);
  // já está de pé: muito texto E palavras de verdade (lixo de foto deitada também tem "muito texto")
  if (notaBase >= 30 && palavrasReais(tBase) >= 6) return 0;
  let melhor = 0, nota = notaBase;
  for (const g of [90, 270, 180, 45, 135, 225, 315]) {
    const t = (await leitor.recognize(girarFoto(pequena, g))).data.text;
    const n = pontosDeTexto(t);
    if (n > nota) { nota = n; melhor = g; }
    if (nota >= 60 && palavrasReais(t) >= 10) break;
  }
  return nota > notaBase * 1.5 + 5 ? melhor : 0;
}

// "3.800" → 3800 · "3,8" → 3.8 · "10,1" → 10.1
function numeroBR(s) {
  let t = String(s).trim().replace(/\s/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(t) && !/^\d{1,3}[.,]\d{3}$/.test(t)) t = t.replace(/[.,]/g, '');
  else if (/^\d{1}[.,]\d{3}$/.test(t)) t = t.replace(/[.,]/, ''); // "3.800" (kcal)
  else if (/^\d{1,3}\.\d{3},\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

// Corrige trocas comuns do OCR dentro de números (O→0, l/I→1)
function limparTextoOcr(t) {
  return t.replace(/\r/g, '')
    .replace(/(\d)[oO](?=\d|\b)/g, (_, d) => d + '0').replace(/(\d)[lI|](?=\d)/g, (_, d) => d + '1')
    .replace(/k\s*c\s*a\s*[l1I]/gi, 'kcal')
    .replace(/[|]/g, '/')
    .replace(/kcal\s*[l1I\/\\]{0,2}\s*k\s*[g9q](?![a-z])/gi, 'kcal/kg')   // "kcallkg", "kcal kg"
    .replace(/(\d)\s*[kK]{1,2}\s*[g9q](?![a-z0-9])/g, (_, d) => d + ' kg'); // "1,5K9", "7,5Kkg" → "… kg"
}

// Parte do número da energia apagada (reflexo): "3. 2) kcal/kg" — avisa em vez de inventar
// Devolve { trecho, valor? }: valor só quando os dígitos lidos formam um número plausível ("3.2 20" → 3220)
function kcalIncompleta(texto) {
  const t = texto.replace(/\s+/g, ' ');
  const m = /(?:metaboli|tabolizab|tabolizáv|energ)[a-zá]*[^\d]{0,40}?(\d[.,:;]*\s*[\d.,)\]\s]{1,6}?)\s*kcal\S{0,4}/i.exec(t);
  if (!m) return null;
  const digitos = m[1].replace(/\D/g, '');
  const v = Number(digitos);
  return { trecho: m[0].slice(m[0].search(/\d/)), valor: digitos.length === 4 && v >= 2500 && v <= 5000 ? v : null };
}

function extrairKcal(texto) {
  const t = texto.toLowerCase().replace(/\s+/g, ' ');
  const cands = [];
  const conv = (n, unid) => {
    const u = unid.replace(/\s/g, '');
    if (u.startsWith('100')) return n * 10;
    if (u.startsWith('k')) return n;
    return n * 1000; // kcal/g
  };
  // "3.800 kcal/kg", "380 kcal/100 g", "3,8 kcal/g"
  const re1 = /(\d[\d.,]{0,6})\s*(?:[a-z]{1,2})?kcal\s*(?:\/|por|em)?\s*(k{1,2}\s*[gq9]|100\s*[gq9]|g)(?![a-z])/g;
  let m;
  while ((m = re1.exec(t))) cands.push({ v: conv(numeroBR(m[1]), m[2]), pos: m.index });
  // "energia metabolizável (kcal/kg): 3.800" — unidade antes do número
  const re2 = /kcal\s*\/?\s*(k{1,2}\s*[gq9]|100\s*[gq9])\)?\s*[:=\-]?\s*(?:m[ií]n\.?\s*|m[áa]x\.?\s*)?(\d[\d.,]{1,6})/g;
  while ((m = re2.exec(t))) cands.push({ v: conv(numeroBR(m[2]), m[1]), pos: m.index });
  const validos = cands.filter((c) => c.v >= 500 && c.v <= 6000).map((c) => ({ ...c, v: Math.round(c.v) }));
  if (!validos.length) return null;
  // Prefere o valor logo depois de "metabolizável"
  const em = t.search(/metaboliz|energia/);
  if (em >= 0) {
    const perto = validos.filter((c) => c.pos >= em && c.pos - em < 160).sort((a, b) => a.pos - b.pos)[0];
    if (perto) return perto.v;
  }
  return validos[0].v;
}

// Níveis de garantia → energia metabolizável (Atwater modificado: 3,5 / 8,5 / 3,5 kcal/g).
// Fontes: Hall et al. 2013 (doi.org/10.1371/journal.pone.0054405); Hill et al. 2009, JAVMA (doi.org/10.2460/javma.234.3.347).
const ROTULOS_GARANTIA = {
  umidade: /umidade|humedad|moisture/,
  proteina: /prote[ií]na\s*bruta|prote[ií]na\s*cruda|crude\s*protein|prote[ií]na(?!\s*(?:isolad|hidrolis|de\s|vegetal|animal))/,
  gordura: /extrato\s*et[eé]reo|extracto\s*et[eé]reo|gordura\s*bruta|gordura|grasa(?:\s*(?:bruta|cruda))?|crude\s*fat|lip[ií]dios/,
  fibra: /mat[eé]ria\s*fibrosa|fibra\s*bruta|fibra\s*cruda|crude\s*fiber|fibra(?!\s*(?:de|vegetal|sol))/,
  mineral: /mat[eé]ria\s*mineral|cinzas?|cenizas?|\bash/,
};
const FAIXA_GARANTIA = { umidade: [1, 85], proteina: [4, 70], gordura: [1, 50], fibra: [0.1, 30], mineral: [0.5, 20] };
function extrairGarantia(texto) {
  const t = texto.toLowerCase().replace(/\s+/g, ' ');
  const g = {};
  for (const [chave, re] of Object.entries(ROTULOS_GARANTIA)) {
    const busca = new RegExp(`(?:${re.source})[^\\d%]{0,40}?(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*(%|g\\s*[\\/l1]\\s*k\\s*[gq9]|g\\s*\\/?\\s*100)?`, 'g');
    let m, achado = null;
    while ((m = busca.exec(t))) {
      let v = numeroBR(m[1]);
      if (!Number.isFinite(v)) continue;
      const u = (m[2] || '').replace(/\s/g, '');
      if (/k/.test(u) || (!u && v >= 60)) v /= 10; // g/kg → %
      const [min, max] = FAIXA_GARANTIA[chave];
      if (v < min || v > max) continue;
      if (u) { achado = v; break; }
      if (achado == null) achado = v;
    }
    if (achado != null) g[chave] = achado;
  }
  return g;
}
const CAMPOS_GARANTIA = [['umidade', 'Umidade (máx.)'], ['proteina', 'Proteína bruta (mín.)'], ['gordura', 'Extrato etéreo / gordura (mín.)'], ['fibra', 'Matéria fibrosa (máx.)'], ['mineral', 'Matéria mineral (máx.)']];
// g: valores em %; devolve null se faltar algum ou a soma não fechar
function calcularPelaGarantia(g) {
  if (CAMPOS_GARANTIA.some(([k]) => !(g[k] >= 0))) return null;
  const enn = 100 - g.umidade - g.proteina - g.gordura - g.fibra - g.mineral;
  if (enn < 0) return null;
  const kcal100 = 3.5 * g.proteina + 8.5 * g.gordura + 3.5 * enn;
  const kcalKg = Math.round(kcal100) * 10; // kcal/100 g → kcal/kg, em dezenas
  return kcalKg >= 500 && kcalKg <= 6000 ? { ...g, enn: Math.round(enn * 10) / 10, kcalKg } : null;
}
function kcalPelaGarantia(texto) {
  return calcularPelaGarantia(extrairGarantia(texto));
}

function extrairPeso(texto, linhas) {
  const t = texto.toLowerCase().replace(/\s+/g, ' ');
  const conv = (n, u) => (u === 'g' ? n / 1000 : n);
  // "Peso líquido: 10,1 kg" / "Conteúdo líquido 500 g"
  const re = /(?:peso|conte[uú]do)\s*(?:l[ií]q[a-z.]*|neto|net)[^\d]{0,30}?(\d[\d.,]{0,5})\s*(kg|g)\b/g;
  let m;
  while ((m = re.exec(t))) {
    const kg = conv(numeroBR(m[1]), m[2]);
    if (kg >= 0.1 && kg <= 50) return Math.round(kg * 100) / 100;
  }
  // Sem "peso líquido": o "X kg" escrito com a maior letra (frente do pacote)
  const comKg = linhas
    .map((l) => { const mm = /(\d{1,2}(?:[.,]\d{1,2})?)\s*kg\b/i.exec(l.texto); return mm ? { kg: numeroBR(mm[1]), alt: l.alt } : null; })
    .filter((x) => x && x.kg >= 0.1 && x.kg <= 50)
    .sort((a, b) => b.alt - a.alt);
  return comKg.length ? Math.round(comKg[0].kg * 100) / 100 : null;
}

// Linhas com letra grande e bastante texto viram sugestões de marca
function sugestoesMarca(linhas) {
  const vistas = new Set();
  const ordem = linhas
    .filter((l) => (l.texto.match(/[a-zà-ú]/gi) || []).length >= 3 && l.conf >= 55 && !/kcal|\d{3,}|peso|l[ií]quido|ingredient|garantia|compos[ií]ci|b[aá]sica|farinha|ossos|v[ií]sceras|hidrolisad|desidratad|vitamina|minerais|\bfarelo/i.test(l.texto))
    .sort((a, b) => b.alt - a.alt);
  const sug = ordem
    .map((l) => l.texto.replace(/[^\p{L}\p{N}\s+&'.-]/gu, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 3 && s.length <= 60 && !vistas.has(s.toLowerCase()) && vistas.add(s.toLowerCase()))
    .slice(0, 6)
    .reduce((acc, s, i, arr) => (i === 1 && (arr[0] + ' ' + s).length <= 60 ? [...acc, s, arr[0] + ' ' + s] : [...acc, s]), []);
  // só preenche o campo sozinho se a linha principal saiu nítida (lixo de foto ruim fica abaixo de ~65)
  sug.nitida = (ordem[0]?.conf || 0) >= 80;
  return sug;
}


/* ----- Marca: lista de marcas conhecidas (corrige o logotipo lido com erro) ----- */
const MARCAS_RACAO = ['Royal Canin', 'PremieR Nattu', 'Premier', 'Golden Formula', 'Golden', 'GranPlus', 'Guabi Natural', 'Farmina N&D',
  "Hill's", 'Pedigree', 'Whiskas', 'Pro Plan', 'Purina', 'Dog Chow', 'Cat Chow', 'Friskies', 'Special Dog', 'Special Cat', 'Biofresh',
  'Three Dogs', 'Three Cats', 'Quatree', 'Total Max', 'Total Equilíbrio', 'Fórmula Natural', 'Origens', 'Magnus', 'Foster', 'Matisse',
  'Cibau', 'Optimum', 'Kitekat', 'Baw Waw', 'Vet Life', 'Primocão', 'Primogato', 'Naturalis', 'Hercosul', 'Ultralife', 'Monello',
  'Fit Formula', 'Premiatta', 'Bionatural', 'Natural Therapy', 'Eukanuba', 'Acana', 'Orijen', 'Taste of the Wild', 'Nutrópica'];
function distancia(a, b) {
  const m = a.length, n = b.length;
  let ant = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = cur;
  }
  return ant[n];
}
// Procura a marca palavra a palavra (nunca juntando pedaços de palavras vizinhas),
// com tolerância a 1–2 letras erradas nas linhas de letra grande (logotipo)
function acharMarca(texto, linhas) {
  const todo = ' ' + normalizar(texto) + ' ';
  const palavrasGrandes = normalizar([...linhas].sort((a, b) => b.alt - a.alt).slice(0, 15).map((l) => l.texto).join(' ')).split(' ').filter(Boolean);
  let melhor = null, nota = 0;
  for (const marca of MARCAS_RACAO) {
    const alvoPalavras = normalizar(marca).split(' ').filter(Boolean);
    const alvo = alvoPalavras.join('');
    if (alvo.length < 5) continue;
    let pts = todo.split(' ' + alvoPalavras.join(' ') + ' ').length - 1;
    const tol = alvo.length >= 10 ? 2 : alvo.length >= 7 ? 1 : 0;
    // junta 1 a 3 palavras seguidas (o OCR às vezes cola ou separa palavras do logotipo)
    procura: for (let k = 0; k < palavrasGrandes.length; k++) {
      for (let n = 1; n <= 3 && k + n <= palavrasGrandes.length; n++) {
        const pedaco = palavrasGrandes.slice(k, k + n).join('');
        if (Math.abs(pedaco.length - alvo.length) <= tol && distancia(pedaco, alvo) <= tol) { pts += 3; break procura; }
      }
    }
    if (pts > nota) { nota = pts; melhor = marca; }
  }
  return melhor;
}
// Linhas de produto que entram no nome
const LINHAS_RACAO = [
  ['Gastrointestinal', /\S?astro\s*\S{0,3}\s*testinal/i], ['Low Fat', /low\s*fat/i], ['Renal', /\brenal\b/i],
  ['Urinary', /urinary|urin[aá]ri[oa]/i], ['Hypoallergenic', /hypoallergenic|hipoalerg/i], ['Satiety', /satiety/i],
  ['Obesity', /\bobesity\b/i], ['Hepatic', /hepatic/i], ['Cardiac', /\bcardiac\b/i], ['Mobility', /mobility/i], ['Diabetic', /diabetic/i],
  ['Light', /\blight\b/i], ['Raças Pequenas', /ra[cç]as?\s*(pequenas|mini)|small\s*breed/i], ['Raças Grandes', /ra[cç]as?\s*grandes|large\s*breed/i],
];
function nomeDaRacao(texto, linhas) {
  const marca = acharMarca(texto, linhas);
  const termos = LINHAS_RACAO.filter(([, re]) => re.test(texto)).slice(0, 3).map(([nome]) => nome);
  return [marca, ...termos].filter(Boolean).join(' ').slice(0, 60);
}

/* ----- Características especiais ----- */
const CARACTERISTICAS_RACAO = {
  veterinaria: ['Dieta veterinária', /veterinary|coadjuvante|corretor de dieta|terap[eê]utic/i],
  lowfat: ['Baixa gordura', /low\s*fat|baix[oa] (teor de )?gordura|bajo (contenido|tenor) de grasa|restringida en grasa/i],
  gastro: ['Gastrointestinal', /\S?astro\s*\S{0,3}\s*testinal/i],
  renal: ['Renal', /\brenal\b/i],
  urinaria: ['Urinária', /urinary|urin[aá]ri[oa]/i],
  hipoalergenica: ['Hipoalergênica', /hypoallergenic|hipoalerg|anallergenic/i],
  light: ['Controle de peso', /\blight\b|obesity|satiety|controle de peso/i],
  filhote: ['Filhotes', /filhote|puppy|kitten|\bjunior\b/i],
  senior: ['Sênior', /s[eê]nior|\bmature\b/i],
  castrados: ['Castrados', /castrad|sterili[sz]ed|neutered/i],
  omega: ['Ômega-3 (EPA/DHA)', /epa\s*[+e&]\s*dha|[oô]mega\s*-?\s*3/i],
  prebioticos: ['Prebióticos', /prebi[oó]tic/i],
  semcorantes: ['Sem corantes artificiais', /sem (adi[cç][aã]o de )?corantes|sin (adici[oó]n de )?colorantes/i],
  semaromas: ['Sem aromatizantes artificiais', /sem (adi[cç][aã]o de )?aromatizantes|sin (adici[oó]n de )?saborizantes/i],
  transgenicos: ['Sem transgênicos', /n[aã]o transg[eê]nicos|sem transg[eê]nicos|no transg[eé]nicos/i],
  graos: ['Sem grãos', /grain\s*free|sem gr[aã]os|livre de gr[aã]os/i],
};
function extrairCaracteristicas(texto) {
  return Object.keys(CARACTERISTICAS_RACAO).filter((k) => CARACTERISTICAS_RACAO[k][1].test(texto));
}

/* ----- Tabela de alimentação (peso do cão × magro / ideal / sobrepeso) ----- */
// O OCR costuma ler "107 g" como "1079": cada valor pode ter um "9" no lugar do "g".
function valoresGramas(tok) {
  const t = tok.replace(/[.,]$/, '');
  let m;
  if ((m = /^(\d{2,3})[gG]$/.exec(t))) return [Number(m[1])];
  if ((m = /^(\d{2,3})9$/.exec(t))) return [Number(m[1]), Number(t)].filter((v) => v >= 15 && v <= 1500);
  if (/^\d{2,4}$/.test(t)) return [Number(t)].filter((v) => v >= 15 && v <= 1500);
  return [];
}
function extrairTabela(texto) {
  const linhas = [];
  for (const bruta of texto.split('\n')) {
    const toks = bruta.replace(/[\[\]|/]/g, ' ').split(/\s+/).filter(Boolean).filter((x) => !/[+:]/.test(x));
    // junta "205" + "g"
    const v = [];
    for (let i = 0; i < toks.length; i++) {
      if (/^\d{2,3}$/.test(toks[i]) && /^[gG9]$/.test(toks[i + 1] || '')) { v.push({ tok: toks[i] + 'g', cands: [Number(toks[i])], g: true }); i++; }
      else v.push({ tok: toks[i], cands: valoresGramas(toks[i]), g: /[gG9]$/.test(toks[i]) });
    }
    // faixa "80 a 95 g" (Premier, Golden…): mais para magro, meio para ideal, menos para acima do peso
    const faixa = /(?:^|\s)(?:(\d{1,2}(?:[.,]5)?)\s*(?:kg)?\s+)?(\d{2,3})\s*[gG9]?\s*(?:a|à|-|–|até)\s*(\d{2,4})\s*[gG9]?(?!\d)/.exec(bruta.replace(/[\[\]|]/g, ' '));
    const letras = (bruta.match(/[a-zà-ú]/gi) || []).length;
    if (faixa && !/%/.test(bruta) && (/[gG9]$/.test(faixa[0].trim()) || letras <= 4)) {
      const ini = Number(faixa[2]);
      const fimC = [Number(faixa[3]), /9$/.test(faixa[3]) ? Math.floor(Number(faixa[3]) / 10) : null].filter((x) => x && x >= ini * 1.02 && x <= ini * 1.6);
      if (ini >= 15 && fimC.length) {
        const fim = fimC[0];
        const kg = faixa[1] ? numeroBR(faixa[1]) : null;
        linhas.push({ kg: kg > 0 && kg <= 90 ? kg : null, g: [fim, Math.round((ini + fim) / 2), ini] });
        continue;
      }
    }
    for (let i = 0; i + 2 < v.length; i++) {
      const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
      if (!a.cands.length || !b.cands.length || !c.cands.length || [a, b, c].filter((x) => x.g).length < 2) continue;
      let achou = null;
      for (const x of a.cands) for (const y of b.cands) for (const z of c.cands) {
        const r1 = x / y, r2 = y / z;
        if (r1 >= 1.05 && r1 <= 1.35 && r2 >= 1.05 && r2 <= 1.35 && !achou) achou = [x, y, z];
      }
      if (!achou) continue;
      const antes = v[i - 1]?.tok;
      const kg = antes && /^\d{1,2}([.,]5)?$/.test(antes) ? numeroBR(antes) : null;
      linhas.push({ kg: kg > 0 && kg <= 90 ? kg : null, g: achou });
      break;
    }
  }
  // remove repetidas (mesma linha lida duas vezes)
  const unicas = [];
  for (const l of linhas) {
    const igual = unicas.find((u) => Math.abs(u.g[1] - l.g[1]) / u.g[1] < 0.03);
    if (igual) { if (!igual.kg && l.kg) igual.kg = l.kg; } else unicas.push({ ...l });
  }
  const ancoras = unicas.filter((l) => l.kg);
  if (!ancoras.length) return null;
  // Ração por dia cresce com peso^0,75: descobre o peso das linhas em que ele não foi lido
  const k = ancoras.map((l) => l.g[1] / Math.pow(l.kg, 0.75)).sort((a, b) => a - b)[Math.floor(ancoras.length / 2)];
  for (const l of unicas) if (!l.kg) { const w = Math.pow(l.g[1] / k, 1 / 0.75); l.kg = w < 4 ? Math.round(w * 2) / 2 : Math.round(w); l.estimado = true; }
  return unicas.sort((a, b) => a.kg - b.kg);
}
// Gramas por dia para um peso: interpola entre as linhas da tabela
function gramasDaTabela(tabela, kg, coluna) {
  if (!tabela || !(kg > 0)) return null;
  const abaixo = [...tabela].reverse().find((l) => l.kg <= kg), acima = tabela.find((l) => l.kg >= kg);
  if (abaixo && acima && acima.kg !== abaixo.kg) {
    const f = (kg - abaixo.kg) / (acima.kg - abaixo.kg);
    return Math.round(abaixo.g[coluna] + f * (acima.g[coluna] - abaixo.g[coluna]));
  }
  const ref = abaixo || acima;
  return Math.round(ref.g[coluna] * Math.pow(kg / ref.kg, 0.75));
}
function extrairCopo(texto) {
  const m = /\S?opo\s*=?\s*240\s*m[il1]\s*=\s*(\d{2,4})/i.exec(texto.replace(/\s+/g, ' '));
  if (!m) return null;
  let g = Number(m[1]);
  if (g > 200 && /9$/.test(m[1])) g = Math.floor(g / 10);
  return g >= 40 && g <= 200 ? g : null;
}

// Validade: "VAL: 12/2027", "Validade 05/03/27", "Vencimiento: 15.08.2027"
function extrairValidade(texto) {
  const t = texto.replace(/\s+/g, ' ');
  const hoje = hojeISO();
  const ok = (iso) => iso >= somarDias(hoje, -400) && iso <= somarDias(hoje, 365 * 5) ? iso : null;
  let m = /(?:val(?:idade)?|venc(?:imento|imiento)?|vto|exp(?:ira|iry)?|consumir (?:at[eé]|antes de))\.?\s*:?\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/i.exec(t);
  if (m) {
    const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = Number(m[1]), mes = Number(m[2]);
    if (d >= 1 && d <= 31 && mes >= 1 && mes <= 12) return ok(`${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  m = /(?:val(?:idade)?|venc(?:imento|imiento)?|vto|exp)\.?\s*:?\s*(\d{1,2})[\/.\-](\d{4})/i.exec(t);
  if (m) {
    const mes = Number(m[1]), ano = Number(m[2]);
    if (mes >= 1 && mes <= 12) return ok(`${ano}-${String(mes).padStart(2, '0')}-${String(new Date(ano, mes, 0).getDate()).padStart(2, '0')}`);
  }
  return null;
}

function linhasDoResultado(data) {
  const out = [];
  const add = (l) => {
    if (!l || !l.text || !l.bbox) return;
    out.push({ texto: l.text.trim(), alt: l.bbox.y1 - l.bbox.y0, conf: l.confidence ?? 0 });
  };
  if (Array.isArray(data.lines) && data.lines.length) data.lines.forEach(add);
  else for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) add(l);
  return out;
}

function statusEmb(html, classe = '') {
  const el = $('#embalagem-status');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}

function renderFotosEmb() {
  $('#embalagem-fotos').innerHTML = fotosEmb.map((f, i) => `<img src="${f.url}" alt="Foto ${i + 1} da embalagem">`).join('');
  $('#embalagem-acoes').hidden = !fotosEmb.length;
  $('#btn-ler-embalagem').textContent = lendoEmb ? 'Lendo…' : `Ler embalagem (${plural(fotosEmb.length, 'foto', 'fotos')})`;
  $('#btn-ler-embalagem').disabled = lendoEmb;
  $('#btn-limpar-embalagem').textContent = lendoEmb ? 'Parar' : 'Limpar fotos';
  $('#embalagem-botoes').querySelectorAll('input').forEach((i) => { i.disabled = lendoEmb; });
}

function limparEmbalagem() {
  for (const f of fotosEmb) URL.revokeObjectURL(f.url);
  fotosEmb = [];
  $('#embalagem-resultado').hidden = true;
  $('#embalagem-resultado').innerHTML = '';
  statusEmb('');
  renderFotosEmb();
}

for (const sel of ['#embalagem-camera', '#embalagem-galeria']) {
  $(sel).addEventListener('change', (ev) => {
    const novos = [...ev.target.files].filter((f) => f.type.startsWith('image/'));
    for (const arquivo of novos) fotosEmb.push({ arquivo, url: URL.createObjectURL(arquivo) });
    while (fotosEmb.length > MAX_FOTOS_EMB) URL.revokeObjectURL(fotosEmb.shift().url);
    ev.target.value = '';
    $('#embalagem-resultado').hidden = true;
    statusEmb(fotosEmb.length === 1 ? 'Se puder, tire também uma foto do verso (peso e energia da ração).' : '');
    renderFotosEmb();
    obterLeitor().catch(() => {}); // já vai carregando o leitor
  });
}

$('#btn-limpar-embalagem').addEventListener('click', () => {
  if (lendoEmb) { cancelarEmb = true; statusEmb('Parando…'); return; }
  limparEmbalagem();
});

$('#btn-ler-embalagem').addEventListener('click', async () => {
  if (lendoEmb || !fotosEmb.length) return;
  lendoEmb = true; cancelarEmb = false;
  renderFotosEmb();
  $('#embalagem-resultado').hidden = true;
  let fotoAtual = 0;
  const total = fotosEmb.length;
  const progresso = (pct, txt) => statusEmb(`${esc(txt)}<div class="progresso-ocr"><span style="width:${Math.round(pct * 100)}%"></span></div>`);
  aoProgressoOcr = (m) => {
    if (m.status === 'recognizing text') progresso((fotoAtual + m.progress) / total, `Lendo foto ${fotoAtual + 1} de ${total}…`);
    else if (/load|initializ/i.test(m.status)) progresso(0.02, 'Preparando o leitor (só na primeira vez demora um pouco)…');
  };
  progresso(0.01, 'Preparando o leitor…');
  try {
    const leitor = await obterLeitor();
    let texto = '';
    let linhas = [];
    const canvases = [], giros = [];
    // 1ª leitura: bloco único (mantém as linhas da tabela inteiras)
    await leitor.setParameters({ tessedit_pageseg_mode: '6' });
    for (fotoAtual = 0; fotoAtual < total; fotoAtual++) {
      if (cancelarEmb) break;
      const bruta = await prepararFoto(fotosEmb[fotoAtual].arquivo);
      const giro = await acharGiro(leitor, bruta);
      giros.push(giro);
      const canvas = girarFoto(bruta, giro);
      canvases.push(canvas);
      const { data } = await leitor.recognize(canvas, {}, { text: true, blocks: true });
      texto += '\n' + data.text;
      linhas = linhas.concat(linhasDoResultado(data).map((l) => ({ ...l, alt: l.alt / (canvas.height || 1) })));
    }
    // Leituras extras, só quando falta algo (cada modo enxerga coisas diferentes)
    const extra = async (rotulo, psm, lado, comLinhas = false) => {
      aoProgressoOcr = (m) => { if (m.status === 'recognizing text') progresso((fotoAtual + m.progress) / total, `${rotulo} (foto ${fotoAtual + 1} de ${total})…`); };
      await leitor.setParameters({ tessedit_pageseg_mode: psm });
      for (fotoAtual = 0; fotoAtual < total; fotoAtual++) {
        if (cancelarEmb) break;
        const cv = lado ? girarFoto(await prepararFoto(fotosEmb[fotoAtual].arquivo, lado), giros[fotoAtual]) : canvases[fotoAtual];
        const { data } = await leitor.recognize(cv, {}, { text: true, blocks: comLinhas });
        texto += '\n' + data.text;
        if (comLinhas) linhas = linhas.concat(linhasDoResultado(data).map((l) => ({ ...l, alt: l.alt / (cv.height || 1) })));
      }
      await leitor.setParameters({ tessedit_pageseg_mode: '6' });
    };
    let limpo = limparTextoOcr(texto);
    // marca em letras enormes (logotipo): o leitor só enxerga em resolução baixa
    if (!cancelarEmb && !acharMarca(limpo, linhas.map((l) => ({ ...l, texto: limparTextoOcr(l.texto) })))) {
      await extra('Procurando a marca', '11', 1000, true);
      limpo = limparTextoOcr(texto);
    }
    // tabela de alimentação: modo colunas + resolução média
    const temTabela = /peso\s*d[oa]\s*(c[aã]o|gato|pet|animal)|quantidade\s*di[aá]ria|como\s*alimentar|g\s*\/\s*dia|gramas?\s*por\s*dia|por\s*dia|tabela/i.test(limpo);
    if (!cancelarEmb && temTabela && !extrairTabela(limpo)) {
      await extra('Lendo a tabela', '4', 0);
      if (!extrairTabela(limparTextoOcr(texto))) await extra('Lendo a tabela de novo', '6', 1600);
      limpo = limparTextoOcr(texto);
    }
    // peso ou energia em letra miúda: modo "texto espalhado"
    if (!cancelarEmb && (!extrairPeso(limpo, []) || !extrairKcal(limpo))) await extra('Procurando detalhes', '11', 0);
    if (cancelarEmb) { statusEmb('Leitura interrompida.'); return; }
    texto = limparTextoOcr(texto).trim();
    linhas = linhas.map((l) => ({ ...l, texto: limparTextoOcr(l.texto) }));
    const kcalKg = extrairKcal(texto);
    const nome = nomeDaRacao(texto, linhas);
    const sug = sugestoesMarca(linhas);
    const incompleta = kcalKg ? null : kcalIncompleta(texto);
    const estimada = kcalKg || incompleta?.valor ? null : kcalPelaGarantia(texto);
    mostrarLeituraEmb({
      texto,
      kcalKg: kcalKg || incompleta?.valor || estimada?.kcalKg || null,
      kcalEstimada: estimada,
      kcalTrecho: incompleta?.trecho || null,
      validade: extrairValidade(texto),
      kcalIncerta: !!incompleta?.valor,
      pesoKg: extrairPeso(texto, linhas),
      marcas: [...new Set([nome, ...sug].filter(Boolean))],
      marcaNitida: !!nome || sug.nitida,
      marcaConfiavel: !!acharMarca(texto, linhas),
      caracteristicas: extrairCaracteristicas(texto),
      tabela: extrairTabela(texto),
      copoG: extrairCopo(texto),
    });
  } catch (e) {
    console.warn('OCR falhou', e);
    statusEmb(msgFalhaLeitor(e), 'erro-leitura');
  } finally {
    lendoEmb = false;
    aoProgressoOcr = () => {};
    renderFotosEmb();
  }
});

let leituraEmb = null;
function colunaDoPet() {
  const ecc = ultimaAvaliacao()?.escore;
  return ecc ? (ecc <= 4 ? 0 : ecc >= 6 ? 2 : 1) : 1;
}
const NOMES_COLUNA = ['magro', 'peso ideal', 'acima do peso'];
function mostrarLeituraEmb(l) {
  leituraEmb = l;
  const p = petAtual();
  const pesos = pesosDoPet();
  const kgPet = pesos.length ? pesos[pesos.length - 1].kg : null;
  const col = colunaDoPet();
  l.gramasPet = l.tabela && kgPet ? gramasDaTabela(l.tabela, kgPet, col) : null;
  const achou = [l.marcaConfiavel && 'marca', l.pesoKg && 'tamanho do saco', l.kcalKg && (l.kcalEstimada ? 'energia (calculada)' : 'energia'), l.tabela && 'tabela de alimentação', l.caracteristicas.length && 'características'].filter(Boolean);
  if (!l.texto || l.texto.replace(/\W/g, '').length < 8) {
    statusEmb('Não consegui ler texto nessa foto. Tente de novo mais perto, com o pacote reto e boa luz (sem reflexo do plástico).', 'erro-leitura');
    return;
  }
  statusEmb(achou.length
    ? `Encontrei: <strong>${achou.join(', ')}</strong>. Confira e corrija se precisar.${l.pesoKg && l.kcalKg ? '' : ` Para o que faltou, fotografe o verso ou a lateral (onde ficam peso líquido e "energia metabolizável")${l.kcalKg ? '' : ', de perto e sem reflexo do plástico, ou digite os níveis de garantia abaixo'}.`}`
    : 'Li o texto, mas não achei os dados. Preencha abaixo olhando o texto lido, ou tente uma foto mais nítida do verso.',
  achou.length ? 'ok-leitura' : '');
  const box = $('#embalagem-resultado');
  box.innerHTML = `
    <label>Marca / linha da ração
      <input type="text" id="emb-marca" maxlength="60" list="emb-sug-marca" placeholder="ex.: Premier Raças Específicas">
      <datalist id="emb-sug-marca">${l.marcas.map((m) => `<option value="${esc(m)}"></option>`).join('')}</datalist>
    </label>
    ${l.marcas.length ? '<p class="dica-campo">Toque no campo para ver o que foi lido em letras grandes.</p>' : ''}
    <div class="linha">
      <label>Tamanho do saco (kg)
        <input type="text" id="emb-kg" inputmode="decimal" placeholder="ex.: 10,1">
      </label>
      <label>Energia (kcal/kg)
        <input type="text" id="emb-kcal" inputmode="numeric" placeholder="ex.: 3800">
      </label>
    </div>
    <label>Validade do saco
      <input type="date" id="emb-validade">
    </label>
    ${l.kcalTrecho ? `<p class="nota-raca">${l.kcalIncerta ? `A energia saiu borrada na foto (“${esc(l.kcalTrecho)}”): coloquei <strong>${l.kcalKg}</strong>, mas <strong>confira no pacote</strong>.` : `Achei a energia, mas parte do número ficou apagada (provavelmente reflexo do plástico): “${esc(l.kcalTrecho)}”. Confira no pacote e digite acima.`}</p>` : ''}
    <div id="emb-kcal-calc">${l.kcalEstimada ? htmlKcalEstimada(l.kcalEstimada, l.copoG) : ''}</div>
    ${l.kcalEstimada ? '' : htmlFormGarantia(l)}
    ${l.caracteristicas.length ? `<p class="dica-campo" style="margin:4px 0 6px">Características:</p><ul class="motivos">${l.caracteristicas.map((k) => `<li>${CARACTERISTICAS_RACAO[k][0]}</li>`).join('')}</ul>` : ''}
    ${l.caracteristicas.includes('veterinaria') ? '<p class="nota-raca">Ração terapêutica: siga a quantidade e o tempo de uso indicados pelo veterinário.</p>' : ''}
    ${l.tabela ? `
      <div class="cartao-tabela">
        <p class="dica-campo" style="margin:6px 0">Tabela da embalagem (g por dia, só ração seca):</p>
        <table class="tabela-emb"><thead><tr><th>Peso</th><th>Magro</th><th>Ideal</th><th>Acima</th></tr></thead><tbody>
          ${l.tabela.map((r) => `<tr><td>${fmtNum(r.kg, r.kg % 1 ? 1 : 0)} kg${r.estimado ? '*' : ''}</td>${r.g.map((g, i) => `<td${i === col ? ' class="col-pet"' : ''}>${g} g</td>`).join('')}</tr>`).join('')}
        </tbody></table>
        ${l.tabela.some((r) => r.estimado) ? '<p class="nota">* peso não lido na foto; calculado pelas outras linhas da tabela.</p>' : ''}
        ${l.gramasPet ? `<p class="comparacao ok" style="margin-top:8px">Para ${esc(p.nome)} (${fmtKg(kgPet)}, ${NOMES_COLUNA[col]}): <strong>${l.gramasPet} g por dia</strong>${l.copoG ? ` ≈ ${fmtNum(l.gramasPet / l.copoG, 1)} copo(s) de 240 ml` : ''}.</p>` : `<p class="nota">${kgPet ? '' : 'Registre o peso do pet para calcular as gramas por dia.'}</p>`}
      </div>` : ''}
    ${!l.tabela && l.copoG ? `<p class="nota">1 copo de 240 ml ≈ ${l.copoG} g desta ração.</p>` : ''}
    <p class="erro" id="emb-erro" role="alert" hidden></p>
    <div class="linha-botoes">
      ${l.gramasPet ? `<button type="button" class="btn" id="btn-usar-gramas">Programar ${l.gramasPet} g/dia no alimentador</button>` : ''}
      <button type="button" class="btn primario" id="btn-usar-embalagem">Usar esses dados</button>
      <button type="button" class="btn" id="btn-descartar-embalagem">Descartar</button>
    </div>
    <details class="historico">
      <summary>Ver texto lido</summary>
      <pre id="emb-texto"></pre>
    </details>`;
  // só preenche sozinho o que parece nome de ração; trechos soltos do verso ficam só nas sugestões
  $('#emb-marca').value = l.marcaNitida === false ? '' : l.marcas.find((m) => /^[A-Za-zÀ-ú'&.\- ]{3,40}$/.test(m) && (m.trim().split(/\s+/).length <= 5) && m.trim().split(/\s+/).every((w) => /[A-Za-zÀ-ú]{2,}/.test(w))) || '';
  $('#emb-kg').value = l.pesoKg ? String(l.pesoKg).replace('.', ',') : '';
  $('#emb-kcal').value = l.kcalKg ? String(l.kcalKg) : '';
  $('#emb-validade').value = l.validade || '';
  $('#emb-texto').textContent = l.texto;
  marcarAjuda('emb');
  box.hidden = false;
}

// Sem energia na foto: o tutor digita os níveis de garantia (os que o leitor achou já vêm preenchidos)
function htmlFormGarantia(l) {
  const g = extrairGarantia(l.texto || '');
  const fmt = (v) => (v == null ? '' : String(Math.round(v * 10)).replace('.', ','));
  return `<details class="historico" id="emb-garantia"${l.kcalKg ? '' : ' open'}>
    <summary>Calcular a energia pelos níveis de garantia</summary>
    <p class="dica-campo">Copie do pacote (quadro "Níveis de garantia"), em <strong>g/kg</strong>. Se o pacote mostrar em %, multiplique por 10 (10% = 100 g/kg).</p>
    <div class="grade-garantia">${CAMPOS_GARANTIA.map(([k, rot]) => `<label>${rot}<input type="text" inputmode="decimal" data-garantia="${k}" placeholder="g/kg" value="${fmt(g[k])}"></label>`).join('')}</div>
    <p class="erro" id="emb-garantia-erro" role="alert" hidden></p>
    <button type="button" class="btn" id="btn-calc-garantia">Calcular energia</button>
  </details>`;
}
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('#btn-calc-garantia')) return;
  const g = {};
  for (const inp of document.querySelectorAll('[data-garantia]')) {
    const v = numeroBR(inp.value);
    if (inp.value.trim() && Number.isFinite(v)) g[inp.dataset.garantia] = v / 10; // g/kg → %
  }
  const erro = $('#emb-garantia-erro');
  const falta = CAMPOS_GARANTIA.filter(([k]) => g[k] == null).map(([, rot]) => rot.replace(/ \(.*/, '').toLowerCase());
  const e = falta.length ? null : calcularPelaGarantia(g);
  erro.hidden = !!e;
  if (!e) {
    erro.textContent = falta.length ? `Falta: ${falta.join(', ')}.` : 'Os valores não fecham (a soma passa de 1000 g/kg). Confira no pacote.';
    return;
  }
  $('#emb-kcal').value = String(e.kcalKg);
  $('#emb-kcal-calc').innerHTML = htmlKcalEstimada(e, leituraEmb?.copoG);
  if (leituraEmb) leituraEmb.kcalEstimada = e;
  $('#emb-garantia').open = false;
  $('#emb-kcal-calc').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});

function htmlKcalEstimada(e, copoG) {
  const n = (v) => fmtNum(v, v % 1 ? 1 : 0);
  const gkg = (v) => n(v * 10);
  const kcalG = e.kcalKg / 1000;
  return `<div class="nota-raca">
    <p style="margin:0 0 6px"><strong>Cerca de ${fmtNum(e.kcalKg, 0)} kcal/kg</strong> (≈ ${fmtNum(kcalG, 1)} kcal por grama). A embalagem não informa a energia, então calculei pelos níveis de garantia (fórmula de Atwater modificada):</p>
    <ul style="margin:0 0 6px;padding-left:20px">
      <li>Extrativo não nitrogenado (ENN) = 1000 − umidade ${gkg(e.umidade)} − proteína ${gkg(e.proteina)} − gordura ${gkg(e.gordura)} − fibra ${gkg(e.fibra)} − matéria mineral ${gkg(e.mineral)} = ${gkg(e.enn)} g/kg</li>
      <li>EM = (3,5 × ${n(e.proteina)}) + (8,5 × ${n(e.gordura)}) + (3,5 × ${n(e.enn)}) ≈ ${fmtNum(e.kcalKg / 10, 0)} kcal/100 g</li>
    </ul>
    <p style="margin:0">Proteína e gordura aparecem como valores mínimos, então a energia real costuma ficar um pouco acima (em média uns 230 kcal/kg a mais). Na prática, considere entre ${fmtNum(e.kcalKg, 0)} e ${fmtNum(e.kcalKg + 230, 0)} kcal/kg.${copoG ? ` Por essa conta, um copo de 240 ml (${copoG} g) tem uns ${fmtNum(Math.round(copoG * kcalG / 5) * 5, 0)} kcal.` : ''}</p>
    <p class="nota" style="margin:6px 0 0">Fontes: <a href="https://doi.org/10.1371/journal.pone.0054405" target="_blank" rel="noopener">Hall et al., 2013</a>; <a href="https://doi.org/10.2460/javma.234.3.347" target="_blank" rel="noopener">Hill et al., 2009 (JAVMA)</a>.</p>
  </div>`;
}

function guardarCaracteristicas(lista) {
  caracteristicasForm = lista;
  const r = racaoDoPet();
  if (r) { r.caracteristicas = lista; salvar(); }
}
$('#embalagem-resultado').addEventListener('click', (ev) => {
  if (ev.target.closest('#btn-descartar-embalagem')) { limparEmbalagem(); return; }
  if (ev.target.closest('#btn-usar-gramas') && leituraEmb?.gramasPet) {
    const comHora = () => [...document.querySelectorAll('#racao-refeicoes li')].filter((li) => li.querySelector('.ref-hora').value);
    if (!comHora().length) {
      $('#racao-refeicoes').innerHTML = '';
      for (const h of ['08:00', '18:00']) $('#racao-refeicoes').appendChild(linhaRefeicao(h));
    }
    const lis = comHora();
    const por = Math.round((leituraEmb.gramasPet / lis.length) * 10) / 10;
    lis.forEach((li) => { li.querySelector('.ref-g').value = String(por).replace('.', ','); });
    atualizarTotalVivo();
    statusEmb(`Coloquei ${leituraEmb.gramasPet} g/dia nos horários do alimentador (${String(por).replace('.', ',')} g cada). Toque em "Salvar alimentação" para confirmar.`, 'ok-leitura');
    $('#form-racao').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (!ev.target.closest('#btn-usar-embalagem')) return;
  const erro = $('#emb-erro');
  const marca = $('#emb-marca').value.trim();
  const kgTxt = $('#emb-kg').value.trim();
  const kcalTxt = $('#emb-kcal').value.trim();
  const validade = $('#emb-validade').value;
  const kg = kgTxt ? lerNumero(kgTxt) : null;
  const kcal = kcalTxt ? lerKcal(kcalTxt) : null;
  let msg = '';
  if (kgTxt && !(kg >= 0.1 && kg <= 50)) msg = 'Tamanho do saco: informe em kg (ex.: 10,1).';
  else if (kcalTxt && !(kcal >= 500 && kcal <= 6000)) msg = kcal >= 50 && kcal < 600
    ? `Energia: ${kcalTxt} parece estar em kcal por 100 g. Multiplique por 10 (${Math.round(kcal * 10)}).`
    : 'Energia: informe em kcal/kg (ração seca costuma ter entre 3.000 e 4.500).';
  else if (!marca && !kgTxt && !kcalTxt && !validade) msg = 'Preencha pelo menos um dos campos.';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const p = petAtual();
  if (validade) $('#saco-validade').value = validade;
  const feito = [];
  if (marca) { $('#racao-marca').value = marca; feito.push('marca'); }
  if (leituraEmb?.caracteristicas?.length) { guardarCaracteristicas(leituraEmb.caracteristicas); feito.push('características'); }
  if (kg) {
    $('#saco-kg').value = String(Math.round(kg * 100) / 100).replace('.', ',');
    if (!$('#saco-abertura').value) $('#saco-abertura').value = hojeISO();
    feito.push('tamanho do saco');
  }
  if (validade) feito.push('validade');
  if (kcal) {
    // castração "não sei" continua não sabida (gravar true aqui virava "castrada" no próximo carregamento)
    p.nutri = { castrado: p.castrado ?? p.nutri?.castrado, atividade: p.nutri?.atividade || 'normal', kcalKg: Math.round(kcal) };
    salvar();
    feito.push('energia (já salva e usada na calculadora ECC)');
    renderTudo();
  }
  limparEmbalagem();
  const falta = [(kg || validade) && '"Salvar saco"', marca && '"Salvar alimentação"'].filter(Boolean);
  statusEmb(`Preenchido: ${feito.join(', ')}.${falta.length ? ` Confira os campos abaixo e toque em ${falta.join(' e ')}.` : ''}`, 'ok-leitura');
  (kg || validade ? $('#form-saco') : $('#form-racao')).scrollIntoView({ behavior: 'smooth', block: 'center' });
});
renderFotosEmb();
