// CRM Grupo G3 — tabelas e dados de referência.
// Nenhum contato, venda ou conversa fictícia é criada: só as três empresas, as etapas padrão do funil
// e as automações (todas desligadas até alguém ligar).
import { db } from '../db.js';
import { COMPANY_DEFAULTS, CRM_BUSINESSES, DEFAULT_STAGES, AUTOMATIONS } from '../../shared/crm.js';

export function migrateCrm() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS crm_companies (
      key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short TEXT NOT NULL,
      segment TEXT,
      goal TEXT,
      colors TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 1,
      sort INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Cadastro central: uma pessoa existe uma vez só, mesmo que se relacione com mais de uma empresa.
    CREATE TABLE IF NOT EXISTS crm_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT,
      whatsapp TEXT,
      email TEXT COLLATE NOCASE,
      document TEXT,
      city TEXT,
      birth_date TEXT,
      consent_whatsapp INTEGER NOT NULL DEFAULT 0,
      consent_whatsapp_at TEXT,
      consent_source TEXT,
      consent_email INTEGER NOT NULL DEFAULT 0,
      anonymized_at TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_contacts_wa ON crm_contacts(whatsapp) WHERE whatsapp IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_crm_contacts_email ON crm_contacts(email);
    CREATE INDEX IF NOT EXISTS idx_crm_contacts_name ON crm_contacts(full_name);

    -- Relacionamento do contato com cada empresa (dados comerciais separados por empresa).
    CREATE TABLE IF NOT EXISTS crm_contact_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
      business TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'lead',
      source TEXT,
      entry_date TEXT NOT NULL DEFAULT (date('now','localtime')),
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      extra TEXT NOT NULL DEFAULT '{}',
      notes TEXT,
      next_activity TEXT,
      next_activity_date TEXT,
      last_interaction_at TEXT,
      reactivated_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (contact_id, business)
    );
    CREATE INDEX IF NOT EXISTS idx_crm_links_biz ON crm_contact_links(business, status);

    CREATE TABLE IF NOT EXISTS crm_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'aberta',
      position INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS idx_crm_stages_biz ON crm_stages(business, position);

    CREATE TABLE IF NOT EXISTS crm_deals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      stage_id INTEGER NOT NULL REFERENCES crm_stages(id),
      status TEXT NOT NULL DEFAULT 'aberta',
      value REAL NOT NULL DEFAULT 0,
      product TEXT,
      source TEXT,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      next_contact_date TEXT,
      expected_close_date TEXT,
      renewal_date TEXT,
      lost_reason TEXT,
      notes TEXT,
      extra TEXT NOT NULL DEFAULT '{}',
      proposal_at TEXT,
      won_at TEXT,
      lost_at TEXT,
      stage_changed_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_crm_deals_biz ON crm_deals(business, status, stage_id);
    CREATE INDEX IF NOT EXISTS idx_crm_deals_contact ON crm_deals(contact_id);

    -- Histórico de relacionamento (linha do tempo): anotações, ligações, mudanças de etapa, etc.
    CREATE TABLE IF NOT EXISTS crm_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
      deal_id INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      summary TEXT NOT NULL,
      user_id INTEGER,
      user_name TEXT,
      at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_crm_act_contact ON crm_activities(contact_id, id);
    CREATE INDEX IF NOT EXISTS idx_crm_act_deal ON crm_activities(deal_id, id);
    CREATE INDEX IF NOT EXISTS idx_crm_act_biz ON crm_activities(business, at);

    CREATE TABLE IF NOT EXISTS crm_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      title TEXT NOT NULL,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      due_at TEXT,
      priority TEXT NOT NULL DEFAULT 'media',
      status TEXT NOT NULL DEFAULT 'pendente',
      contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE CASCADE,
      deal_id INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
      notes TEXT,
      origin TEXT NOT NULL DEFAULT 'manual',
      dedupe_key TEXT UNIQUE,
      completed_at TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_crm_tasks_biz ON crm_tasks(business, status, due_at);

    CREATE TABLE IF NOT EXISTS crm_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      contact_id INTEGER NOT NULL REFERENCES crm_contacts(id) ON DELETE CASCADE,
      deal_id INTEGER REFERENCES crm_deals(id) ON DELETE SET NULL,
      type TEXT NOT NULL DEFAULT 'solicitacao',
      status TEXT NOT NULL DEFAULT 'aberto',
      subject TEXT NOT NULL,
      description TEXT,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      resolved_at TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- WhatsApp Business Platform (Cloud API): um número por empresa. Token e chave do app criptografados.
    CREATE TABLE IF NOT EXISTS crm_wa_accounts (
      business TEXT PRIMARY KEY,
      display_phone TEXT,
      waba_id TEXT,
      phone_number_id TEXT UNIQUE,
      token_enc TEXT,
      app_secret_enc TEXT,
      verify_token TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      auto_lead INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'nao_configurado',
      verified_name TEXT,
      quality_rating TEXT,
      last_error TEXT,
      last_validated_at TEXT,
      last_webhook_at TEXT,
      webhook_subscribed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS crm_wa_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      wa_id TEXT NOT NULL,
      contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'aberta',
      assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      unread INTEGER NOT NULL DEFAULT 0,
      profile_name TEXT,
      last_preview TEXT,
      last_message_at TEXT,
      last_inbound_at TEXT,
      last_outbound_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (business, wa_id)
    );
    CREATE INDEX IF NOT EXISTS idx_crm_conv_list ON crm_wa_conversations(business, last_message_at);
    CREATE TABLE IF NOT EXISTS crm_wa_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES crm_wa_conversations(id) ON DELETE CASCADE,
      business TEXT NOT NULL,
      direction TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      body TEXT,
      media_id TEXT,
      media_mime TEXT,
      media_name TEXT,
      media_file TEXT,
      template_name TEXT,
      wa_message_id TEXT UNIQUE,
      status TEXT NOT NULL,
      error TEXT,
      user_id INTEGER,
      at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_crm_msg_conv ON crm_wa_messages(conversation_id, id);
    CREATE TABLE IF NOT EXISTS crm_wa_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      name TEXT NOT NULL,
      language TEXT NOT NULL,
      category TEXT,
      status TEXT,
      components TEXT NOT NULL DEFAULT '[]',
      synced_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (business, name, language)
    );
    CREATE TABLE IF NOT EXISTS crm_quick_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      shortcut TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (business, shortcut)
    );

    CREATE TABLE IF NOT EXISTS crm_automations (
      business TEXT NOT NULL,
      kind TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      params TEXT NOT NULL DEFAULT '{}',
      last_run_at TEXT,
      PRIMARY KEY (business, kind)
    );
    CREATE TABLE IF NOT EXISTS crm_automation_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business TEXT NOT NULL,
      kind TEXT NOT NULL,
      summary TEXT NOT NULL,
      at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const ucols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!ucols.has('crm_profile')) db.exec('ALTER TABLE users ADD COLUMN crm_profile TEXT');
  seedCrm();
}

