/* Diário do Pet — ícones de interface (traço simples, mesmo estilo em todos os aparelhos) */
const IC = {
  'pata': '<circle cx="6.5" cy="10" r="1.9"/><circle cx="10" cy="6" r="1.9"/><circle cx="14.5" cy="6" r="1.9"/><circle cx="18" cy="10" r="1.9"/><path d="M12 11.5c-2.8 0-5.8 4.2-4.8 6.6.9 2 2.9 1.4 4.8 1.4s3.9.6 4.8-1.4c1-2.4-2-6.6-4.8-6.6z"/>',
  'config': '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/>',
  'celular': '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
  'camera': '<path d="M3.5 8.5h3.5l2-3h6l2 3h3.5V19h-17z"/><circle cx="12" cy="13.3" r="3.5"/>',
  'imagem': '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
  'sol': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  'lua': '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  'baixar': '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 20h15"/>',
  'enviar': '<path d="M12 20V9M7 13.5l5-5 5 5M4.5 4h15"/>',
  'peso': '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 10a5 5 0 0 1 8 0"/><path d="M12 10.5l1.6-2.2"/>',
  'alvo': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  'agenda': '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17h2"/>',
  'esq': '<path d="M15 5l-7 7 7 7"/>',
  'dir': '<path d="M9 5l7 7-7 7"/>',
  'lupa': '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/>',
  'mais': '<path d="M12 5v14M5 12h14"/>',
  'racao': '<path d="M3 11.5h18a9 7 0 0 1-18 0z"/><path d="M7.5 11.5c.5-2.2 2.4-3.5 4.5-3.5s4 1.3 4.5 3.5"/><path d="M9 6.5l.5-1M12 5.5V4.5M15 6.5l-.5-1"/>',
  'saco': '<path d="M7 3h10l1.5 4.5V21h-13V7.5z"/><path d="M5.5 7.5h13"/><path d="M9.5 12.5a2.5 2.5 0 0 0 5 0"/>',
  'nota': '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  'vacina': '<path d="M15 3.5l5.5 5.5M17.8 6.2L21 3"/><path d="M13 5.5l5.5 5.5-8.5 8.5H5v-5z"/><path d="M5 19l-2.5 2.5M9.5 9l2 2M7.5 11l2 2"/>',
  'pilula': '<rect x="2.6" y="8.3" width="18.8" height="7.4" rx="3.7" transform="rotate(-45 12 12)"/><path d="M9.4 9.4l5.2 5.2"/>',
  'escudo': '<path d="M12 3l7.5 3v5.5c0 4.8-3.3 8.3-7.5 9.5-4.2-1.2-7.5-4.7-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  'curativo': '<rect x="2.3" y="8" width="19.4" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="M10.5 10.5h.01M13.5 13.5h.01M10.5 13.5h.01M13.5 10.5h.01"/>',
  'banho': '<path d="M3 12h18v1.5A6.5 6.5 0 0 1 14.5 20h-5A6.5 6.5 0 0 1 3 13.5z"/><path d="M6 12V6a2.5 2.5 0 0 1 5 0"/><path d="M7 20l-1 2M17 20l1 2"/>',
  'moedas': '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M15 10.2c3.4.2 6 1.5 6 2.8v5c0 1.7-2.7 3-6 3-2.6 0-4.8-.8-5.6-1.9"/>',
  'inicio': '<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  'saude': '<path d="M12 20.5s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.8c0 5.8-7.5 10.4-7.5 10.4z"/><path d="M7.5 12.5h2.5l1-2 2 4 1-2h2.5"/>',
  'diario': '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7.5h6M9 11h4"/>',
  'alerta': '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.3h.01"/>',
  'urgente': '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/><path d="M12 7.5v5.5M12 16.3h.01"/>',
  'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  'relogio': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  'bolo': '<path d="M4 21h16v-7.5H4z"/><path d="M4 17c1.6.9 3.3.9 5 0s3.4-.9 5 0 3.4.9 6 0"/><path d="M8 13.5V11M12 13.5V11M16 13.5V11"/><path d="M12 8.2c-.9 0-1.4-.8-1.1-1.6L12 4l1.1 2.6c.3.8-.2 1.6-1.1 1.6z"/>',
  'estetoscopio': '<path d="M6 3H5v5.5a4.5 4.5 0 0 0 9 0V3h-1"/><path d="M9.5 13v1.5a5 5 0 0 0 10 0V12"/><circle cx="19.5" cy="10" r="2"/>',
  'frasco': '<path d="M9 3h6M10 3v6.5L4.8 18.3A1.8 1.8 0 0 0 6.4 21h11.2a1.8 1.8 0 0 0 1.6-2.7L14 9.5V3"/><path d="M7.5 15h9"/>',
  'osso': '<path d="M16.5 3a2.6 2.6 0 0 1 2.4 3.6A2.6 2.6 0 1 1 16 10L10 16a2.6 2.6 0 1 1-3.4 2.9A2.6 2.6 0 1 1 5.1 14L11 8.1A2.6 2.6 0 0 1 16.5 3z"/>',
  'etiqueta': '<path d="M3 12V3.5h8.5L21 13l-8 8z"/><circle cx="7.5" cy="8" r="1.5"/>',
  'caixa': '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>',
  'gota': '<path d="M12 3.5c3.3 4.3 6 7.3 6 10.8a6 6 0 0 1-12 0c0-3.5 2.7-6.5 6-10.8z"/>',
  'olho': '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="3"/>',
  'vento': '<path d="M3 8.5h10.5a2.8 2.8 0 1 0-2.8-2.8M3 15.5h14a2.8 2.8 0 1 1-2.8 2.8M3 12h7"/>',
  'raio': '<path d="M13 2.5L4.5 14H11l-1 7.5L18.5 10H12z"/>',
  'estomago': '<path d="M9 3v3.2C6.7 7.3 5 9.6 5 12.6 5 16.7 8.3 20 12.5 20c3.9 0 6.5-2.7 6.5-6 0-2.6-1.9-4.4-4.2-4.4-2.1 0-3.6 1.5-3.6 3.4"/><path d="M13.5 3v3.5"/>',
  'papel': '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/>',
  'tesoura': '<circle cx="6" cy="7" r="2.8"/><circle cx="6" cy="17" r="2.8"/><path d="M8.3 8.6L20 19M8.3 15.4L20 5"/>',
  'retorno': '<path d="M20 12a8 8 0 1 1-2.4-5.7L20 8.5M20 3.5v5h-5"/>',
  'tigela': '<path d="M3 11.5h18a9 7 0 0 1-18 0z"/><path d="M9 7l6 3M15 7l-6 3"/>',
  'pulmao': '<path d="M12 4v7M12 9c1 2 3 2 3 2"/><path d="M12 9c-1 2-3 2-3 2"/><path d="M15 11c3-3 6-1 6 3v4a3 3 0 0 1-4 2.8L15 20z"/><path d="M9 11c-3-3-6-1-6 3v4a3 3 0 0 0 4 2.8L9 20z"/>',
  'fruta': '<path d="M12 7.5c-1.6-1.2-4-1.3-5.6-.1C4.2 9 4 11.9 4.8 14.6 5.8 18 8.1 21 10.3 21c.9 0 1.1-.5 1.7-.5s.8.5 1.7.5c2.2 0 4.5-3 5.5-6.4.8-2.7.6-5.6-1.6-7.2-1.6-1.2-4-1.1-5.6.1z"/><path d="M12 7.5c0-2 .9-3.6 3-4.5"/>',
  'folha': '<path d="M5 19.5C5 10.5 10 5 20 4c0 9.5-5.5 15.5-15 15.5z"/><path d="M5 19.5l8.5-8.5"/>',
  'coceira': '<circle cx="7" cy="8.5" r="1.6"/><circle cx="10.5" cy="5" r="1.6"/><circle cx="15" cy="5.3" r="1.6"/><path d="M11.5 10c-2.5 0-5 3.6-4.2 5.6.8 1.7 2.5 1.2 4.2 1.2"/><path d="M15 12l5-1M15.5 15.5l4.5 1M14.5 18.5l3.5 2.5"/>',
};
function ic(nome, classe = '') {
  const d = IC[nome];
  return d ? `<svg class="ic${classe ? ' ' + classe : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>` : '';
}
function hidratarIcones(raiz = document) {
  raiz.querySelectorAll('i[data-ic]').forEach((el) => { el.outerHTML = ic(el.dataset.ic); });
}
hidratarIcones();

