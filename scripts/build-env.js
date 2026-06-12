const fs   = require('fs');
const path = require('path');

const url   = process.env.SUPABASE_URL;
const key   = process.env.SUPABASE_KEY;
const uid   = process.env.USER_ID   || '';
const nome  = process.env.USER_NOME || '';

if (!url || !key) {
  console.error('[build-env] SUPABASE_URL e SUPABASE_KEY são obrigatórios.');
  process.exit(1);
}

const content = `window.__SUPABASE_URL = '${url}';
window.__SUPABASE_KEY = '${key}';
window.__USER_ID      = '${uid}';
window.__USER_NOME    = '${nome}';
`;

const dest = path.join(__dirname, '..', 'public', 'env.js');
fs.writeFileSync(dest, content, 'utf8');
console.log('[build-env] public/env.js gerado com sucesso.');