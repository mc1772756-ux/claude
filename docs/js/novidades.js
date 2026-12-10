/* Diário do Pet — partes novas: cor de cada pet, tamanho do texto, faixa de peso da raça,
   recuperação de cirurgia, passeios, contatos, deslizar para marcar e estados vazios.
   Bloco separado: um erro aqui não impede o resto do app de carregar. */

/* ---------- Cor de cada pet ---------- */
// [nome, matiz, saturação]: a luminosidade é calculada para dar contraste no claro e no escuro
const PET_CORES = {
  coral: ['Coral', 8, 75], laranja: ['Laranja', 26, 85], caramelo: ['Caramelo', 34, 60], mostarda: ['Mostarda', 45, 85],
  verde: ['Verde', 140, 55], 'verde-agua': ['Verde-água', 172, 70], azul: ['Azul', 212, 78], indigo: ['Índigo', 235, 60],
  roxo: ['Roxo', 272, 55], rosa: ['Rosa', 330, 70], vinho: ['Vinho', 346, 58], grafite: ['Grafite', 215, 14],
};
function hslHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function luminancia(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contraste = (a, b) => { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
// Par de cores (tema claro, tema escuro) com texto legível por cima e sobre o fundo
function coresDoTom(h, s) {
  let lc = 46; while (lc > 15 && (contraste(hslHex(h, s, lc), '#ffffff') < 4.6 || contraste(hslHex(h, s, lc), '#eef0f3') < 4.6)) lc -= 2;
  let le = 58; while (le < 90 && (contraste(hslHex(h, s, le), '#111111') < 6 || contraste(hslHex(h, s, le), '#1c1d20') < 4.6 || contraste(hslHex(h, s, le), '#2a2c31') < 4.5)) le += 2;
  return [hslHex(h, s, lc), hslHex(h, s, le)];
}
// Cor da foto: o tom mais presente entre os pixels coloridos (ignora cinzas, pretos e brancos)
const corFotoCache = new Map();
function chaveFoto(p) { return p.id + ':' + p.foto.length + ':' + p.foto.slice(-24); }
function calcularCorDaFoto(p) {
  const k = chaveFoto(p);
  if (corFotoCache.has(k)) return;
  corFotoCache.set(k, null); // em cálculo
  const img = new Image();
  img.onload = () => {
    try {
      const cv = document.createElement('canvas'); cv.width = 40; cv.height = 40;
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, 40, 40);
      const d = cx.getImageData(0, 0, 40, 40).data;
      const bins = new Array(24).fill(0), cont = new Array(24).fill(0);
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
        if (dl < 0.08 || l < 0.12 || l > 0.92) continue;
        const sat = dl / (1 - Math.abs(2 * l - 1));
        if (sat < 0.18) continue;
        let h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
        h = (h * 60 + 360) % 360;
        const bi = Math.floor(h / 15);
        bins[bi] += sat; cont[bi]++;
      }
      const melhor = bins.indexOf(Math.max(...bins));
      const total = bins.reduce((a, b) => a + b, 0);
      // poucos pixels coloridos (pet preto, branco ou cinza): sem cor da foto
      corFotoCache.set(k, total > 40 ? [melhor * 15 + 7, Math.max(35, Math.min(80, Math.round((bins[melhor] / (cont[melhor] || 1)) * 100)))] : false);
    } catch (e) { corFotoCache.set(k, false); }
    aplicarCorPet();
  };
  img.onerror = () => { corFotoCache.set(k, false); };
  img.src = p.foto;
}
function tomDoPet(p) {
  if (p.cor && PET_CORES[p.cor]) return PET_CORES[p.cor].slice(1);
  if (p.foto) {
    const c = corFotoCache.get(chaveFoto(p));
    if (c === undefined) calcularCorDaFoto(p);
    if (c) return c;
  }
  const chaves = Object.keys(PET_CORES).filter((k) => k !== 'grafite');
  const i = Math.max(0, estado.pets.findIndex((x) => x.id === p.id));
  return PET_CORES[chaves[(i * 5 + 4) % chaves.length]].slice(1); // pets vizinhos ganham cores bem diferentes
}
function corPetLigada() { try { return localStorage.getItem('diario-pet-cor-pet') !== '0'; } catch (e) { return true; } }
function aplicarCorPet() {
  const raiz = document.documentElement, p = petAtual();
  if (!p || !corPetLigada()) { delete raiz.dataset.petCor; return; }
  const [h, s] = tomDoPet(p);
  const [claro, escuro] = coresDoTom(h, s);
  raiz.style.setProperty('--pet-claro', claro);
  raiz.style.setProperty('--pet-escuro', escuro);
  raiz.dataset.petCor = '1';
}
function renderCoresPet() {
  const box = $('#pet-cores');
  if (!box) return;
  const auto = `<button type="button" class="cor-pet auto" role="radio" aria-checked="${!corForm}" data-cor-pet="" title="Automática${fotoForm ? ' (da foto)' : ''}" aria-label="Automática${fotoForm ? ', tirada da foto' : ''}">Auto</button>`;
  box.innerHTML = auto + Object.entries(PET_CORES).map(([k, [nome, h, s]]) =>
    `<button type="button" class="cor-pet" role="radio" aria-checked="${corForm === k}" data-cor-pet="${k}" title="${nome}" aria-label="${nome}" style="background:${coresDoTom(h, s)[0]}"></button>`).join('');
}
$('#pet-cores').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-cor-pet]');
  if (!b) return;
  corForm = b.dataset.corPet;
  renderCoresPet();
});
$('#cfg-cor-pet').checked = corPetLigada();
$('#cfg-cor-pet').addEventListener('change', (ev) => {
  try { localStorage.setItem('diario-pet-cor-pet', ev.target.checked ? '1' : '0'); } catch (e) { /* ignora */ }
  aplicarCorPet();
});
// Porte: só faz sentido para cães (raças com variedades e SRD)
function ajustarPorte() { $('#pet-porte-rot').hidden = $('#pet-especie').value !== 'cao'; }
$('#pet-especie').addEventListener('change', ajustarPorte);
$('#pet-foto').addEventListener('change', () => setTimeout(renderCoresPet, 600));
ajustarPorte();
renderCoresPet();

/* ---------- Tamanho do texto ---------- */
let textoTam = 'normal';
try { const t = localStorage.getItem('diario-pet-texto'); if (t === 'grande' || t === 'maior') textoTam = t; } catch (e) { /* ignora */ }
function aplicarTexto() { if (textoTam === 'normal') delete document.documentElement.dataset.texto; else document.documentElement.dataset.texto = textoTam; }
document.querySelectorAll('input[name="texto-tam"]').forEach((el) => {
  el.checked = el.value === textoTam;
  el.addEventListener('change', () => {
    textoTam = el.value;
    try { localStorage.setItem('diario-pet-texto', textoTam); } catch (e) { /* ignora */ }
    aplicarTexto();
    if (petAtual() && abaAtual === 'peso') renderTudo(); // o gráfico é redesenhado na nova largura
  });
});
aplicarTexto();

