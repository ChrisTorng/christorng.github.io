"""Build reproducible Astro inputs from anonymous public endpoints only.

Requires Python + lxml. Does not access draft/admin endpoints or production credentials.
"""
import argparse, concurrent.futures, json, re, subprocess, time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit, unquote
from lxml import etree, html
ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://christorng.idv.tw'
TAGS = {'ai':'AI','future':'未來趨勢','music':'音樂','english':'English','personal':'個人'}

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
    p=urlsplit(v)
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
            elif k=='srcset':
                vals=[]
                for item in v.split(','):
                    u,_,size=item.strip().partition(' ')
                    u=safe_url(u)
                    if u:vals.append(u+' '+size)
                if vals:e.set(k,', '.join(vals))
                else:del e.attrib[k]
            elif k not in SAFE_ATTR or k=='style' and not STYLE.fullmatch(v):del e.attrib[k]
        if e.tag in ('audio','video'):e.set('controls','controls')
    return (n.text or '')+''.join(html.tostring(x,encoding='unicode') for x in n)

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

def article(row,rss):
    src=row['url']
    s=slug(src,'blog')
    p=html.fromstring(get(urlsplit(src).path))
    prose=p.xpath('//main//*[contains(concat(" ",normalize-space(@class)," ")," prose ")]')
    if not prose:raise ValueError('Missing public body '+s)
    body=sanitized(html.tostring(prose[0],encoding='unicode'))
    f=rss.get(src,{})
    return dict(kind='blogs',slug=s,title=row['title'],date=f.get('date',row['date']),tags=row['tags'],summary=row['summary'],
                guid=f.get('guid',src),permalink=f.get('permalink',True),body=body)

def tabs_as_html(path,q):
    node=html.fromstring(get(path)).xpath(q)
    return sanitized(html.tostring(node[0],encoding='unicode')) if node else ''

def main():
    p=argparse.ArgumentParser();p.add_argument('--reuse',action='store_true');args=p.parse_args()
    target=ROOT/'src'/'generated'/'articles.json'
    assets=ROOT/'public'/'catalog'; details=assets/'details'; details.mkdir(parents=True,exist_ok=True)
    dates=[]
    notes=xml_feed('/notes/feed.xml')
    bookmarks=xml_feed('/bookmarks/feed.xml')
    ar=xml_feed('/feed.xml')
    index=json.loads(get('/articles-index.json'))['items']
    if args.reuse and target.exists():
        articles=json.loads(target.read_text())
    else:
        with concurrent.futures.ThreadPoolExecutor(6) as ex:articles=list(ex.map(lambda x:article(x,ar),index))
    if len(articles)!=len(index):raise ValueError('Article snapshot/index mismatch')
    target.parent.mkdir(exist_ok=True);target.write_text(json.dumps(articles,ensure_ascii=False,separators=(',',':')))
    published=[]
    bookmark_rows={}
    for page in range(1,6):
        rows=json.loads(get('/bookmarks/api/?filter=published&page='+str(page)))['items']
        for row in rows:
            if row.get('status') in (3,4) and row.get('slug'):
                bookmark_rows[row['slug']]=row
    try: note_rows={e['slug']:e for e in json.loads(get('/notes/api')).get('items',[]) if e.get('slug')}
    except (ValueError, KeyError): note_rows={}
    for kind, feed, mapping in [
        ('notes',notes,{v:k for k,v in TAGS.items()}),
        ('bookmarks',bookmarks,{x[k]:x['id'] for x in json.loads(get('/bookmarks/api/tags')) for k in ('name','name_zh') if x.get(k)}),
    ]:
        for url, e in feed.items():
            s=slug(url,kind)
            e.update(kind=kind,slug=s,tags=[mapping.get(t,t.lower()) for t in e['tags']])
            if not all(re.fullmatch('[a-z0-9-]+', t) for t in e['tags']):raise ValueError('Unmapped public tag')
            meta=(bookmark_rows if kind=='bookmarks' else note_rows).get(s,{})
            if meta.get('id'): e['id']=meta['id']
            path=details/kind/(s+'.json');path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(e,ensure_ascii=False,separators=(',',':')))
            flat=' '.join(html.fromstring('<div>'+e['body']+'</div>').text_content().split())
            published.append({k:v for k,v in e.items() if k!='body'} | {'summary':flat[:140]})
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(articles,ensure_ascii=False,separators=(',',':')))
    rows=published+[{k:v for k,v in e.items() if k!='body'} for e in articles]
    (assets/'index.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
    for e in articles:
        f=details/'blogs'/(e['slug']+'.json');f.parent.mkdir(exist_ok=True)
        f.write_text(json.dumps({'body':e['body']},ensure_ascii=False,separators=(',',':')))
    body_index={}
    for f in details.glob('*/*.json'):
        body_index[f.parent.name+'/'+f.stem]=json.loads(f.read_text())['body']
    (assets/'feed-bodies.json').write_text(json.dumps(body_index,ensure_ascii=False,separators=(',',':')))
    for name in ('about','projects'):
        content=tabs_as_html('/'+name+'/', '//main')
        (assets/(name+'.json')).write_text(json.dumps({'body':content},ensure_ascii=False))
    print('Public staging snapshot:',len(articles),'articles,',len(notes),'notes,',len(bookmarks),'bookmarks (existing RSS window)')
if __name__=='__main__':main()
