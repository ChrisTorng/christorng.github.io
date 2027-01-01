"""Verify only the offline, unrouted production HTML template; not a release."""
from html.parser import HTMLParser
from pathlib import Path
import re
import json

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta={}
        self.canonical=[]
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=='meta':
            name=attrs.get('name') or attrs.get('property')
            if name: self.meta[name]=attrs.get('content')
        elif tag=='link' and attrs.get('rel')=='canonical':
            self.canonical.append(attrs.get('href'))

root=Path('dist/client/blogs')
slugs=set()
for p in root.glob('*/index.html'):
    data=p.read_text(encoding='utf-8')
    metadata=Links()
    metadata.feed(data)
    expected='https://christorng.idv.tw/blogs/'+p.parent.name+'/'
    assert metadata.canonical==[expected], (p, metadata.canonical)
    assert metadata.meta.get('og:url')==expected, p
    assert metadata.meta.get('og:image')=='https://christorng.idv.tw/static/images/logo.png', p
    assert 'noindex' not in (metadata.meta.get('robots') or ''), p
    assert '測試站沿用原 Kit 表單' not in data, p
    title=data.index('<h1 class="entry-title"')
    assert data.count('<h1 class="entry-title"')==1, p
    assert re.search(r'<div class="entry-meta"><time\b[^>]*>\d{4}/\d{1,2}/\d{1,2}</time>',data[:title]), p
    assert '<h1 class="page-title"' not in data, p
    top = data.index('<a class="entry-list-return" href="/blogs/"')
    assert top < title and '文章列表' in data[top:title], p
    navs = re.findall(r'<nav class="entry-pager" aria-label="([^"]+)">(.*?)</nav>', data, flags=re.S)
    if len(list(root.glob('*/index.html')))>1:
        assert [label for label, _ in navs]==['頁首上下一篇','上下一篇'], (p, navs)
        destinations = [re.findall(r'<a rel="(prev|next)" href="(/blogs/[a-z0-9-]+/)"', body) for _,body in navs]
        assert 0<len(destinations[0])<=2 and destinations[0]==destinations[1], (p, destinations)
        assert all(href[:-1].rsplit('/',1)[-1]!=p.parent.name for _,href in destinations[0]), p
    slugs.add(p.parent.name)
# Verify every reviewed catalog entry, without assuming articles cannot be retired.
rows=json.loads(Path('dist/client/catalog/index.json').read_text(encoding='utf-8'))
expected={r['slug'] for r in rows if r.get('kind')=='blogs' and not r.get('draft') and not r.get('archiveOnly')}
assert expected and slugs==expected, (sorted(expected-slugs), sorted(slugs-expected))
assert not Path('dist/client/draft').exists() and not Path('dist/client/drafts').exists()
print('Production template validated for',len(slugs),'static articles; no static drafts')
