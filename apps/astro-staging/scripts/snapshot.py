"""Build reproducible Astro inputs from anonymous public endpoints only.

Requires Python + lxml. Does not access draft/admin endpoints or production credentials.
"""
import argparse, os, concurrent.futures, html as html_escape, json, re, shutil, subprocess
import unicodedata
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit, unquote
from lxml import etree, html
ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://christorng.idv.tw'
TAGS = {'ai':'AI','future':'未來趨勢','music':'音樂','english':'English','personal':'個人'}

# Preserve inline punctuation and text; separate blocks, not every text node.
ARTICLE_BLOCKS = set('address article aside blockquote br dd details div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section summary table td th tr ul'.split())
ARTICLE_NON_TEXT = set('audio embed iframe img math object script style svg template video'.split())
ARTICLE_LIMIT = 200

def article_excerpt(body):
    if not body.strip():
        return ''
    root = html.fragment_fromstring(body, create_parent='div')
    parts = []
    def visit(node):
        if not isinstance(node.tag, str):
            return
        tag = node.tag.lower()
        if tag in ARTICLE_NON_TEXT or 'hidden' in node.attrib or node.get('aria-hidden') == 'true':
            return
        block = tag in ARTICLE_BLOCKS
        if block:
            parts.append(' ')
        if node.text:
            parts.append(node.text)
        for child in node:
            visit(child)
            if child.tail:
                parts.append(child.tail)
        if block:
            parts.append(' ')
    visit(root)
    text = ' '.join(''.join(parts).split())
    if len(text) <= ARTICLE_LIMIT:
        return text
    # Do not cut immediately before a combining mark or in a joined glyph.
    stop = ARTICLE_LIMIT
    while stop < len(text) and (unicodedata.category(text[stop]).startswith('M') or '\u200d' in text[stop-1:stop+1]):
        stop -= 1
        if not stop:
            break
    return text[:stop].rstrip()

def get(path):
    if not path.startswith('/') or path.startswith('//') or any(c in path for c in '\r\n'):
        raise ValueError('Expected public same-origin path')
    result=subprocess.run(['curl','-fsS','--retry','2','--max-time','20','--max-filesize','5000000',
        '-w','%{http_code}',ORIGIN+path],capture_output=True)
    status=result.stdout[-3:]
    if result.returncode or status!=b'200':raise ValueError(f'{path}: HTTP {status!r} {result.stderr[:250]!r}')
    return result.stdout[:-3]

def slug(url,prefix):
    p=urlsplit(url)
    if p.scheme!='https' or p.netloc!='christorng.idv.tw' or not p.path.startswith('/'+prefix+'/'):
        raise ValueError('Unexpected public item route')
    s=unquote(p.path).split('/')[2]
    if not re.fullmatch(r'[a-z0-9-]+',s):raise ValueError('Unexpected permalink')
    return s

SAFE='a abbr article aside audio b blockquote br caption cite code col colgroup dd del details div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img kbd li mark math mfrac mi mn mo mover mrow msqrt mstyle msub msubsup msup mtable mtd mtr munder munderover ol p picture pre q s samp section small source span strong sub summary sup table tbody td th thead time tr track u ul var video wbr'.split()
DROP={'script','style','noscript','template','iframe','object','embed','input','form','button','textarea','select','link','meta','svg'}
SAFE_ATTR={'class','id','title','alt','width','height','role','aria-hidden','aria-label','datetime','controls','preload','type','media','sizes','loading','decoding','start','colspan','rowspan','style','open','display','xmlns','encoding','mathvariant','stretchy','fence','separator','accent','columnalign','rowspacing'}
URL_ATTR={'href','src','poster','cite'}
STYLE=re.compile(r'^(?:(?:[a-z-]+)[ ]*:[ ]*[-+.0-9a-zA-Z% ,!#/]+;?[ ]*)+$')
def safe_url(v):
    v=v.strip()
    try: p=urlsplit(v)
    except ValueError: return ''
    if p.scheme and p.scheme not in ('https','http','mailto','tel'): return ''
    if v.startswith('//') or any(c in v for c in '\r\n\t\\'): return ''
    rel=p.path
    if p.netloc=='christorng.idv.tw' or not p.netloc and not p.scheme:
        if rel.startswith('/blog-assets/'): return 'https://assets.christorng.idv.tw/'+rel.removeprefix('/blog-assets/')
        if rel.startswith('/blog-media/'): return 'https://media.christorng.idv.tw/'+rel.removeprefix('/blog-media/')
        if rel.startswith('/static/'): return ORIGIN+rel
        if re.match(r'^/(blog|notes|bookmarks|tags|projects|about)(?:/|$)',rel):
            return re.sub(r'^/blog(?=/|$)','/blogs',rel)+('?' + p.query if p.query else '')+('#' + p.fragment if p.fragment else '')
    return v