/* ---------- Faixa de peso da raça ---------- */
// Pesos de adulto dos padrões das raças (FCI, AKC e CBKC). f = fêmea, m = macho (quando o padrão separa).
const FAIXAS_CAO = [
  { re: /yorkshire|yorkie/, n: 'Yorkshire', f: [2, 3.2] },
  { re: /chihuahua/, n: 'Chihuahua', f: [1.5, 3] },
  { re: /spitz|pomerania|lulu/, n: 'Spitz Alemão anão', f: [1.9, 3.5] },
  { re: /maltes/, n: 'Maltês', f: [2, 4] },
  { re: /pinscher/, n: 'Pinscher miniatura', f: [4, 6] },
  { re: /shih ?tzu|shitzu/, n: 'Shih Tzu', f: [4.5, 8] },
  { re: /lhasa/, n: 'Lhasa Apso', f: [5, 8] },
  { re: /pequines/, n: 'Pequinês', f: [3.5, 6] },
  { re: /\bpug\b/, n: 'Pug', f: [6.3, 8.1] },
  { re: /bulldog frances|buldogue frances/, n: 'Bulldog Francês', f: [8, 13], m: [9, 14] },
  { re: /bulldog ingles|buldogue ingles|english bulldog|\bbulldog$/, n: 'Bulldog Inglês', f: [18, 23], m: [23, 25] },
  { re: /jack russell|jack russel|\bjrt\b|parson/, n: 'Jack Russell', f: [5, 8] },
  { re: /fox paulistinha|paulistinha|terrier brasileiro/, n: 'Fox Paulistinha', f: [6, 10] },
  { re: /bichon/, n: 'Bichon Frisé', f: [5, 8] },
  { re: /cavalier/, n: 'Cavalier King Charles', f: [5.4, 8.2] },
  { re: /west highland|westie/, n: 'West Highland', f: [6.5, 9] },
  { re: /beagle/, n: 'Beagle', f: [9, 14] },
  { re: /cocker americano/, n: 'Cocker Americano', f: [9, 13] },
  { re: /cocker/, n: 'Cocker Spaniel', f: [12, 15] },
  { re: /corgi/, n: 'Corgi', f: [10, 14] },
  { re: /border collie/, n: 'Border Collie', f: [12, 19], m: [14, 20] },
  { re: /staffordshire bull|staff bull|staffbull/, n: 'Staffordshire Bull Terrier', f: [11, 15.5], m: [13, 17] },
  { re: /american staff|amstaff/, n: 'American Staffordshire', f: [18, 25], m: [25, 32] },
  { re: /pit ?bull|american pit/, n: 'Pit Bull', f: [14, 23], m: [16, 27] },
  { re: /shar ?pei/, n: 'Shar Pei', f: [18, 25], m: [20, 27] },
  { re: /basset/, n: 'Basset Hound', f: [20, 29] },
  { re: /husky/, n: 'Husky Siberiano', f: [16, 23], m: [20, 27] },
  { re: /samoied|samoyed/, n: 'Samoieda', f: [16, 23], m: [20, 30] },
  { re: /chow/, n: 'Chow Chow', f: [20, 27], m: [25, 32] },
  { re: /dalmata/, n: 'Dálmata', f: [20, 27], m: [24, 32] },
  { re: /boxer/, n: 'Boxer', f: [25, 29], m: [27, 32] },
  { re: /golden/, n: 'Golden Retriever', f: [25, 30], m: [29, 34] },
  { re: /labrador/, n: 'Labrador', f: [25, 32], m: [29, 36] },
  { re: /malinois|pastor belga/, n: 'Pastor Belga', f: [20, 25], m: [25, 30] },
  { re: /pastor australiano|australian shepherd/, n: 'Pastor Australiano', f: [16, 25], m: [23, 32] },
  { re: /shetland|sheltie/, n: 'Pastor de Shetland', f: [6, 12] },
  { re: /pastor alemao|german shepherd/, n: 'Pastor Alemão', f: [22, 32], m: [30, 40] },
  { re: /weimaraner/, n: 'Weimaraner', f: [25, 35], m: [30, 40] },
  { re: /doberman/, n: 'Dobermann', f: [32, 35], m: [40, 45] },
  { re: /rottweiler|rottweiller/, n: 'Rottweiler', f: [35, 48], m: [43, 60] },
  { re: /cane corso/, n: 'Cane Corso', f: [40, 45], m: [45, 50] },
  { re: /akita/, n: 'Akita', f: [30, 45], m: [35, 55] },
  { re: /fila/, n: 'Fila Brasileiro', f: [40, 50], m: [50, 65] },
  { re: /sao bernardo|saint bernard/, n: 'São Bernardo', f: [54, 70], m: [64, 82] },
  { re: /dogue alemao|great dane/, n: 'Dogue Alemão', f: [45, 59], m: [54, 80] },
  // raças com variedades de tamanho: a palavra no nome decide
  { re: /poodle/, var: [[/toy|micro/, 'Poodle toy', [2, 4]], [/mini|anao/, 'Poodle miniatura', [4, 7]], [/medio/, 'Poodle médio', [7, 12]], [/standard|gigante|grande/, 'Poodle gigante', [20, 32]]] },
  { re: /schnauzer/, var: [[/gigante/, 'Schnauzer gigante', [25, 48]], [/standard|medio/, 'Schnauzer médio', [14, 20]], [/.*/, 'Schnauzer miniatura', [5, 8]]] },
  { re: /dachshund|salsicha|teckel|cofap/, var: [[/mini|kaninchen|anao/, 'Dachshund miniatura', [3.5, 5.5]], [/.*/, 'Dachshund padrão', [6.5, 12]]] },
];
const FAIXAS_GATO = [
  { re: /persa|himalaio/, n: 'Persa', f: [3, 5.5] },
  { re: /siames/, n: 'Siamês', f: [2.5, 4.5] },
  { re: /maine coon/, n: 'Maine Coon', f: [4.5, 6], m: [6, 9] },
  { re: /angora/, n: 'Angorá', f: [2.5, 4.5] },
  { re: /ragdoll/, n: 'Ragdoll', f: [4.5, 6.5], m: [6, 9] },
  { re: /british|britanico/, n: 'British Shorthair', f: [4, 6], m: [5, 8] },
  { re: /bengal/, n: 'Bengal', f: [3.5, 5.5], m: [4.5, 7] },
  { re: /sphynx|esfinge/, n: 'Sphynx', f: [3, 5] },
  { re: /russo azul/, n: 'Azul Russo', f: [3, 5] },
];
const PORTES = { mini: ['porte mini', [1.5, 4]], pequeno: ['porte pequeno', [4, 10]], medio: ['porte médio', [10, 25]], grande: ['porte grande', [25, 45]], gigante: ['porte gigante', [45, 80]] };
function faixaPeso(p) {
  const t = normalizar(p.raca);
  let nome = '', fx = null, origem = 'raca';
  const lista = p.especie === 'gato' ? FAIXAS_GATO : FAIXAS_CAO;
  const r = t ? lista.find((x) => x.re.test(t)) : null;
  if (r && r.var) { const v = r.var.find(([re]) => re.test(t)); if (v) { nome = v[1]; fx = v[2]; } }
  else if (r) {
    nome = r.n;
    fx = !r.m ? r.f : p.sexo === 'macho' ? r.m : p.sexo === 'femea' ? r.f : [Math.min(r.f[0], r.m[0]), Math.max(r.f[1], r.m[1])];
    if (r.m && SEXOS[p.sexo]) nome += p.sexo === 'macho' ? ' macho' : ' fêmea';
  }
  if (!fx && p.especie === 'cao' && PORTES[p.porte]) { [nome, fx] = PORTES[p.porte]; origem = 'porte'; }
  if (!fx && p.especie === 'gato') { nome = 'gato sem raça definida'; fx = [3.5, 5.5]; origem = 'srd'; }
  if (!fx) return null;
  const meses = idadeEmMeses(p.nascimento);
  const mesesAdulto = p.especie === 'gato' ? 12 : fx[1] <= 10 ? 10 : fx[1] <= 25 ? 12 : fx[1] <= 45 ? 15 : 18;
  return { min: fx[0], max: fx[1], nome, curto: nome.length > 22 ? nome.split(' ')[0] : nome, origem, mesesAdulto, adulto: meses === null || meses >= mesesAdulto };
}
function situacaoPeso(f, kg) {
  if (kg > f.max) return { pct: Math.round(((kg - f.max) / f.max) * 100), lado: 'acima' };
  if (kg < f.min) return { pct: Math.round(((f.min - kg) / f.min) * 100), lado: 'abaixo' };
  return { pct: 0, lado: 'dentro' };
}
function renderFaixaPeso(regs) {
  const el = $('#peso-faixa'), p = petAtual();
  if (!el || !p) return;
  const f = faixaPeso(p);
  if (!f) {
    el.hidden = false;
    el.innerHTML = `<p>Para ver a faixa de peso de referência, informe a raça ou o porte em <button type="button" class="link" data-editar-pet-atual>Meus pets → Editar</button>.</p>`;
    return;
  }
  const ult = regs[regs.length - 1];
  const fonte = f.origem === 'porte' ? `faixa típica de cães de ${f.nome}` : f.origem === 'srd' ? 'faixa típica de gatos adultos sem raça definida (varia com a estrutura)' : `padrão da raça ${f.nome}`;
  if (!f.adulto) {
    el.hidden = false;
    el.innerHTML = `<p><strong>Filhote em crescimento.</strong> A faixa de adulto (${fmtNum(f.min, 1)} a ${fmtNum(f.max, 1)} kg, ${esc(fonte)}) vale a partir de cerca de ${f.mesesAdulto} meses. Até lá, o importante é ganhar peso de forma constante.</p>`;
    return;
  }
  const ideal = ultimaAvaliacao()?.pesoIdeal;
  let regua = '', txt = '';
  if (ult) {
    const lo = Math.min(f.min * 0.75, ult.kg * 0.95), hi = Math.max(f.max * 1.25, ult.kg * 1.05);
    const pos = (v) => ((v - lo) / (hi - lo)) * 100;
    regua = `<div class="regua" role="img" aria-label="Último peso ${fmtKg(ult.kg)}; faixa de ${fmtNum(f.min, 1)} a ${fmtNum(f.max, 1)} kg">
      <span class="ok" style="left:${pos(f.min).toFixed(1)}%;width:${(pos(f.max) - pos(f.min)).toFixed(1)}%"></span>
      <span class="marca" style="left:${pos(ult.kg).toFixed(1)}%"></span></div>
      <div class="escala"><span>${fmtNum(lo, 1)} kg</span><span>${fmtNum(hi, 1)} kg</span></div>`;
    const st = situacaoPeso(f, ult.kg);
    txt = st.lado === 'dentro' ? `<span class="selo ok">Dentro da faixa</span>`
      : `<span class="selo ${st.pct > 10 ? 'atrasada' : 'perto'}">${st.pct}% ${st.lado} da faixa</span>`;
  }
  el.hidden = false;
  el.innerHTML = `<strong>Peso de referência:</strong> ${fmtNum(f.min, 1)} a ${fmtNum(f.max, 1)} kg <span class="delta">(${esc(fonte)})</span>
    ${regua}${txt ? `<p>${ult ? `Último peso: <strong>${fmtKg(ult.kg)}</strong> ` : ''}${txt}</p>` : '<p>Registre um peso para comparar.</p>'}
    <p class="nota">${ideal ? `O escore corporal indica peso ideal de <strong>${fmtKg(ideal)}</strong> para ${esc(p.nome)}: ele vale mais que a faixa da raça. ` : ''}Cada pet tem uma estrutura: use a faixa como referência e o escore corporal (Corpo) para decidir.</p>`;
}
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('[data-editar-pet-atual]')) return;
  abrirPainelPets(); editarPet(estado.petAtual); $('#pet-porte').focus();
});

