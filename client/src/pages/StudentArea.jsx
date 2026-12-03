import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, optionLabel } from '@shared/schema.js';
import { api, br, num } from '../api.js';
import { Loading, Tabs, useLoad, useToast } from '../components/ui.jsx';
import { useAuth } from '../auth.js';

function CheckinForm({ onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ sessions_done: '', sessions_planned: '', effort: '', feedback: '', difficulties: '' });
  async function send(e) {
    e.preventDefault();
    try {
      await api('/me/checkins', { method: 'POST', body: f });
      toast('Check-in enviado.');
      setF({ sessions_done: '', sessions_planned: '', effort: '', feedback: '', difficulties: '' });
      onDone();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="card stack" onSubmit={send}>
      <h3>Enviar check-in semanal</h3>
      <div className="form-grid">
        <label className="field">Treinos realizados<input type="number" min="0" value={f.sessions_done} onChange={set('sessions_done')} /></label>
        <label className="field">Treinos planejados<input type="number" min="0" value={f.sessions_planned} onChange={set('sessions_planned')} /></label>
        <label className="field">Percepção de esforço (0 a 10)<input type="number" min="0" max="10" value={f.effort} onChange={set('effort')} /></label>
        <label className="field full">Como foi a semana?<textarea value={f.feedback} onChange={set('feedback')} /></label>
        <label className="field full">Dores, desconfortos ou dificuldades<textarea value={f.difficulties} onChange={set('difficulties')} /></label>
      </div>
      <div><button className="btn primary">Enviar</button></div>
    </form>
  );
}

export default function StudentArea() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState('treinos');
  const [rk, setRk] = useState(0);
  const state = useLoad(() => Promise.all([api('/me/profile'), api('/me/plans'), api('/me/assessments'), api('/me/checkins'), api('/me/documents')]), [rk]);
  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: 16 }}>
      <div className="spread" style={{ marginBottom: 16 }}>
        <div><div style={{ fontWeight: 700, letterSpacing: '0.06em', color: 'var(--brand)' }}>GIKA TREINADORA</div><div className="muted small">Área do aluno — {user.name}</div></div>
        <div className="row"><Link className="btn sm" to="/conta">Minha conta</Link><button className="btn sm" onClick={logout}>Sair</button></div>
      </div>
      <Loading state={state}>
        {([profile, plans, assessments, checkins, docs]) => (
          <>
            <div className="card" style={{ marginBottom: 16 }}>
              <strong>{profile.full_name}</strong>
              <div className="muted small">{optionLabel(CATEGORIES, profile.category)} · {profile.program_name || '—'} · desde {br(profile.start_date)}{profile.contract_end_date ? ` · ciclo até ${br(profile.contract_end_date)}` : ''}</div>
            </div>
            <Tabs tabs={[['treinos', 'Meus treinos'], ['checkin', 'Check-in'], ['avaliacoes', 'Avaliações'], ['documentos', 'Documentos']]} value={tab} onChange={setTab} />
            {tab === 'treinos' && (plans.length ? plans.map((p) => {
              const groups = new Map();
              for (const it of p.items) {
                const k = `Semana ${it.week || 1} · ${it.day_label || ''}`;
                if (!groups.has(k)) groups.set(k, []);
                groups.get(k).push(it);
              }
              return (
                <div key={p.id} className="stack" style={{ marginBottom: 20 }}>
                  <div><h2 style={{ margin: 0 }}>{p.name}</h2><div className="muted small">{p.phase && `Fase ${p.phase} · `}{br(p.start_date)} a {br(p.end_date)}</div>{p.notes && <div className="pre small">{p.notes}</div>}</div>
                  {[...groups.entries()].map(([k, list]) => (
                    <div key={k} className="card flush">
                      <div style={{ padding: '10px 14px', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>{k}</div>
                      <div className="table-wrap"><table className="table">
                        <thead><tr><th>Exercício</th><th>Séries</th><th>Reps</th><th>Carga</th><th>Intervalo</th><th>Obs.</th></tr></thead>
                        <tbody>{list.map((it, i) => (
                          <tr key={i}><td><strong>{it.name}</strong>{it.video_url && <div><a className="small" href={it.video_url} target="_blank" rel="noreferrer">Ver vídeo</a></div>}</td><td>{it.sets || '—'}</td><td>{it.reps || '—'}</td><td>{it.load || '—'}</td><td>{it.rest || '—'}</td><td className="small muted">{it.notes}</td></tr>
                        ))}</tbody>
                      </table></div>
                    </div>
                  ))}
                </div>
              );
            }) : <div className="card empty">Nenhum treino liberado no momento.</div>)}
            {tab === 'checkin' && (
              <div className="stack">
                <CheckinForm onDone={() => setRk((x) => x + 1)} />
                <div className="card"><h3>Check-ins enviados</h3>
                  <ul className="plist">{checkins.map((c) => <li key={c.id}><span>{br(c.date)} — {c.sessions_done ?? '—'} treino(s)</span><span className="muted small">{c.status === 'pendente' ? 'Aguardando análise' : 'Analisado'}</span></li>)}</ul>
                </div>
              </div>
            )}
            {tab === 'avaliacoes' && (
              <div className="stack">
                {assessments.map((a) => (
                  <div key={a.id} className="card">
                    <h3>{br(a.date)} — {a.type === 'inicial' ? 'Avaliação inicial' : 'Reavaliação'}</h3>
                    <ul className="plist">{a.metrics.map((m, i) => <li key={i}><span>{m.name}{m.side ? ` (${m.side})` : ''}</span><strong>{num(m.value)} {m.unit}</strong></li>)}</ul>
                    {a.next_reassessment && <div className="small muted">Próxima reavaliação: {br(a.next_reassessment)}</div>}
                  </div>
                ))}
                {!assessments.length && <div className="card empty">Nenhuma avaliação registrada.</div>}
              </div>
            )}
            {tab === 'documentos' && (
              <div className="card">
                <ul className="plist">{docs.map((d) => <li key={d.id}><span>{d.title}</span><a href={`/api/me/documents/${d.id}/file`}>Baixar</a></li>)}</ul>
                {!docs.length && <div className="muted">Nenhum documento compartilhado.</div>}
              </div>
            )}
          </>
        )}
      </Loading>
    </div>
  );
}