def sanitized(fragment):
    n=html.fragment_fromstring(fragment,create_parent='div')
    for e in list(n.iterdescendants()):
        if not isinstance(e.tag,str):e.getparent().remove(e);continue
        if e.tag in DROP:e.drop_tree();continue
        if e.tag not in SAFE:e.drop_tag();continue
        for k,v in list(e.attrib.items()):
            if k in URL_ATTR:
                v=safe_url(v)
                if v:e.set(k,v)
                else:del e.attrib[k]
            elif e.tag=='a' and k=='target' and v=='_blank':
                continue
            elif k=='srcset':
                vals=[]
                for item in v.split(','):
                    u,_,size=item.strip().partition(' ')
                    u=safe_url(u)
                    if u:vals.append(u+' '+size)
                if vals:e.set(k,', '.join(vals))
                else:del e.attrib[k]
            elif k not in SAFE_ATTR or k=='style' and not STYLE.fullmatch(v):del e.attrib[k]
        if e.tag=='a' and e.get('target')=='_blank':e.set('rel','noopener noreferrer')
        if e.tag=='img':e.set('referrerpolicy','no-referrer')
        if e.tag in ('audio','video'):
            e.set('controls','controls')
            e.set('preload','none')
    return html_escape.escape(n.text or '')+''.join(html.tostring(x,encoding='unicode') for x in n)

def copyable_note_text(fragment):
    root=html.fragment_fromstring(fragment,create_parent='div')
    for node in root.xpath('.//p|.//h1|.//h2|.//h3|.//li|.//blockquote|.//pre|.//br|.//tr'):
        node.tail='\n\n'+(node.tail or '')
    return '\n\n'.join(' '.join(line.split()) for line in root.text_content().splitlines() if line.strip())[:27000]

def note_excerpt(fragment):
    root=html.fragment_fromstring(fragment,create_parent='div')
    prose=root.xpath('.//article[not(ancestor::aside)]/div[contains(concat(" ",normalize-space(@class)," ")," prose ")]')
    # Exclude the note's heading and embedded bookmark/related-note metadata.
    if prose:
        root=prose[-1]
    else:
        for el in root.xpath('.//aside|.//time|.//h1|.//h2'):
            el.drop_tree()
    return ' '.join(copyable_note_text(html.tostring(root,encoding='unicode')).split())

def copyable_public_url(value):
    if not isinstance(value,str) or len(value)>4096 or any(c.isspace() or c=='\\' for c in value):
        return ''
    try:
        parsed=urlsplit(value)
        if parsed.scheme in ('http','https') and parsed.hostname and parsed.username is None and parsed.password is None:
            return value
    except ValueError:
        pass
    return ''

def api_note(row, public_bookmark_ids):
    # Input is fetched only from the anonymous published Notes list. Legacy
    # cached bookmark titles/URLs are unnecessary and might have gone stale.
    keys=('id','slug','rss_guid','title','markdown','status','created_at','updated_at','published_at','tags')
    return {k:row.get(k) for k in keys} | {
        'bookmark_id':row.get('bookmark_id') if row.get('bookmark_id') in public_bookmark_ids else None,
        'bookmark_title':None,'bookmark_url':None,
    }

