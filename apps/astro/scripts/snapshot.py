"""Historical public-content sanitization helpers used by the baseline reader.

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

