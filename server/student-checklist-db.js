// Tabela do checklist de documentos dos alunos (separada para não criar import circular com auth.js).
import { db } from './db.js';

export function migrateStudentChecklist() {
  db.exec(`CREATE TABLE IF NOT EXISTS student_checklist (
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    item TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 1,
    note TEXT,
    updated_by TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (student_id, item)
  )`);
}
