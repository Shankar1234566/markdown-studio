export function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function parseMarkdown(md) {
  const out = [], toc = [];
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      const level = h[1].length;
      const slug = h[2].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      toc.push({ level, text: h[2], slug });
      out.push('<h' + level + ' id=' + JSON.stringify(slug) + '>' + escapeHtml(h[2]) + '</h' + level + '>');
      continue;
    }
    out.push('<p>' + escapeHtml(line) + '</p>');
  }
  return { html: out.join('\n'), toc };
}
