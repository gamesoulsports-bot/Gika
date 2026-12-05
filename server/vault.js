import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from './db.js';

// Cofre de acessos: as senhas ficam criptografadas (AES-256-GCM) no banco.
// A chave fica fora do banco (variável VAULT_KEY ou arquivo DATA_DIR/.vault_key),
// então uma cópia do banco/backup sozinha não revela as senhas.
let key;
function getKey() {
  if (key) return key;
  if (process.env.VAULT_KEY) {
    key = crypto.createHash('sha256').update(process.env.VAULT_KEY).digest();
    return key;
  }
  const file = path.join(DATA_DIR, '.vault_key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  key = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'base64');
  return key;
}

export function encrypt(text) {
  if (text == null || text === '') return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}

export function decrypt(payload) {
  if (!payload) return '';
  const [v, iv, tag, enc] = payload.split(':');
  if (v !== 'v1') throw new Error('Formato inválido');
  const d = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
}

export function migrateVault() {
  db.exec(`CREATE TABLE IF NOT EXISTS vault (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business TEXT NOT NULL DEFAULT 'grupo',
    area TEXT,
    title TEXT NOT NULL,
    login TEXT,
    url TEXT,
    secret_enc TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
}

export function addVaultEntry({ business = 'grupo', area = null, title, login = null, url = null, secret = null, notes = null }) {
  const info = db
    .prepare('INSERT INTO vault (business, area, title, login, url, secret_enc, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(business, area, title, login, url, encrypt(secret), notes);
  return info.lastInsertRowid;
}
