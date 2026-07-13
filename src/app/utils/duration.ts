export function formatDuration(ms: number | undefined | null): string {
  if (ms == null || !isFinite(ms) || ms < 0) return '';
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

export function formatEstimated(ms: number | undefined | null): string {
  const base = formatDuration(ms);
  return base ? `~${base}` : '';
}

export function formatTotal(ms: number): string {
  if (ms <= 0) return '0m';
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

export function parseManualDuration(input: string): number | null {
  if (!input) return null;
  const trimmed = input.trim();
  const match = trimmed.match(/^(?:(\d+):)?(\d{1,2})(?::(\d{1,2}))?$/);
  if (!match) return null;
  const [, a, b, c] = match;
  if (a != null && c != null) {
    const h = parseInt(a, 10);
    const m = parseInt(b, 10);
    const s = parseInt(c, 10);
    if (m > 59 || s > 59) return null;
    return ((h * 3600) + (m * 60) + s) * 1000;
  }
  if (a != null) {
    const m = parseInt(a, 10);
    const s = parseInt(b, 10);
    if (s > 59) return null;
    return ((m * 60) + s) * 1000;
  }
  const only = parseInt(b, 10);
  return only * 60 * 1000;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
