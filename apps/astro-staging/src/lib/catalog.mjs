import { pageSize } from './routes.mjs';
import { env } from 'cloudflare:workers';
const publicKinds = ['blogs', 'notes', 'bookmarks'];
export const labels = { blogs: '文章', notes: '隨筆', bookmarks: '書籤' };
export const entryUrl = e => '/' + e.kind + '/' + e.slug + '/';
export const topicNames = {ai:'AI',future:'未來趨勢',music:'音樂',english:'English',personal:'個人'};
const part = /^[a-z0-9-]{1,150}$/;
export async function asset(path) {
  const res = await env.ASSETS.fetch(new Request('https://stage-catalog.invalid/catalog/'+path));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Staging catalog unavailable');
  return res.json();
}
export async function index() {
  const rows = await asset('index.json');
  if (!Array.isArray(rows) || !rows.length) throw new Error('Staging catalog is empty');
  return rows.filter(r => publicKinds.includes(r.kind) && part.test(r.slug));
}
export async function detail(kind,slug) {
  if (!publicKinds.includes(kind) || !part.test(slug)) return null;
  return asset('details/'+kind+'/'+slug+'.json');
}
const dateOrder = (a,b) => Date.parse(b.date)-Date.parse(a.date) || a.slug.localeCompare(b.slug);
export function select(rows,kind,tag,q) {
  return rows.filter(r=>(kind?r.kind===kind:r.kind!=='bookmarks') &&
    (!tag||r.tags.includes(tag)) &&
    (!q||[r.title,r.summary,r.searchText,...r.tags].some(v=>String(v??'').toLocaleLowerCase().includes(q.toLocaleLowerCase())))).sort(dateOrder);
}
export function legacyArticle(path,rows) {
  const s=path.replace(/^\/blog\/?/,'').replace(/\/$/,'');
  if (!s) return '/blogs/';
  const page=/^page\/([1-9][0-9]*)$/.exec(s);
  if(page){
    const n=Number(page[1]);
    if(!Number.isSafeInteger(n)||n>Math.ceil(rows.filter(r=>r.kind==='blogs').length/pageSize))return null;
    return n===1?'/blogs/':'/blogs/'+s+'/';
  }
  const i=rows.find(e=>e.kind==='blogs' && (e.slug===s || e.slug.replace(/^(\d{4})\d{4}-/,'$1/')===s));
  return i?entryUrl(i):null;
}