function seedCrm() {
  const insCo = db.prepare('INSERT OR IGNORE INTO crm_companies (key, name, short, segment, goal, colors, sort) VALUES (?, ?, ?, ?, ?, ?, ?)');
  CRM_BUSINESSES.forEach((k, i) => {
    const c = COMPANY_DEFAULTS[k];
    insCo.run(k, c.name, c.short, c.segment, c.goal, JSON.stringify(c.colors), i);
  });
  const hasStages = db.prepare('SELECT 1 FROM crm_stages WHERE business = ? LIMIT 1');
  const insStage = db.prepare('INSERT INTO crm_stages (business, name, kind, position) VALUES (?, ?, ?, ?)');
  const insAuto = db.prepare('INSERT OR IGNORE INTO crm_automations (business, kind, enabled, params) VALUES (?, ?, 0, ?)');
  const insWa = db.prepare("INSERT OR IGNORE INTO crm_wa_accounts (business, verify_token) VALUES (?, lower(hex(randomblob(18))))");
  for (const b of CRM_BUSINESSES) {
    if (!hasStages.get(b)) DEFAULT_STAGES.forEach(([name, kind], i) => insStage.run(b, name, kind, i));
    for (const a of AUTOMATIONS) insAuto.run(b, a.kind, JSON.stringify(Object.fromEntries(a.params.map((p) => [p.name, p.def]))));
    insWa.run(b);
  }
  // Um número pode atender mais de uma empresa (shares_with = empresa dona do número).
  // Padrão do grupo: número 1 só da Gika; número 2 da Game Soul, compartilhado com a GFIT.
  const wcols = new Set(db.prepare('PRAGMA table_info(crm_wa_accounts)').all().map((c) => c.name));
  if (!wcols.has('shares_with')) {
    db.exec('ALTER TABLE crm_wa_accounts ADD COLUMN shares_with TEXT');
    db.prepare("UPDATE crm_wa_accounts SET shares_with = 'gamesoul' WHERE business = 'gfit' AND phone_number_id IS NULL AND token_enc IS NULL").run();
  }
  // Robô de primeiro atendimento (menu de opções) por conector; estado do robô em cada conversa.
  if (!wcols.has('bot')) db.exec('ALTER TABLE crm_wa_accounts ADD COLUMN bot TEXT');
  const vcols = new Set(db.prepare('PRAGMA table_info(crm_wa_conversations)').all().map((c) => c.name));
  if (!vcols.has('bot_state')) db.exec('ALTER TABLE crm_wa_conversations ADD COLUMN bot_state TEXT');
  if (!vcols.has('bot_tries')) db.exec('ALTER TABLE crm_wa_conversations ADD COLUMN bot_tries INTEGER NOT NULL DEFAULT 0');
}
