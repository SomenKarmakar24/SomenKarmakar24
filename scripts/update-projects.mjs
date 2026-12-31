import { readFile, writeFile, readdir, mkdir, unlink, lstat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gallery } from './cards.mjs'

const start = '<!-- PROJECTS:START -->'
const end = '<!-- PROJECTS:END -->'
const login = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i
const count = n => Number.isSafeInteger(n) && n >= 0
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0
function requireValid(ok, message = 'Malformed public repository response') {
  if (!ok) throw new Error(message)
}

function validate(repo) {
  requireValid(repo && count(repo.id) && repo.id > 0 &&
    typeof repo.owner?.login === 'string' && login.test(repo.owner.login) &&
    typeof repo.name === 'string' && repo.name.trim() && !/^\.{1,2}$/.test(repo.name) &&
    typeof repo.private === 'boolean' && typeof repo.fork === 'boolean' &&
    ['private','public','internal'].includes(repo.visibility) &&
    typeof repo.updated_at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(repo.updated_at) &&
    Number.isFinite(Date.parse(repo.updated_at)) &&
    count(repo.stargazers_count) && count(repo.forks_count) &&
    ['description','language','homepage'].every(key => repo[key] == null || typeof repo[key] === 'string'))
}

// Follow only consecutive pages of the original public endpoint.
function pagination(header, endpoint, page) {
  if (!header) return {}
  const result = {}
  for (const item of header.split(',')) {
    const match = item.trim().match(/^<([^>]+)>;\s*rel="(next|last|prev|first)"$/)
    requireValid(match, 'Malformed pagination')
    const [,href,rel] = match
    let url
    try { url = new URL(href) } catch { throw new Error('Bad pagination URL') }
    const n = Number(url.searchParams.get('page'))
    requireValid(url.origin + url.pathname === endpoint && !url.username && !url.password &&
      url.searchParams.get('type') === 'owner' && url.searchParams.get('per_page') === '100' &&
      count(n) && n && !result[rel], 'Unexpected pagination destination')
    result[rel] = n
  }
  requireValid(!result.next || result.next === page+1, 'Nonconsecutive pagination')
  return result
}

export async function snapshot(owner, request = fetch) {
  requireValid(typeof owner === 'string' && login.test(owner), 'Supply a GitHub username')
  const endpoint = 'https://api.github.com/users/'+owner+'/repos'
  const found = new Map()
  const key = owner.toLowerCase()
  let last, expected = false
  for (let page = 1; ; page++) {
    const url = endpoint+'?type=owner&per_page=100'+(page === 1 ? '' : '&page='+page)
    const response = await request(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'profile-gallery' },
      redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(20000)
    }).catch(() => { throw new Error('Network error on page '+page) })
    requireValid(response.status === 200, 'GitHub HTTP '+response.status+' on page '+page)
    let data
    try { data = await response.json() } catch { throw new Error('Invalid JSON on page '+page) }
    requireValid(Array.isArray(data) && data.length <= 100 && (!expected || data.length), 'Invalid or incomplete page '+page)
    const links = pagination(response.headers.get('link'), endpoint, page)
    if (links.last) {
      requireValid(links.last >= page && (!last || last === links.last), 'Inconsistent page count')
      last = links.last
    }
    requireValid(!last || Boolean(links.next) === (page < last), 'Incomplete pagination')
    for (const repo of data) {
      validate(repo)
      if (repo.owner.login.toLowerCase() !== key || repo.visibility !== 'public' ||
          repo.private !== false || repo.fork !== false || repo.name.toLowerCase() === key) continue
      const prior = found.get(repo.id)
      if (!prior || Date.parse(repo.updated_at) > Date.parse(prior.updated_at)) found.set(repo.id, repo)
    }
    expected = Boolean(links.next)
    if (!expected && (data.length < 100 || page === last)) break
  }
  return [...found.values()].sort((a,b) => Date.parse(b.updated_at)-Date.parse(a.updated_at) ||
    compare(a.name,b.name) || a.id-b.id)
}

export async function update({root = fileURLToPath(new URL('../',import.meta.url)), owner, request, dryRun = false}) {
  const path = join(root,'README.md')
  const original = await readFile(path,'utf8')
  const left = original.indexOf(start), right = original.indexOf(end)
  requireValid(left >= 0 && right > left && left === original.lastIndexOf(start) &&
    right === original.lastIndexOf(end), 'Expected exactly one ordered PROJECTS marker pair')
  const repos = await snapshot(owner, request)
  const {files,content} = gallery(repos)
  const eol = original.includes('\r\n') ? '\r\n' : '\n'
  const readme = original.slice(0,left+start.length) + eol + content.replaceAll('\n',eol) + eol + original.slice(right)
  const dir = join(root,'assets','generated')
  const info = await lstat(dir).catch(e => { if (e.code !== 'ENOENT') throw e })
  requireValid(!info || info.isDirectory(), 'Expected a generated directory')
  const entries = info ? await readdir(dir,{withFileTypes:true}) : []
  const old = new Set()
  for (const entry of entries) {
    if (!/^\d+\.svg$/.test(entry.name)) continue
    requireValid(entry.isFile(), 'Unexpected generated file type')
    old.add(entry.name)
  }
  const changes = []
  for (const [name,svg] of files) {
    if (!old.delete(name) || (await readFile(join(dir,name),'utf8')) !== svg) changes.push(name)
  }
  const changed = readme !== original || !!changes.length || !!old.size
  if (!dryRun && changed) {
    await mkdir(dir,{recursive:true})
    for (const name of changes) await writeFile(join(dir,name),files.get(name))
    if (readme !== original) await writeFile(path, readme)
    for (const name of old) await unlink(join(dir,name))
  }
  return {readme,files,changed}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [owner,option,...extra] = process.argv.slice(2)
  const dryRun = option === '--dry-run'
  try {
    requireValid(owner && (!option || dryRun) && !extra.length, 'Usage: node scripts/update-projects.mjs OWNER [--dry-run]')
    const {readme,files,changed} = await update({owner,dryRun})
    if (dryRun) {
      const { preview } = await import('./preview.mjs')
      await preview(readme,files)
    }
    console.log(files.size+' public projects. '+(changed ? 'Changes detected.' : 'Up to date.'))
  } catch (e) {
    console.error('Gallery refresh failed. '+e.message)
    process.exitCode = 1
  }
}