def api_bookmark(row):
    days=('created_at','updated_at','published_at','starred_at','status_at')
    keys=('id','slug','rss_guid','title','title_original','title_zh','summary','source','status','tags','redirect_title')
    urls=('url','normalized_url','redirect_url','image_url','preferred_url')
    reading=row.get('reading_summary') or {}
    metrics=lambda name:{k:reading[name].get(k) for k in ('chars','words','cjk','english','minutes')
                         if isinstance(reading[name].get(k),(int,float))} if isinstance(reading.get(name),dict) else {}
    summary={'summary':reading['summary'],'original':metrics('original'),'summary_metrics':metrics('summary_metrics'),
             'reduction_percent':reading.get('reduction_percent') if isinstance(reading.get('reduction_percent'),(int,float)) else None,
             'stats_lines':[v[:120] for v in (reading.get('stats_lines') or []) if isinstance(v,str)][:3]
             } if isinstance(reading.get('summary'),str) else None
    refs=[{'url':ref['url'],'title':str(ref.get('title') or '')[:500],
           'kind':'hacker-news' if ref.get('kind')=='hacker-news' else 'link'}
          for ref in (row.get('references') or []) if isinstance(ref,dict) and copyable_public_url(ref.get('url'))]
    return ({k:row.get(k) for k in keys} | {k:copyable_public_url(row.get(k)) or None for k in urls}
            | {k:row.get(k) if re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(row.get(k) or '')) else None for k in days}
            | {'read_at':None,'references':refs,'reading_summary':summary})

def public_bookmark_aliases(bookmarks, resolve=None):
    """Recover only old slugs whose stable public GUID still resolves through a single 308."""
    if resolve is None:
        def resolve(old):
            path=ORIGIN+'/bookmarks/'+old+'/'
            r=subprocess.run(['curl','-sS','--max-time','12','-o','/dev/null','-w','%{http_code} %{redirect_url}',path],
                             capture_output=True,text=True)
            return r.stdout.strip() if r.returncode==0 else ''
    proposed={}
    for canonical,row in bookmarks.items():
        if not re.fullmatch(r'[a-z0-9-]{1,100}',canonical):continue
        try:
            link=urlsplit(row.get('rss_guid') or '')
        except ValueError:
            continue
        match=re.fullmatch(r'/bookmarks/([a-z0-9-]{1,100})/?',link.path)
        if not match or link.scheme!='https' or link.netloc!='christorng.idv.tw' or link.query or link.fragment:continue
        old=match.group(1)
        if old in bookmarks or old in {'view','api','admin','tags','page'} or old==row.get('id'):continue
        proposed.setdefault(old,set()).add(canonical)
    verified={}
    for name,targets in sorted(proposed.items()):
        if len(targets)!=1:continue
        target=next(iter(targets))
        if resolve(name)=='308 '+ORIGIN+'/bookmarks/'+target+'/':
            verified[name]=target
    return verified

def xml_feed(path):
    feed=etree.fromstring(get(path),parser=etree.XMLParser(resolve_entities=False,no_network=True))
    out={}
    for item in feed.findall('./channel/item'):
        link=item.findtext('link','')
        guid=item.find('guid')
        out[link]=dict(title=item.findtext('title',''),guid=guid.text if guid is not None else link,
            permalink=guid is not None and guid.get('isPermaLink')=='true',
            date=parsedate_to_datetime(item.findtext('pubDate')).isoformat(),
            body=sanitized(item.findtext('{http://purl.org/rss/1.0/modules/content/}encoded') or item.findtext('description','')),
            tags=[c.text for c in item.findall('category') if c.text])
    return out

# These two paths are public in both the 20260330 MDX and its anonymous HTML.
# Never turn an arbitrary article link into an active media request.
PIANO_VIDEOS = frozenset((
    'https://media.christorng.idv.tw/piano/video/three-hands-piano.mp4',
    'https://media.christorng.idv.tw/piano/video/la-campanella-opening.mp4',
))

