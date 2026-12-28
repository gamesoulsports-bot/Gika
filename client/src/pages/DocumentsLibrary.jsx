import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BUSINESSES, NOTE_AREAS } from '@shared/schema.js';
import { useAuth, can } from '../auth.js';
import { data } from '../api.js';
import { EntityForm, Loading, PageHead, useLoad } from '../components/ui.jsx';
import { BusinessTabs, useBusiness } from '../components/office.jsx';
import { DocumentsPanel } from './Documents.jsx';

/** Materiais de onboarding: links com a área "Onboarding" do grupo (valem para todas) e da empresa aberta. */
function OnboardingLinks({ business }) {
  const { data: links } = useLoad(() => data.list('links', { area: 'onboarding' }), []);
  const rows = (links || []).filter((l) => l.area === 'onboarding' && (l.business === 'grupo' || l.business === business));
  if (!rows.length) return null;
  return (
    <div className="card stack" style={{ gap: 10, marginBottom: 16 }}>
      <h3 style={{ margin: 0 }}>Onboarding da equipe</h3>
      {rows.map((l) => (
        <div key={l.id} className="spread" style={{ gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <strong>{l.title}</strong>
            {l.notes && <div className="muted small">{l.notes}</div>}
          </div>
          <a className="btn primary" style={{ flexShrink: 0 }} href={l.url} target="_blank" rel="noreferrer noopener">Abrir ↗</a>
        </div>
      ))}
    </div>
  );
}

/** Links e ferramentas da empresa aberta, à vista e agrupados por área (os mesmos de Documentação e Links). */
function CompanyLinks({ business }) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('links', { business }), [business]);
  const canAdd = can(user, 'documentos', 'cadastrar');
  const canEdit = can(user, 'documentos', 'editar');
  return (
    <div className="card stack" style={{ gap: 12, marginBottom: 16 }}>
      <div className="spread">
        <h3 style={{ margin: 0 }}>Links e ferramentas</h3>
        {canAdd && <button className="btn sm" onClick={() => setEditing({ business })}>+ Novo link</button>}
      </div>
      <Loading state={state}>
        {(all) => {
          const rows = all.filter((l) => l.area !== 'onboarding');
          if (!rows.length) return <div className="muted small">Nenhum link desta empresa ainda.</div>;
          return NOTE_AREAS.filter(([k]) => rows.some((l) => l.area === k)).map(([k, label]) => (
            <div key={k}>
              <div className="muted small" style={{ marginBottom: 6 }}>{label}</div>
              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                {rows.filter((l) => l.area === k).map((l) => (
                  <span key={l.id} className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
                    <a className="btn sm" href={l.url} target="_blank" rel="noreferrer noopener" title={l.notes || l.url}>{l.title} ↗</a>
                    {canEdit && <button className="btn sm ghost" onClick={() => setEditing(l)} title={`Editar ${l.title}`} aria-label={`Editar ${l.title}`}>✎</button>}
                  </span>
                ))}
              </div>
            </div>
          ));
        }}
      </Loading>
      {editing && <EntityForm entity="links" initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </div>
  );
}

/** Gestão → Documentos: os arquivos da equipe, separados por empresa (antes eram uma aba de Processos). */
export default function DocumentsLibrary() {
  const [params] = useSearchParams();
  const [business, setBusiness] = useBusiness();
  const only = params.get('so') === '1' && business !== 'grupo';
  const name = BUSINESSES.find((b) => b[0] === business)?.[1] || '';
  return (
    <div>
      {only
        ? <PageHead title={`Documentos — ${name}`} sub="Links, arquivos, modelos e materiais de onboarding desta empresa." />
        : <PageHead title="Documentos" sub="Links, arquivos, modelos e materiais de onboarding de todas as empresas." />}
      {!only && <BusinessTabs value={business} onChange={setBusiness} />}
      <OnboardingLinks business={business} />
      <CompanyLinks business={business} />
      <DocumentsPanel business={business} noStudents />
    </div>
  );
}