/* ---------- Recuperação de cirurgia ---------- */
const TIPOS_CIRURGIA = { castracao: 'Castração', dental: 'Limpeza ou extração dentária', pele: 'Cirurgia de pele / nódulo', outra: 'Cirurgia' };
// Prazos usuais de recuperação (dias depois da cirurgia). O veterinário que operou pode orientar diferente.
function protocoloCirurgia(c, p) {
  const gato = p.especie === 'gato', femea = p.sexo === 'femea';
  let pr;
  if (c.tipo === 'castracao') {
    pr = femea ? { repouso: 14, colar: 14, pontos: 10, retorno: 10 }
      : gato ? { repouso: 5, colar: 7, pontos: 10, retorno: 0 } : { repouso: 10, colar: 10, pontos: 10, retorno: 10 };
  } else if (c.tipo === 'dental') pr = { repouso: 2, colar: 0, pontos: 0, retorno: 10, mole: 10 };
  else if (c.tipo === 'pele') pr = { repouso: 7, colar: 12, pontos: 12, retorno: 12 };
  else pr = { repouso: 14, colar: 12, pontos: 12, retorno: 12 };
  if (c.pontos !== 'retirar') pr.pontos = 0;
  const notas = [];
  if (pr.repouso) notas.push(`Repouso por ${pr.repouso} dias: sem correr, pular, subir em sofá ou escada.${c.tipo === 'castracao' && femea ? ' Na castração de fêmea o corte é na barriga: o repouso evita hérnia e abertura dos pontos.' : ''}`);
  if (pr.colar) notas.push(`Colar elisabetano ou roupa cirúrgica o tempo todo por ${pr.colar} dias${pr.pontos ? ' (até tirar os pontos)' : ''}: lamber abre e infecciona o corte.`);
  if (pr.mole) notas.push(`Comida úmida ou ração amolecida por ${pr.mole} dias; nada de ossos, petiscos duros ou brinquedos de morder até liberar.`);
  if (c.tipo !== 'dental') notas.push('Sem banho e sem molhar o corte até a retirada dos pontos ou a liberação do veterinário.');
  if (c.tipo === 'castracao' && gato && !femea) notas.push('Na castração de gato macho, troque a areia por papel picado ou areia sem pó nos primeiros dias.');
  notas.push('Dê os remédios pelo tempo inteiro receitado, mesmo que o pet pareça bem. Siga sempre a orientação de quem operou.');
  const fim = Math.max(pr.repouso, pr.colar, pr.pontos, pr.retorno, pr.mole || 0, 3);
  const dataPontos = pr.pontos ? (c.retorno && c.pontos === 'retirar' ? c.retorno : somarDias(c.data, pr.pontos)) : '';
  const dataRetorno = c.retorno || (pr.retorno ? somarDias(c.data, pr.retorno) : '');
  return { ...pr, notas, fim, dataFim: somarDias(c.data, fim), dataPontos, dataRetorno };
}
function itensChecklist(c, pr, dia) {
  const it = [];
  it.push(c.tipo === 'dental' ? ['boca', 'Boca: sem sangramento e comendo sem dor aparente'] : ['corte', 'Olhei o corte: limpo, seco, sem inchaço, pus ou sangue']);
  if (pr.colar && dia <= pr.colar) it.push(['colar', 'Colar ou roupa no lugar: não lambeu nem mordeu o corte']);
  if (pr.repouso && dia <= pr.repouso) it.push(['repouso', 'Ficou em repouso (sem correr nem pular)']);
  it.push(['comeu', 'Comeu e bebeu água']);
  it.push(['xixi', 'Fez xixi e cocô']);
  it.push(['remedio', 'Deu os remédios na hora certa (se houver)']);
  return it;
}
const cirurgiasDoPet = (id) => estado.cirurgias.filter((c) => c.petId === id).sort((a, b) => b.data.localeCompare(a.data));
function cirurgiaAtiva(p) {
  const hoje = hojeISO();
  return cirurgiasDoPet(p.id).find((c) => !c.encerrada && c.data <= hoje && protocoloCirurgia(c, p).dataFim >= hoje) || null;
}
function diaDaRecuperacao(c) { return diasEntre(c.data, hojeISO()); }
function renderCirurgias() {
  const p = petAtual();
  if (!p) return;
  const box = $('#cirurgia-ativa'), hoje = hojeISO();
  const c = cirurgiaAtiva(p);
  $('#nova-cirurgia-sum').textContent = c ? 'Registrar outra cirurgia' : 'Registrar cirurgia ou castração';
  if (!c) {
    box.innerHTML = vazioIlustrado('curativo', 'Nenhuma recuperação em andamento. Depois de uma castração ou cirurgia, registre aqui: o app mostra o checklist do dia, quando tirar os pontos e o retorno.', 'Registrar cirurgia', 'saude|clinico|#cir-tipo');
  } else {
    const pr = protocoloCirurgia(c, p), dia = diaDaRecuperacao(c);
    const feitos = (c.dias || {})[hoje] || [];
    const itens = itensChecklist(c, pr, dia);
    const marcos = [];
    if (pr.repouso) marcos.push(['Fim do repouso', somarDias(c.data, pr.repouso), '']);
    if (pr.colar && somarDias(c.data, pr.colar) !== pr.dataPontos) marcos.push(['Pode tirar o colar', somarDias(c.data, pr.colar), '']);
    if (pr.mole) marcos.push(['Volta à comida normal', somarDias(c.data, pr.mole), '']);
    if (pr.dataPontos) marcos.push([pr.dataRetorno === pr.dataPontos ? 'Retorno e retirada dos pontos' : 'Retirar os pontos', pr.dataPontos, 'pontos']);
    if (pr.dataRetorno && pr.dataRetorno !== pr.dataPontos) marcos.push(['Retorno no veterinário', pr.dataRetorno, 'retorno']);
    marcos.sort((a, b) => a[1].localeCompare(b[1]));
    const feitoMarco = (k) => (k === 'pontos' && c.pontosFeito) || (k === 'retorno' && c.retornoFeito);
    box.innerHTML = `
      <div class="rec-cab"><span class="rec-dia">Dia ${dia}</span><span class="rec-de">de ${pr.fim} · ${esc(TIPOS_CIRURGIA[c.tipo] || 'Cirurgia')} em ${fmtData(c.data)}</span></div>
      <div class="barra-rec" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.fim}" aria-valuenow="${dia}"><span style="width:${Math.min(100, (dia / pr.fim) * 100).toFixed(0)}%"></span></div>
      <h3>Checklist de hoje <span class="selo-n ${feitos.length >= itens.length ? '' : 'perto'}">${itens.filter(([k]) => feitos.includes(k)).length}/${itens.length}</span></h3>
      <ul class="checklist">${itens.map(([k, t]) => `<li><label><input type="checkbox" data-check-cir="${c.id}|${k}"${feitos.includes(k) ? ' checked' : ''}><span>${t}</span></label></li>`).join('')}</ul>
      <ul class="marcos">${marcos.map(([t, d, k]) => {
        const n = diasEntre(hoje, d), ok = feitoMarco(k);
        return `<li class="${ok || (n < 0 && !k) ? 'passou' : n === 0 ? 'hoje-m' : ''}">${ic(k ? 'estetoscopio' : 'relogio')}<span>${t}<br><span class="delta">${fmtData(d)}</span></span>
          <span class="quando">${ok ? '✓ feito' : n < 0 ? (k ? 'atrasado' : 'passou') : n === 0 ? 'hoje' : `em ${plural(n, 'dia', 'dias')}`}</span>
          ${k && !ok && n <= 2 ? `<button type="button" class="btn pequeno" data-marco-cir="${c.id}|${k}">Feito</button>` : ''}</li>`;
      }).join('')}</ul>
      <ul class="notas-meta">${pr.notas.map((n) => `<li>${n}</li>`).join('')}</ul>
      <p class="urgente">${ic('urgente')} Procure o veterinário se: sangramento que não para, corte abrindo, pus ou cheiro ruim, inchaço que aumenta, apatia forte, vômitos, mais de 24 h sem comer ou sem fazer xixi, gengiva pálida.</p>
      ${c.obs ? `<p class="nota">${esc(c.obs)}</p>` : ''}
      <div class="acoes"><button type="button" class="btn pequeno" data-encerrar-cir="${c.id}">Encerrar acompanhamento</button>
        <button type="button" class="btn pequeno perigo" data-remover-cir="${c.id}">Excluir</button></div>`;
  }
  const antigas = cirurgiasDoPet(p.id).filter((x) => x !== c);
  $('#det-cirurgias-antigas').hidden = !antigas.length;
  $('#lista-cirurgias').innerHTML = antigas.map((x) => `<li><span class="ic-lista">${ic('curativo')}</span><div class="info"><div class="principal">${esc(TIPOS_CIRURGIA[x.tipo] || 'Cirurgia')}</div>
    <div class="secundario">${fmtData(x.data)}${x.data > hoje ? ' (agendada)' : ''}${x.obs ? ' · ' + esc(x.obs) : ''}</div></div>
    <button type="button" class="btn pequeno perigo" data-remover-cir="${x.id}">Excluir</button></li>`).join('');
  atualizarDicaCirurgia();
}
function atualizarDicaCirurgia() {
  const p = petAtual();
  if (!p) return;
  const c = { tipo: $('#cir-tipo').value, pontos: $('#cir-pontos').value, data: $('#cir-data').value || hojeISO(), retorno: '' };
  const pr = protocoloCirurgia(c, p);
  $('#cir-dica').textContent = `Plano: ${[pr.repouso ? `repouso de ${pr.repouso} dias` : '', pr.colar ? `colar por ${pr.colar} dias` : '', pr.pontos ? `pontos com ~${pr.pontos} dias` : '', pr.retorno ? `retorno com ~${pr.retorno} dias` : '', pr.mole ? `comida mole por ${pr.mole} dias` : ''].filter(Boolean).join(', ')}. Se o veterinário marcou outra data, informe o retorno.`
    + (c.tipo === 'castracao' ? ` O cadastro de ${p.nome} passa a constar como castrad${oa(p)}${p.sexo === 'femea' ? ' (e a previsão de cio é desligada)' : ''}.` : '');
}
$('#cir-tipo').addEventListener('change', () => {
  const p = petAtual();
  // castração de gato macho e procedimentos dentários em geral não têm pontos para tirar
  $('#cir-pontos').value = $('#cir-tipo').value === 'dental' || ($('#cir-tipo').value === 'castracao' && p?.especie === 'gato' && p?.sexo !== 'femea') ? 'sem' : 'retirar';
  atualizarDicaCirurgia();
});
$('#cir-pontos').addEventListener('change', atualizarDicaCirurgia);
$('#cir-data').value = hojeISO();
$('#cir-data').max = somarDias(hojeISO(), 60);
$('#form-cirurgia').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const p = petAtual(), erro = $('#cir-erro');
  if (!p) return;
  const data = $('#cir-data').value, retorno = $('#cir-retorno').value;
  if (!data) { erro.textContent = 'Informe a data da cirurgia.'; erro.hidden = false; return; }
  if (retorno && retorno < data) { erro.textContent = 'O retorno não pode ser antes da cirurgia.'; erro.hidden = false; return; }
  erro.hidden = true;
  const tipo = $('#cir-tipo').value;
  estado.cirurgias.push({ id: novoId(), petId: p.id, tipo: TIPOS_CIRURGIA[tipo] ? tipo : 'outra', data, retorno, pontos: $('#cir-pontos').value, obs: $('#cir-obs').value.trim(), dias: {}, criado: Date.now() });
  if (tipo === 'castracao' && p.castrado !== true) { p.castrado = true; if (p.nutri) p.nutri.castrado = true; }
  salvar();
  $('#form-cirurgia').reset();
  $('#cir-data').value = hojeISO();
  $('#det-nova-cirurgia').open = false;
  renderTudo();
  $('#cartao-cirurgia').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#cartao-cirurgia').addEventListener('change', (ev) => {
  const ch = ev.target.closest('[data-check-cir]');
  if (!ch) return;
  const [id, k] = ch.dataset.checkCir.split('|');
  const c = estado.cirurgias.find((x) => x.id === id);
  if (!c) return;
  const hoje = hojeISO();
  c.dias = c.dias || {};
  const s = new Set(c.dias[hoje] || []);
  if (ch.checked) s.add(k); else s.delete(k);
  c.dias[hoje] = [...s];
  if (ch.checked && navigator.vibrate) navigator.vibrate(12);
  salvar(); renderTudo();
});
$('#cartao-cirurgia').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-marco-cir]'))) {
    const [id, k] = b.dataset.marcoCir.split('|');
    const c = estado.cirurgias.find((x) => x.id === id);
    if (c) { c[k === 'pontos' ? 'pontosFeito' : 'retornoFeito'] = hojeISO(); salvar(); renderTudo(); }
  } else if ((b = ev.target.closest('[data-encerrar-cir]'))) {
    const c = estado.cirurgias.find((x) => x.id === b.dataset.encerrarCir);
    if (c && pedeConfirmacao(b, 'Encerrar?')) { c.encerrada = true; salvar(); renderTudo(); }
  } else if ((b = ev.target.closest('[data-remover-cir]'))) {
    if (pedeConfirmacao(b, 'Excluir?')) { estado.cirurgias = estado.cirurgias.filter((x) => x.id !== b.dataset.removerCir); salvar(); renderTudo(); }
  }
});

