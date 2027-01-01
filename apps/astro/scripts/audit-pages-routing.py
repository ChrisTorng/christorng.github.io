#!/usr/bin/env python3
"""Read-only, public live-site audit. No account secrets or private Pages are probed."""
import concurrent.futures as cf
import json, os, re, urllib.request, urllib.error, urllib.parse
from pathlib import Path

OWNER = 'ChrisTorng'
HOST = 'https://christorng.idv.tw'
API = 'https://api.github.com'
TOKEN = os.environ.get('GH_TOKEN', '')
def get_json(url):
    req = urllib.request.Request(url, headers={'User-Agent':'pages-route-audit','Accept':'application/vnd.github+json', **({'Authorization':'Bearer '+TOKEN} if TOKEN else {})})
    with urllib.request.urlopen(req,timeout=20) as r:
        return json.load(r)
repos = []
for page in range(1,10):
    rows = get_json(f'{API}/users/{OWNER}/repos?type=owner&per_page=100&page={page}')
    repos.extend(rows)
    if len(rows)<100: break
pages = [r for r in repos if r.get('has_pages') and not r.get('private')]
def probe(url):
    try:
        req = urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; public Pages availability audit)'})
        with urllib.request.urlopen(req,timeout=15) as r:
            data = r.read(300000).decode('utf-8','replace')
            m = re.search(r'<title[^>]*>(.*?)</title>', data,re.S|re.I)
            return {'status':r.status,'final':r.url,'title':re.sub(r'\s+',' ',m[1]).strip()[:150] if m else '', 'blog_shell':'id="site-shell-css"' in data, 'trinity': '你落入了哪一種三位一體異端' in data}
    except urllib.error.HTTPError as e: return {'status':e.code,'final':e.url}
    except Exception as e: return {'status':None,'error':str(e)[:200]}
def audit_repo(r):
    name=r['name']
    if name.lower()==OWNER.lower()+'.github.io': return None
    default=HOST+'/'+urllib.parse.quote(name)+'/'
    homepage=r.get('homepage') or ''
    url=homepage if urllib.parse.urlparse(homepage).hostname in ('christorng.github.io','christorng.idv.tw') or (urllib.parse.urlparse(homepage).hostname or '').endswith('.christorng.idv.tw') else default
    if url.startswith('http:'): url='https:'+url[5:]
    return {'repo':name,'homepage':homepage,'tested':url,**probe(url)}
with cf.ThreadPoolExecutor(max_workers=6) as pool:
    checked=[r for r in pool.map(audit_repo,pages) if r]
blog_paths=['/','/?q=Trinity','/blogs/','/notes/','/bookmarks/','/about/','/projects/','/feed.xml','/sitemap.xml','/_original-ui/shell.mjs','/static/favicons/favicon.ico']
with cf.ThreadPoolExecutor(max_workers=2) as pool:
    blog=[{'path':p,**r} for p,r in zip(blog_paths,pool.map(probe,[HOST+p for p in blog_paths]))]
report={'public_repositories':len(repos),'pages_enabled':len(pages),'projects':checked,'blog':blog}
Path('pages-routing-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
bad=[r for r in checked if r.get('blog_shell') or (r['repo'].lower()=='trinity' and (r['status']!=200 or not r.get('trinity')))]
bad.extend(r for r in blog if r['status']!=200)
if bad: raise SystemExit('Critical routing / Blog failures: '+json.dumps(bad,ensure_ascii=False))
