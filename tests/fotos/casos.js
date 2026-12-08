'use strict';
// Documentos base (renderizados no Chromium como "fotos") e o que cada leitor deve achar nelas.
// Os valores esperados são o que está escrito no documento, não o que o leitor devolve.

const PAPEL = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; background: #fbfaf5; }
  .folha { width: 760px; padding: 36px 44px; box-sizing: border-box; color: #111; background: #fdfcf8; }
  .mono { font-family: "DejaVu Sans Mono", "Liberation Mono", monospace; font-size: 22px; line-height: 1.5; white-space: pre; }
  .sans { font-family: "DejaVu Sans", "Liberation Sans", Arial, sans-serif; font-size: 26px; line-height: 1.45; }
  h1 { font: bold 30px "DejaVu Sans", Arial, sans-serif; margin: 0 0 10px; }
</style></head><body><div class="folha">`;
const FIM = `</div></body></html>`;

const HTML = {
  nota: PAPEL + `<div class="mono">PETZ COMERCIO DE PRODUTOS PARA ANIMAIS LTDA
CNPJ 00.000.000/0001-00
CUPOM FISCAL  Nº 004512
15/03/2025 14:32

RACAO GOLDEN ADULTO 15KG      1 UN    189,90
PETISCO OSSO PALITO           2 UN     24,00
--------------------------------------------
TOTAL R$                              213,90
DINHEIRO                              250,00
TROCO                                  36,10
</div>` + FIM,

  carteira: PAPEL + `<h1>CARTEIRA DE VACINAÇÃO</h1><div class="sans">Nome: Thor &nbsp;&nbsp; Espécie: Cão
<br><br>Vacina ............... Data ........ Próxima
<br>V10 (polivalente) ..... 12/03/2025 .... 12/03/2026
<br>Antirrábica ........... 10/04/2025 .... 10/04/2026
<br>Gripe canina (tosse) .. 05/05/2025 .... 05/05/2026
</div>` + FIM,

  embalagem: PAPEL + `<h1>PREMIER GOLDEN</h1><div class="sans">Ração Super Premium para Cães Adultos Raças Médias
<br><br>Peso líquido: 15 kg
<br>Garantia (mínimo): proteína bruta 24%, extrato etéreo 12%, umidade 10%
<br>Energia metabolizável: 3.650 kcal/kg
<br>Validade: 12/2027
</div>` + FIM,

  receita: PAPEL + `<h1>RECEITA VETERINÁRIA</h1><div class="sans">Paciente: Thor &nbsp;&nbsp; Espécie: Cão
<br><br>Rp.: Amoxicilina 250 mg
<br>Sig.: 1 comprimido a cada 12 horas, por 7 dias
<br><br>Dr(a). Ana Souza &nbsp; CRMV-SP 12345
<br>15/03/2025
</div>` + FIM,
};

// Condições de foto: cada uma aplica um defeito comum de foto de celular.
const CONDICOES = ['normal', 'escura', 'borrada', 'reduzida', 'inclinada'];
const ROTACOES = [0, 90, 180, 270];

// Os 4 leitores de foto e as checagens de cada um (nomes = funções/elementos reais do app).
const LEITORES = {
  nota: {
    html: HTML.nota,
    entrada: '#nota-galeria',
    lerNoApp: async (page) => page.waitForFunction(
      () => !lendoNota && (leituraNota !== null || !!document.querySelector('#nota-status .erro-leitura')),
      null, { timeout: 240000 }),
    preparar: null,
    resultado: async (page) => page.evaluate(() => leituraNota),
    checar: (r) => {
      const erros = [];
      if (!r) return ['nenhum resultado'];
      if (r.total !== 213.9) erros.push(`total ${r.total} (esperado 213.9)`);
      if (r.data !== '2025-03-15') erros.push(`data ${r.data} (esperado 2025-03-15)`);
      if (!/petz/i.test(r.loja || '')) erros.push(`loja "${r.loja}" (esperado Petz)`);
      if (!r.racaoItem || r.racaoItem.kg !== 15) erros.push(`ração 15 kg não achada (${JSON.stringify(r.racaoItem)})`);
      if (!(r.itens || []).length) erros.push('nenhum item');
      return erros;
    },
  },

  carteira: {
    html: HTML.carteira,
    entrada: '#carteira-galeria',
    preparar: async (page) => page.evaluate(() => {
      estado.pets.push({ id: 'teste-thor', nome: 'Thor', especie: 'cao', raca: '', sexo: 'M', castrado: true,
        nascimento: '2023-01-10', nascAprox: false, foto: '', icone: '', cor: '', porte: 'm' });
      estado.petAtual = 'teste-thor';
    }),
    lerNoApp: async (page) => page.waitForFunction(
      () => !lendoCarteira && (leituraCarteira !== null || !!document.querySelector('#carteira-status .erro-leitura')),
      null, { timeout: 240000 }),
    resultado: async (page) => page.evaluate(() => leituraCarteira),
    checar: (itens) => {
      const erros = [];
      if (!Array.isArray(itens)) return ['sem lista de vacinas'];
      if (!itens.some((i) => i.cat === 'raiva' && i.data === '2025-04-10')) erros.push('antirrábica 10/04/2025 não achada');
      if (!itens.some((i) => i.data === '2025-03-12')) erros.push('V10 12/03/2025 não achada');
      return erros;
    },
  },

  embalagem: {
    html: HTML.embalagem,
    entrada: '#embalagem-galeria',
    preparar: null,
    lerNoApp: async (page) => page.evaluate(() => lerEmbalagem()),
    resultado: async (page) => page.evaluate(() => leituraEmb),
    checar: (l) => {
      const erros = [];
      if (!l) return ['nenhum resultado'];
      if (l.pesoKg !== 15) erros.push(`peso ${l.pesoKg} (esperado 15)`);
      if (l.kcalKg !== 3650) erros.push(`kcal/kg ${l.kcalKg} (esperado 3650)`);
      if (l.validade !== '2027-12-31') erros.push(`validade ${l.validade} (esperado 2027-12-31)`);
      if (!(l.marcas || []).some((m) => /premier/i.test(m))) erros.push(`marca não achada (${JSON.stringify(l.marcas)})`);
      return erros;
    },
  },

  receita: {
    html: HTML.receita,
    entrada: null, // lida direto com lerFotoDocumento (mesmo caminho dos botões de receita e exame)
    preparar: null,
    lerNoApp: null,
    resultado: null,
    lerDireto: async (page, b64) => page.evaluate(async (dados) => {
      const blob = await (await fetch('data:image/jpeg;base64,' + dados)).blob();
      const texto = await lerFotoDocumento(new File([blob], 'receita.jpg', { type: 'image/jpeg' }), () => {});
      return { texto, itens: extrairReceita(texto) };
    }, b64),
    checar: (r) => {
      const erros = [];
      if (!r || !r.texto) return ['nenhum texto lido'];
      const item = (r.itens || []).find((i) => /amoxicilina/i.test(i.nome));
      if (!item) return [`amoxicilina não achada (${JSON.stringify(r.itens)})`];
      if (item.intervalo !== 12) erros.push(`intervalo ${item.intervalo} (esperado 12 h)`);
      if (item.dias !== 7) erros.push(`dias ${item.dias} (esperado 7)`);
      return erros;
    },
  },
};

module.exports = { LEITORES, CONDICOES, ROTACOES };
