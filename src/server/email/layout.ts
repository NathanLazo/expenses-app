/**
 * Plantilla de los correos. HTML con tablas y estilos en línea porque es lo
 * único que se ve igual en Gmail, Outlook y Apple Mail; los colores van a mano
 * porque un correo no puede leer los tokens de `globals.css`.
 */
interface EmailContent {
  preview: string;
  heading: string;
  paragraphs: string[];
  action: { label: string; url: string };
  footnote: string;
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function renderEmail(content: EmailContent) {
  const url = escapeHtml(content.action.url);

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(content.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f7f8;font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(content.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f7f8">
<tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #e6e6ec;border-radius:8px">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#202123">Zen Expenses</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;font-weight:600;color:#202123">${escapeHtml(content.heading)}</h1>
${content.paragraphs
  .map(
    (text) =>
      `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#40414f">${escapeHtml(text)}</p>`,
  )
  .join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0">
<tr><td style="background:#202123;border-radius:5px">
<a href="${url}" style="display:inline-block;padding:12px 20px;font-size:15px;font-weight:500;color:#ffffff;text-decoration:none">${escapeHtml(content.action.label)}</a>
</td></tr>
</table>
<p style="margin:0;font-size:13px;line-height:20px;color:#6b6c7b">${escapeHtml(content.footnote)}</p>
</td></tr>
</table>
<p style="max-width:480px;margin:16px auto 0;font-size:12px;line-height:18px;color:#6b6c7b;word-break:break-all">Si el botón no funciona, copia este enlace: ${url}</p>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    content.heading,
    ...content.paragraphs,
    `${content.action.label}: ${content.action.url}`,
    content.footnote,
  ].join("\n\n");

  return { html, text };
}