def restore_public_article_video(slug, prose):
    if slug != '20260330-my-piano':
        return
    for figure in prose.xpath('./figure[count(*)=1 and a[@href]]'):
        link=figure[0]
        title=' '.join(link.text_content().split())
        if link.get('href') not in PIANO_VIDEOS or not title.startswith('觀看影片：'):
            continue
        figure.set('class','snapshot-video')
        title=title.removeprefix('觀看影片：').strip()
        player=etree.Element('video', src=link.get('href'), attrib={'aria-label':title})
        figure.insert(0,player)
        caption=etree.SubElement(figure,'figcaption')
        link.attrib.pop('class',None)
        caption.append(link)

def article(row,rss):
    src=row['url']
    s=slug(src,'blog')
    p=html.fromstring(get(urlsplit(src).path))
    prose=p.xpath('//main//*[contains(concat(" ",normalize-space(@class)," ")," prose ")]')
    if not prose:raise ValueError('Missing public body '+s)
    restore_public_article_video(s,prose[0])
    body=sanitized(html.tostring(prose[0],encoding='unicode'))
    f=rss.get(src,{})
    return dict(kind='blogs',slug=s,title=row['title'],date=f.get('date',row['date']),tags=row['tags'],summary=row['summary'],
                guid=f.get('guid',src),permalink=f.get('permalink',True),body=body)