/* ---------- Passeios (cães) e brincadeiras (gatos) ---------- */
const ENERGIA_ALTA = /border collie|jack russell|jack russel|\bjrt\b|parson|husky|malamute|pastor|malinois|labrador|golden|dalmata|boxer|weimaraner|pit ?bull|staffordshire|american staff|beagle|paulistinha|terrier brasileiro|doberman|vizsla|pointer|setter|springer|schnauzer gigante|cane corso|bull terrier/;
const ENERGIA_BAIXA = /\bpug\b|bulldog|buldogue|shih ?tzu|shitzu|lhasa|pequines|maltes|basset|chow|sao bernardo|cavalier|bichon|shar ?pei/;
const BRAQUI = /\bpug\b|bulldog|buldogue|shih ?tzu|shitzu|pequines|boston|boxer|lhasa|cavalier|persa|exotico/;
function metaAtividade(p) {
  const t = normalizar(p.raca), meses = idadeEmMeses(p.nascimento), notas = [];
  const f = faixaPeso(p);
  if (p.especie === 'gato') {
    let min = 30;
    if (meses !== null && meses >= 132) { min = 20; notas.push('Gato idoso: sessões mais curtas e calmas, no chão (sem exigir saltos).'); }
    notas.push('Faça 2 a 3 sessões de 10 a 15 minutos com varinha, bolinha ou petisco escondido, de preferência antes das refeições (imita a caça).');
    notas.push('Termine deixando ele "pegar" o brinquedo: evita frustração.');
    if (BRAQUI.test(t)) notas.push('Raça de focinho curto: pare se ficar ofegante de boca aberta.');
    return { min, rotulo: 'brincadeira ativa', energia: '', notas };
  }
  let energia = ENERGIA_ALTA.test(t) ? 'alta' : ENERGIA_BAIXA.test(t) ? 'baixa' : 'media';
  let min = energia === 'alta' ? 90 : energia === 'baixa' ? 30 : (f && f.max <= 10 ? 45 : 60);
  if (meses !== null && meses < 12) {
    min = Math.min(min, Math.max(10, meses * 10));
    notas.push(`Filhote: a regra prática é cerca de 5 minutos por mês de idade, até 2 vezes por dia (${Math.max(5, meses * 5)} min por passeio agora), em ritmo calmo e sem corrida longa.`);
    notas.push('Antes de completar as vacinas, passeie só onde não circulam outros cães, ou pergunte ao veterinário.');
  } else if (meses !== null && meses >= (f && f.max > 25 ? 84 : 96)) {
    min = Math.round((min * 0.7) / 5) * 5;
    notas.push('Idoso: prefira vários passeios curtos e calmos a um passeio longo. Pare se ele mancar, cansar ou ficar para trás.');
  }
  if (BRAQUI.test(t)) notas.push('Focinho curto: evite calor e sol forte (passeie cedo ou à noite). Respiração ruidosa ou língua roxa: pare e procure sombra.');
  const ult = pesosDoPet()[pesosDoPet().length - 1];
  if (f && f.adulto && ult && ult.kg > f.max * 1.1) notas.push('Acima do peso: aumente aos poucos (uns 5 minutos a mais por semana) e combine com o ajuste da ração.');
  notas.push('Asfalto quente queima as patas: encoste a mão no chão por 7 segundos; se não aguentar, está quente demais.');
  return { min, rotulo: 'de passeio', energia, notas };
}
const passeiosDoPet = (id) => estado.passeios.filter((x) => x.petId === id).sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
const LETRAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
// Tipos de lugar para passeio (os lugares salvos com esses tipos aparecem na aba de passeio)
const TIPOS_LUGAR_PASSEIO = ['parque', 'praia', 'restaurante', 'hotel', 'outro'];
const LOCAIS_PADRAO = ['Rua / bairro', 'Parque', 'Parcão (área para cães)', 'Praia', 'Trilha', 'Quintal / condomínio', 'Casa / apartamento'];
const BUSCAS_PASSEIO = [['Parque', 'parque que aceita cães'], ['Parcão', 'parcão área para cães'], ['Praia', 'praia que aceita cães'], ['Trilha', 'trilha que aceita cães'], ['Café pet friendly', 'café pet friendly']];
const lugaresPasseio = () => estado.lugares.filter((l) => TIPOS_LUGAR_PASSEIO.includes(l.tipo))
  .sort((a, b) => (b.estrelas || 0) - (a.estrelas || 0) || String(a.nome).localeCompare(String(b.nome)));