/* Diário do Pet — ícones de raças desenhados em SVG (originais, sem imagens externas).
   Cada ícone é uma combinação de orelha, focinho, pelagem e manchas. */
'use strict';

const ICONES = {
  // ---------- cães ----------
  'cao-caramelo': { nome: 'Vira-lata caramelo', especie: 'cao', fundo: '#fde7c8', base: '#d8913c', focinho: '#f0c48a', orelha: 'caida', lingua: true },
  'cao-srd-preto': { nome: 'Vira-lata preto', especie: 'cao', fundo: '#e3e6ee', base: '#2f2f35', focinho: '#4a4a52', orelha: 'dobrada', peito: '#f4f1ea', olhos: '#8a5a2b' },
  'cao-jack-russell': { nome: 'Jack Russell', especie: 'cao', fundo: '#e4f1e2', base: '#f7f4ee', focinho: '#f7f4ee', orelha: 'dobrada', orelhaCor: '#b8742f', mancha: 'olho', manchaCor: '#b8742f' },
  'cao-fox-paulistinha': { nome: 'Fox Paulistinha', especie: 'cao', fundo: '#e2ecf6', base: '#f7f4ee', focinho: '#f7f4ee', orelha: 'dobrada', orelhaCor: '#222226', mancha: 'tricolor', manchaCor: '#222226', tanCor: '#c98a45' },
  'cao-yorkshire': { nome: 'Yorkshire', especie: 'cao', fundo: '#f6e6ef', base: '#c99555', focinho: '#d9a868', orelha: 'empe', orelhaCor: '#c99555', topo: '#59606e', pelo: 'longo', laco: '#e0457b' },
  'cao-shih-tzu': { nome: 'Shih Tzu', especie: 'cao', fundo: '#f3ecdf', base: '#f6f1e7', focinho: '#f6f1e7', orelha: 'longa', orelhaCor: '#c9a06a', mancha: 'olho2', manchaCor: '#c9a06a', pelo: 'longo', focinhoTipo: 'curto', laco: '#3b82f6' },
  'cao-poodle': { nome: 'Poodle', especie: 'cao', fundo: '#ddd0ec', base: '#f2ebe0', focinho: '#f2ebe0', orelha: 'cacheada', pelo: 'cacheado' },
  'cao-poodle-preto': { nome: 'Poodle preto', especie: 'cao', fundo: '#e6e8ee', base: '#2c2c31', focinho: '#3a3a40', orelha: 'cacheada', pelo: 'cacheado', olhos: '#8a5a2b' },
  'cao-labrador': { nome: 'Labrador', especie: 'cao', fundo: '#fbefcf', base: '#e7c27a', focinho: '#efd39c', orelha: 'caida', orelhaCor: '#d8ad5f' },
  'cao-golden': { nome: 'Golden Retriever', especie: 'cao', fundo: '#fde4c4', base: '#d99a45', focinho: '#e8b673', orelha: 'caida', orelhaCor: '#c4822e', pelo: 'fofo' },
  'cao-pinscher': { nome: 'Pinscher', especie: 'cao', fundo: '#f7e1dc', base: '#26262b', focinho: '#b0642c', orelha: 'empe', tan: true, tanCor: '#b0642c', olhos: '#8a5a2b' },
  'cao-dachshund': { nome: 'Dachshund (salsicha)', especie: 'cao', fundo: '#f6e3d3', base: '#a8582a', focinho: '#b96a3a', orelha: 'longa', orelhaCor: '#8e4720', focinhoTipo: 'longo' },
  'cao-bulldog-frances': { nome: 'Bulldog Francês', especie: 'cao', fundo: '#e7eef6', base: '#dcc6a6', focinho: '#cdb08a', orelha: 'morcego', focinhoTipo: 'achatado', mascara: '#4a4038' },
  'cao-pug': { nome: 'Pug', especie: 'cao', fundo: '#f2ead9', base: '#e5cfa5', focinho: '#2e2a28', orelha: 'dobrada', orelhaCor: '#2e2a28', focinhoTipo: 'achatado', lingua: true },
  'cao-spitz': { nome: 'Spitz Alemão (Lulu)', especie: 'cao', fundo: '#fde6d2', base: '#ec9a48', focinho: '#f6c08a', orelha: 'empe', pelo: 'fofo', focinhoTipo: 'curto' },
  'cao-beagle': { nome: 'Beagle', especie: 'cao', fundo: '#eaf3e4', base: '#c47f3a', focinho: '#f7f4ee', orelha: 'longa', orelhaCor: '#9b5d24', mancha: 'blaze' },
  'cao-border-collie': { nome: 'Border Collie', especie: 'cao', fundo: '#e1edf5', base: '#24242a', focinho: '#f5f2ec', orelha: 'dobrada', mancha: 'blaze', peito: '#f5f2ec', olhos: '#8a5a2b' },
  'cao-maltes': { nome: 'Maltês', especie: 'cao', fundo: '#e6edf7', base: '#fbfaf6', focinho: '#fbfaf6', orelha: 'longa', pelo: 'longo', focinhoTipo: 'curto', laco: '#e0457b' },
  'cao-lhasa': { nome: 'Lhasa Apso', especie: 'cao', fundo: '#f1ead8', base: '#e2c48f', focinho: '#dcbb85', orelha: 'longa', orelhaCor: '#8a6a45', pelo: 'longo', focinhoTipo: 'curto', mascara: '#5a4632' },
  'cao-husky': { nome: 'Husky', especie: 'cao', fundo: '#dfeaf6', base: '#6f7785', focinho: '#f5f5f5', orelha: 'empe', mancha: 'husky', olhos: '#4aa3df' },
  // ---------- gatos ----------
  'gato-laranja': { nome: 'Laranja tigrado', especie: 'gato', fundo: '#fde3c9', base: '#e89a4e', listra: '#c06a24', olhos: '#7fb04a' },
  'gato-cinza': { nome: 'Cinza tigrado', especie: 'gato', fundo: '#e6e9ef', base: '#9aa0aa', listra: '#5f6570', olhos: '#c9a83b' },
  'gato-preto': { nome: 'Preto', especie: 'gato', fundo: '#ece6f5', base: '#26262b', olhos: '#d8b93a' },
  'gato-branco': { nome: 'Branco', especie: 'gato', fundo: '#e3eef8', base: '#f7f6f2', olhos: '#5aa6d8' },
  'gato-frajola': { nome: 'Frajola', especie: 'gato', fundo: '#e7ecf2', base: '#26262b', padrao: 'frajola', olhos: '#9cc24a' },
  'gato-escaminha': { nome: 'Escaminha', especie: 'gato', fundo: '#f7e6dc', base: '#2b2522', padrao: 'escaminha', olhos: '#d9a23a' },
  'gato-siames': { nome: 'Siamês', especie: 'gato', fundo: '#e1eef8', base: '#efe3cf', padrao: 'pontas', pontaCor: '#5a4232', olhos: '#4aa3df' },
  'gato-persa': { nome: 'Persa', especie: 'gato', fundo: '#dbe7f3', base: '#efdcc2', pelo: 'longo', rosto: 'achatado', olhos: '#d38b2e' },
  'gato-maine-coon': { nome: 'Maine Coon', especie: 'gato', fundo: '#efe5d8', base: '#8a6a4c', listra: '#4f3a28', pelo: 'longo', tufos: true, olhos: '#9fbf3e' },
  'gato-angora': { nome: 'Angorá', especie: 'gato', fundo: '#cfe0f1', base: '#fbfaf6', pelo: 'longo', olhos: '#4aa3df' },
  'gato-tricolor': { nome: 'Tricolor', especie: 'gato', fundo: '#f3e4d0', base: '#f7f4ee', padrao: 'tricolor', olhos: '#d9a23a' },
  'gato-tricolor-escuro': { nome: 'Tricolor escuro', especie: 'gato', fundo: '#f7e6dc', base: '#2b2522', padrao: 'tricolor-escuro', olhos: '#d9a23a' },
};

