import type { Disclosure, Partner, SubmissionDetail, SubmissionSummary, User } from '../shared/types';

const KEY = 'countersign.user';
export const getPersona = () => localStorage.getItem(KEY) ?? 'u_priya';
export const setPersona = (id: string) => localStorage.setItem(KEY, id);

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-user': getPersona() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface Bootstrap {
  users: User[];
  partners: Partner[];
  disclosures: Disclosure[];
}

export interface Insights {
  windowDays: number;
  approved: number;
  rejected: number;
  medianCycleDays: number | null;
  roundsPerApproval: number | null;
  firstPassRate: number | null;
  caughtAtIntake: number;
  submittedInWindow: number;
  open: number;
  waitingOnSubmitter: number;
  overdue: number;
  weekly: { weekEnding: string; approved: number }[];
  topFindings: { ruleId: string; title: string; severity: string; count: number; topSource: string; topSourceShare: number }[];
  sources: { source: string; submissions: number; blockingPerSubmission: number; roundsPerApproval: number | null }[];
  aging: { label: string; count: number }[];
}

export const api = {
  bootstrap: () => req<Bootstrap>('GET', '/bootstrap'),
  list: (scope: 'queue' | 'mine' | 'approved' | 'all') => req<SubmissionSummary[]>('GET', `/submissions?scope=${scope}`),
  get: (id: string) => req<SubmissionDetail>('GET', `/submissions/${id}`),
  create: (body: unknown) => req<SubmissionDetail>('POST', '/submissions', body),
  revise: (id: string, body: unknown) => req<SubmissionDetail>('POST', `/submissions/${id}/versions`, body),
  assign: (id: string, userId: string | null) => req<SubmissionDetail>('POST', `/submissions/${id}/assign`, { userId }),
  flag: (id: string, ruleId: string, state: string, reason = '') =>
    req<SubmissionDetail>('POST', `/submissions/${id}/findings/${ruleId}`, { state, reason }),
  comment: (id: string, body: { quote: string; offset: number; body: string; kind: string }) =>
    req<SubmissionDetail>('POST', `/submissions/${id}/comments`, body),
  resolve: (commentId: string, submissionId: string, resolved: boolean) =>
    req<SubmissionDetail>('POST', `/comments/${commentId}/resolve`, { resolved, submissionId }),
  decide: (id: string, body: unknown) => req<SubmissionDetail>('POST', `/submissions/${id}/decision`, body),
  risk: (id: string, tier: string, reason: string) => req<SubmissionDetail>('POST', `/submissions/${id}/risk`, { tier, reason }),
  editDisclosure: (id: string, title: string, body: string) => req('PUT', `/disclosures/${id}`, { title, body }),
  insights: () => req<Insights>('GET', '/insights'),
  reset: () => req('POST', '/admin/reset'),
};