function renderLocaisPasseio(p, regs) {
  const gato = p.especie === 'gato';
  $('#cartao-onde-passear').hidden = gato;
  $('#passeio-local-rot').hidden = gato;
  if (gato) return;
  const sel = $('#passeio-local'), atual = sel.value;
  const salvos = lugaresPasseio().map((l) => l.nome);
  sel.innerHTML = '<option value="">—</option>'
    + (salvos.length ? `<optgroup label="Seus lugares">${salvos.map((n) => `<option>${esc(n)}</option>`).join('')}</optgroup>` : '')
    + `<optgroup label="Tipo de lugar">${LOCAIS_PADRAO.map((n) => `<option>${esc(n)}</option>`).join('')}</optgroup>`;
  if ([...sel.options].some((o) => o.value === atual)) sel.value = atual;
  // quantas vezes passeou em cada lugar salvo (últimos 30 dias)
  const desde = somarDias(hojeISO(), -30), vezes = {};
  for (const r of regs) if (r.local && r.data >= desde) vezes[r.local] = (vezes[r.local] || 0) + 1;
  const lista = lugaresPasseio();
  $('#lista-locais-passeio').innerHTML = lista.length ? lista.map((l) => {
    const [tn, ti] = TIPOS_LUGAR[l.tipo] || TIPOS_LUGAR.outro;
    const n = vezes[l.nome];
    return `<li><span class="ic-lista">${ic(ti)}</span>
      <div class="info"><div class="principal">${esc(l.nome)}${l.estrelas ? ` <span class="estrelas" aria-label="${l.estrelas} de 5">${'★'.repeat(l.estrelas)}</span>` : ''}</div>
      <div class="secundario">${esc(tn)}${l.nota ? ' · ' + esc(l.nota) : ''}${n ? ` · ${plural(n, 'passeio', 'passeios')} em 30 dias` : ''}</div></div>
      <div class="acoes-contato"><a class="btn pequeno" href="${esc(linkMapa(l))}" target="_blank" rel="noopener">${ic('alvo')}Mapa</a></div></li>`;
  }).join('') : '<li class="vazio">Nenhum parque ou praia salvo ainda. Salve os seus lugares preferidos para escolher rápido ao registrar o passeio.</li>';
  const b = $('#busca-locais-passeio');
  if (!b.childElementCount) b.innerHTML = BUSCAS_PASSEIO.map(([rot, q]) => `<a class="btn pequeno" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + ' perto de mim')}">${ic('alvo')}${esc(rot)}</a>`).join('');
}
$('#btn-salvar-local-passeio').addEventListener('click', () => { irPara('inicio'); abrirFormLugar(null); });
function renderPasseios() {
  const p = petAtual();
  if (!p) return;
  const gato = p.especie === 'gato';
  $('#subaba-passeios').textContent = gato ? 'Brincadeiras' : 'Passeios';
  $('#passeio-titulo').textContent = gato ? 'Brincadeiras' : 'Passeios';
  const meta = metaAtividade(p), hoje = hojeISO();
  const regs = passeiosDoPet(p.id);
  const porDia = {};
  for (const r of regs) porDia[r.data] = (porDia[r.data] || 0) + (Number(r.min) || 0);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i - 6));
  const total = dias.reduce((t, d) => t + (porDia[d] || 0), 0), metaSem = meta.min * 7;
  const falta = Math.max(0, metaSem - total);
  const energiaTxt = meta.energia ? ` · energia ${meta.energia === 'media' ? 'média' : meta.energia}${p.raca ? '' : ' (sem raça informada)'}` : '';
  $('#passeio-meta').innerHTML = `
    <div class="meta-semana"><span class="meta-num">${fmtInt(total)}</span><span class="meta-de">de ${fmtInt(metaSem)} min nos últimos 7 dias</span></div>
    <div class="barra-rec"><span style="width:${Math.min(100, (total / metaSem) * 100).toFixed(0)}%"></span></div>
    <div class="dias-semana" aria-hidden="true">${dias.map((d) => {
      const v = porDia[d] || 0, pct = Math.min(100, (v / meta.min) * 100);
      return `<div class="dia${d === hoje ? ' hoje-d' : ''}"><span>${v || ''}</span><span class="barra-dia ${v >= meta.min ? 'cheia' : v ? 'parcial' : ''}" style="height:${Math.max(4, pct * 0.6).toFixed(0)}px"></span><span>${LETRAS_SEMANA[dataLocal(d).getDay()]}</span></div>`;
    }).join('')}</div>
    <p>${falta ? `Faltam <strong>${fmtInt(falta)} min</strong> para a meta da semana.` : '<span class="selo ok">✓ Meta da semana cumprida</span>'} Meta para ${esc(p.nome)}: <strong>~${meta.min} min por dia</strong> ${meta.rotulo}${energiaTxt}.</p>
    <details class="historico"><summary>Por que essa meta</summary><ul class="notas-meta">${meta.notas.map((n) => `<li>${n}</li>`).join('')}</ul>
      <p class="nota">Referência geral (PDSA e Kennel Club, Reino Unido). Cada pet é um: ajuste com o veterinário, principalmente com problema de coluna, articulação, coração ou respiração.</p></details>`;
  $('#passeio-rapidos').innerHTML = [15, 30, 45, 60].map((m) => `<button type="button" class="btn" data-passeio-rapido="${m}">+${m} min</button>`).join('');
  $('#lista-passeios').innerHTML = regs.length ? regs.slice(0, 12).map((r) => `<li><span class="ic-lista">${ic(gato ? 'pata' : 'relogio')}</span>
      <div class="info"><div class="principal">${fmtInt(r.min)} min${r.local ? ` · ${esc(r.local)}` : ''}</div><div class="secundario">${DIAS_SEMANA[dataLocal(r.data).getDay()]}, ${fmtData(r.data)}</div></div>
      <button type="button" class="btn pequeno perigo" data-remover-passeio="${r.id}" aria-label="Excluir registro de ${fmtData(r.data)}">Excluir</button></li>`).join('')
    : `<li class="vazio">${vazioIlustrado(gato ? 'pata' : 'relogio', gato ? 'Nenhuma brincadeira registrada. Toque em +15 min depois de brincar.' : 'Nenhum passeio registrado. Toque em +30 min quando voltar.', '', '')}</li>`;
  renderLocaisPasseio(p, regs);
}
function registrarPasseio(data, min) {
  const p = petAtual();
  if (!p) return;
  const local = p.especie === 'gato' ? '' : $('#passeio-local').value;
  estado.passeios.push({ id: novoId(), petId: p.id, data, min, ...(local ? { local } : {}), criado: Date.now() });
  for (const x of estado.passeios.filter((r) => r.petId === p.id && r.data < somarDias(hojeISO(), -400))) estado.passeios.splice(estado.passeios.indexOf(x), 1); // guarda ~1 ano
  if (navigator.vibrate) navigator.vibrate(12);
  salvar(); renderTudo();
}
$('#passeio-rapidos').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-passeio-rapido]');
  if (b) registrarPasseio(hojeISO(), Number(b.dataset.passeioRapido));
});
$('#passeio-data').value = hojeISO();
$('#passeio-data').max = hojeISO();
$('#form-passeio').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const data = $('#passeio-data').value, min = Number($('#passeio-min').value), erro = $('#passeio-erro');
  if (!data || data > hojeISO()) { erro.textContent = 'Escolha uma data até hoje.'; erro.hidden = false; return; }
  if (!Number.isFinite(min) || min < 1 || min > 600) { erro.textContent = 'Informe de 1 a 600 minutos.'; erro.hidden = false; return; }
  erro.hidden = true;
  registrarPasseio(data, Math.round(min));
  $('#passeio-min').value = '';
});
$('#lista-passeios').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-remover-passeio]');
  if (b && pedeConfirmacao(b, 'Excluir?')) { estado.passeios = estado.passeios.filter((x) => x.id !== b.dataset.removerPasseio); salvar(); renderTudo(); }
});

