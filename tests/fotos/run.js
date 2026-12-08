'use strict';
/*
 * Testes dos leitores de foto (nota, carteira, embalagem, receita/exame) com o OCR real do app,
 * no Chromium. Cada leitor tem 20 casos: 4 rotações × 5 condições de foto.
 *
 *   node tests/fotos/run.js                 # todos os leitores
 *   node tests/fotos/run.js nota carteira   # só alguns
 *   FALHAS=/caminho node tests/fotos/run.js # salva as fotos que falharam
 *
 * Precisa do Playwright e do Chromium instalados (o caminho padrão é /opt/pw-browsers/chromium).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { LEITORES, CONDICOES, ROTACOES } = require('./casos');

const DOCS = path.resolve(__dirname, '..', '..', 'docs');
const CHROMIUM = process.env.CHROMIUM || '/opt/pw-browsers/chromium';
const FALHAS = process.env.FALHAS || '';
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
};

function servir() {
  return new Promise((ok) => {
    const srv = http.createServer((req, res) => {
      let arq = path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (arq.endsWith(path.sep) || !path.extname(arq)) arq = path.join(arq, 'index.html');
      if (!arq.startsWith(DOCS)) { res.writeHead(403).end(); return; }
      fs.readFile(arq, (e, dados) => {
        if (e) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' });
        res.end(dados);
      });
    });
    srv.listen(0, '127.0.0.1', () => ok(srv));
  });
}

// Desenha a "foto" girada e com o defeito da condição, dentro do navegador (canvas).
function desenharVariante({ png, rot, cond }) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => {
      const escala = cond === 'reduzida' ? 0.7 : 1;
      const cw = Math.round(img.width * escala), ch = Math.round(img.height * escala);
      const troca = rot === 90 || rot === 270;
      const c = document.createElement('canvas');
      c.width = troca ? ch : cw; c.height = troca ? cw : ch;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#6d6b66'; // mesa atrás do papel
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.save();
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(rot * Math.PI / 180);
      if (cond === 'inclinada') ctx.rotate(4 * Math.PI / 180);
      ctx.filter = cond === 'escura' ? 'brightness(0.6) contrast(0.8)' : cond === 'borrada' ? 'blur(1.3px)' : 'none';
      ctx.drawImage(img, -cw / 2, -ch / 2, cw, ch);
      ctx.restore();
      ok(c.toDataURL('image/jpeg', 0.9).split(',')[1]);
    };
    img.onerror = () => falha(new Error('imagem base'));
    img.src = 'data:image/png;base64,' + png;
  });
}

async function renderizarBase(gen, html) {
  await gen.setContent(html, { waitUntil: 'load' });
  await gen.evaluate(() => document.fonts.ready);
  return (await gen.locator('.folha').screenshot({ type: 'png' })).toString('base64');
}

async function executar(browser, base, leitor, nome, jpegB64, servidor) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const page = await ctx.newPage();
  const errosPagina = [];
  page.on('pageerror', (e) => errosPagina.push(e.message));
  const t0 = Date.now();
  try {
    await page.goto(`http://127.0.0.1:${servidor.address().port}/index.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof lerNota === 'function' && typeof lerEmbalagem === 'function' && typeof lerFotoDocumento === 'function', null, { timeout: 90000 });
    if (leitor.preparar) await leitor.preparar(page);
    let r, erros;
    if (leitor.lerDireto) {
      r = await leitor.lerDireto(page, jpegB64);
      erros = leitor.checar(r);
    } else {
      await page.setInputFiles(leitor.entrada, { name: `${nome}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(jpegB64, 'base64') });
      if (leitor.entrada === '#embalagem-galeria') await page.waitForFunction(() => fotosEmb.length > 0);
      await Promise.race([
        leitor.lerNoApp(page),
        new Promise((_, falha) => setTimeout(() => falha(new Error('tempo esgotado')), 240000)),
      ]);
      r = await leitor.resultado(page);
      erros = leitor.checar(r);
    }
    if (errosPagina.length) erros.push('erro na página: ' + errosPagina[0]);
    return { ok: erros.length === 0, erros, segundos: (Date.now() - t0) / 1000 };
  } catch (e) {
    return { ok: false, erros: ['exceção: ' + e.message], segundos: (Date.now() - t0) / 1000 };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const pedidos = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const leitores = Object.keys(LEITORES).filter((k) => !pedidos.length || pedidos.includes(k));
  const servidor = await servir();
  const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--no-sandbox'] });
  const gen = await (await browser.newContext()).newPage();
  const resumo = {};
  try {
    for (const nome of leitores) {
      const leitor = LEITORES[nome];
      const base = await renderizarBase(gen, leitor.html);
      resumo[nome] = { ok: 0, total: 0, sequencia: 0, melhorSequencia: 0, falhas: [] };
      let n = 0;
      for (const rot of ROTACOES) {
        for (const cond of CONDICOES) {
          n++;
          const id = `${nome} ${String(n).padStart(2, '0')} (rot ${rot}°, ${cond})`;
          const b64 = await gen.evaluate(desenharVariante, { png: base, rot, cond });
          const res = await executar(browser, base, leitor, `${nome}-${n}`, b64, servidor);
          const s = resumo[nome];
          s.total++;
          if (res.ok) { s.ok++; s.sequencia++; s.melhorSequencia = Math.max(s.melhorSequencia, s.sequencia); }
          else {
            s.sequencia = 0;
            s.falhas.push(id);
            if (FALHAS) {
              fs.mkdirSync(FALHAS, { recursive: true });
              fs.writeFileSync(path.join(FALHAS, `${nome}-${n}.jpg`), Buffer.from(b64, 'base64'));
            }
          }
          console.log(`${res.ok ? 'OK   ' : 'FALHA'} ${id} ${res.segundos.toFixed(1)}s${res.ok ? '' : ' — ' + res.erros.join('; ')}`);
        }
      }
    }
  } finally {
    await browser.close();
    servidor.close();
  }
  console.log('\nRESUMO');
  for (const [nome, s] of Object.entries(resumo)) {
    console.log(`${nome}: ${s.ok}/${s.total} ok · maior sequência sem erro: ${s.melhorSequencia}`);
  }
  const falhou = Object.values(resumo).some((s) => s.ok !== s.total);
  process.exit(falhou ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
