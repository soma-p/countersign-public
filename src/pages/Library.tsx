import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context';
import { SEV, SEV_LABEL } from '../components/ui';
import { RULES } from '../../shared/rules';
import { CHANNELS, PRODUCTS } from '../../shared/types';
import { shortDate } from '../format';

export default function Library() {
  const { disclosures, me, userName, reload, toast } = useApp();
  const [tab, setTab] = useState<'disclosures' | 'rules'>(location.hash === '#rules' ? 'rules' : 'disclosures');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: '', body: '' });
  const [copied, setCopied] = useState('');
  useEffect(() => {
    history.replaceState(null, '', tab === 'rules' ? '#rules' : location.pathname);
  }, [tab]);

  const groups = [...new Set(RULES.map((r) => r.group))];

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Library</h1>
          <div className="sub">Approved disclosure language, and every rule the pre-check runs.</div>
        </div>
        <div className="seg" role="tablist">
          <button role="tab" aria-pressed={tab === 'disclosures'} onClick={() => setTab('disclosures')}>Disclosures <span className="mono" style={{ opacity: 0.7 }}>{disclosures.length}</span></button>
          <button role="tab" aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>Rules <span className="mono" style={{ opacity: 0.7 }}>{RULES.length}</span></button>
        </div>
      </div>

      {tab === 'disclosures' ? (
        <div className="panel">
          {disclosures.map((d) => (
            <div key={d.id} style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, flex: 1 }}>{d.title}</h3>
                <span className="small faint">Updated {shortDate(d.updatedAt)} by {userName(d.updatedBy)}</span>
                <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(d.body); setCopied(d.id); setTimeout(() => setCopied(''), 1500); }}>
                  {copied === d.id ? 'Copied' : 'Copy'}
                </button>
                {me.role === 'lead' && editing !== d.id && (
                  <button className="btn sm" onClick={() => { setEditing(d.id); setDraft({ title: d.title, body: d.body }); }}>Edit</button>
                )}
              </div>
              <div className="small faint" style={{ margin: '4px 0 10px' }}>
                {d.products.map((p) => PRODUCTS[p]).join(', ')} · {d.channels.length === 7 ? 'All channels' : d.channels.map((c) => CHANNELS[c]).join(', ')}
              </div>
              {editing === d.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                  <textarea className="input" rows={4} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn primary sm" onClick={async () => {
                      try { await api.editDisclosure(d.id, draft.title, draft.body); await reload(); setEditing(null); toast('Disclosure updated'); }
                      catch (e) { toast((e as Error).message, true); }
                    }}>Save</button>
                    <button className="btn ghost sm" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, maxWidth: '80ch' }}>{d.body}</p>
              )}
            </div>
          ))}
          {me.role !== 'lead' && <div className="panel-body small faint">Only the compliance lead edits the library, so approved language changes in one place.</div>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="banner note">
            <span>
              Rules are deterministic: the same copy always gets the same result, and every finding cites its source. The pre-check flags; a reviewer decides. Rules apply by product, channel and whether an affiliate made the piece.
            </span>
          </div>
          {groups.map((g) => (
            <div className="panel" key={g}>
              <div className="panel-head"><h3>{g}</h3></div>
              <table className="table">
                <tbody>
                  {RULES.filter((r) => r.group === g).map((r) => (
                    <tr key={r.id} style={{ cursor: 'default' }}>
                      <td style={{ width: 110 }}><span className={`chip ${SEV[r.severity]}`}>{SEV_LABEL[r.severity]}</span></td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 500 }}>{r.title}</div>
                        <div className="small muted" style={{ marginTop: 2 }}>{r.explanation}</div>
                      </td>
                      <td className="small muted" style={{ width: 200 }}>
                        {r.products ? r.products.map((p) => PRODUCTS[p]).join(', ') : 'All products'}
                        <br />
                        {r.channels ? r.channels.map((c) => CHANNELS[c]).join(', ') : 'All channels'}
                        {r.affiliateOnly && <><br />Affiliate pieces</>}
                      </td>
                      <td className="mono faint" style={{ width: 220, fontSize: 11.5 }}>{r.citation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