/* ---------- Contatos (valem para todos os pets) ---------- */
const TIPOS_CONTATO = {
  veterinario: ['Veterinário', 'estetoscopio'], emergencia: ['Emergência 24 h', 'urgente'], clinica: ['Clínica / hospital', 'saude'],
  petshop: ['Pet shop', 'saco'], banho: ['Banho e tosa', 'banho'], hotel: ['Hotel / creche', 'inicio'],
  cuidador: ['Cuidador / passeador', 'pata'], outro: ['Outro', 'celular'],
};
$('#contato-tipo').innerHTML = Object.entries(TIPOS_CONTATO).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('');
// Número internacional para ligar e para o WhatsApp (sem país: assume Brasil, +55)
function numeroIntl(tel) {
  let d = String(tel || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0') && (d.length === 11 || d.length === 12)) d = '55' + d.slice(1);
  else if (d.length === 10 || d.length === 11) d = '55' + d;
  return d;
}
// Números especiais (0800, 0300, 4004...) e sem DDD: liga como estão, sem +55
function numeroLigar(tel) {
  const d = String(tel || '').replace(/\D/g, '');
  if (/^0[3589]00/.test(d) || d.length < 10) return d;
  return '+' + numeroIntl(d);
}
const temZap = (tel) => { const d = String(tel || '').replace(/\D/g, ''); return !/^0[3589]00/.test(d) && d.length >= 10 && numeroIntl(d).length >= 12; };
function renderContatos() {
  const ordem = Object.keys(TIPOS_CONTATO);
  const lista = [...estado.contatos].sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo) || String(a.nome).localeCompare(String(b.nome)));
  $('#lista-contatos').innerHTML = lista.length ? lista.map((c) => {
    const [tn, ti] = TIPOS_CONTATO[c.tipo] || TIPOS_CONTATO.outro;
    const n = numeroIntl(c.tel), lig = numeroLigar(c.tel);
    return `<li><span class="ic-lista${c.tipo === 'emergencia' ? ' alerta-ic' : ''}">${ic(ti)}</span>
      <div class="info"><div class="principal">${esc(c.nome || tn)}</div><div class="secundario">${esc(tn)}${c.tel ? ' · ' + esc(c.tel) : ''}${c.obs ? ' · ' + esc(c.obs) : ''}</div></div>
      <div class="acoes-contato">
        ${lig.replace('+', '').length >= 8 ? `<a class="btn pequeno" href="tel:${lig}">${ic('celular')}Ligar</a>` : ''}
        ${temZap(c.tel) && c.zap !== false ? `<a class="btn pequeno zap" href="https://wa.me/${n}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        <button type="button" class="btn pequeno" data-editar-contato="${c.id}">Editar</button>
        <button type="button" class="btn pequeno perigo" data-remover-contato="${c.id}">Excluir</button>
      </div></li>`;
  }).join('') : `<li class="vazio">${vazioIlustrado('celular', 'Guarde o veterinário, a emergência 24 h, o pet shop e quem cuida do pet: ligar ou chamar no WhatsApp fica a um toque.', 'Adicionar contato', '||#btn-novo-contato')}</li>`;
}
function abrirFormContato(c) {
  const f = $('#form-contato');
  f.hidden = false;
  $('#contato-id').value = c ? c.id : '';
  $('#contato-tipo').value = c && TIPOS_CONTATO[c.tipo] ? c.tipo : (estado.contatos.some((x) => x.tipo === 'veterinario') ? 'emergencia' : 'veterinario');
  $('#contato-nome').value = c ? c.nome || '' : '';
  $('#contato-tel').value = c ? c.tel || '' : '';
  $('#contato-zap').value = c && c.zap === false ? 'nao' : 'sim';
  $('#contato-obs').value = c ? c.obs || '' : '';
  $('#form-contato-titulo').textContent = c ? 'Editar contato' : 'Novo contato';
  $('#contato-erro').hidden = true;
  $('#btn-novo-contato').hidden = true;
  f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#contato-nome').focus({ preventScroll: true });
}
function fecharFormContato() { $('#form-contato').hidden = true; $('#btn-novo-contato').hidden = false; }
$('#btn-novo-contato').addEventListener('click', () => abrirFormContato(null));
$('#btn-cancelar-contato').addEventListener('click', fecharFormContato);
$('#form-contato').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const nome = $('#contato-nome').value.trim(), tel = $('#contato-tel').value.trim(), erro = $('#contato-erro');
  if (!nome) { erro.textContent = 'Informe o nome.'; erro.hidden = false; return; }
  if (tel.replace(/\D/g, '').length < 8) { erro.textContent = 'Informe o telefone com DDD.'; erro.hidden = false; return; }
  const dados = { tipo: $('#contato-tipo').value, nome, tel, zap: $('#contato-zap').value !== 'nao', obs: $('#contato-obs').value.trim() };
  const id = $('#contato-id').value, c = id && estado.contatos.find((x) => x.id === id);
  if (c) Object.assign(c, dados); else estado.contatos.push({ id: novoId(), ...dados, criado: Date.now() });
  salvar(); fecharFormContato(); renderTudo();
});
$('#lista-contatos').addEventListener('click', (ev) => {
  let b;
  if ((b = ev.target.closest('[data-editar-contato]'))) abrirFormContato(estado.contatos.find((x) => x.id === b.dataset.editarContato));
  else if ((b = ev.target.closest('[data-remover-contato]')) && pedeConfirmacao(b, 'Excluir?')) {
    estado.contatos = estado.contatos.filter((x) => x.id !== b.dataset.removerContato); salvar(); renderTudo();
  }
});

/* ---------- Avisos e eventos das partes novas (chamados por avisosDoPet e eventosDoPet) ---------- */
function avisosExtras(p) {
  const out = [], hoje = hojeISO();
  const f = faixaPeso(p), pesos = estado.pesos.filter((r) => r.petId === p.id).sort((a, b) => a.data.localeCompare(b.data));
  const ult = pesos[pesos.length - 1];
  if (f && f.adulto && ult && diasEntre(ult.data, hoje) <= 120) {
    const st = situacaoPeso(f, ult.kg);
    if (st.lado !== 'dentro' && st.pct >= 10) out.push({ nivel: 'perto', icone: 'peso', aba: 'peso', sub: 'registro', ordem: 5,
      html: `<strong>Peso ${st.lado} da faixa</strong> — ${fmtKg(ult.kg)} (referência ${fmtNum(f.min, 1)} a ${fmtNum(f.max, 1)} kg): confira o escore corporal` });
  }
  const c = cirurgiaAtiva(p);
  if (c) {
    const pr = protocoloCirurgia(c, p), dia = diaDaRecuperacao(c);
    const feitos = ((c.dias || {})[hoje] || []).length, total = itensChecklist(c, pr, dia).length;
    if (feitos < total) out.push({ nivel: 'perto', icone: 'curativo', aba: 'saude', sub: 'clinico', ordem: 0,
      html: `<strong>Recuperação (dia ${dia})</strong> — checklist de hoje: ${feitos} de ${total}` });
    for (const [k, d, t] of [['pontos', pr.dataPontos, 'Retirar os pontos'], ['retorno', pr.dataRetorno !== pr.dataPontos ? pr.dataRetorno : '', 'Retorno da cirurgia']]) {
      if (!d || (k === 'pontos' ? c.pontosFeito : c.retornoFeito)) continue;
      const n = diasEntre(hoje, d);
      if (n <= 1) out.push({ nivel: n < 0 ? 'atrasada' : 'perto', icone: 'estetoscopio', aba: 'saude', sub: 'clinico', ordem: n,
        html: `<strong>${t}</strong> — ${n < 0 ? `atrasado (era ${fmtData(d)})` : n === 0 ? 'hoje' : 'amanhã'}` });
    }
  }
  if (typeof avisosExtras2 === 'function') { try { out.push(...avisosExtras2(p)); } catch (e) { console.warn('avisos extras 2', e); } }
  return out;
}
function eventosExtras(p, dentro, hoje) {
  const ev = [];
  for (const c of cirurgiasDoPet(p.id).filter((x) => !x.encerrada)) {
    const pr = protocoloCirurgia(c, p), nome = TIPOS_CIRURGIA[c.tipo] || 'Cirurgia';
    const marcos = [];
    if (pr.dataPontos && !c.pontosFeito) marcos.push(['pontos', pr.dataPontos, pr.dataRetorno === pr.dataPontos ? 'Retorno e retirada dos pontos' : 'Retirar os pontos']);
    if (pr.dataRetorno && pr.dataRetorno !== pr.dataPontos && !c.retornoFeito) marcos.push(['ret', pr.dataRetorno, 'Retorno da cirurgia']);
    if (pr.repouso && c.data <= hoje) marcos.push(['rep', somarDias(c.data, pr.repouso), 'Fim do repouso']);
    for (const [k, d, t] of marcos) {
      const quando = k !== 'rep' && d < hoje ? hoje : d;
      if (!dentro(quando) || (k === 'rep' && d < hoje)) continue;
      ev.push({ chave: `cir-${k}-${c.id}`, data: quando, ic: k === 'rep' ? 'relogio' : 'estetoscopio', titulo: t, detalhe: `${nome} de ${fmtData(c.data)}${d < hoje ? ' · atrasado' : ''}`,
        nivel: d < hoje ? 'alerta' : '', aba: 'saude', sub: 'clinico',
        google: k === 'rep' ? undefined : { uid: `cir-${k}-${c.id}`, titulo: `${p.nome}: ${t.toLowerCase()}`, detalhes: `${nome} em ${fmtData(c.data)}.\nRegistrado no Diário do Pet.`, data: d, alarmes: ['-PT15H', 'PT8H'] } });
    }
  }
  if (typeof eventosExtras2 === 'function') { try { ev.push(...eventosExtras2(p, dentro, hoje)); } catch (e) { console.warn('eventos extras 2', e); } }
  return ev;
}

/* ---------- Deslizar para a direita para marcar (doses e compromissos no Hoje) ---------- */
let arraste = null, suprimirClique = false;
function acaoDeslizar(alvo) {
  const [tipo, id, extra] = alvo.split('|');
  if (navigator.vibrate) navigator.vibrate(15);
  if (tipo === 'dose') { marcarDose(id, extra); return; }
  if (tipo === 'comp') {
    const c = estado.agenda.find((x) => x.id === id);
    if (!c) return;
    if (REPETIR[c.repetir]) { const f = new Set(c.feitos || []); f.add(extra); c.feitos = [...f].sort(); } else c.feito = true;
    salvar(); renderTudo();
  }
}
document.addEventListener('pointerdown', (ev) => {
  const li = ev.target.closest('.deslizavel');
  if (!li || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  arraste = { li, x0: ev.clientX, y0: ev.clientY, dx: 0, ativo: false, id: ev.pointerId };
});
document.addEventListener('pointermove', (ev) => {
  const a = arraste;
  if (!a || ev.pointerId !== a.id) return;
  const dx = ev.clientX - a.x0, dy = ev.clientY - a.y0;
  if (!a.ativo) {
    if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { arraste = null; return; }
    if (dx < 14 || dx < Math.abs(dy) * 1.4) return;
    a.ativo = true;
    a.li.classList.add('arrastando');
    if (!a.li.querySelector('.deslizar-fundo')) a.li.insertAdjacentHTML('afterbegin', '<span class="deslizar-fundo" aria-hidden="true">✓ Marcar</span>');
    try { a.li.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
  }
  a.dx = Math.max(0, dx);
  a.li.style.setProperty('--dx', a.dx + 'px');
  a.li.classList.toggle('pronto', a.dx >= Math.min(120, a.li.offsetWidth * 0.35));
});
function soltarArraste(ev, cancelado) {
  const a = arraste;
  if (!a || ev.pointerId !== a.id) return;
  arraste = null;
  if (!a.ativo) return;
  suprimirClique = true;
  setTimeout(() => { suprimirClique = false; }, 400);
  a.li.classList.remove('arrastando');
  if (!cancelado && a.dx >= Math.min(120, a.li.offsetWidth * 0.35)) {
    a.li.style.setProperty('--dx', a.li.offsetWidth + 'px');
    setTimeout(() => acaoDeslizar(a.li.dataset.deslizar), 160);
  } else a.li.style.setProperty('--dx', '0px');
}
document.addEventListener('pointerup', (ev) => soltarArraste(ev, false));
document.addEventListener('pointercancel', (ev) => soltarArraste(ev, true));
document.addEventListener('click', (ev) => { if (suprimirClique && ev.target.closest('.deslizavel')) { ev.stopPropagation(); ev.preventDefault(); suprimirClique = false; } }, true);

/* ---------- Botão dos estados vazios: leva ao formulário certo ---------- */
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-vazio-ir]');
  if (!b) return;
  const [aba, sub, sel, extra] = b.dataset.vazioIr.split('|');
  if (aba) irPara(aba, sub || undefined);
  setTimeout(() => {
    if (extra) { const r = document.querySelector(`input[name="saude-tipo"][value="${extra}"]`); if (r && !r.checked) r.click(); }
    const el = sel && document.querySelector(sel);
    if (!el) return;
    const det = el.closest('details');
    if (det) det.open = true;
    if (el.tagName === 'BUTTON') { el.click(); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignora */ }
  }, 60);
});

/* Primeira pintura com as partes novas */
renderTudo();
