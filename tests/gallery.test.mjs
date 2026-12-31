import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { snapshot, update } from '../scripts/update-projects.mjs'
import { demo, gallery } from '../scripts/cards.mjs'

const owner = 'FixtureUser'
const base = 'https://api.github.com/users/'+owner+'/repos?type=owner&per_page=100'
const link = n => '<'+base+'&page='+n+'>; rel="next"'
const repo = (id,name,extra = {}) => ({
  id, name, owner:{login:owner}, fork:false, visibility:'public', private:false,
  updated_at:'2025-01-01T00:00:00Z', stargazers_count:2, forks_count:1, ...extra
})
const ad = repo(1,'AdMorph')
const study = repo(2,'StudyGrid',{updated_at:'2025-04-01T00:00:00Z'})
const page = (data,link) => Response.json(data,{headers:link ? {link} : {}})
const prefix = 'Intro 🎉\r\n<!-- PROJECTS:START -->'
const suffix = '<!-- PROJECTS:END -->\r\nClosing  \r\n'

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(),'gallery-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  const path = join(root,'README.md')
  const dir = join(root,'assets','generated')
  await mkdir(dir,{recursive:true})
  await writeFile(path,prefix+'\r\nold\r\n'+suffix)
  await writeFile(join(dir,'keep.txt'),'unrelated')
  const run = (data,dryRun = false) => update({root,owner,dryRun,
    request: typeof data === 'function' ? data : async () => page(data)})
  const disk = async () => [await readFile(path,'utf8'), ...await Promise.all(
    (await readdir(dir)).sort().map(async f => [f,await readFile(join(dir,f),'utf8')]))]
  return {dir,path,run,disk}
}

test('public → private, deletion, transfer, forks and profile exclusion', async t => {
  const {run,disk,dir} = await workspace(t)
  const excluded = [repo(3,'fixtureuser'),repo(4,'fork',{fork:true})]
  const first = await run([ad,...excluded])
  assert.deepEqual([...first.files.keys()],['1.svg'])
  assert.match(first.readme,/AdMorph/)
  assert.ok(first.readme.startsWith(prefix+'\r\n') && first.readme.endsWith('\r\n'+suffix))
  assert.equal((await run([ad])).changed,false)
  const both = await run([ad,study])
  assert.ok(both.readme.indexOf('StudyGrid') < both.readme.indexOf('AdMorph'))
  assert.equal((await disk()).length,4)
  for (const transition of [[{...study,private:true,visibility:'private'}],
    [{...study,owner:{login:'Elsewhere'}}],[],[{...study,private:true}],[{...study,visibility:'internal'}]]) {
    await run([ad,study])
    await run([ad,...transition])
    assert.deepEqual((await readdir(dir)).sort(),['1.svg','keep.txt'])
    assert.equal((await disk())[0],first.readme)
  }
  assert.match((await run(excluded)).readme,/No public projects yet\./)
  assert.deepEqual(await readdir(dir),['keep.txt'])
})

test('dry run previews without writing',async t => {
  const {run,disk} = await workspace(t)
  const before = await disk()
  assert.equal((await run([ad],true)).files.size,1)
  assert.deepEqual(await disk(),before)
})

test('public endpoint, pagination, duplicate IDs, stable name sort',async () => {
  const hundred = Array.from({length:100},(_,i)=>repo(i+1,'lib'+i))
  const calls = []
  const result = await snapshot(owner,async (url,opts) => {
    calls.push(url)
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.redirect,'error')
    assert.ok(!new Headers(opts.headers).has('authorization'))
    return calls.length === 1 ? page(hundred,link(2)) : page([hundred[0],repo(101,'Alpha')])
  })
  assert.deepEqual(calls,[base,base+'&page=2'])
  assert.equal(result.length,101)
  assert.equal(result[0].name,'Alpha')
  assert.equal((await snapshot(owner,async url=>page(url===base ? hundred : []))).length,100)
})

test('failed or incomplete snapshots never edit the previous gallery',async t => {
  const {run,disk} = await workspace(t)
  await run([ad])
  const before = await disk()
  for (const failure of [
    async url=>url===base ? page([study],link(2)) : new Response('',{status:500}),
    async url=>url===base ? page([study],link(2)) : page([]),
    async ()=>page([study],link(3)),
    async ()=>page([study],link(2).replace('api.github.com','invalid.example')),
    async ()=>page([study],link(2).replace('next','last')),
    async ()=>new Response('',{status:403}),
    async ()=>new Response('',{status:429}),
    async ()=>new Response('[]',{status:206}),
    async ()=>page([{...ad,updated_at:'1'}]),
    async ()=>{throw Error('sensitive')},
    async ()=>new Response('sensitive'),
    async ()=>page({message:'sensitive'}),
    async ()=>page([{...ad,private:undefined}]),
    async ()=>page([{...ad,description:123}]),
    async ()=>page([{...ad,fork:null}])
  ]) {
    await assert.rejects(run(failure),err => !err.message.includes('sensitive'))
    assert.deepEqual(await disk(),before)
  }
})

test('marker errors fail before writing',async t=>{
  const {run,disk,path} = await workspace(t)
  for (const broken of [prefix,suffix,suffix+prefix,prefix+prefix+suffix,prefix+suffix+suffix]) {
    await writeFile(path,broken)
    const before = await disk()
    await assert.rejects(run([ad]),/marker pair/)
    assert.deepEqual(await disk(),before)
  }
})

test('escape markup, wrap Unicode, encode paths and validate homepages',()=>{
  const item = repo(8,'x"><script>/'+ '長'.repeat(80),{
    language:'<b>&',description:'A & B\n</text><script>alert(1)</script>\u0001🌏',
    homepage:'https://demo.example.org/path?a=1&b=(2)'})
  const {files,content} = gallery([item])
  const svg = files.get('8.svg')
  assert.doesNotMatch(svg+content,/<script>|<b>|\u0001/)
  assert.match(svg,/A &amp; B/)
  assert.match(svg,/🌏/)
  assert.equal(svg.match(/長/g).length,80)
  assert.match(content,/%3Cscript%3E%2F/)
  assert.match(content,/a=1&amp;b=%282%29/)
  for (const url of ['javascript:alert(1)','file:///x','//domain.org','http://127.1',
    'https://[::1]','http://foo.local','https://localhost','https://user@host.org','https://foo.test']) {
    assert.equal(demo(url),undefined)
    assert.doesNotMatch(gallery([{...item,homepage:url}]).content,/demo.svg/)
  }
  assert.equal(demo('http://site.org/'),'http://site.org/')
})
