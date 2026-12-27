// Botão flutuante (como o do WhatsApp) que abre a conversa com a Secretária Pessoal
// em qualquer página do sistema. A conversa continua aberta ao trocar de página.
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { can } from '../auth.js';
import { KeyModal, RoomChat } from './AgentChat.jsx';
import { ICONS, Icon, Modal, useToast } from './ui.jsx';
import WeeklyTodos, { useWeekly } from './WeeklyTodos.jsx';

// O que a Sol guardou sobre a pessoa: dá para ver e apagar cada item.
export function MemoryModal({ onClose }) {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const load = () => api('/agentes/memoria').then(setItems).catch((e) => toast(e.message, 'error'));
  useEffect(() => { load(); }, []);
  const del = async (m) => {
    await api(`/agentes/memoria/${m.id}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'error'));
    load();
  };
  return (
    <Modal title="🧠 O que a Sol sabe sobre você" onClose={onClose}>
      <p className="muted small">Quando você conta algo duradouro (rotina, preferências, pessoas próximas), a Sol guarda aqui para lembrar nas próximas conversas. Só você vê esta lista. Para ela aprender algo, é só dizer, por exemplo: "Sol, lembra que eu treino às 6h".</p>
      {!items ? <div className="muted">Carregando…</div>
        : !items.length ? <div className="muted" style={{ padding: '12px 0' }}>Ela ainda não guardou nada. Vá conversando que ela aprende.</div>
        : (
          <ul className="mem-list">
            {items.map((m) => (
              <li key={m.id}><span className="grow">{m.text}</span><button className="btn sm ghost danger" title="Esquecer" aria-label="Esquecer" onClick={() => del(m)}>🗑</button></li>
            ))}
          </ul>
        )}
    </Modal>
  );
}

const HIDDEN_ON = ['/agentes', '/escritorio-3d'];

function WeekCount() {
  const [data, load] = useWeekly();
  useEffect(() => { const h = () => load(); window.addEventListener('weekly-count', h); window.addEventListener('weekly-sync', h); window.addEventListener('weekly', h); return () => { window.removeEventListener('weekly-count', h); window.removeEventListener('weekly-sync', h); window.removeEventListener('weekly', h); }; }, []);
  const n = data?.items?.filter((i) => !i.done).length || 0;
  return n ? <span className="sec-count">{n}</span> : null;
}

export default function SecretaryBubble({ user }) {
  const loc = useLocation();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false); // só monta o chat depois do primeiro clique
  const [ai, setAi] = useState(null);
  const [error, setError] = useState('');
  const [keyModal, setKeyModal] = useState(false);
  const [memOpen, setMemOpen] = useState(false);
  const [tab, setTab] = useState('chat');
  const allowed = user && user.role !== 'aluno' && can(user, 'agentes');

  const load = () => api('/agentes').then((d) => { setAi(d); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { if (allowed && started) load(); }, [allowed, started]);
  // Abrir a Sol de outras telas (ex.: CEO 360 → Meu dia): window.dispatchEvent(new CustomEvent('sol-open', { detail: { tab: 'semana' } }))
  useEffect(() => {
    const h = (e) => { setStarted(true); setOpen(true); setTab(e.detail?.tab === 'semana' ? 'semana' : 'chat'); };
    window.addEventListener('sol-open', h);
    return () => window.removeEventListener('sol-open', h);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);

  if (!allowed || HIDDEN_ON.some((p) => loc.pathname.startsWith(p))) return null;
  const agent = ai?.agents?.find((a) => a.key === 'secretaria');
  const toggle = () => { setStarted(true); setOpen((o) => !o); };

  return (
    <>
      {started && (
        <section className={`sec-panel ${open ? 'open' : ''}`} aria-label="Secretária Pessoal" aria-hidden={!open}>
          <header className="sec-head">
            <span className="sec-avatar" aria-hidden="true">👩‍💼{ai?.status?.configured && <i className="sec-online" />}</span>
            <div className="grow">
              <strong>Sol · sua secretária</strong>
              <span>{ai?.status?.configured ? 'Online · fale por texto, 🎤 ou 📞' : 'IA desligada'}</span>
            </div>
            <button className="sec-hbtn" title="O que a Sol sabe sobre você" onClick={() => setMemOpen(true)}>🧠</button>
            <button className="sec-hbtn" title="Ver tarefas" onClick={() => { nav('/tarefas'); setOpen(false); }}>📋</button>
            <button className="sec-hbtn" title="Ver agenda" onClick={() => { nav('/agenda'); setOpen(false); }}>📅</button>
            <button className="sec-hbtn" title="Minimizar" aria-label="Minimizar" onClick={() => setOpen(false)}>—</button>
          </header>
          <div className="sec-body">
            {error ? <div className="alert error" style={{ margin: 12 }}>{error}</div>
              : !ai ? <div className="muted" style={{ padding: 16 }}>Carregando…</div>
              : !agent ? <div className="muted" style={{ padding: 16 }}>Seu usuário não tem acesso à Secretária. Fale com a administradora.</div>
              : (
                <>
                  {!ai.status.configured && (
                    <div className="sec-off">
                      <div>A IA ainda não está ligada, então a Sol ainda não consegue responder.</div>
                      {user.role === 'admin'
                        ? <button className="btn primary sm" onClick={() => setKeyModal(true)}>⚡ Ligar a IA</button>
                        : <div className="small muted">Peça para a administradora ligar a IA.</div>}
                    </div>
                  )}
                  <div className="sec-tabs" role="tablist">
                    <button role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>💬 Conversa</button>
                    <button role="tab" aria-selected={tab === 'semana'} className={tab === 'semana' ? 'on' : ''} onClick={() => setTab('semana')}>📝 Semana <WeekCount /></button>
                  </div>
                  <div className="sec-pane" hidden={tab !== 'chat'}><RoomChat agent={agent} ai={ai} onChanged={load} /></div>
                  {tab === 'semana' && <div className="sec-pane"><WeeklyTodos /></div>}
                </>
              )}
          </div>
        </section>
      )}
      <button className={`sec-bubble ${open ? 'open' : ''}`} onClick={toggle} title={open ? 'Fechar a conversa com a Sol' : 'Falar com a Sol, sua secretária'} aria-label={open ? 'Fechar a conversa com a Sol' : 'Falar com a Sol, sua secretária'} aria-expanded={open}>
        {open ? '✕' : <Icon d={ICONS.chat} size={22} />}
        {!open && <span className="sec-bubble-tip">Fale com a Sol</span>}
      </button>
      {memOpen && <MemoryModal onClose={() => setMemOpen(false)} />}
      {keyModal && ai && <KeyModal status={ai.status} onClose={() => setKeyModal(false)} onSaved={() => { setKeyModal(false); load(); }} />}
    </>
  );
}