function svgIcone(id, tam = 64) {
  const o = ICONES[id] || ICONES['cao-caramelo'];
  const corpo = o.especie === 'gato' ? desenharGato(o) : desenharCao(o);
  return `<svg class="icone-pet" viewBox="0 0 64 64" width="${tam}" height="${tam}" role="img" aria-label="${o.nome}">` +
    `<circle cx="32" cy="32" r="32" fill="${o.fundo}"/>${corpo}</svg>`;
}

// Contorno "fofo" ao redor da cabeça (pelo longo)
function fofo(cx, cy, r1, r2, n, cor) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n;
    const r = i % 2 ? r2 : r1;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${cor}" stroke-linejoin="round"/>`;
}

function desenharCao(o) {
  const oc = o.orelhaCor || o.base;
  const escuro = '#2a2a2e';
  let s = '';
  // pelo fofo / longo atrás
  if (o.pelo === 'fofo') s += fofo(32, 35, 23, 19, 14, o.base);
  if (o.peito) s += `<path d="M22,52 Q32,62 42,52 L40,64 L24,64 Z" fill="${o.peito}"/>`;
  // orelhas de trás
  if (o.orelha === 'empe') {
    s += `<polygon points="15,28 15,5 29,18" fill="${oc}"/><polygon points="49,28 49,5 35,18" fill="${oc}"/>`;
    s += `<polygon points="17.5,24 17.5,11 26,18.5" fill="#f2b8b0" opacity=".8"/><polygon points="46.5,24 46.5,11 38,18.5" fill="#f2b8b0" opacity=".8"/>`;
  } else if (o.orelha === 'morcego') {
    s += `<path d="M16,27 Q6,3 29,17 Z" fill="${oc}"/><path d="M48,27 Q58,3 35,17 Z" fill="${oc}"/>`;
    s += `<path d="M18,24 Q12,9 27,18 Z" fill="#f0b0a8"/><path d="M46,24 Q52,9 37,18 Z" fill="#f0b0a8"/>`;
  } else if (o.orelha === 'caida') {
    s += `<ellipse cx="15" cy="35" rx="7" ry="12" transform="rotate(18 15 35)" fill="${oc}"/><ellipse cx="49" cy="35" rx="7" ry="12" transform="rotate(-18 49 35)" fill="${oc}"/>`;
  } else if (o.orelha === 'longa') {
    s += `<ellipse cx="14" cy="40" rx="7" ry="15" transform="rotate(10 14 40)" fill="${oc}"/><ellipse cx="50" cy="40" rx="7" ry="15" transform="rotate(-10 50 40)" fill="${oc}"/>`;
  } else if (o.orelha === 'cacheada') {
    for (const [x, y] of [[13, 34], [11, 41], [14, 47], [51, 34], [53, 41], [50, 47]]) s += `<circle cx="${x}" cy="${y}" r="6" fill="${o.base}"/>`;
  }
  // cabeça
  const rx = o.focinhoTipo === 'achatado' ? 18.5 : 17;
  s += `<ellipse cx="32" cy="34" rx="${rx}" ry="16.5" fill="${o.base}"/>`;
  if (o.pelo === 'cacheado') for (const [x, y, r] of [[24, 19, 6], [32, 16, 7], [40, 19, 6], [28, 14, 5], [36, 14, 5]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${o.base}"/>`;
  // manchas e máscaras
  if (o.topo) s += `<path d="M15.5,30 Q16,17.5 32,17.5 Q48,17.5 48.5,30 Q40,24 32,25 Q24,24 15.5,30 Z" fill="${o.topo}"/>`;
  if (o.mancha === 'olho') s += `<ellipse cx="24" cy="30" rx="7.5" ry="7" fill="${o.manchaCor}"/>`;
  if (o.mancha === 'olho2') s += `<ellipse cx="24" cy="30" rx="6.5" ry="6" fill="${o.manchaCor}"/><ellipse cx="40" cy="30" rx="6.5" ry="6" fill="${o.manchaCor}"/>`;
  if (o.mancha === 'tricolor') {
    s += `<path d="M15.5,36 Q15,18 32,17.5 Q49,18 48.5,36 Q44,30 36,31 L35,22 Q32,20 29,22 L28,31 Q20,30 15.5,36 Z" fill="${o.manchaCor}"/>`;
    s += `<circle cx="25" cy="27" r="1.8" fill="${o.tanCor}"/><circle cx="39" cy="27" r="1.8" fill="${o.tanCor}"/>`;
    s += `<ellipse cx="22" cy="38" rx="4" ry="3" fill="${o.tanCor}"/><ellipse cx="42" cy="38" rx="4" ry="3" fill="${o.tanCor}"/>`;
  }
  if (o.mancha === 'blaze') s += `<path d="M29.5,18 Q32,16.5 34.5,18 L35,34 L29,34 Z" fill="${o.focinho}"/>`;
  if (o.mancha === 'husky') {
    s += `<path d="M15.5,36 Q20,30 26,33 Q29,27 32,27 Q35,27 38,33 Q44,30 48.5,36 Q47,50 32,50.5 Q17,50 15.5,36 Z" fill="#f5f5f5"/>`;
    s += `<ellipse cx="25" cy="27" rx="2.6" ry="1.6" fill="#f5f5f5"/><ellipse cx="39" cy="27" rx="2.6" ry="1.6" fill="#f5f5f5"/>`;
  }
  if (o.tan) s += `<circle cx="25.5" cy="27" r="1.9" fill="${o.tanCor}"/><circle cx="38.5" cy="27" r="1.9" fill="${o.tanCor}"/>`;
  // orelhas dobradas (na frente)
  if (o.orelha === 'dobrada') s += `<path d="M16,25 Q17,14 27,17 Q24,22 21,27 Z" fill="${oc}"/><path d="M48,25 Q47,14 37,17 Q40,22 43,27 Z" fill="${oc}"/>`;
  // pelo longo caindo nas laterais (Yorkshire, Shih Tzu)
  if (o.pelo === 'longo') s += `<path d="M15,32 Q11,48 17,58 Q22,56 24,40 Z" fill="${o.base}"/><path d="M49,32 Q53,48 47,58 Q42,56 40,40 Z" fill="${o.base}"/>`;
  // focinho
  const [fy, frx, fry] = o.focinhoTipo === 'longo' ? [43, 8.5, 8] : o.focinhoTipo === 'achatado' ? [40.5, 10, 6] : o.focinhoTipo === 'curto' ? [41, 8.5, 6] : [42, 10, 7];
  s += `<ellipse cx="32" cy="${fy}" rx="${frx}" ry="${fry}" fill="${o.focinho}"/>`;
  if (o.mascara) s += `<ellipse cx="32" cy="${fy - 1}" rx="${frx - 2}" ry="${fry - 1.5}" fill="${o.mascara}" opacity=".6"/>`;
  // olhos
  const olho = o.olhos || escuro;
  const oy = 31.5;
  for (const x of [25, 39]) {
    s += `<circle cx="${x}" cy="${oy}" r="2.7" fill="${olho}"/>`;
    if (o.olhos) s += `<circle cx="${x}" cy="${oy}" r="1.2" fill="${escuro}"/>`;
    s += `<circle cx="${x + 0.9}" cy="${oy - 0.9}" r="0.8" fill="#fff"/>`;
  }
  // nariz e boca
  const ny = fy - fry + 2.6;
  s += `<ellipse cx="32" cy="${ny}" rx="3.6" ry="2.6" fill="${escuro}"/><ellipse cx="31" cy="${ny - 0.8}" rx="1" ry="0.6" fill="#fff" opacity=".5"/>`;
  const traco = o.focinho === escuro || o.mascara || o.focinho === '#2e2a28' ? '#cfc6bd' : '#3a3330';
  s += `<path d="M32,${ny + 2.4} v2 M32,${ny + 4.4} q-3,2.2 -5.2,0.2 M32,${ny + 4.4} q3,2.2 5.2,0.2" stroke="${traco}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  if (o.lingua) s += `<path d="M30,${ny + 5.4} q2,4.5 4,0 Z" fill="#e97a8a"/>`;
  // laço
  if (o.laco) s += `<path d="M32,15 L25,11 L25,19 Z M32,15 L39,11 L39,19 Z" fill="${o.laco}"/><circle cx="32" cy="15" r="2.2" fill="${o.laco}"/>`;
  return s;
}

function desenharGato(o) {
  const escuro = o.base === '#26262b' || o.base === '#2b2522';
  let s = '';
  if (o.pelo === 'longo') s += fofo(32, 36, 24, 20, 16, o.base);
  // orelhas
  const orelhaCor = o.padrao === 'pontas' ? o.pontaCor : o.base;
  const pequenas = o.rosto === 'achatado';
  const [e1, e2] = pequenas ? ['16,27 18,13 28,20', '48,27 46,13 36,20'] : ['13,28 15,5 29,18', '51,28 49,5 35,18'];
  s += `<polygon points="${e1}" fill="${orelhaCor}" stroke="${orelhaCor}" stroke-width="2" stroke-linejoin="round"/><polygon points="${e2}" fill="${orelhaCor}" stroke="${orelhaCor}" stroke-width="2" stroke-linejoin="round"/>`;
  const [i1, i2] = pequenas ? ['18.5,24 19.5,16 25.5,20.5', '45.5,24 44.5,16 38.5,20.5'] : ['16.5,24 17.5,12 26,18.5', '47.5,24 46.5,12 38,18.5'];
  s += `<polygon points="${i1}" fill="#f4b6b8" opacity=".85"/><polygon points="${i2}" fill="#f4b6b8" opacity=".85"/>`;
  if (o.tufos) s += `<path d="M15,6 l-0.8,-2.6 M15,6 l1.2,-2.6 M49,6 l0.8,-2.6 M49,6 l-1.2,-2.6" stroke="${o.base}" stroke-width="1.6" stroke-linecap="round"/>`;
  // cabeça
  s += `<ellipse cx="32" cy="35" rx="19.5" ry="16.5" fill="${o.base}"/>`;
  // padrões
  if (o.listra) {
    s += `<path d="M26,21 l2,6 M32,19.5 v7 M38,21 l-2,6" stroke="${o.listra}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
    s += `<path d="M13.5,33 l6,1.5 M13.5,38 l6,0 M50.5,33 l-6,1.5 M50.5,38 l-6,0" stroke="${o.listra}" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (o.padrao === 'frajola') s += `<path d="M22,51 Q20,40 26,37 Q29,33 32,33 Q35,33 38,37 Q44,40 42,51 Q37,52 32,52 Q27,52 22,51 Z" fill="#f6f4ef"/>`;
  if (o.padrao === 'escaminha') s += `<path d="M16 33 Q15 22 25 19 Q32 20 30 27 Q28 35 21 36 Q16 37 16 33Z" fill="#d9822b"/><path d="M38 19 Q48 18 48 28 Q47 36 41 33 Q35 30 36 25 Q36 21 38 19Z" fill="#e9a24a"/>`;
  if (o.padrao === 'tricolor-escuro') s += `<ellipse cx="22" cy="27" rx="8" ry="6" fill="#d9822b"/><ellipse cx="37" cy="23" rx="4" ry="3" fill="#e9a24a"/><path d="M30 19 L34 19 L33 32 L31 32Z" fill="#f7f6f2"/><ellipse cx="32" cy="45" rx="9" ry="6" fill="#f7f6f2"/>`;
  if (o.padrao === 'tricolor') s += `<path d="M16 31 Q17 19 29 18 Q35 20 31 27 Q28 33 22 34 Q15 35 16 31Z" fill="#2b2522"/><path d="M37 20 Q48 17 49 28 Q48 36 42 35 Q36 33 37 27 Z" fill="#d9822b"/><path d="M40 34 Q44 36 42 42 Q38 42 40 34Z" fill="#2b2522"/>`;
  if (o.padrao === 'pontas') s += `<ellipse cx="32" cy="40" rx="11" ry="10" fill="${o.pontaCor}" opacity=".85"/>`;
  // olhos amendoados
  const achatado = o.rosto === 'achatado';
  const oy = achatado ? 33 : 32;
  const orx = achatado ? 4 : 3.6, ory = achatado ? 3.4 : 2.8;
  for (const x of [24.5, 39.5]) {
    s += `<ellipse cx="${x}" cy="${oy}" rx="${orx}" ry="${ory}" fill="${o.olhos}"/>`;
    s += `<ellipse cx="${x}" cy="${oy}" rx="${achatado ? 1.6 : 0.9}" ry="${ory - 0.4}" fill="#151515"/>`;
    s += `<circle cx="${x + 1.1}" cy="${oy - 1}" r="0.75" fill="#fff"/>`;
  }
  // nariz, boca, bigodes
  const ny = achatado ? 38.5 : 39.5;
  s += `<path d="M29.8,${ny} L34.2,${ny} L32,${ny + 2.4} Z" fill="#e88d97" stroke="#e88d97" stroke-linejoin="round"/>`;
  const traco = escuro || o.padrao === 'pontas' ? '#d9d3cc' : '#5a4f4a';
  s += `<path d="M32,${ny + 2.4} q-2,2.8 -4.4,1.2 M32,${ny + 2.4} q2,2.8 4.4,1.2" stroke="${traco}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M24,${ny + 1} L10,${ny - 1.5} M24,${ny + 2.6} L10,${ny + 3} M40,${ny + 1} L54,${ny - 1.5} M40,${ny + 2.6} L54,${ny + 3}" stroke="${traco}" stroke-width="0.8" opacity=".75" stroke-linecap="round"/>`;
  return s;
}
