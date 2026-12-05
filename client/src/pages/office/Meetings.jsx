import { useState } from 'react';
import { br } from '../../api.js';
import { EntityForm, EntityTable, Modal, PageHead } from '../../components/ui.jsx';
import { BizTag, BusinessTabs, useBusiness } from '../../components/office.jsx';

function MeetingDetail({ meeting, onClose, onEdit }) {
  return (
    <Modal title={`${br(meeting.date)} — ${meeting.title}`} onClose={onClose} wide footer={<><button className="btn" onClick={onEdit}>Editar reunião</button><button className="btn primary" onClick={onClose}>Fechar</button></>}>
      <div className="stack">
        <div className="row"><BizTag value={meeting.business} />{meeting.participants && <span className="muted">Participantes: {meeting.participants}</span>}</div>
        <div className="grid g2">
          <div><h3>Observações / ata</h3><div className="pre">{meeting.notes || <span className="muted">—</span>}</div></div>
          <div><h3>Decisões</h3><div className="pre">{meeting.decisions || <span className="muted">—</span>}</div></div>
        </div>
        <EntityTable entity="tasks" title="Encaminhamentos (tarefas)" params={{ meeting_id: meeting.id }} fixed={{ business: meeting.business }} createLabel="Nova tarefa" columns={['title', 'responsible', 'due_date', 'status']} />
      </div>
    </Modal>
  );
}

export default function Meetings() {
  const [business, setBusiness] = useBusiness();
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(null);
  const [rk, setRk] = useState(0);
  return (
    <div>
      <PageHead title="Reuniões" sub="Pautas, atas, decisões e encaminhamentos de todas as empresas." />
      <BusinessTabs value={business} onChange={setBusiness} />
      <EntityTable entity="meetings" params={business ? { business } : {}} reloadKey={rk} createLabel="Nova reunião" onRowClick={setOpen} />
      {open && <MeetingDetail meeting={open} onClose={() => setOpen(null)} onEdit={() => { setEditing(open); setOpen(null); }} />}
      {editing && <EntityForm entity="meetings" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRk((x) => x + 1); }} />}
    </div>
  );
}
