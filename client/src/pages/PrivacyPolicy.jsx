// Política de privacidade pública (sem login): mostrada para alunos, leads e qualquer visitante.
import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function PrivacyPolicy() {
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/public/privacy').then(setP).catch((e) => setErr(e.message));
  }, []);
  return (
    <div className="privacy-page">
      <div className="privacy-card">
        <h1>Política de privacidade</h1>
        {err && <div className="alert danger">{err}</div>}
        {!p && !err && <div className="empty">Carregando…</div>}
        {p && (
          <>
            <div className="muted small">{p.business} · versão {p.version}{p.contact ? ` · Encarregado (DPO): ${p.contact}` : ''}</div>
            <div className="privacy-text">
              {p.text.split('\n').map((line, i) => {
                const head = /^(\d+\.\s+[A-ZÀ-Ú(][A-ZÀ-Ú0-9 ()\-—,/]+|POLÍTICA DE PRIVACIDADE.*)$/.test(line.trim());
                return head ? <strong key={i} className="privacy-h">{line}</strong> : <span key={i}>{line}{'\n'}</span>;
              })}
            </div>
          </>
        )}
        <div style={{ marginTop: 18 }}><a href="/">← Voltar</a></div>
      </div>
    </div>
  );
}
