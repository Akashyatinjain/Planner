export function escapeCsvCell(value) {
  const raw = String(value ?? "");
  const formula = typeof value === "string" && (/^\s*[=+\-@]/.test(raw) || /^[\t\r\n]/.test(raw));
  const text = formula ? "'" + raw : raw;
  return '"' + text.replace(/"/g, '""') + '"';
}
