"""Restore a pinned public staging artifact without accessing any live website/DB."""
import argparse
from datetime import datetime
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
from zipfile import ZipFile
from snapshot import article_excerpt, sanitized

ROOT = Path(__file__).resolve().parents[1]
LIMIT = 48 * 1024 * 1024
SLUG = re.compile(r'[a-z0-9-]{1,150}')
KINDS = {'blogs', 'notes', 'bookmarks'}

def public_article(row):
    if not isinstance(row, dict) or row.get('kind') != 'blogs' or row.get('draft') or not SLUG.fullmatch(row.get('slug') or ''):
        raise ValueError('Invalid or unpublished article')
    if not all(isinstance(row.get(k), str) for k in ('title', 'guid', 'date', 'body')) or not isinstance(row.get('tags'), list):
        raise ValueError('Invalid article fields')
    if datetime.fromisoformat(row['date']).tzinfo is None:
        raise ValueError('Article date must have a time zone')
    return row

def assemble(archive, digest, target, candidate=None):
    if not re.fullmatch(r'[a-f0-9]{64}', digest) or archive.stat().st_size > LIMIT:
        raise ValueError('Missing or invalid snapshot SHA256')
    with archive.open('rb') as fp:
        if hashlib.file_digest(fp, 'sha256').hexdigest() != digest:
            raise ValueError('Archive bytes differ from the pinned artifact')
    assets = {}
    with ZipFile(archive) as z:
        total = 0
        for f in z.infolist():
            m = re.fullmatch(r'(?:dist/)?client/catalog/([a-z0-9/-]+\.json)', f.filename)
            if not m:
                continue
            name = m[1]
            parts = PurePosixPath(name).parts
            total += f.file_size
            if not parts or name.startswith('/') or '//' in name or stat.S_ISLNK(f.external_attr >> 16) or total > LIMIT or name in assets:
                raise ValueError('Unexpected snapshot entries')
            assets[name] = z.read(f)
    core = {'index.json','feed-bodies.json','api-notes.json','api-bookmarks.json','api-bookmark-tags.json',
            'about.json','about/public-piano.json','bookmark-aliases.json'}
    if not core <= assets.keys():
        raise ValueError('Snapshot catalog incomplete')
    rows = json.loads(assets['index.json'])
    index = {}
    articles = {}
    for r in rows:
        k, s = r.get('kind'), r.get('slug')
        if k not in KINDS or not SLUG.fullmatch(s or '') or r.get('draft') or (k,s) in index:
            raise ValueError('Bad public catalog row')
        index[k,s] = r
        detail = assets.get(f'details/{k}/{s}.json')
        if detail is None:
            raise ValueError('Missing published detail')
        if k == 'blogs':
            articles[s] = public_article(r | {'body':json.loads(detail)['body']})
    if not articles or not any(k == 'bookmarks' for k,s in index):
        raise ValueError('Snapshot does not contain the published archive')
    def encode(x):
        return json.dumps(x,ensure_ascii=False,separators=(',',':')).encode()
    if candidate is not None:
        edits = json.loads(candidate.read_bytes())
        if not isinstance(edits,list) or len(edits)>100:
            raise ValueError('Invalid candidate archive')
        bodies = json.loads(assets['feed-bodies.json'])
        seen = set()
        for item in edits:
            r = public_article(item).copy()
            s = r['slug']
            old = articles.get(s)
            if s in seen or old and (old['guid'] != r['guid'] or datetime.fromisoformat(old['date']) != datetime.fromisoformat(r['date'])):
                raise ValueError('Duplicate candidate or changed published identity')
            seen.add(s)
            r['body'] = sanitized(r['body'])
            articles[s] = r
            index['blogs',s] = {k:v for k,v in r.items() if k != 'body'}
            assets[f'details/blogs/{s}.json'] = encode({'body':r['body']})
            bodies[f'blogs/{s}'] = r['body']
        if seen:
            assets['feed-bodies.json'] = encode(bodies)
    for s, article in articles.items():
        index['blogs',s] = index['blogs',s] | {'excerpt':article_excerpt(article['body'])}
    assets['index.json'] = encode(list(index.values()))
    catalog = target/'public'/'catalog'
    if catalog.exists():
        raise ValueError('Use a clean catalog directory; never mix snapshots')
    for name, data in assets.items():
        p = catalog/name
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(data)
    out = target/'src'/'generated'/'articles.json'
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_bytes(encode(sorted(articles.values(),key=lambda r:datetime.fromisoformat(r['date']),reverse=True)))
    print(f'Restored {len(assets)} pinned staging catalog files. No live requests were made.')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('--sha256',required=True)
    p.add_argument('--root',type=Path,default=ROOT)
    p.add_argument('--article-candidate',type=Path)
    a=p.parse_args()
    assemble(a.archive,a.sha256,a.root,a.article_candidate)
