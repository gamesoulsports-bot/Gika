// Aba "Onboarding de clientes" do Onboarding: a régua de e-mails de cada empresa, do cadastro até a recompra/renovação.
import { useState } from 'react';
import { data } from '../api.js';
import { useAuth, can } from '../auth.js';
import { EntityForm, Loading, useLoad, useToast } from '../components/ui.jsx';
import { CLIENT_EMAIL_INFO } from '@shared/client-emails.js';

const NAMES = { gika: 'Gika Treinadora', gfit: 'GFIT Trainer', gamesoul: 'Game Soul Sports' };

// Destaca as variáveis {{nome}} no texto.
const withVars = (text) => String(text || '').split(/(\{\{[a-z_]+\}\})/g).map((part, i) => (/^\{\{[a-z_]+\}\}$/.test(part) ? <code key={i} className="ce-var">{part}</code> : part));

export default function ClientEmails({ biz }) {
  const { user } = useAuth();
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [open, setOpen] = useState(null);
  const [aud, setAud] = useState('treinador');
  const state = useLoad(() => (NAMES[biz] ? data.list('client_emails', { business: biz }) : Promise.resolve([])), [biz]);
  const info = CLIENT_EMAIL_INFO[biz];
  const mayEdit = can(user, 'onboarding', 'editar');

  if (!NAMES[biz]) {
    return <div className="card empty">Escolha uma empresa acima (Gika Treinadora, GFIT Trainer ou Game Soul Sports) para ver a régua de e-mails dos clientes dela.</div>;
  }
  const copy = async (e) => {
    try {
      await navigator.clipboard.writeText(`Assunto: ${e.subject}\n\n${e.body}`);
      toast('E-mail copiado.');
    } catch {
      toast('Não foi possível copiar.', 'error');
    }
  };

  return (
    <Loading state={state}>
      {(rows) => {
        const hasAud = rows.some((r) => r.audience && r.audience !== 'todos');
        const list = [...rows].filter((r) => !hasAud || r.audience === aud || r.audience === 'todos').sort((a, b) => (a.step || 0) - (b.step || 0));
        return (
          <div className="stack">
            <div className="card">
              <div className="spread">
                <div>
                  <h2 style={{ margin: 0 }}>✉️ Régua de e-mails — {NAMES[biz]}</h2>
                  <p className="muted small" style={{ margin: '4px 0 0' }}>{info?.intro}</p>
                </div>
                {mayEdit && <button className="btn sm primary" onClick={() => setEdit({ business: biz, step: list.length + 1, audience: hasAud ? aud : undefined })}>+ Novo e-mail</button>}
              </div>
              {hasAud && (
                <div className="seg" style={{ marginTop: 10 }}>
                  <button className={aud === 'treinador' ? 'on' : ''} onClick={() => setAud('treinador')}>🏋️ Fluxo do treinador</button>
                  <button className={aud === 'aluno' ? 'on' : ''} onClick={() => setAud('aluno')}>📱 Fluxo do aluno</button>
                </div>
              )}
              {list.length ? (
                <table className="table" style={{ marginTop: 12 }}>
                  <thead><tr><th>#</th><th>Fase</th><th>Quando disparar</th><th>Objetivo</th><th></th></tr></thead>
                  <tbody>
                    {list.map((e) => (
                      <tr key={e.id} className={e.active ? '' : 'muted'}>
                        <td>{e.step}</td>
                        <td><strong>{e.phase}</strong>{!e.active && <span className="badge" style={{ marginLeft: 6 }}>pausado</span>}</td>
                        <td>{e.trigger_when}</td>
                        <td>{e.goal}</td>
                        <td className="nowrap"><a href={`#ce-${e.id}`} onClick={() => setOpen(e.id)}>ver e-mail ↓</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <div className="empty">Nenhum e-mail cadastrado para {NAMES[biz]}.</div>}
              {info && (
                <div className="ce-meta small">
                  <div><strong>Variáveis:</strong> {info.variables.map((v) => <code key={v} className="ce-var">{`{{${v}}}`}</code>)}</div>
                  <div><strong>Assinatura padrão:</strong> {info.signature}</div>
                </div>
              )}
            </div>

            <h2 style={{ margin: '8px 0 0' }}>E-mails por fase</h2>
            {list.map((e) => (
              <div key={e.id} id={`ce-${e.id}`} className={`card ce-card ${open === e.id ? 'hl' : ''}`}>
                <div className="spread">
                  <h3 style={{ margin: 0 }}>{e.step}. {e.phase}</h3>
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn sm" onClick={() => copy(e)}>📋 Copiar</button>
                    {mayEdit && <button className="btn sm" onClick={() => setEdit(e)}>✎ Editar</button>}
                  </div>
                </div>
                <div className="small muted" style={{ margin: '4px 0 10px' }}>{e.trigger_when}{e.goal ? ` · ${e.goal}` : ''}</div>
                <div className="ce-subject"><strong>Assunto:</strong> {withVars(e.subject)}</div>
                <div className="ce-body">{withVars(e.body)}</div>
              </div>
            ))}

            {edit && (
              <EntityForm entity="client_emails" initial={edit.id ? edit : null} fixed={edit.id ? {} : { business: edit.business, step: edit.step, ...(edit.audience ? { audience: edit.audience } : {}) }}
                onClose={() => setEdit(null)} onSaved={() => { setEdit(null); state.reload(); }} onDeleted={() => { setEdit(null); state.reload(); }} />
            )}
          </div>
        );
      }}
    </Loading>
  );
}
