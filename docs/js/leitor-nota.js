'use strict';
/* ---------- Nota fiscal por foto (OCR no aparelho) ---------- */
let lendoNota = false;
let leituraNota = null;
let arquivoNota = null;

function valorBR(txt) {
  let t = String(txt).replace(/\s/g, '').replace(/[oO]/g, '0');
  if (/,\d{2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{2}$/.test(t)) t = t.replace(/,/g, '');
  else return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
// não pega data "23.02.2019" nem número colado "121.14,99" (o que vem depois não pode ser separador + dígito)
// (sem lookbehind: iPhone com iOS anterior ao 16.4 não aceita e o arquivo inteiro deixaria de carregar)
const RE_VALOR = /(\d{1,3}(?:\.\d{3})*,\s?\d{2}|\d+[,.]\s?\d{2})(?![\d]|[.,\/-]\d|\s?%)/g; // "9,00%" é alíquota, não preço
function achaValores(l) { return [...l.matchAll(RE_VALOR)].filter((m) => !/[\d.,\/]/.test(l[m.index - 1] || '')); }
function valoresDaLinha(l) { return achaValores(l).map((m) => valorBR(m[1])).filter((v) => v > 0 && v < 100000); }

function limparTextoNota(t) {
  return t.replace(/\r/g, '')
    .replace(/\bR\s?[S5$8]\s?(?=\d)/g, 'R$ ')                 // "RS 189,90", "R5189,90"
    .replace(/(\d)[oO](?=[\d,.])/g, (_, d) => d + '0')
    .replace(/([,.])\s?[oO](\d)/g, (_, s_, d) => s_ + '0' + d)
    .replace(/(\d) ([,.]\d{2})\b/g, '$1$2')                    // "189 ,90"
    .replace(/(\d[,.]) (\d{2})\b/g, '$1$2')                   // "189, 90"
    .replace(/(\d)\s?[Kk]\s?6\s?[Gg]\b/g, '$1KG');        // unidade lida "15K6G" (o OCR confunde G com 6)
}

// Data da compra: prefere a que vem perto de "emissão"/"data"
function extrairDataNota(texto) {
  const hoje = hojeISO();
  const cands = [];
  const re = /(\d{2})\s?[\/.\-]\s?(\d{2})\s?[\/.\-]\s?(\d{4}|\d{2})(?!\d)/g;
  let m;
  while ((m = re.exec(texto))) {
    const d = Number(m[1]), mes = Number(m[2]);
    const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    if (d < 1 || d > 31 || mes < 1 || mes > 12) continue;
    const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (iso > somarDias(hoje, 1) || iso < somarDias(hoje, -3 * 365)) continue;
    const antes = texto.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
    const nota = /emiss|data|dt\.?|emitid|compra|venda/.test(antes) ? 3 : /validade|\bval\b|\bval\.|\bvenc(imento)?\b|\bvto\b/.test(antes) ? -5 : 0;
    cands.push({ iso, nota, pos: m.index });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.nota - a.nota || a.pos - b.pos);
  return cands[0].nota < 0 ? null : cands[0].iso;
}

// Valor total: linha com "total"/"a pagar", sem cair em "total de itens", tributos, troco…
function extrairTotalNota(linhas) {
  const cands = [];
  linhas.forEach((l, i) => {
    const t = l.toLowerCase();
    if (/(qtd|quant|itens|tributo|imposto|lei\s*1|aprox|ibpt|troco|desconto|acr[eé]sc|economi|cpf|cnpj)/.test(t)) return;
    let nota = 0;
    if (/(valor|total)\s*(a|à)\s*pagar/.test(t)) nota = 6;
    else if (/valor\s*total|vl\.?\s*total|total\s*(geral|da\s*nota|r\$|:)/.test(t)) nota = 5;
    else if (/\btotal\b/.test(t) && !/sub\s*-?\s*total/.test(t)) nota = 4;
    else if (/sub\s*-?\s*total/.test(t)) nota = 2;
    else if (/valor\s*pago|pagamento|cart[aã]o|cr[eé]dito|d[eé]bito|\bpix\b/.test(t)) nota = 1;
    if (!nota) return;
    let vs = valoresDaLinha(l);
    const prox = linhas[i + 1];
    if (!vs.length && prox && !/(tributo|imposto|lei\s*1|aprox|troco|desconto|qtd|itens)/i.test(prox)) vs = valoresDaLinha(prox);
    if (vs.length) cands.push({ v: vs[vs.length - 1], nota });
  });
  if (cands.length) {
    cands.sort((a, b) => b.nota - a.nota || b.v - a.v);
    return cands[0].v;
  }
  const todos = linhas.flatMap(valoresDaLinha);
  return todos.length ? Math.max(...todos) : null;
}

const LOJAS_PET = ['Petz', 'Cobasi', 'Petlove', 'Petland', 'Pet Center', 'Agropet', 'Dog Hero', 'Drogasil', 'Drogaria São Paulo', 'Raia', 'Pague Menos', 'Carrefour', 'Assaí', 'Atacadão', 'Extra', 'Pão de Açúcar', 'Amazon', 'Mercado Livre', 'Magalu'];
// limites de palavra: "Pet Hotel", "Köln-Ehrenfeld" e "Confeitaria" são nomes de loja, não "tel"/"NF-e"
const RE_CABECALHO = /cnpj|cpf|\bie\b|inscri|endere|\brua\b|\bav\.?\b|avenida|\bcep\b|\btel\b|telefone|\bfone\b|documento|\bnfc|\bnf-?e\b|nota fiscal|cupom|extrato|consumidor|danfe|\bsat\b|chave|protocolo|serie|série|\bccf\b|\bcoo\b|www|http|\d{5,}/i;
function extrairLoja(linhas, texto) {
  const norm = ' ' + normalizar(texto) + ' ';
  for (const loja of LOJAS_PET) if (norm.includes(' ' + normalizar(loja) + ' ')) return loja;
  for (const l of linhas.slice(0, 8)) {
    const limpa = l.replace(/[^\p{L}\p{N}\s&'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    // foto ruim vira letras soltas ("Ea A E É Sw"): nome de loja tem ao menos uma palavra de 3+ letras
    const palavras = limpa.split(' ').filter((w) => /\p{L}/u.test(w));
    const pareceNome = palavras.some((w) => (w.match(/\p{L}/gu) || []).length >= 3) && palavras.filter((w) => w.length <= 2).length <= palavras.length / 2;
    if (pareceNome && !valoresDaLinha(l).length && (limpa.match(/\p{L}/gu) || []).length >= 4 && !RE_CABECALHO.test(limpa) && !/total|valor|item|c[oó]digo|descri/i.test(limpa)) {
      return limpa.slice(0, 40).toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
    }
  }
  return '';
}

// Categoria por palavras-chave (ordem importa: o mais específico primeiro)
const REGRAS_CATEGORIA = [
  ['vacinas', /vacina|\bv8\b|\bv10\b|\bv4\b|\bv5\b|antirr[aá]bica|giardia|leish|gripe\s*canina/i],
  ['exames', /exame|hemograma|ultrass|raio\s*-?\s*x|bioqu[ií]mic|urin[aá]lise|coprol|ecocardio|eletrocard|laborat[oó]r|citolog|bi[oó]psia/i],
  ['remedios', /medicament|comprimido|\bcomp\.?\b|\bcpr\b|\b\d+\s?mg\b|gotas|drogaria|farm[aá]cia|simparic|nexgard|bravecto|credeli|apoquel|drontal|milbemax|frontline|revolution|vermifug|verm[ií]fugo|antipulga|seresto|scalibor|prednis|cefalex|meloxic|omepra|dipirona|endogard|cytopoint|pomada|col[ií]rio|antibi[oó]t/i],
  ['racao', /(^|[^a-z])ra[cç][aã]o|\brac\b|royal\s*canin|premier|golden|granplus|gran\s*plus|guabi|farmina|pedigree|whiskas|pro\s*plan|purina|special\s*(dog|cat)|biofresh|three\s*(dogs|cats)|quatree|equil[ií]brio|origens|magnus|\bn&d\b|hill'?s|sach[eê]|\bpat[eê]\b/i],
  ['acessorios', /caixa\s*de\s*areia|banheiro\s*(para|p\/)\s*gatos?|sanitario\s*(para|p\/)\s*gatos?/i], // antes de 'casa': caixa de areia é acessório
  ['casa', /\bareia\b|granulado|tapete\s*(higi|sanit)|tapete\s*pet|super\s*secao|chalesco\s*tapete/i],
  ['higiene', /banho|tosa|shampoo|xampu|condicionador|len[cç]o|perfume|escova\s*dent|creme\s*dental|fralda|higi[eê]n/i],
  ['petiscos', /petisco|bifinho|\bosso\b|brinquedo|bolinha|snack|biscoito|mordedor|pel[uú]cia|dental\s*stick|bastão|palito/i],
  ['acessorios', /coleira|\bguia\b|peitoral|\bcama\b|comedouro|bebedouro|transporte|arranhador|roupa|casinha|tigela|fonte|caixa\s*de\s*areia/i],
  ['veterinario', /consulta|atendimento|cl[ií]nica|veterin[aá]ri|cirurgia|castra|interna[cç]|plant[aã]o|honor[aá]ri|procedimento|retorno/i],
];
function categoriaDe(txt) {
  for (const [cat, re] of REGRAS_CATEGORIA) if (re.test(txt)) return cat;
  return null;
}
// Marcas de produtos pet (além das de ração do leitor de embalagem)
const MARCAS_PRODUTOS = ['Simparic', 'NexGard Spectra', 'NexGard', 'Bravecto', 'Credeli', 'Frontline', 'Revolution', 'Advocate', 'Seresto', 'Scalibor',
  'Drontal', 'Milbemax', 'Endogard', 'Apoquel', 'Cytopoint', 'Chalesco', 'Pipicat', 'Kelco', 'Kelcat', 'Dreamies', 'Keldog', 'Petix', 'Sanol',
  'Pet Society', 'Zee.Dog', 'Max Cat', 'Gatsy', 'Cat Dream', 'Dog Show', 'Super Secão', 'Hug', 'Kong', 'Nylabone', 'Pet Clean', 'Vetnil', 'Ourofino',
  'MSD', 'Zoetis', 'Elanco', 'Ceva', 'Virbac', 'Agener', 'Konig', 'Bayer', 'Dentalife', 'Dental Stick'];
let marcasNorm = null;
function marcaDoItem(desc) {
  if (!marcasNorm) marcasNorm = [...(typeof MARCAS_RACAO !== 'undefined' ? MARCAS_RACAO : []), ...MARCAS_PRODUTOS]
    .map((m) => [m, normalizar(m)]).sort((a, b) => b[1].length - a[1].length);
  const d = ' ' + normalizar(desc).replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  for (const [m, n] of marcasNorm) if (d.includes(' ' + n.replace(/[^a-z0-9& ]/g, ' ') + ' ')) return m;
  return '';
}
// Quantidade: "2 UN", "QTD 2", "2 x 34,90", "1,250 KG x 39,90"
function quantidadeDaLinha(l, desc) {
  const kgNum = (t) => Number(String(t).replace(',', '.')); // "2,500 kg" = 2,5 kg (balança usa 3 casas)
  // peso no nome ("15KG", "PACOTE DE 15KG"), mas não faixa de peso do animal ("20,1 A 40KG", "ATÉ 10KG", "4,1-10KG", "ACIMA DE 40KG")
  const kgDesc = [...desc.matchAll(/(?:(?:^|\s)(?:a|at[eé]|acima\s+de|mais\s+de)\s+|-\s*|\+\s*)?(\d+(?:[.,]\d+)?)\s?kg\b/gi)]
    .find((k) => !/^(?:\s*(?:a|at[eé]|acima\s+de|mais\s+de)\s+|-|\+)/i.test(k[0]));
  let m = /(\d+(?:[.,]\d{1,3})?)\s*kg\s*[x*]\s*\d/i.exec(l);
  if (m) return { qtd: kgNum(m[1]), un: 'kg' };
  // quantidade comprada: a ÚLTIMA ocorrência na linha (a primeira pode ser o tamanho do pacote, "30 UN")
  const todas = [...l.matchAll(/\b(\d{1,3}(?:[.,]0{1,3})?)\s*(?:un|und|unid|pc|p[cç]|cx)\b/gi)];
  m = todas[todas.length - 1] || /\bqtd\.?\s*:?\s*(\d{1,3})\b/i.exec(l) || /\b(\d{1,2})\s*[x*]\s*\d{1,4}[,.]\d{2}/.exec(l);
  const un = m ? Math.round(kgNum(m[1])) : null;
  return { qtd: un > 0 && un < 1000 ? un : null, un: 'un', kg: kgDesc ? kgNum(kgDesc[1]) : null };
}
// "15 kg", "10,1 kg", "1,25 kg" (balança: até 3 casas, sem zeros sobrando)
function textoKg(kg) {
  const r = Math.round(kg * 1000) / 1000;
  return `${fmtNum(r, r % 1 ? (String(r).split('.')[1] || '').length : 0)} kg`;
}
function textoQtd(it) {
  if (it.un === 'kg' && it.qtd) return textoKg(it.qtd); // a granel: peso da balança
  const partes = [];
  if (it.kg) partes.push(textoKg(it.kg));
  if (it.qtd) partes.push(`${it.qtd} un`);
  return partes.join(' · ');
}

// Itens: linhas com descrição e preço no fim
const RE_NAO_ITEM = /total|subtotal|troco|dinheiro|cart[aã]o|cr[eé]dito|d[eé]bito|\bpix\b|pagamento|pago|desconto|acr[eé]sc|tributo|imposto|lei\s*1|ibpt|aprox|cnpj|cpf|qtd|quant\.?\s*total|itens|valor\s*a\s*pagar|forma|parcela|saldo|cashback/i;
function extrairItens(linhas) {
  const itens = [];
  let pendente = ''; // descrição numa linha, quantidade e preço na de baixo
  for (const l of linhas) {
    if (RE_NAO_ITEM.test(l)) { pendente = ''; continue; }
    const vs = achaValores(l);
    if (!vs.length) {
      const d = l.replace(/^\s*\d{1,3}\s+/, '').replace(/\b\d{8,14}\b/g, ' ').trim();
      const valida = (d.match(/\p{L}/gu) || []).length >= 3 && !RE_CABECALHO.test(d) && !/c[oó]digo|descri/i.test(d);
      // nome longo quebra em várias linhas: junta (ex.: "RACAO GOLDEN FORMULA" + "ADULTO 15KG")
      pendente = valida ? (pendente ? pendente + ' ' + d : d).slice(0, 80) : '';
      continue;
    }
    const ultimo = vs[vs.length - 1];
    const valor = valorBR(ultimo[1]);
    if (!(valor > 0)) continue;
    let desc = l.slice(0, vs[0].index)
      .replace(/^\s*\d{1,3}\s+/, '')                     // nº do item
      .replace(/\b\d{8,14}\b/g, ' ')                     // código de barras
      .replace(/\b\d+([.,]\d+)?\s*kg\s*[x*].*$/i, ' ')
      .replace(/\b\d+([.,]\d+)?\s*(un|und|unid|pc|p[cç])\b(?=\s*([x*]|\d|$)).*$/i, ' ')
      .replace(/\b\d+([.,]\d+)?\s*x\b.*$/i, ' ')
      .replace(/[^\p{L}\p{N}\s&'./,-]/gu, ' ').replace(/\s+/g, ' ').trim(); // mantém a vírgula: "10,1KG"
    if ((desc.match(/\p{L}/gu) || []).length < 3 || /^(un|und|x|pc|kg|cx)\b/i.test(desc)) {
      if (!pendente) continue;
      desc = pendente.replace(/[^\p{L}\p{N}\s&'./,-]/gu, ' ').replace(/\s+/g, ' ').trim();
    }
    pendente = '';
    const q = quantidadeDaLinha(l, desc);
    const kg = q.kg || (q.un === 'kg' ? q.qtd : null);
    itens.push({ desc: desc.slice(0, 50), valor, categoria: categoriaDe(desc), kg, qtd: q.qtd, un: q.un, marca: marcaDoItem(desc) });
  }
  return itens;
}

function extrairNota(texto) {
  const limpo = limparTextoNota(texto);
  const linhas = limpo.split('\n').map((l) => l.trim()).filter(Boolean);
  const data = extrairDataNota(limpo);
  let total = extrairTotalNota(linhas);
  const loja = extrairLoja(linhas, limpo);
  let itens = extrairItens(linhas).filter((it) => !total || it.valor <= total * 1.5 + 0.01);
  // tira itens duplicados (2ª leitura)
  const vistos = new Set();
  itens = itens.filter((it) => { const k = normalizar(it.desc).slice(0, 12) + it.valor; if (vistos.has(k)) return false; vistos.add(k); return true; });
  const somaItens = itens.reduce((s, it) => s + it.valor, 0);
  const porCat = {};
  for (const it of itens) { const c = it.categoria || 'outros'; porCat[c] = (porCat[c] || 0) + it.valor; }
  let categoria = Object.entries(porCat).filter(([c]) => c !== 'outros').sort((a, b) => b[1] - a[1])[0]?.[0]
    || categoriaDe(loja) || categoriaDe(limpo) || 'outros';
  // Confere o total por outros caminhos: soma dos itens e dinheiro − troco
  const linhaDe = (re) => linhas.find((l) => re.test(l));
  const lTroco = linhaDe(/troco/i), lDinheiro = linhaDe(/dinheiro|esp[eé]cie/i);
  const troco = lTroco ? valoresDaLinha(lTroco.replace(/(\d):(\d{2})\b/, '$1,$2')).pop() : null;
  const dinheiro = lDinheiro ? valoresDaLinha(lDinheiro).pop() : null;
  const pagoMenosTroco = troco && dinheiro && dinheiro > troco ? Math.round((dinheiro - troco) * 100) / 100 : null;
  const iguais = (a, b) => a && b && Math.abs(a - b) < 0.011;
  if (itens.length >= 2 && iguais(somaItens, pagoMenosTroco) && !iguais(total, somaItens)) total = Math.round(somaItens * 100) / 100;
  else if (!total && pagoMenosTroco) total = pagoMenosTroco;
  else if (!total && itens.length) total = Math.round(somaItens * 100) / 100;
  const bate = total && itens.length && Math.abs(somaItens - total) <= Math.max(0.05, total * 0.03);
  const racaoItem = itens.find((it) => it.categoria === 'racao' && it.kg >= 0.1 && it.kg <= 50);
  return { texto: limpo.trim(), data, total, loja, itens, porCat, categoria, separavel: bate && Object.keys(porCat).length > 1, racaoItem };
}

function statusNota(html, classe = '') {
  const el = $('#nota-status');
  el.className = 'leitura-status' + (classe ? ' ' + classe : '');
  el.innerHTML = html;
  el.hidden = !html;
}
function limparNota() {
  arquivoNota = null;
  leituraNota = null;
  $('#nota-fotos').innerHTML = '';
  $('#nota-resultado').hidden = true;
  $('#nota-resultado').innerHTML = '';
  statusNota('');
}

async function lerNota(arquivo) {
  if (lendoNota) return;
  lendoNota = true;
  arquivoNota = arquivo;
  const url = URL.createObjectURL(arquivo);
  $('#nota-fotos').innerHTML = `<img src="${url}" alt="Foto da nota">`;
  $('#nota-resultado').hidden = true;
  $('#nota-botoes').querySelectorAll('input').forEach((i) => { i.disabled = true; });
  const progresso = (pct, txt) => statusNota(`${esc(txt)}<div class="progresso-ocr"><span style="width:${Math.round(pct * 100)}%"></span></div>`);
  aoProgressoOcr = (m) => {
    if (m.status === 'recognizing text') progresso(0.05 + m.progress * 0.9, 'Lendo a nota…');
    else if (/load|initializ/i.test(m.status)) progresso(0.02, 'Preparando o leitor (só na primeira vez demora um pouco)…');
  };
  progresso(0.01, 'Preparando o leitor…');
  try {
    const leitor = await obterLeitor();
    const bruta = await prepararFoto(arquivo, 3000, 1500, { papel: true });
    // nota fotografada de lado: gira antes de ler
    const canvas = girarFoto(bruta, await acharGiro(leitor, bruta));
    await leitor.setParameters({ tessedit_pageseg_mode: '6' });
    let { data } = await leitor.recognize(canvas);
    let texto = data.text;
    let r = extrairNota(texto);
    if (!r.total || !r.data) {
      aoProgressoOcr = (m) => { if (m.status === 'recognizing text') progresso(0.05 + m.progress * 0.9, 'Procurando detalhes…'); };
      await leitor.setParameters({ tessedit_pageseg_mode: '4' });
      ({ data } = await leitor.recognize(canvas));
      await leitor.setParameters({ tessedit_pageseg_mode: '6' });
      const r2 = extrairNota(data.text);
      texto += '\n' + data.text;
      const r1 = r;
      r = { ...r2, ...Object.fromEntries(Object.entries(r1).filter(([, v]) => v && (!Array.isArray(v) || v.length))) };
      // itens, categorias e "dá para separar" vêm sempre juntos da mesma leitura
      const fonte = r1.itens.length || !r2.itens.length ? r1 : r2;
      Object.assign(r, { itens: fonte.itens, porCat: fonte.porCat, separavel: fonte.separavel, racaoItem: fonte.racaoItem });
      if (fonte.categoria && fonte.categoria !== 'outros') r.categoria = fonte.categoria; // senão fica a da loja
      r.texto = limparTextoNota(texto).trim();
    }
    mostrarNota(r);
    marcarAjuda('nota');
  } catch (e) {
    console.warn('OCR da nota falhou', e);
    statusNota(msgFalhaLeitor(e), 'erro-leitura');
  } finally {
    lendoNota = false;
    aoProgressoOcr = () => {};
    $('#nota-botoes').querySelectorAll('input').forEach((i) => { i.disabled = false; });
  }
}
for (const sel of ['#nota-camera', '#nota-galeria']) {
  $(sel).addEventListener('change', (ev) => {
    const arq = ev.target.files[0];
    ev.target.value = '';
    if (arq && arq.type.startsWith('image/')) lerNota(arq);
  });
}

// "Petz — Golden 15 kg, Simparic 2 un" (marca + quantidade quando lidas; senão o nome do item)
function resumoItem(it) {
  const nome = it.marca || it.desc.toLowerCase();
  return [nome, textoQtd(it)].filter(Boolean).join(' ');
}
function descricaoNota(loja, itens) {
  return [loja, itens.slice(0, 2).map(resumoItem).join(', ')].filter(Boolean).join(' — ').slice(0, 80);
}
function mostrarNota(r) {
  leituraNota = r;
  const achou = [r.data && 'data', r.total && 'valor total', r.loja && 'loja', r.itens.length && plural(r.itens.length, 'item', 'itens'),
    r.itens.some((it) => it.marca) && 'marca', r.itens.some((it) => it.kg || it.qtd) && 'quantidade'].filter(Boolean);
  if (!r.texto || r.texto.replace(/\W/g, '').length < 10) {
    statusNota('Não consegui ler texto nessa foto. Tente de novo com a nota reta, inteira e com boa luz.', 'erro-leitura');
    return;
  }
  const hoje = hojeISO();
  const duplicada = r.total && estado.gastos.find((g) => g.petId === estado.petAtual && Math.abs(g.valor - r.total) < 0.01 && (!r.data || g.data === r.data));
  statusNota(achou.length ? `Encontrei: <strong>${achou.join(', ')}</strong>. Confira antes de lançar.` : 'Li o texto, mas não achei os dados. Preencha abaixo olhando o texto lido.', achou.length ? 'ok-leitura' : '');
  const opcoesCat = (sel) => Object.entries(CATEGORIAS).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v}</option>`).join('');
  const box = $('#nota-resultado');
  box.innerHTML = `
    <div class="linha">
      <label>Data<input type="date" id="nota-data" max="${hoje}"></label>
      <label>Valor total (R$)<input type="text" id="nota-valor" inputmode="decimal" placeholder="ex.: 189,90"></label>
    </div>
    <label>Pet shop / loja<input type="text" id="nota-loja" maxlength="40" placeholder="ex.: Petz"></label>
    <label>Categoria<select id="nota-categoria">${opcoesCat(r.categoria)}</select></label>
    <label>Descrição<input type="text" id="nota-desc" maxlength="80" placeholder="ex.: Petz — ração e petisco"></label>
    ${r.itens.length ? `
      <p class="dica-campo" style="margin:6px 0">Itens lidos:</p>
      <ul class="lista itens-nota">${r.itens.slice(0, 12).map((it) => `<li><span class="ic-lista">${ic(CAT_IC[it.categoria || 'outros'])}</span><div class="info"><div class="principal">${esc(it.desc)}</div><div class="secundario">${[CATEGORIAS[it.categoria || 'outros'], it.marca && 'marca ' + esc(it.marca), textoQtd(it)].filter(Boolean).join(' · ')}</div></div><span class="quando">${fmtReais(it.valor)}</span></li>`).join('')}</ul>` : ''}
    ${r.separavel ? `<p class="nota">A nota tem itens de ${plural(Object.keys(r.porCat).length, 'categoria', 'categorias')}: ${Object.entries(r.porCat).map(([c, v]) => `${CATEGORIAS[c]} ${fmtReais(v)}`).join(' · ')}.</p>` : ''}
    ${r.racaoItem ? `<label class="check"><input type="checkbox" id="nota-saco"> Registrar também como saco de ração de ${textoKg(r.racaoItem.kg)} aberto hoje (estoque e calendário)</label>` : ''}
    <label class="check"><input type="checkbox" id="nota-guardar-foto" checked> Guardar a foto da nota junto com o gasto</label>
    ${duplicada ? `<p class="nota-raca">${ic('alerta')} Já existe um gasto de ${fmtReais(duplicada.valor)} em ${fmtData(duplicada.data)}. Confira se essa nota já não foi lançada.</p>` : ''}
    <p class="erro" id="nota-erro" role="alert" hidden></p>
    <div class="linha-botoes">
      ${r.separavel ? `<button type="button" class="btn" id="btn-nota-separar">Lançar ${plural(Object.keys(r.porCat).length, 'gasto', 'gastos')} por categoria</button>` : ''}
      <button type="button" class="btn primario" id="btn-nota-lancar">Lançar gasto</button>
      <button type="button" class="btn" id="btn-nota-descartar">Descartar</button>
    </div>
    <details class="historico"><summary>Ver texto lido</summary><pre id="nota-texto"></pre></details>`;
  let dataNota = r.data || '';
  if (dataNota > hoje) dataNota = hoje;
  $('#nota-data').value = dataNota || hoje;
  $('#nota-valor').value = r.total ? r.total.toFixed(2).replace('.', ',') : '';
  $('#nota-loja').value = r.loja || '';
  $('#nota-desc').value = descricaoNota(r.loja, r.itens);
  $('#nota-texto').textContent = r.texto;
  if (!r.data) $('#nota-data').insertAdjacentHTML('afterend', '<small class="dica-campo">data não lida: confira</small>');
  box.hidden = false;
}

let lancandoNota = false;
async function lancarNota(separar) {
  if (lancandoNota) return;
  lancandoNota = true;
  try { await lancarNotaAgora(separar); } finally { lancandoNota = false; }
}
async function lancarNotaAgora(separar) {
  const erro = $('#nota-erro');
  const data = $('#nota-data').value;
  const valor = lerValor($('#nota-valor').value);
  const categoria = $('#nota-categoria').value;
  const descricao = $('#nota-desc').value.trim();
  const loja = $('#nota-loja').value.trim();
  let msg = '';
  if (!data) msg = 'Informe a data da nota.';
  else if (data > hojeISO()) msg = 'A data não pode estar no futuro.';
  else if (!(valor > 0)) msg = 'Informe o valor total (ex.: 189,90).';
  if (msg) { erro.textContent = msg; erro.hidden = false; return; }
  const p = petAtual();
  const r = leituraNota;
  let fotoId = '';
  if ($('#nota-guardar-foto').checked && arquivoNota) {
    try {
      fotoId = 'gas-' + novoId();
      const urlFoto = await comprimirImagem(arquivoNota, 1600, 0.8);
      await FotosDB.salvar(fotoId, urlFoto);
      cacheFotos.set(fotoId, urlFoto);
    } catch (e) { fotoId = ''; }
  }
  // Ração pelo estoque: o saco já lança o próprio gasto
  let racaoPeloSaco = 0;
  if ($('#nota-saco')?.checked && r.racaoItem) {
    racaoPeloSaco = r.racaoItem.valor;
    salvarSaco(sacoDono(p), r.racaoItem.kg, hojeISO(), r.racaoItem.valor, true, '');
  }
  const novos = [];
  if (separar && r.separavel) {
    for (const [cat, v] of Object.entries(r.porCat)) {
      const val = Math.round((cat === 'racao' ? v - racaoPeloSaco : v) * 100) / 100;
      if (val <= 0.009) continue;
      novos.push({ categoria: cat, valor: val, descricao: descricaoNota(loja, r.itens.filter((it) => (it.categoria || 'outros') === cat)) });
    }
  } else {
    const val = Math.round((valor - racaoPeloSaco) * 100) / 100;
    if (val > 0.009) novos.push({ categoria, valor: val, descricao });
  }
  for (const g of novos) estado.gastos.push({ id: novoId(), petId: p.id, data, ...g, ...(loja ? { loja } : {}), fotoId, criado: Date.now() });
  if (!novos.length && fotoId) FotosDB.apagar(fotoId);
  salvar();
  limparNota();
  statusNota(`Lançado: ${novos.length ? novos.map((g) => `${CATEGORIAS[g.categoria]} ${fmtReais(g.valor)}`).join(', ') : ''}${racaoPeloSaco ? `${novos.length ? ' e ' : ''}saco de ração no estoque (${fmtReais(racaoPeloSaco)})` : ''}, em ${fmtData(data)}.`, 'ok-leitura');
  renderTudo();
}
$('#nota-resultado').addEventListener('input', (ev) => {
  if (ev.target.id !== 'nota-loja' || !leituraNota) return;
  const desc = $('#nota-desc');
  const antes = descricaoNota(leituraNota.lojaUsada ?? leituraNota.loja, leituraNota.itens);
  if (desc.value === antes) desc.value = descricaoNota(ev.target.value.trim(), leituraNota.itens);
  leituraNota.lojaUsada = ev.target.value.trim();
});
$('#nota-resultado').addEventListener('click', (ev) => {
  if (ev.target.closest('#btn-nota-descartar')) { limparNota(); return; }
  if (ev.target.closest('#btn-nota-lancar')) lancarNota(false);
  if (ev.target.closest('#btn-nota-separar')) lancarNota(true);
});
