import { useState } from 'react';
import { GFIT_STAGES, SOURCES, optionLabel } from '@shared/schema.js';
import { api, br } from '../../api.js';
import { EntityTable, PageHead, Tabs, useToast } from '../../components/ui.jsx';
import { Kanban, NotesBoard } from '../../components/office.jsx';

export default function GfitSales() {
  const [tab, setTab] = useState('funil');
  const [rk, setRk] = useState(0);
  const toast = useToast();
  async function convert(r, reload) {
    if (!window.confirm(`Cadastrar ${r.name} como assinante (em teste)?`)) return;
    try {
      await api(`/office/gfit/leads/${r.id}/convert`, { method: 'POST', body: {} });
      toast('Assinante criado. Complete plano e valor em Assinantes.');
      reload();
      setRk((x) => x + 1);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
  const convertBtn = (r, reload) => !r.customer_id && r.stage !== 'perdido' && <button className="btn sm" onClick={() => convert(r, reload)}>Virou assinante</button>;
  return (
    <div>
      <PageHead title="Comercial GFIT" sub="Funil de venda da plataforma: do primeiro contato à assinatura." />
      <Tabs tabs={[['funil', 'Funil'], ['lista', 'Lista'], ['anotacoes', 'Anotações comerciais']]} value={tab} onChange={setTab} />
      {tab === 'funil' && (
        <Kanban createLabel="+ Novo lead" entity="gfit_leads" field="stage" columns={GFIT_STAGES} reloadKey={rk} extraActions={convertBtn}
          card={(r) => (<><div style={{ fontWeight: 600 }}>{r.name}</div><div className="small muted">{[r.company, optionLabel(SOURCES, r.source), r.next_contact && `retorno ${br(r.next_contact)}`].filter(Boolean).join(' · ')}</div></>)} />
      )}
      {tab === 'lista' && <EntityTable entity="gfit_leads" createLabel="Novo lead" reloadKey={rk} rowActions={convertBtn} />}
      {tab === 'anotacoes' && <NotesBoard business="gfit" areas={['comercial']} title="Anotações comerciais da GFIT" />}
    </div>
  );
}
