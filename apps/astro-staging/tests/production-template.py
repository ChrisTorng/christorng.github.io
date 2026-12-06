"""Verify only the offline, unrouted production HTML template; not a release."""
from html.parser import HTMLParser
from pathlib import Path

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
count=0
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
    count+=1
assert count>=81, count
assert not Path('dist/client/draft').exists() and not Path('dist/client/drafts').exists()
print('Production template validated for',count,'static articles; no static drafts')
