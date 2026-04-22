export function sanitizeTitle(title: string): string {
  const normalized = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bchatgpt\b/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "conversation";
}

export function formatTimestamp(date: Date): string {
  const year = String(date.getFullYear());
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

export function buildDownloadFileName(title: string, date: Date): string {
  return `chatgpt-${sanitizeTitle(title)}-${formatTimestamp(date)}.md`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
