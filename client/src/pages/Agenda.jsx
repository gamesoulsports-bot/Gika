import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EVENT_TYPES, BUSINESSES, optionLabel } from '@shared/schema.js';
import { api, data, br, brDateTime, todayStr, addDays } from '../api.js';
import { EntityForm, Loading, Modal, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';
import { useBusiness } from '../components/office.jsx';

const DOW = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const mondayOf = (s) => {
  const d = new Date(s + 'T12:00:00');
  return addDays(s, -((d.getDay() + 6) % 7));
};
const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function range(view, cursor) {
  if (view === 'dia') return { from: cursor, to: cursor, days: [cursor] };
  if (view === 'semana') {
    const from = mondayOf(cursor);
    return { from, to: addDays(from, 6), days: Array.from({ length: 7 }, (_, i) => addDays(from, i)) };
  }
  const first = cursor.slice(0, 8) + '01';
  const from = mondayOf(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  return { from, to: days[41], days };
}

function EventChip({ e, onClick }) {
  const late = !e.feed_id && e.status === 'pendente' && e.start_at < nowLocal();
  return (
    <button className={`ev ${e.feed_id ? 'ext' : ''} ${late ? 'late' : ''} ${!e.feed_id && e.status !== 'pendente' ? 'done' : ''}`} onClick={(ev) => { ev.stopPropagation(); onClick(e); }} title={e.title}>
      {e.start_at.slice(11, 16)} {e.title}
    </button>
  );
}

function EventModal({ ev, onClose, onEdit, onChanged }) {
  const toast = useToast();
  async function set(status) {
    try {
      await data.update('events', ev.id, { status });
      onChanged();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  if (ev.feed_id)
    return (
      <Modal title={ev.title} onClose={onClose} footer={<button className="btn" onClick={onClose}>Fechar</button>}>
        <div className="stack" style={{ gap: 6 }}>
          <div>{br(ev.start_at)} {ev.start_at.slice(11, 16)}{ev.end_at ? `–${ev.end_at.slice(11, 16)}` : ''}</div>
          {ev.notes && <div className="pre muted">{ev.notes}</div>}
          <div className="alert">Este compromisso vem do Google Agenda. Para alterar ou excluir, faça no Google: a sincronização atualiza aqui em até 15 minutos.</div>
        </div>
      </Modal>
    );
  return (
    <Modal title={ev.title} onClose={onClose} footer={
      <>
        {ev.status === 'pendente' && <button className="btn" onClick={() => set('cancelado')}>Cancelar compromisso</button>}
        {ev.status !== 'pendente' && <button className="btn" onClick={() => set('pendente')}>Reabrir</button>}
        <button className="btn" onClick={onEdit}>Editar</button>
        {ev.status === 'pendente' && <button className="btn primary" onClick={() => set('concluido')}>Marcar como concluído</button>}
      </>
    }>
      <div className="stack" style={{ gap: 6 }}>
        <div>{optionLabel(EVENT_TYPES, ev.type)} · {br(ev.start_at)} {ev.start_at.slice(11, 16)}{ev.end_at ? `–${ev.end_at.slice(11, 16)}` : ''}</div>
        {ev.student_name && <div>Aluno: {ev.student_name}</div>}
        {ev.lead_name && <div>Lead: {ev.lead_name}</div>}
        {ev.notes && <div className="pre muted">{ev.notes}</div>}
      </div>
    </Modal>
  );
}

function GoogleModal({ onClose, onChanged }) {
  const toast = useToast();
  const st = useLoad(() => api('/calendar'), []);
  const [form, setForm] = useState({ name: 'Google Agenda', url: '', business: 'grupo' });
  const [busy, setBusy] = useState(false);
  const run = async (fn, ok) => {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) toast(typeof ok === 'function' ? ok(r) : ok);
      st.reload();
      onChanged();
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Link copiado.'));
  return (
    <Modal wide title="Conectar com o Google Agenda" onClose={onClose} footer={<button className="btn" onClick={onClose}>Fechar</button>}>
      <Loading state={st}>
        {(d) => (
          <div className="stack">
            <section className="stack" style={{ gap: 8 }}>
              <h3 style={{ margin: 0 }}>1. Ver a agenda do sistema no Google</h3>
              <div className="muted small">Seus compromissos do sistema aparecem no Google Agenda (celular e computador). O Google atualiza esse tipo de agenda sozinho, normalmente a cada algumas horas.</div>
              {d.feedUrl ? (
                <>
                  <div className="row">
                    <input readOnly value={d.feedUrl} onFocus={(e) => e.target.select()} style={{ flex: 1, minWidth: 220 }} />
                    <button className="btn primary" onClick={() => copy(d.feedUrl)}>Copiar link</button>
                  </div>
                  <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
                    <li>Abra o <a href="https://calendar.google.com/calendar/r/settings/addbyurl" target="_blank" rel="noreferrer">Google Agenda no computador → Outras agendas → + → Do URL</a>.</li>
                    <li>Cole o link e clique em <strong>Adicionar agenda</strong>.</li>
                  </ol>
                  <div className="row">
                    <button className="btn sm" disabled={busy} onClick={() => confirm('O link atual deixará de funcionar. Gerar um novo?') && run(() => api('/calendar/token', { method: 'POST' }), 'Novo link gerado. Atualize no Google.')}>Gerar novo link</button>
                    <button className="btn sm" disabled={busy} onClick={() => confirm('Desativar o link? O Google deixará de receber os compromissos.') && run(() => api('/calendar/token', { method: 'DELETE' }), 'Link desativado.')}>Desativar link</button>
                  </div>
                  <div className="muted small">O link é pessoal e secreto: quem tiver o link vê títulos e horários dos compromissos. Não compartilhe.</div>
                </>
              ) : (
                <button className="btn primary" disabled={busy} onClick={() => run(() => api('/calendar/token', { method: 'POST' }))}>Gerar link para o Google Agenda</button>
              )}
            </section>
            <hr />
            <section className="stack" style={{ gap: 8 }}>
              <h3 style={{ margin: 0 }}>2. Trazer o Google Agenda para o sistema</h3>
              <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
                <li>No Google Agenda (computador), passe o mouse na sua agenda → ⋮ → <strong>Configurações e compartilhamento</strong>.</li>
                <li>Em <strong>Integrar agenda</strong>, copie o <strong>Endereço secreto no formato iCal</strong> e cole abaixo.</li>
              </ol>
              <div className="grid g3">
                <label>Nome<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                <label>Empresa<select value={form.business} onChange={(e) => setForm({ ...form, business: e.target.value })}>{BUSINESSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label>Endereço secreto iCal<input value={form.url} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" onChange={(e) => setForm({ ...form, url: e.target.value })} /></label>
              </div>
              <div><button className="btn primary" disabled={busy || !form.url} onClick={() => run(() => api('/calendar/feeds', { method: 'POST', body: form }), (r) => `Agenda conectada: ${r.total} compromissos importados.`).then((ok) => ok && setForm({ ...form, url: '' }))}>{busy ? 'Conectando…' : 'Conectar agenda'}</button></div>
              {d.feeds.length > 0 && (
                <table className="table">
                  <thead><tr><th>Agenda</th><th>Empresa</th><th>Compromissos</th><th>Última sincronização</th><th /></tr></thead>
                  <tbody>
                    {d.feeds.map((f) => (
                      <tr key={f.id}>
                        <td>{f.name}<div className="muted small">{f.url}</div>{f.last_error && <div className="small" style={{ color: 'var(--danger)' }}>{f.last_error}</div>}</td>
                        <td><select value={f.business} disabled={busy} onChange={(e) => run(() => api(`/calendar/feeds/${f.id}`, { method: 'PUT', body: { business: e.target.value } }), 'Empresa da agenda alterada.')}>{BUSINESSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
                        <td>{f.events}</td>
                        <td>{f.last_sync_at ? brDateTime(f.last_sync_at) : '—'}</td>
                        <td className="row" style={{ justifyContent: 'flex-end' }}>
                          <button className="btn sm" disabled={busy} onClick={() => run(() => api(`/calendar/feeds/${f.id}/sync`, { method: 'POST' }), 'Sincronizado.')}>Sincronizar agora</button>
                          <button className="btn sm" disabled={busy} onClick={() => confirm(`Desconectar "${f.name}"? Os compromissos dela serão removidos do sistema (nada muda no Google).`) && run(() => api(`/calendar/feeds/${f.id}`, { method: 'DELETE' }), 'Agenda desconectada.')}>Desconectar</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="muted small">A sincronização roda sozinha a cada 15 minutos. Compromissos do Google aparecem em verde e só podem ser alterados no Google.</div>
            </section>
          </div>
        )}
      </Loading>
    </Modal>
  );
}

export default function Agenda() {
  const [google, setGoogle] = useState(false);
  const [bizSel] = useBusiness();
  // Escritório 360 → Agenda: só o Grupo / Ecossistema. A agenda de cada empresa fica no menu da própria empresa (?so=1).
  const soBiz = new URLSearchParams(window.location.search).get('so') === '1' && ['gika', 'gfit', 'gamesoul'].includes(bizSel);
  const business = soBiz ? bizSel : 'grupo';
  const nav = useNavigate();
  const [view, setView] = useState('mes');
  const [cursor, setCursor] = useState(todayStr());
  const [creating, setCreating] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const r = useMemo(() => range(view, cursor), [view, cursor]);
  const state = useLoad(() => api(`/agenda?from=${r.from}&to=${r.to}&business=${business}`), [r.from, r.to, business]);
  const upcoming = useLoad(() => api(`/agenda?from=${addDays(todayStr(), -30)}&to=${addDays(todayStr(), 7)}&business=${business}`), [state.data, business]);
  const today = todayStr();
  const step = (dir) => {
    if (view === 'dia') setCursor(addDays(cursor, dir));
    else if (view === 'semana') setCursor(addDays(cursor, dir * 7));
    else {
      const d = new Date(cursor.slice(0, 8) + '15T12:00:00');
      d.setMonth(d.getMonth() + dir);
      setCursor(d.toISOString().slice(0, 10));
    }
  };
  const title = view === 'mes'
    ? `${MONTHS[Number(cursor.slice(5, 7)) - 1]} de ${cursor.slice(0, 4)}`
    : view === 'semana' ? `${br(r.from)} a ${br(r.to)}` : br(cursor);
  const reload = () => { state.reload(); setSelected(null); };

  // Agenda da Gika Treinadora: só as aulas (compromissos do Google Agenda e os cadastrados), sem renovações e outros avisos.
  const onlyClasses = business === 'gika';
  const dayItems = (d, all) => ({
    events: all.events.filter((e) => e.start_at.slice(0, 10) === d),
    derived: onlyClasses ? [] : all.derived.filter((x) => x.date === d),
  });

  const onlyBiz = soBiz;
  return (
    <div className="stack">
      <PageHead title={onlyBiz ? `Agenda — ${BUSINESSES.find((x) => x[0] === business)?.[1] || ''}` : 'Agenda — Grupo / Ecossistema'} sub={business === 'gika' ? 'Aulas e atendimentos da Gika, vindos do Google Agenda.' : onlyBiz ? 'Compromissos cadastrados e itens gerados automaticamente pelos demais módulos (retornos comerciais, renovações, reavaliações, revisões de treino e tarefas).' : 'Compromissos do Grupo / Ecossistema. A agenda de cada empresa fica no menu da própria empresa.'}>
        <button className="btn" onClick={() => setGoogle(true)}>Google Agenda</button>
        <button className="btn primary" onClick={() => setCreating({ start_at: `${cursor}T08:00`, business })}>+ Novo compromisso</button>
      </PageHead>
      <div className="spread">
        <div className="row">
          <button className="btn sm" onClick={() => step(-1)} aria-label="Anterior">‹</button>
          <button className="btn sm" onClick={() => setCursor(todayStr())}>Hoje</button>
          <button className="btn sm" onClick={() => step(1)} aria-label="Próximo">›</button>
          <strong style={{ marginLeft: 8 }}>{title}</strong>
        </div>
        <Tabs tabs={[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']]} value={view} onChange={setView} />
      </div>

      <Loading state={upcoming}>
        {(u) => {
          const late = u.events.filter((e) => !e.feed_id && e.status === 'pendente' && e.start_at < nowLocal());
          const next = u.events.filter((e) => e.status === 'pendente' && e.start_at >= nowLocal() && e.start_at.slice(0, 10) <= addDays(today, 2));
          if (!late.length && !next.length) return null;
          return (
            <div className="grid g2">
              {late.length > 0 && <div className="alert danger"><strong>Atrasados ({late.length}):</strong> {late.slice(0, 5).map((e) => `${e.title} (${br(e.start_at)})`).join(' · ')}</div>}
              {next.length > 0 && <div className="alert"><strong>Próximas 48h ({next.length}):</strong> {next.slice(0, 5).map((e) => `${e.title} (${br(e.start_at)} ${e.start_at.slice(11, 16)})`).join(' · ')}</div>}
            </div>
          );
        }}
      </Loading>

      <Loading state={state}>
        {(all) =>
          view === 'mes' ? (
            <div className="cal">
              {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
              {r.days.map((d) => {
                const it = dayItems(d, all);
                return (
                  <div key={d} className={`day ${d.slice(5, 7) !== cursor.slice(5, 7) ? 'other' : ''} ${d === today ? 'today' : ''}`} onClick={() => setCreating({ start_at: `${d}T08:00`, business })}>
                    <span className="dn">{Number(d.slice(8))}</span>
                    {it.events.slice(0, onlyClasses ? 8 : 4).map((e) => <EventChip key={e.id} e={e} onClick={setSelected} />)}
                    {it.derived.slice(0, 3).map((x) => <button key={x.key} className="ev derived" onClick={(ev) => { ev.stopPropagation(); nav(x.link); }} title={x.title}>{x.title}</button>)}
                    {(onlyClasses ? it.events.length > 8 : it.events.length + it.derived.length > 7) && <div className="small muted">+{onlyClasses ? it.events.length - 8 : it.events.length + it.derived.length - 7}</div>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={view === 'semana' ? 'grid' : ''} style={view === 'semana' ? { gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' } : {}}>
              {r.days.map((d) => {
                const it = dayItems(d, all);
                return (
                  <div key={d} className="card" style={{ padding: 12 }}>
                    <div className="spread" style={{ marginBottom: 8 }}>
                      <strong style={d === today ? { color: 'var(--brand)' } : {}}>{DOW[(new Date(d + 'T12:00:00').getDay() + 6) % 7]} {br(d).slice(0, 5)}</strong>
                      <button className="btn sm ghost" onClick={() => setCreating({ start_at: `${d}T08:00`, business })}>+</button>
                    </div>
                    {it.events.map((e) => <EventChip key={e.id} e={e} onClick={setSelected} />)}
                    {it.derived.map((x) => <button key={x.key} className="ev derived" onClick={() => nav(x.link)}>{x.title}</button>)}
                    {!it.events.length && !it.derived.length && <div className="muted small">Sem compromissos.</div>}
                  </div>
                );
              })}
            </div>
          )
        }
      </Loading>
      <div className="row small muted">
        <span className="ev" style={{ width: 'auto', display: 'inline' }}>Compromisso</span>
        <span className="ev late" style={{ width: 'auto', display: 'inline' }}>Atrasado</span>
        <span className="ev derived" style={{ width: 'auto', display: 'inline' }}>Gerado por outros módulos</span>
        <span className="ev ext" style={{ width: 'auto', display: 'inline' }}>Google Agenda</span>
      </div>

      {google && <GoogleModal onClose={() => setGoogle(false)} onChanged={() => state.reload()} />}
      {creating && <EntityForm entity="events" initial={creating} onClose={() => setCreating(null)} onSaved={() => { setCreating(null); state.reload(); }} title="Novo compromisso" />}
      {selected && <EventModal ev={selected} onClose={() => setSelected(null)} onChanged={reload} onEdit={() => { setEditing(selected); setSelected(null); }} />}
      {editing && <EntityForm entity="events" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </div>
  );
}
