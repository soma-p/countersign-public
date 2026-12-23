import type { ReactNode } from 'react';
import type { RiskTier, Severity, Status, User } from '../../shared/types';
import { STATUS_LABEL } from '../../shared/types';
import { dueLabel } from '../format';

export const SEV: Record<Severity, string> = { blocking: 'block', warning: 'warn', advisory: 'note' };
export const SEV_LABEL: Record<Severity, string> = { blocking: 'Blocking', warning: 'Warning', advisory: 'Advisory' };

/** Two overlapping seals: the first signature and the countersignature. */
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="16" r="9" fill="none" stroke="#15171c" strokeWidth="2.2" />
      <circle cx="20" cy="16" r="9" fill="#15171c" />
      <path d="M16.2 16.4l2.6 2.6 5-5.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

export function Avatar({ user, lg }: { user?: User; lg?: boolean }) {
  if (!user) return <span className={`avatar ${lg ? 'lg' : ''}`} style={{ background: 'transparent', border: '1px dashed #c9c9c3' }} title="Unassigned" />;
  return (
    <span className={`avatar ${lg ? 'lg' : ''}`} title={user.name}>
      {user.initials}
    </span>
  );
}

export function Risk({ tier, title }: { tier: RiskTier; title?: string }) {
  return (
    <span className={`risk ${tier}`} title={title}>
      <span className="bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {tier === 'high' ? 'High' : tier === 'medium' ? 'Medium' : 'Low'}
    </span>
  );
}

export function StatusChip({ status }: { status: Status }) {
  const tone = status === 'approved' ? 'ok' : status === 'rejected' ? 'block' : status === 'changes_requested' ? 'warn' : '';
  return <span className={`chip ${tone}`}>{STATUS_LABEL[status]}</span>;
}

export function Due({ iso, status }: { iso: string; status?: Status }) {
  if (status && status !== 'in_review') return <span className="due faint">–</span>;
  const d = dueLabel(iso);
  return <span className={`due ${d.tone}`}>{d.text}</span>;
}

export function Counts({ blocking, warnings }: { blocking: number; warnings: number }) {
  if (!blocking && !warnings) return <span className="faint small">None</span>;
  return (
    <span style={{ display: 'inline-flex', gap: 10 }} className="small">
      {blocking > 0 && (
        <span title={`${blocking} blocking`} style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
          <span className="dot block" />
          <span className="mono">{blocking}</span>
        </span>
      )}
      {warnings > 0 && (
        <span title={`${warnings} warnings`} style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
          <span className="dot warn" />
          <span className="mono">{warnings}</span>
        </span>
      )}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
