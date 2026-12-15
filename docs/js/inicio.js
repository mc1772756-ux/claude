'use strict';
/* Diário do Pet — abre os dados guardados no IndexedDB e só então carrega o resto do app.
   Os dados ficam no banco "diario-pet-dados", um registro por coleção (pets, pesos, saude...)
   mais "meta" (pet aberto, lápides da sincronização). Assim não há o limite de ~5 MB do
   localStorage e cada mudança regrava só a coleção que mudou.
   Se o IndexedDB não abrir (navegador antigo ou bloqueado), o app segue no localStorage. */
const BANCO = (() => {
  const NOME = 'diario-pet-dados', LOJA = 'estado';
  let conexao = null;
  function abrir() {
    if (conexao) return conexao;
    conexao = new Promise((ok, falha) => {
      if (!('indexedDB' in window)) { falha(new Error('sem indexedDB')); return; }
      let req;
      try { req = indexedDB.open(NOME, 1); } catch (e) { falha(e); return; }
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(LOJA)) req.result.createObjectStore(LOJA); };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        ok(db);
      };
      req.onerror = () => falha(req.error || new Error('indexedDB'));
      req.onblocked = () => falha(new Error('indexedDB bloqueado'));
    });
    conexao.catch(() => { conexao = null; });
    return conexao;
  }
  // Tudo o que está guardado: { chave: texto JSON }
  async function lerTudo() {
    const db = await abrir();
    return new Promise((ok, falha) => {
      const tx = db.transaction(LOJA, 'readonly');
      const loja = tx.objectStore(LOJA);
      const out = {};
      const cur = loja.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) { out[c.key] = c.value; c.continue(); } else ok(out);
      };
      cur.onerror = () => falha(cur.error);
      tx.onabort = () => falha(tx.error || new Error('leitura'));
    });
  }
  // Grava várias chaves numa transação só (tudo ou nada)
  async function gravar(entradas) {
    const db = await abrir();
    return new Promise((ok, falha) => {
      const tx = db.transaction(LOJA, 'readwrite');
      const loja = tx.objectStore(LOJA);
      for (const [k, v] of Object.entries(entradas)) loja.put(v, k);
      tx.oncomplete = () => ok();
      tx.onabort = tx.onerror = () => falha(tx.error || new Error('gravação'));
    });
  }
  return { abrir, lerTudo, gravar };
})();

// null: o banco não abriu (usar localStorage); {}: banco aberto e vazio (primeira vez ou migração)
let DADOS_INICIAIS = null;

(function iniciar() {
  const SCRIPTS = ['icones', 'dados', 'vacinas', 'leitor-carteira', 'cuidados', 'nutricao', 'leitor-embalagem', 'leitor-nota',
    'diario', 'app', 'sincronizacao', 'lembretes-padroes', 'novidades', 'extras', 'leitor-documentos', 'registro-rapido', 'busca', 'animacoes', 'sons'];
  let foi = false;
  function carregarScripts() {
    if (foi) return;
    foi = true;
    // async = false: executam na ordem da lista, como as tags <script> de antes
    for (const nome of SCRIPTS) {
      const s = document.createElement('script');
      s.src = `js/${nome}.js`;
      s.async = false;
      document.body.appendChild(s);
    }
  }
  // Banco travado (raro): segue sem ele depois de 6 s
  const prazo = setTimeout(carregarScripts, 6000);
  BANCO.lerTudo()
    .then((d) => { if (!foi) DADOS_INICIAIS = d; })
    .catch((e) => console.warn('IndexedDB indisponível, usando localStorage', e))
    .finally(() => { clearTimeout(prazo); carregarScripts(); });
})();
