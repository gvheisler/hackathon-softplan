/** Dispara o download de um texto como arquivo, no navegador. */
export function downloadText(filename: string, content: string, mime = "text/plain") {
  // BOM para o Excel reconhecer UTF-8 em CSV.
  const blob = new Blob(["﻿", content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
