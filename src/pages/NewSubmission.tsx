import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context';
import { SEV, SEV_LABEL } from '../components/ui';
import { check, countBySeverity } from '../../shared/rules';
import { scoreRisk, dueDate } from '../../shared/risk';
import { CHANNELS, PRODUCTS } from '../../shared/types';
import type { Channel, Product, SubmissionDetail } from '../../shared/types';
import { longDate } from '../format';
import { extractText, isOcr, type ExtractKind } from '../extract';
import { lexiconFixes } from '../extract/lexicon';

const inTwoWeeks = () => {
  const d = new Date(Date.now() + 14 * 86_400_000);
  return d.toISOString().slice(0, 10);
};

export default function NewSubmission() {
  const { id } = useParams();
  const revising = !!id;
  const { me, partners, disclosures, toast } = useApp();
  const nav = useNavigate();
  const ta = useRef<HTMLTextAreaElement>(null);

  const [orig, setOrig] = useState<SubmissionDetail | null>(null);
  const [title, setTitle] = useState('');
  const [product, setProduct] = useState<Product>('loan');
  const [channel, setChannel] = useState<Channel>('web');
  const [partnerId, setPartnerId] = useState('');
  const [launchDate, setLaunchDate] = useState(inTwoWeeks());
  const [assetUrl, setAssetUrl] = useState('');
  const [content, setContent] = useState('');
  const [note, setNote] = useState('');
  const [just, setJust] = useState<Record<string, string>>({});
  const [explaining, setExplaining] = useState<string | null>(null);
  const [libOpen, setLibOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [source, setSource] = useState<{
    name: string;
    pages: number;
    kind: ExtractKind;
    suspects: string[];
    filled: boolean;
    colours: number;
    edgeShare: number;
  } | null>(null);
  const [checked, setChecked] = useState(false);
  /** An image that looks like artwork: its read text is offered, not filled in. */
  const [pending, setPending] = useState<{ text: string; suspects: string[]; url: string; colours: number; edgeShare: number } | null>(null);
  const [reading, setReading] = useState('');
  const [readError, setReadError] = useState('');
  const fileIn = useRef<HTMLInputElement>(null);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (!id) return;
    api.get(id).then((s) => {
      setOrig(s);
      setTitle(s.title);
      setProduct(s.product);
      setChannel(s.channel);
      setPartnerId(s.partnerId ?? '');
      setLaunchDate(s.launchDate);
      setAssetUrl(s.assetUrl);
      const v = s.versions[s.versions.length - 1];
      setContent(v.content);
      setJust(v.justifications);
    });
  }, [id]);

  const findings = useMemo(() => check({ content, product, channel, affiliate: !!partnerId }), [content, product, channel, partnerId]);
  useEffect(() => {
    for (const f of findings) seen.current.add(f.ruleId);
  }, [findings]);
  const counts = countBySeverity(findings);
  const unexplained = findings.filter((f) => f.severity === 'blocking' && !(just[f.ruleId] ?? '').trim());
  const risk = scoreRisk({ product, channel, affiliate: !!partnerId, findings: findings.filter((f) => f.severity !== 'blocking' || just[f.ruleId]) });
  const due = /^\d{4}-\d{2}-\d{2}$/.test(launchDate) ? dueDate(new Date(), risk.tier, launchDate) : null;
  const library = disclosures.filter((d) => d.products.includes(product) && d.channels.includes(channel));
  const required = orig?.comments.filter((c) => c.kind === 'required') ?? [];

  const insert = (text: string) => {
    const el = ta.current;
    const at = el && document.activeElement === el ? el.selectionEnd : content.length;
    const before = content.slice(0, at).replace(/\s*$/, '');
    const after = content.slice(at);
    const next = `${before}${before ? '\n\n' : ''}${text}${after.startsWith('\n') || !after ? '' : '\n\n'}${after}`;
    setContent(next);
    setLibOpen(false);
  };

  /** Reads the copy out of a PDF or image in the browser. Fills an empty copy field, or adds below what is there. */
  const applyText = (text: string) => setContent((prev) => (prev.trim() ? `${prev.replace(/\s*$/, '')}\n\n${text}` : text));

  const clearSource = () => {
    if (pending) URL.revokeObjectURL(pending.url);
    setPending(null);
    setSource(null);
    setChecked(false);
  };

  const useSuggestion = () => {
    if (!pending) return;
    applyText(pending.text);
    setSource((s) => (s ? { ...s, suspects: pending.suspects, filled: true } : s));
    URL.revokeObjectURL(pending.url);
    setPending(null);
  };

  const readFile = async (f: File) => {
    setReadError('');
    setReading('Starting');
    try {
      const r = await extractText(f, (p) => setReading(`${p.label} ${Math.round(p.fraction * 100)}%`));
      if (pending) URL.revokeObjectURL(pending.url);
      setChecked(false);
      if (isOcr(r.kind) && r.artwork?.likely) {
        setPending({ text: r.text, suspects: r.suspects, url: URL.createObjectURL(f), colours: r.artwork.colours, edgeShare: r.artwork.edgeShare });
        setSource({ name: f.name, pages: r.pages, kind: r.kind, suspects: [], filled: false, colours: r.artwork.colours, edgeShare: r.artwork.edgeShare });
      } else {
        applyText(r.text);
        setPending(null);
        setSource({ name: f.name, pages: r.pages, kind: r.kind, suspects: r.suspects, filled: true, colours: r.artwork?.colours ?? 0, edgeShare: r.artwork?.edgeShare ?? 0 });
      }
    } catch (e) {
      setReadError((e as Error).message);
    } finally {
      setReading('');
      if (fileIn.current) fileIn.current.value = '';
    }
  };

  const selectSpan = (start: number, end: number) => {
    const el = ta.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(start, end);
    // Scroll the selection into view in the textarea.
    const line = content.slice(0, start).split('\n').length;
    el.scrollTop = Math.max(0, (line - 3) * 24);
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    const sourceFields = {
      sourceFile: source?.name ?? '',
      sourceKind: source?.kind ?? '',
      sourceChecked: isOcr(source?.kind) && checked,
    };
    const relevant = Object.fromEntries(Object.entries(just).filter(([k, v]) => findings.some((f) => f.ruleId === k) && v.trim()));
    try {
      const caught = [...seen.current].filter((r) => !findings.some((f) => f.ruleId === r));
      const s = revising
        ? await api.revise(id!, { content, justifications: relevant, note, ...sourceFields })
        : await api.create({
            title,
            product,
            channel,
            partnerId: partnerId || null,
            launchDate,
            assetUrl,
            content,
            justifications: relevant,
            intakeCaught: caught,
            ...sourceFields,
          });
      toast(revising ? `Version ${s.currentVersion} submitted` : `${s.ref} submitted for review`);
      nav(`/s/${s.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (revising && !orig) return <div className="page"><div className="empty faint">Loading…</div></div>;
  if (revising && orig && orig.status !== 'changes_requested')
    return (
      <div className="page">
        <div className="empty">
          <h3>This submission is not waiting on changes</h3>
          <Link to={`/s/${orig.id}`}>Back to {orig.ref}</Link>
        </div>
      </div>
    );

  const needsCheck = isOcr(source?.kind) && !checked;
  const ready = (revising || title.trim()) && content.trim() && !unexplained.length && !needsCheck;
  const flagged = (source?.suspects ?? []).filter((t) => content.includes(t));
  const ocrFilled = isOcr(source?.kind) && !!source?.filled;
  // Cheap and pure; a plain call, because this runs after the early returns above.
  const fixes = ocrFilled ? lexiconFixes(content) : [];

  return (
    <div className="page">
      <Link to={revising ? `/s/${id}` : me.role === 'submitter' ? '/mine' : '/queue'} className="crumb">
        ← {revising ? orig!.ref : 'Back'}
      </Link>
      <div className="page-head">
        <div>
          <h1>{revising ? `Revise “${orig!.title}”` : 'New submission'}</h1>
          <div className="sub">
            {revising
              ? `Version ${orig!.currentVersion + 1}. The reviewer will see exactly what you changed.`
              : 'The pre-check runs as you type. Fix what it finds before a reviewer sees it, and the piece goes through faster.'}
          </div>
        </div>
      </div>

      <div className="intake">
        <div className="panel">
          <div className="panel-body">
            <div className="form-grid">
              <label className="field full">
                <span>Title</span>
                <input className="input" value={title} disabled={revising} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Balance transfer email, March" data-testid="title" />
              </label>
              <label className="field">
                <span>Product</span>
                <select className="input" value={product} disabled={revising} onChange={(e) => setProduct(e.target.value as Product)} data-testid="product">
                  {Object.entries(PRODUCTS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Channel</span>
                <select className="input" value={channel} disabled={revising} onChange={(e) => setChannel(e.target.value as Channel)} data-testid="channel">
                  {Object.entries(CHANNELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Produced by</span>
                <select className="input" value={partnerId} disabled={revising} onChange={(e) => setPartnerId(e.target.value)} data-testid="partner">
                  <option value="">ClearPath (in-house or agency)</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (affiliate partner)</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Requested launch date</span>
                <input className="input" type="date" value={launchDate} disabled={revising} onChange={(e) => setLaunchDate(e.target.value)} data-testid="launch" />
              </label>
              <label className="field full">
                <span>Asset link <span className="faint">(optional: design file, PDF or live page)</span></span>
                <input className="input" value={assetUrl} disabled={revising} onChange={(e) => setAssetUrl(e.target.value)} placeholder="https://" />
              </label>
              <div className="field full">
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Copy</span>
                  <span style={{ position: 'relative', display: 'flex', gap: 8 }}>
                    <input
                      ref={fileIn}
                      type="file"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
                      hidden
                      data-testid="upload"
                      onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
                    />
                    <button type="button" className="btn sm" onClick={() => fileIn.current?.click()} disabled={!!reading}>
                      {reading ? reading : 'Upload PDF or image'}
                    </button>
                    <button type="button" className="btn sm" onClick={() => setLibOpen(!libOpen)} aria-expanded={libOpen}>
                      Insert from library
                    </button>
                    {libOpen && (
                      <div className="popover" style={{ right: 0, top: 32 }}>
                        <div className="section-label">Approved language for {PRODUCTS[product].toLowerCase()} · {CHANNELS[channel].toLowerCase()}</div>
                        <div className="lib-pick">
                          {library.map((d) => (
                            <button key={d.id} onClick={() => insert(d.body)}>
                              {d.title}
                              <span className="x">{d.body}</span>
                            </button>
                          ))}
                          {!library.length && <span className="small faint">Nothing in the library for this combination.</span>}
                        </div>
                      </div>
                    )}
                  </span>
                </span>
                <div className="editor-wrap">
                  <textarea
                    ref={ta}
                    className="input"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Paste the copy exactly as it will appear: headline, body, offer terms, footer and disclosures."
                    spellCheck
                    data-testid="copy"
                  />
                </div>
                <span className="hint">{content.trim() ? `${content.trim().split(/\s+/).length} words` : 'Plain text. Note image-only elements, such as a logo, in brackets.'}</span>
                {source && (
                  <div
                    className="small muted"
                    style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}
                    data-testid="source"
                    data-colours={source.colours}
                    data-edge={source.edgeShare.toFixed(3)}
                  >
                    <span>
                      {source.filled ? 'Read from' : 'Uploaded'} <span className="mono">{source.name}</span> ·{' '}
                      {source.kind === 'image' ? 'image, read with OCR' : `${source.pages} page${source.pages > 1 ? 's' : ''}${source.kind === 'scan' ? ', scanned, read with OCR' : ''}`}
                    </span>
                    <button type="button" className="btn sm ghost" onClick={clearSource}>
                      Clear file name
                    </button>
                  </div>
                )}
                {pending && (
                  <div className="panel panel-body" style={{ marginTop: 8, display: 'flex', gap: 14 }} data-testid="artwork-panel">
                    <img src={pending.url} alt="Uploaded artwork" style={{ maxWidth: 180, maxHeight: 220, border: '1px solid var(--line)' }} />
                    <div className="small" style={{ flex: 1, minWidth: 0 }}>
                      <b>This looks like artwork.</b> Reading text from posters and busy images is unreliable, so the copy has not been filled in.
                      <pre data-testid="ocr-suggestion" style={{ whiteSpace: 'pre-wrap', margin: '8px 0', maxHeight: 140, overflow: 'auto' }}>
                        {pending.text || 'No text was read.'}
                      </pre>
                      {pending.suspects.length > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                          {pending.suspects.map((t) => (
                            <span key={t} className="chip warn" data-testid="suspect">
                              <span className="mono">{t}</span>
                            </span>
                          ))}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="btn sm" onClick={useSuggestion} disabled={!pending.text}>
                          Use the read text
                        </button>
                        <button type="button" className="btn sm ghost" onClick={clearSource}>
                          Type the copy instead
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {isOcr(source?.kind) && source?.filled && (
                  <div className="panel panel-body" style={{ marginTop: 8 }} data-testid="ocr-check">
                    <div className="small">
                      <b>Check the text against the image before you submit.</b> OCR misreads numbers and small print, and the pre-check can only check what it reads.
                    </div>
                    {flagged.length > 0 ? (
                      <div className="small" style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className="muted">Look closely at:</span>
                        {flagged.map((t) => (
                          <button
                            key={t}
                            type="button"
                            className="btn sm"
                            data-testid="suspect"
                            onClick={() => {
                              const i = content.indexOf(t);
                              if (i >= 0) selectSpan(i, i + t.length);
                            }}
                          >
                            <span className="mono">{t}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="small muted" style={{ marginTop: 6 }}>No words were flagged. Still check the whole text.</div>
                    )}
                    {fixes.length > 0 && (
                      <div className="small" style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className="muted">Possible misreads:</span>
                        {fixes.map((f) => (
                          <button
                            key={f.from}
                            type="button"
                            className="btn sm"
                            data-testid="lexicon-fix"
                            title="Replace the text as read with the standard term"
                            onClick={() => setContent((c) => c.replace(f.from, f.to))}
                          >
                            <span className="mono">{f.from}</span> to <span className="mono">{f.to}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <label className="check small" style={{ marginTop: 8 }}>
                      <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-testid="ocr-checked" />
                      I checked this text against the image
                    </label>
                  </div>
                )}
                {readError && (
                  <div className="small" style={{ color: 'var(--block)', marginTop: 6 }} role="alert">
                    {readError}
                  </div>
                )}
              </div>
              {revising && (
                <label className="field full">
                  <span>What changed <span className="faint">(shown to the reviewer)</span></span>
                  <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Added funding cut-off time and the soft-pull disclosure" />
                </label>
              )}
            </div>
          </div>
          <div style={{ borderTop: '1px solid var(--line)', padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'center' }}>
            <button className="btn primary" disabled={!ready || busy} onClick={submit} data-testid="submit">
              {busy ? 'Submitting…' : revising ? `Submit version ${orig!.currentVersion + 1}` : 'Submit for review'}
            </button>
            <span className="small muted">
              {!content.trim()
                ? 'Add the copy to run the pre-check.'
                : needsCheck
                  ? 'Check the text against the image to submit.'
                : unexplained.length
                  ? `${unexplained.length} blocking finding${unexplained.length > 1 ? 's' : ''} to fix or explain first.`
                  : due && !revising
                    ? `Risk ${risk.tier}. Expected decision by ${longDate(due.toISOString())}.`
                    : 'Ready to submit.'}
            </span>
          </div>
          {error && (
            <div className="banner block" style={{ margin: '0 16px 16px' }} role="alert">
              {error}
            </div>
          )}
        </div>

        <aside className="side" aria-label="Pre-check">
          {revising && required.length > 0 && (
            <div className="panel">
              <div className="panel-head">
                <h3>What the reviewer asked for</h3>
              </div>
              {required.map((c) => {
                const still = c.quote && content.includes(c.quote);
                return (
                  <div className="comment" key={c.id}>
                    {c.quote && <div className="quote" style={{ marginLeft: 0 }}>“{c.quote}”</div>}
                    <div className="text" style={{ marginLeft: 0 }}>{c.body}</div>
                    <div className="foot" style={{ marginLeft: 0 }}>
                      <span className={`chip ${c.resolvedAt || !still ? 'ok' : 'warn'}`}>
                        {c.resolvedAt ? 'Resolved' : still ? 'Quoted text not changed yet' : 'Quoted text changed'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="panel" data-testid="precheck">
            <div className="panel-head">
              <h3>Pre-check</h3>
              <div className="precheck-summary">
                {!content.trim() ? (
                  <span className="faint small">Waiting for copy</span>
                ) : !findings.length ? (
                  <span className="small" style={{ color: 'var(--ok)' }}>
                    <span className="dot ok" style={{ marginRight: 6 }} />
                    No issues found
                  </span>
                ) : (
                  <>
                    {counts.blocking > 0 && <span className="small"><span className="dot block" /> <span className="mono">{counts.blocking}</span> blocking</span>}
                    {counts.warning > 0 && <span className="small"><span className="dot warn" /> <span className="mono">{counts.warning}</span> warning{counts.warning > 1 ? 's' : ''}</span>}
                    {counts.advisory > 0 && <span className="small"><span className="dot note" /> <span className="mono">{counts.advisory}</span> advisory</span>}
                  </>
                )}
              </div>
            </div>
            {!content.trim() && (
              <div className="panel-body small muted">
                Checks for {PRODUCTS[product].toLowerCase()} on {CHANNELS[channel].toLowerCase()}
                {partnerId ? ' from an affiliate' : ''}: Reg Z trigger terms, approval and cost claims, required disclosures, and channel rules.{' '}
                <Link to="/library#rules">See every rule</Link>.
              </div>
            )}
            {findings.map((f) => {
              const lib = f.disclosureIds.map((d) => disclosures.find((x) => x.id === d)).filter((d) => d && d.channels.includes(channel) && d.products.includes(product));
              return (
                <div className="finding" key={f.ruleId} onClick={() => f.spans[0] && selectSpan(f.spans[0].start, f.spans[0].end)}>
                  <div className="head">
                    <span className={`dot ${SEV[f.severity]}`} title={SEV_LABEL[f.severity]} />
                    <h4>{f.title}</h4>
                    <span className={`chip ${SEV[f.severity]}`}>{SEV_LABEL[f.severity]}</span>
                  </div>
                  <div className="cite">{f.citation}</div>
                  <div className="body">
                    {f.spans.slice(0, 2).map((sp, i) => (
                      <div className="quote" key={i}>“{sp.text}”</div>
                    ))}
                    {f.missing.length > 0 && (
                      <ul className="missing">
                        {f.missing.map((m) => (
                          <li key={m}>Missing: {m}</li>
                        ))}
                      </ul>
                    )}
                    <p className="fix">{f.fix}</p>
                  </div>
                  <div className="actions" onClick={(e) => e.stopPropagation()}>
                    {lib.map((d) => (
                      <button key={d!.id} className="btn sm" onClick={() => insert(d!.body)} title={d!.body}>
                        Insert “{d!.title}”
                      </button>
                    ))}
                    {f.severity === 'blocking' && explaining !== f.ruleId && (
                      <button className="btn sm ghost" onClick={() => setExplaining(f.ruleId)}>
                        {just[f.ruleId] ? 'Edit explanation' : 'Explain instead'}
                      </button>
                    )}
                  </div>
                  {f.severity === 'blocking' && (explaining === f.ruleId || just[f.ruleId]) && (
                    <div style={{ margin: '8px 0 0 15px' }} onClick={(e) => e.stopPropagation()}>
                      <textarea
                        className="input"
                        rows={2}
                        value={just[f.ruleId] ?? ''}
                        autoFocus={explaining === f.ruleId}
                        onChange={(e) => setJust({ ...just, [f.ruleId]: e.target.value })}
                        placeholder="Why this is compliant as written, e.g. the pricing table renders next to this module (link it above)"
                      />
                      <div className="small faint" style={{ marginTop: 4 }}>The reviewer sees this next to the finding and decides.</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {!revising && content.trim() && (
            <div className="panel panel-body small muted">
              <div className="section-label">Routing</div>
              Risk <b style={{ color: 'var(--ink)' }}>{risk.tier}</b> (score {risk.score}
              {risk.reasons.length ? `: ${risk.reasons.join(', ')}` : ''}). Review SLA {risk.tier === 'high' ? 2 : risk.tier === 'medium' ? 3 : 5} business days
              {due ? `, due ${longDate(due.toISOString())}` : ''}.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
