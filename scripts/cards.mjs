import { isIP } from 'node:net'

export function demo(value) {
  if (!value || /[\s\\\u0000-\u001f]/u.test(value) || !/^https?:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    const host = url.hostname.replace(/\.$/, '')
    if (url.username || url.password || isIP(host) || host.includes(':') ||
        !host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) ||
        !/\.[a-z][a-z0-9-]+$/i.test(host) ||
        /\.(localhost|local|test|invalid|example|internal|lan|home|onion|arpa)$/i.test(host)) return
    return url.href.replace(/[()'<>\x60]/g, c => '%' + c.charCodeAt(0).toString(16))
  } catch { return }
}

export const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
function wrap(value, limit) {
  const lines = []
  let line = '', width = 0
  for (const word of value.toWellFormed().replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\ufffe\uffff]/gu, ' ').trim().split(/\s+/)) {
    const parts = Array.from(segmenter.segment(word), ({segment}) => segment)
    const size = c => /^[\x20-\x7e]$/.test(c) ? 1 : 2
    if (line && width + 1 + parts.reduce((n,c) => n + size(c), 0) > limit) {
      lines.push(line)
      line = ''
      width = 0
    }
    if (line) { line += ' '; width++ }
    for (const c of parts) {
      if (width + size(c) > limit) {
        lines.push(line)
        line = ''
        width = 0
      }
      line += c
      width += size(c)
    }
  }
  if (line) lines.push(line)
  return lines
}

function card(repo) {
  const title = wrap(repo.name, 24)
  const description = wrap(repo.description ?? '', 37)
  const language = wrap(repo.language ?? '', 35)
  const body = 60 + (title.length - 1) * 24
  const meta = body + description.length * 20 + 11
  const height = meta + language.length * 20 + 28
  const rows = (lines, x, y, step) => lines.map((line, i) =>
    '<text x="'+x+'" y="'+(y+i*step)+'">'+escape(line)+'</text>').join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="${height}" viewBox="0 0 360 ${height}" font-family="Consolas, 'Liberation Mono', monospace" font-size="14" fill="#f0f6fc">
<rect x=".75" y=".75" width="358.5" height="${height-1.5}" rx="10" fill="#0d1117" stroke="#30363d" stroke-width="1.5"/>
<path d="M19 18H33V32H21V18M19 18V35H33M24 22H29" stroke="#39ff14" stroke-width="2" fill="none"/>
<g fill="#39ff14" font-size="19" font-weight="bold">
${rows(title,44,33,24)}
</g>
${rows(description,18,body,20)}
<path d="M18 ${meta-21}H342" stroke="#30363d"/>
<g fill="#c4ced8">
${language.length ? '<circle cx="23" cy="'+(meta-4)+'" r="5" fill="#39ff14"/>' : ''}
${rows(language,36,meta,20)}
<g transform="translate(18 ${meta+language.length*20})">
<path d="M8-13L10-8L16-7L12-3L13 2L8-1L3 2L4-3L0-7L6-8Z" fill="none" stroke="#c4ced8"/>
<text x="23">${repo.stargazers_count} stars</text>
<g transform="translate(171 -11)" stroke="#c4ced8" fill="none" stroke-width="1.5"><path d="M2 2V6H14V2M8 6V11"/><circle cx="2" r="2"/><circle cx="14" r="2"/><circle cx="8" cy="13" r="2"/></g>
<text x="195">${repo.forks_count} forks</text>
</g></g>
</svg>\n`
}

export function gallery(repos) {
  const files = new Map()
  const links = repos.map(repo => {
    const file = repo.id + '.svg'
    files.set(file, card(repo))
    const name = escape(repo.name)
    const url = 'https://github.com/'+repo.owner.login+'/'+encodeURIComponent(repo.name)
    const home = demo(repo.homepage)
    const width = home ? 300 : 360
    return `<a href="${url}"><img src="assets/generated/${file}" alt="${name} on GitHub" width="${width}"></a>` +
      (home ? `<a href="${escape(home)}"><img src="assets/demo.svg" width="40" alt="Live demo for ${name}"></a>` : '')
  })
  return { files, content: links.join('\n') || 'No public projects yet.' }
}
