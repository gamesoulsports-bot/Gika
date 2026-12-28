import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BUSINESSES, NOTE_AREAS, optionLabel } from '@shared/schema.js';
import { useAuth, can } from '../auth.js';
import { data } from '../api.js';
import { EntityForm, Loading, PageHead, useLoad, Ic } from '../components/ui.jsx';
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

const shortUrl = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

/** Links e ferramentas da empresa aberta, em lista como a dos documentos (os mesmos de Documentação e Links). */
function CompanyLinks({ business }) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => data.list('links', { business }), [business]);
  const canAdd = can(user, 'documentos', 'cadastrar');
  const canEdit = can(user, 'documentos', 'editar');
  return (
    <div className="card flush" style={{ marginBottom: 16 }}>
      <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
        <h3 style={{ margin: 0 }}>Links e ferramentas</h3>
        {canAdd && <button className="btn primary" onClick={() => setEditing({ business })}>+ Novo link</button>}
      </div>
      <Loading state={state}>
        {(all) => {
          const order = NOTE_AREAS.map(([k]) => k);
          const rows = all.filter((l) => l.area !== 'onboarding').sort((x, y) => order.indexOf(x.area) - order.indexOf(y.area) || x.title.localeCompare(y.title));
          if (!rows.length) return <div className="empty">Nenhum link desta empresa.</div>;
          return (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Documento</th><th>Categoria</th><th>Link</th><th /></tr></thead>
                <tbody>
                  {rows.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <a className="doc-title" href={l.url} target="_blank" rel="noreferrer noopener" title="Abrir o link">
                          <span className="doc-icon"><Ic n="link" /></span><strong>{l.title}</strong>
                        </a>
                        {l.notes && <div className="muted small">{l.notes}</div>}
                      </td>
                      <td>{optionLabel(NOTE_AREAS, l.area)}</td>
                      <td className="small">
                        <a href={l.url} target="_blank" rel="noreferrer noopener" title={l.url} style={{ display: 'block', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shortUrl(l.url)}</a>
                      </td>
                      <td className="actions">
                        <div className="row-actions icon-actions">
                          <a className="btn sm icon-btn" href={l.url} target="_blank" rel="noreferrer noopener" title="Abrir" aria-label={`Abrir ${l.title}`}>↗</a>
                          {canEdit && <button className="btn sm icon-btn" onClick={() => setEditing(l)} title="Editar" aria-label={`Editar ${l.title}`}>Editar</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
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