def tabs_as_html(path,q):
    node=html.fromstring(get(path)).xpath(q)
    return sanitized(html.tostring(node[0],encoding='unicode')) if node else ''

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--refresh-production',action='store_true')
    p.add_argument('--reuse',action='store_true')
    p.add_argument('--article-candidate',type=Path)
    args=p.parse_args()
    if not args.refresh_production or os.environ.get('CI'):
        p.error('Automatic refresh is disabled. Use restore-staging-snapshot.py, not a production crawl.')
    target=ROOT/'src'/'generated'/'articles.json'
    assets=ROOT/'public'/'catalog'; details=assets/'details'
    # A repeat snapshot must not leave stale public files for items since unpublished.
    if assets.exists():shutil.rmtree(assets)
    details.mkdir(parents=True)
    notes=xml_feed('/notes/feed.xml')
    bookmarks=xml_feed('/bookmarks/feed.xml')
    ar=xml_feed('/feed.xml')
    # Retain the source article feed HTML where present (notably PNG math),
    # including older entries reachable only in typed categories.
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        for feed in ex.map(xml_feed,('/tags/'+t+'/feed.xml' for t in TAGS)):
            for link,item in feed.items():ar.setdefault(link,item)
    authored=set()
    index=json.loads(get('/articles-index.json'))['items']
    if args.reuse and target.exists():
        articles=json.loads(target.read_text())
    else:
        with concurrent.futures.ThreadPoolExecutor(6) as ex:articles=list(ex.map(lambda x:article(x,ar),index))
    if {a['slug'] for a in articles}!={slug(r['url'],'blog') for r in index}:raise ValueError('Article snapshot/index mismatch')
    target.parent.mkdir(exist_ok=True);target.write_text(json.dumps(articles,ensure_ascii=False,separators=(',',':')))
    if args.article_candidate:
        combined={e['slug']:e for e in articles}
        for r in json.loads(args.article_candidate.read_text()):
            if r.get('kind')!='blogs' or r.get('draft') or not re.fullmatch('[a-z0-9-]{1,130}',r.get('slug','')):
                raise ValueError('Invalid prebuilt article candidate')
            original=combined.get(r['slug'])
            if original and (r['guid']!=original['guid'] or datetime.fromisoformat(r['date']).astimezone(timezone.utc)!=datetime.fromisoformat(original['date']).astimezone(timezone.utc)):
                raise ValueError('Article candidate changed existing GUID or publication date')
            r['body']=sanitized(r['body'])
            combined[r['slug']]=r
            authored.add(r['slug'])
        articles=sorted(combined.values(),key=lambda r:datetime.fromisoformat(r['date']),reverse=True)
    published=[]
    def read_bookmarks(page):
        return json.loads(get('/bookmarks/api/?filter=published&page='+str(page)))
    first=read_bookmarks(1)
    bookmark_rows={}
    with concurrent.futures.ThreadPoolExecutor(4) as concurrent_downloads:
        pages=[first,*concurrent_downloads.map(read_bookmarks,range(2,first['pages']+1))]
    for page in pages:
        for row in page['items']:
            if row.get('status') in (3,4) and row.get('slug'):
                bookmark_rows[row['slug']]=row
    # The anonymous list, not a potentially stale RSS entry, authorizes the copy.
    first_notes=json.loads(get('/notes/api/?page=1'))
    note_rows={}
    for page in [first_notes,*[json.loads(get('/notes/api/?page='+str(n))) for n in range(2,first_notes['pages']+1)]]:
        for row in page['items']:
            if row.get('status')=='published' and re.fullmatch('[a-z0-9-]{1,150}',row.get('slug') or ''):
                note_rows[row['slug']]=row
    public_bookmark_ids={r['id'] for r in bookmark_rows.values()}
    for kind, feed, mapping in [
        ('notes',notes,{v:k for k,v in TAGS.items()}),
        ('bookmarks',bookmarks,{x[k]:x['id'] for x in json.loads(get('/bookmarks/api/tags')) for k in ('name','name_zh') if x.get(k)}),
    ]:
        for url, e in feed.items():
            s=slug(url,kind)
            # RSS is cached; publication may have been revoked since its render.
            if s not in (bookmark_rows if kind=='bookmarks' else note_rows):continue
            e.update(kind=kind,slug=s,tags=[mapping.get(t,t.lower()) for t in e['tags']])
            if not all(re.fullmatch('[a-z0-9-]+', t) for t in e['tags']):raise ValueError('Unmapped public tag')
            meta=(bookmark_rows if kind=='bookmarks' else note_rows).get(s,{})
            if meta.get('id'): e['id']=meta['id']
            if kind=='bookmarks':
                e.update(publicDay=meta.get('status_at'),recommended=meta.get('status')==4,
                         searchText=' '.join(meta.get(k) or '' for k in ('title_original','url','redirect_url','summary')))
            path=details/kind/(s+'.json');path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(e|({'copyText':copyable_note_text(e['body'])} if kind=='notes' else {}),ensure_ascii=False,separators=(',',':')))
            flat=note_excerpt(e['body']) if kind=='notes' else ' '.join(html.fromstring('<div>'+e['body']+'</div>').text_content().split())
            published.append({k:v for k,v in e.items() if k!='body'} | {'summary':flat[:140].rstrip()+('…' if len(flat)>140 and kind=='notes' else '')})
    # Preserve the existing published archive without requesting each detail URL.
    # RSS enrollment remains limited to entries with a canonical source GUID/date.
    rich={e['slug']:e for e in published if e['kind']=='bookmarks'}
    tag_sources=json.loads(get('/bookmarks/api/tags'))
    tag_map={x[k]:x['id'] for x in tag_sources for k in ('name','name_zh') if x.get(k)}
    def api_snapshot(name,value):
        (assets/('api-'+name+'.json')).write_text(json.dumps(value,ensure_ascii=False,separators=(',',':')))
    api_snapshot('notes',[api_note(r,public_bookmark_ids) for r in note_rows.values()])
    api_snapshot('bookmarks',[api_bookmark(r) for r in bookmark_rows.values()])
    api_snapshot('bookmark-tags',[{k:r.get(k) for k in ('id','name','name_zh')} for r in tag_sources])
    rendered=json.loads(subprocess.run(['node','scripts/render-public-bookmarks.mjs'],cwd=ROOT,check=True,
        input=json.dumps({'rows':list(bookmark_rows.values()),'categories':tag_sources}),text=True,capture_output=True).stdout)
    for s,row in bookmark_rows.items():
        if s not in rendered:raise ValueError('Unexpected bookmark slug: '+s)
        title=row.get('title_zh') or row.get('title') or s
        summary=row.get('summary') or ''
        # Keep the RSS metadata/body separate from the canonical web renderer.
        if s in rich:
            entry={k:v for k,v in rich[s].items() if k!='body'}
            entry['summary']=summary[:140] or entry['summary']
        else:
            entry=dict(kind='bookmarks',slug=s,id=row['id'],title=title,summary=summary[:140],date=row.get('published_at') or row.get('status_at') or row.get('created_at'),
                guid=row.get('rss_guid') or ORIGIN+'/bookmarks/'+s+'/',permalink=True,archiveOnly=True,
                publicDay=row.get('status_at'),recommended=row.get('status')==4,
                searchText=' '.join(row.get(k) or '' for k in ('title_original','url','redirect_url','summary')),
                tags=[tag_map[t] for t in row.get('tags',[]) if t in tag_map])
            published.append(entry)
        dest=details/'bookmarks'/(s+'.json')
        dest.parent.mkdir(exist_ok=True)
        # Only the public source fields needed to rehearse a manual edit.
        copy={'url':copyable_public_url(row.get('url')),
              'redirect_url':copyable_public_url(row.get('redirect_url')),
              'title_original':str(row.get('title_original') or '')[:500],
              'summary':str(row.get('summary') or '')[:5000]}
        dest.write_text(json.dumps(entry|{'body':sanitized(rendered[s]),'sourceRenderer':True,'copyBookmark':copy},ensure_ascii=False,separators=(',',':')))
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(articles,ensure_ascii=False,separators=(',',':')))
    rows=published+[{k:v for k,v in e.items() if k!='body'} for e in articles]
    (assets/'index.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
    aliases=public_bookmark_aliases(bookmark_rows)
    (assets/'bookmark-aliases.json').write_text(json.dumps(aliases,separators=(',',':')))
    print('Verified public bookmark aliases:',len(aliases))
    for e in articles:
        f=details/'blogs'/(e['slug']+'.json');f.parent.mkdir(exist_ok=True)
        f.write_text(json.dumps({'body':e['body']},ensure_ascii=False,separators=(',',':')))
    body_index={}
    for f in details.glob('*/*.json'):
        e=json.loads(f.read_text())
        if not e.get('archiveOnly'):body_index[f.parent.name+'/'+f.stem]=e['body']
    for link,item in bookmarks.items():
        s=slug(link,'bookmarks')
        if s in rich:body_index['bookmarks/'+s]=item['body']
    for link,item in ar.items():
        s=slug(link,'blog')
        if s not in authored and 'blogs/'+s in body_index:body_index['blogs/'+s]=item['body']
    (assets/'feed-bodies.json').write_text(json.dumps(body_index,ensure_ascii=False,separators=(',',':')))
    # A filtered RSS feed has its own newest 100. Filtering a global window
    # silently loses older items that are still present in smaller categories.
    def bookmark_tag_feed(tag):
        src=xml_feed('/bookmarks/feed.xml?tag='+tag)
        out=[]
        for url,e in src.items():
            key=slug(url,'bookmarks')
            e.update(kind='bookmarks',slug=key,tags=[tag_map.get(t,t.lower()) for t in e['tags']])
            if key in bookmark_rows or key in rich:out.append(e)
        return tag,out
    cat_ids=[t['id'] for t in tag_sources if t.get('count',0)>0 and re.fullmatch('[a-z0-9-]+',t['id'])]
    cat_dir=assets/'bookmark-feeds';cat_dir.mkdir(exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(4) as ex:
        for tag,items in ex.map(bookmark_tag_feed,cat_ids):
            (cat_dir/(tag+'.json')).write_text(json.dumps(items,ensure_ascii=False,separators=(',',':')))
    for name,selector in (('about','//main'),('about/public-piano','//main//article')):
        content=tabs_as_html('/'+name+'/',selector)
        if not content:raise ValueError('Missing published page: '+name)
        f=assets/(name+'.json')
        f.parent.mkdir(parents=True,exist_ok=True)
        f.write_text(json.dumps({'body':content},ensure_ascii=False))
    print('Public staging snapshot:',len(articles),'articles,',len(notes),'notes,',len(bookmark_rows),'bookmarks; RSS window:',len(bookmarks))
if __name__=='__main__':main()
