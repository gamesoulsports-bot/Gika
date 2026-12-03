import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EVENT_TYPES, optionLabel } from '@shared/schema.js';
import { api, data, br, todayStr, addDays } from '../api.js';
import { EntityForm, Loading, Modal, PageHead, Tabs, useLoad, useToast } from '../components/ui.jsx';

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
  const late = e.status === 'pendente' && e.start_at < nowLocal();
  return (
    <button className={`ev ${late ? 'late' : ''} ${e.status !== 'pendente' ? 'done' : ''}`} onClick={(ev) => { ev.stopPropagation(); onClick(e); }} title={e.title}>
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

export default function Agenda() {
  const nav = useNavigate();
  const [view, setView] = useState('mes');
  const [cursor, setCursor] = useState(todayStr());
  const [creating, setCreating] = useState(null);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const r = useMemo(() => range(view, cursor), [view, cursor]);
  const state = useLoad(() => api(`/agenda?from=${r.from}&to=${r.to}`), [r.from, r.to]);
  const upcoming = useLoad(() => api(`/agenda?from=${addDays(todayStr(), -30)}&to=${addDays(todayStr(), 7)}`), [state.data]);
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

  const dayItems = (d, all) => ({
    events: all.events.filter((e) => e.start_at.slice(0, 10) === d),
    derived: all.derived.filter((x) => x.date === d),
  });

  return (
    <div className="stack">
      <PageHead title="Agenda e rotina" sub="Compromissos cadastrados e itens gerados automaticamente pelos demais módulos (retornos comerciais, renovações, reavaliações, revisões de treino e tarefas).">
        <button className="btn primary" onClick={() => setCreating({ start_at: `${cursor}T08:00` })}>+ Novo compromisso</button>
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
          const late = u.events.filter((e) => e.status === 'pendente' && e.start_at < nowLocal());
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
                  <div key={d} className={`day ${d.slice(5, 7) !== cursor.slice(5, 7) ? 'other' : ''} ${d === today ? 'today' : ''}`} onClick={() => setCreating({ start_at: `${d}T08:00` })}>
                    <span className="dn">{Number(d.slice(8))}</span>
                    {it.events.slice(0, 4).map((e) => <EventChip key={e.id} e={e} onClick={setSelected} />)}
                    {it.derived.slice(0, 3).map((x) => <button key={x.key} className="ev derived" onClick={(ev) => { ev.stopPropagation(); nav(x.link); }} title={x.title}>{x.title}</button>)}
                    {it.events.length + it.derived.length > 7 && <div className="small muted">+{it.events.length + it.derived.length - 7}</div>}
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
                      <button className="btn sm ghost" onClick={() => setCreating({ start_at: `${d}T08:00` })}>+</button>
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
      </div>

      {creating && <EntityForm entity="events" initial={creating} onClose={() => setCreating(null)} onSaved={() => { setCreating(null); state.reload(); }} title="Novo compromisso" />}
      {selected && <EventModal ev={selected} onClose={() => setSelected(null)} onChanged={reload} onEdit={() => { setEditing(selected); setSelected(null); }} />}
      {editing && <EntityForm entity="events" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </div>
  );
}
