"""Verify and extract a GitHub Actions blog-staging release without running it.

Pass the digest and provenance independently verified on the latest successful
push run from ChrisTorng/blog-articles:staging-publish. This script cannot deploy.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile

SHA = re.compile('[a-f0-9]{40}')
HEX256 = re.compile('[a-f0-9]{64}')
SLUG = re.compile('[a-z0-9-]{1,130}')
PAGE_FILES={'/projects/':'client/catalog/projects.json','/about/':'client/catalog/about.json',
            '/about/public-piano/':'client/catalog/about/public-piano.json'}
MAX_TOTAL = 64 * 1024 * 1024

def require(test, message):
    if not test:
        raise ValueError(message)

def receive(blob, out, expected):
    require(blob.stat().st_size <= MAX_TOTAL, 'Compressed package is too large')
    with blob.open('rb') as fp:
        require(hashlib.file_digest(fp,'sha256').hexdigest() == expected.digest, 'Archive digest does not match GitHub')
    require(not out.exists(), 'Use a new extraction directory')
    require(SHA.fullmatch(expected.source_sha) and SHA.fullmatch(expected.site_base), 'Use full commit SHAs')
    with zipfile.ZipFile(blob) as zipf:
        entries={}
        total=0
        for entry in zipf.infolist():
            name=entry.filename.removesuffix('/')
            parts=name.split('/')
            require(name and len(name)<=250 and not any(x in ('','.','..') for x in parts) and
                    not any(c in name for c in '\\:\r\n\t\x00'), 'Unsafe archive path')
            require(not stat.S_ISLNK(entry.external_attr>>16), 'Unexpected archive symlink')
            if entry.is_dir():
                require(name=='dist' or name.startswith(('dist/client','dist/server')), 'Unexpected directory in archive')
                continue
            require(name not in entries, 'Duplicate archive path')
            total+=entry.file_size
            entries[name]=entry
        require('release.json' in entries and total<=MAX_TOTAL and len(entries)<=7000, 'Archive size or metadata invalid')
        meta=json.loads(zipf.read('release.json'))
        provenance={
            'schema':1,'target':'blog-astro-staging','repository':'ChrisTorng/blog-articles',
            'branch':'staging-publish','site_base':expected.site_base,
            'source_sha':expected.source_sha,'run_id':expected.run_id,
        }
        require(all(meta.get(key)==value for key,value in provenance.items()), 'Release provenance mismatch')
        require(isinstance(meta['changed_slugs'],list) and len(meta['changed_slugs'])<=100 and
                all(isinstance(s,str) and SLUG.fullmatch(s) for s in meta['changed_slugs']) and
                len(meta['changed_slugs'])==len(set(meta['changed_slugs'])), 'Invalid changed article list')
        pages=meta.get('changed_pages',[])
        require(isinstance(pages,list) and len(pages)<=len(PAGE_FILES) and
                all(isinstance(p,str) and p in PAGE_FILES for p in pages) and len(set(pages))==len(pages),
                'Invalid changed information page list')
        files=meta['files']
        require(all(PAGE_FILES[p] in files for p in pages), 'Changed page content missing')
        require(set(entries)-{'release.json'} == {'dist/'+name for name in files}, 'Artifact contents do not match manifest')
        required={'server/entry.mjs','server/wrangler.json','client/robots.txt','client/catalog/index.json'}
        require(required <= set(files), 'Required staged build files missing')
        require(all('client/blogs/'+slug+'/index.html' in files for slug in meta['changed_slugs']), 'Changed article HTML missing')
        for name, checksum in files.items():
            require(name.startswith(('client/','server/')) and
                    not any(x.startswith('.') or x.lower() in ('draft','drafts','src','node_modules') for x in PurePosixPath(name).parts)
                    and isinstance(checksum,str) and HEX256.fullmatch(checksum), 'Unsafe manifest file')
            require(hashlib.sha256(zipf.read('dist/'+name)).hexdigest()==checksum, 'Untrusted file bytes: '+name)
        out.mkdir(parents=True)
        for name in entries:
            p=out/name
            p.parent.mkdir(parents=True,exist_ok=True)
            with p.open('xb') as fp:
                fp.write(zipf.read(name))
        return {'changed_pages':pages,'changed_slugs':meta['changed_slugs'],'files':len(files),'source_sha':meta['source_sha'],'site_base':meta['site_base']}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('artifact',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--digest',required=True)
    p.add_argument('--source-sha',required=True)
    p.add_argument('--site-base',required=True)
    p.add_argument('--run-id',type=int,required=True)
    args=p.parse_args()
    args.digest=args.digest.removeprefix('sha256:')
    print(json.dumps(receive(args.artifact,args.output,args),ensure_ascii=False))

if __name__=='__main__':
    main()
