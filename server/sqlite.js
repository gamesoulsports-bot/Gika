// Abre bancos SQLite com better-sqlite3. Alguns servidores de hospedagem têm uma
// glibc antiga demais para o binário pré-compilado do pacote; nesse caso usa a cópia
// compilada para glibc 2.17 que fica em server/native (mesma versão 13.2.0, Node-API).
import BetterSqlite from 'better-sqlite3';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FALLBACK = fileURLToPath(new URL('./native/better_sqlite3-glibc217-x64.node', import.meta.url));
let nativeBinding;
try {
  new BetterSqlite(':memory:').close();
} catch (err) {
  if (process.platform !== 'linux' || process.arch !== 'x64' || !fs.existsSync(FALLBACK)) throw err;
  nativeBinding = FALLBACK;
  new BetterSqlite(':memory:', { nativeBinding }).close();
  console.warn('[sqlite] binário padrão indisponível nesta máquina; usando server/native (glibc 2.17).');
}

export default function Database(file, options = {}) {
  return new BetterSqlite(file, nativeBinding ? { ...options, nativeBinding } : options);
}
