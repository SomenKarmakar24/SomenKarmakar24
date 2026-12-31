import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = new URL('../',import.meta.url)

// Small offline renderer for this README's Markdown subset. No remote images.
export async function preview(markdown, files = new Map()) {
  const body = markdown.replaceAll('\r','').trim().split(/\n\n+/).map(block => {
    if (block.startsWith('### ')) return '<h3><code>'+block.slice(5,-1)+'</code></h3>'
    return '<p>'+block.replace(/\*\*([^*<>\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/!\[([^\]]*)\]\((assets\/[^)]+)\)/g, '<img alt="$1" src="$2">')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>')+'</p>'
  }).join('\n')
  let html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Somen Karmakar’s Matrix GitHub README</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0d1117;color:#f0f6fc;font:16px/1.5 "Segoe UI",Arial,sans-serif}
main{max-width:900px;margin:24px auto;border:1px solid #30363d;padding:24px;border-radius:8px}
img{max-width:100%;height:auto}p{margin:0 0 16px}p:last-child{margin-bottom:0}
h3{margin:24px 0 16px;font-size:20px;line-height:1.25}code{background:#80889026;border-radius:6px;padding:.2em .4em;font:600 85% Consolas,monospace}
a{color:#58a6ff;text-decoration:none}a:hover{text-decoration:underline}
@media(max-width:650px){main{padding:16px;margin:0;border:0}}
@media(prefers-color-scheme:light){body{background:white;color:#1f2328}main{border-color:#d1d9e0}a{color:#0969da}}
</style><main>${body}</main></html>`
  for (const [,attr,src] of body.matchAll(/(src|srcset)="(assets\/[\w./-]+\.svg)"/g)) {
    if (src.includes('..')) throw new Error('Unexpected asset path')
    const svg = src.startsWith('assets/generated/') && files.has(src.split('/').at(-1))
      ? files.get(src.split('/').at(-1)) : await readFile(new URL(src,root))
    html = html.replaceAll(attr+'="'+src+'"', attr+'="data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')+'"')
  }
  await mkdir(new URL('.preview/',root),{recursive:true})
  await writeFile(new URL('.preview/index.html',root),html)
  console.log('Open .preview/index.html')
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await preview(await readFile(new URL('README.md',root),'utf8'))
}
