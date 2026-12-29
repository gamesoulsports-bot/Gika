// Sino do topo: avisos do sistema (lembretes, alunos que responderam, resumo da manhã).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { ICONS, Icon, Modal, useToast } from './ui.jsx';

const ago = (s) => {
  const d = new Date(String(s).replace(' ', 'T') + 'Z');
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

export default function NoticeBell() {
  const [data, setData] = useState({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [reading, setReading] = useState(null); // resumo aberto por inteiro
  const lastId = useRef(null);
  const box = useRef();
  const nav = useNavigate();
  const toast = useToast();

  const load = () => api('/avisos').then((d) => {
    const newest = d.items[0]?.id || 0;
    // Aviso novo desde a última olhada: mostra um alerta rápido.
    if (lastId.current != null && newest > lastId.current) {
      const fresh = d.items.find((n) => n.id === newest && !n.read_at);
      if (fresh) toast(fresh.title);
    }
    lastId.current = newest;
    setData(d);
  }).catch(() => {});

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    window.addEventListener('avisos', load);
    return () => {
      clearInterval(t);
      window.removeEventListener('avisos', load);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const go = async (n) => {
    if (!n.read_at) await api(`/avisos/${n.id}/lida`, { method: 'POST' }).catch(() => {});
    load();
    // Resumos (dia, semana, mês) abrem o texto completo numa janela.
    if (n.kind === 'resumo' || (n.body && n.body.length > 180)) {
      setOpen(false);
      setReading(n);
      return;
    }
    if (n.link) {
      setOpen(false);
      nav(n.link);
    } else setExpanded(expanded === n.id ? null : n.id);
  };
  const readAll = async () => {
    await api('/avisos/lidas', { method: 'POST' }).catch(() => {});
    load();
  };

  return (
    <div className="bell" ref={box}>
      <button className="bell-btn" onClick={() => { if (!open) load(); setOpen(!open); }} aria-label={`Avisos${data.unread ? ` (${data.unread} novos)` : ''}`} title="Avisos">
        <Icon d={ICONS.bell} />{data.unread > 0 && <span className="bell-count">{data.unread > 99 ? '99+' : data.unread}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Avisos">
          <div className="bell-head">
            <strong>Avisos</strong>
            {data.unread > 0 && <button className="btn sm ghost" onClick={readAll}>Marcar todos como lidos</button>}
          </div>
          {!data.items.length ? <div className="empty small">Nenhum aviso por enquanto.</div> : (
            <ul className="bell-list">
              {data.items.map((n) => (
                <li key={n.id} className={n.read_at ? '' : 'unread'}>
                  <button onClick={() => go(n)}>
                    <span className="bell-title">{n.title}</span>
                    {n.body && <span className={`bell-body ${expanded === n.id || n.kind === 'resumo' ? 'full' : ''}`}>{n.body}</span>}
                    <span className="bell-time">{ago(n.created_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {reading && (
        <Modal title={reading.title} onClose={() => setReading(null)} wide
          footer={<>
            {reading.link && <button className="btn" onClick={() => { const l = reading.link; setReading(null); nav(l); }}>Abrir no sistema</button>}
            <button className="btn primary" onClick={() => setReading(null)}>Fechar</button>
          </>}>
          <div className="resumo-full">{reading.body}</div>
          <div className="small muted" style={{ marginTop: 10 }}>{ago(reading.created_at)}</div>
        </Modal>
      )}
    </div>
  );
}
