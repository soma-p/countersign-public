const DAY = 86_400_000;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayDiff(iso: string, now = new Date()) {
  return Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY);
}

export function dueLabel(iso: string, now = new Date()): { text: string; tone: '' | 'soon' | 'overdue' } {
  const d = new Date(iso);
  const diff = dayDiff(iso, now);
  if (d.getTime() < now.getTime()) {
    const days = Math.max(1, Math.round((now.getTime() - d.getTime()) / DAY));
    const hours = Math.round((now.getTime() - d.getTime()) / 3_600_000);
    return { text: hours < 24 ? `Overdue ${Math.max(hours, 1)}h` : `Overdue ${days}d`, tone: 'overdue' };
  }
  if (diff === 0) return { text: `Today ${time(iso)}`, tone: 'soon' };
  if (diff === 1) return { text: `Tomorrow ${time(iso)}`, tone: 'soon' };
  return { text: shortDate(iso, true), tone: '' };
}

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '');

export const shortDate = (iso: string, weekday = false) =>
  new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', {
    weekday: weekday ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
  });

export const longDate = (iso: string) =>
  new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export function ago(iso: string, now = new Date()) {
  const s = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  if (d < 7) return `${d}d ago`;
  return shortDate(iso);
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
