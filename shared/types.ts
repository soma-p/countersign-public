export type Product = 'card' | 'loan' | 'mortgage';
export type Channel = 'web' | 'email' | 'sms' | 'search' | 'social' | 'direct_mail' | 'video';
export type Severity = 'blocking' | 'warning' | 'advisory';
export type Role = 'submitter' | 'reviewer' | 'lead';
export type Status = 'in_review' | 'changes_requested' | 'approved' | 'rejected';
export type RiskTier = 'high' | 'medium' | 'low';
export type Decision = 'approve' | 'approve_conditions' | 'changes' | 'reject';
export type FlagState = 'open' | 'confirmed' | 'dismissed';
export type CommentKind = 'required' | 'suggestion';

export const PRODUCTS: Record<Product, string> = {
  card: 'Credit card',
  loan: 'Personal loan',
  mortgage: 'Mortgage prequal',
};

export const CHANNELS: Record<Channel, string> = {
  web: 'Web page',
  email: 'Email',
  sms: 'SMS',
  search: 'Paid search',
  social: 'Paid social',
  direct_mail: 'Direct mail',
  video: 'Video / audio script',
};

export const STATUS_LABEL: Record<Status, string> = {
  in_review: 'In review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  rejected: 'Rejected',
};

export interface Span {
  start: number;
  end: number;
  text: string;
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  title: string;
  explanation: string;
  citation: string;
  fix: string;
  spans: Span[];
  /** Required elements that were not found (for trigger and required rules). */
  missing: string[];
  /** Library entries that satisfy this rule when inserted. */
  disclosureIds: string[];
}

export interface User {
  id: string;
  name: string;
  role: Role;
  team: string;
  initials: string;
}

export interface Partner {
  id: string;
  name: string;
}

export interface Disclosure {
  id: string;
  title: string;
  products: Product[];
  channels: Channel[];
  body: string;
  updatedAt: string;
  updatedBy: string;
}

export interface Version {
  submissionId: string;
  number: number;
  content: string;
  findings: Finding[];
  justifications: Record<string, string>;
  intakeCaught: string[];
  note: string;
  /** File name the copy was read from, if it was uploaded. */
  sourceFile: string;
  /** 'pdf' or 'image' when the copy was read from an upload; '' when typed or pasted. */
  /** 'scan' is a PDF with no text layer, read with OCR. */
  sourceKind: 'pdf' | 'image' | 'scan' | '';
  /** For image sources: the submitter confirmed the text against the image. */
  sourceChecked: boolean;
  createdAt: string;
  createdBy: string;
}

export interface Flag {
  submissionId: string;
  version: number;
  ruleId: string;
  state: FlagState;
  reason: string;
  userId: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  submissionId: string;
  version: number;
  quote: string;
  offset: number;
  body: string;
  kind: CommentKind;
  userId: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface EventRow {
  id: number;
  submissionId: string;
  type: string;
  userId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface SubmissionSummary {
  id: string;
  ref: string;
  title: string;
  product: Product;
  channel: Channel;
  partnerId: string | null;
  partnerName: string | null;
  launchDate: string;
  assetUrl: string;
  status: Status;
  riskTier: RiskTier;
  riskScore: number;
  riskReasons: string[];
  riskOverride: string | null;
  dueAt: string;
  submittedBy: string;
  assignee: string | null;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
  approvalId: string | null;
  approvedVersion: number | null;
  approvedAt: string | null;
  approvedBy: string | null;
  expiresAt: string | null;
  conditions: string;
  /** Counts from the current version's findings. */
  blocking: number;
  warnings: number;
  openRequired: number;
}

export interface SubmissionDetail extends SubmissionSummary {
  versions: Version[];
  flags: Flag[];
  comments: Comment[];
  events: EventRow[];
}
