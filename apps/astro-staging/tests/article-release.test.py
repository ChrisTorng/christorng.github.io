import hashlib
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from zipfile import ZipFile

spec=importlib.util.spec_from_file_location('receive',Path(__file__).resolve().parents[1]/'scripts/receive-article-release.py')
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

def make(tmp, *, discarded=False, extra=None, wrong_checksum=False):
    sha='a'*40; site='b'*40
    files={'server/entry.mjs':b'test','server/wrangler.json':b'{}','client/blogs/test-article/index.html':b'<p>Release</p>','client/robots.txt':b'Disallow: /','client/catalog/index.json':b'[]'}
    hashes={n:hashlib.sha256(d).hexdigest() for n,d in files.items()}
    if wrong_checksum: hashes['client/robots.txt']='0'*64
    config={'schema':1,'target':'blog-astro-staging','repository':'ChrisTorng/blog-articles','branch':'staging-publish',
            'source_sha':sha,'site_base':site,'run_id':123,'changed_slugs':['test-article'],'files':hashes}
    blob=tmp/'bundle.zip'
    with ZipFile(blob,'w') as z:
        for k,v in files.items(): z.writestr('dist/'+k,v)
        z.writestr('release.json',json.dumps(config))
        if extra: z.writestr(extra,b'forbidden')
    e=SimpleNamespace(digest=hashlib.sha256(blob.read_bytes()).hexdigest(),source_sha=sha,site_base=site,run_id=456 if discarded else 123)
    return blob, e

class VerifyRelease(unittest.TestCase):
    def test_valid(self):
        with tempfile.TemporaryDirectory() as d:
            tmp=Path(d)
            p,e=make(tmp)
            receipt=mod.receive(p,tmp/'out',e)
            self.assertEqual(receipt['changed_slugs'],['test-article'])
            self.assertEqual((tmp/'out/dist/client/blogs/test-article/index.html').read_text(),'<p>Release</p>')
    def test_rejects_untrusted_without_extracting(self):
        for case in ({'discarded':True},{'extra':'dist/client/../other'},{'extra':'dist/client/draft/secret.md'},{'wrong_checksum':True}):
            with self.subTest(case=case), tempfile.TemporaryDirectory() as d:
                tmp=Path(d)
                p,e=make(tmp,**case)
                with self.assertRaises(ValueError): mod.receive(p,tmp/'out',e)
                self.assertFalse((tmp/'out').exists())

if __name__=='__main__':
    unittest.main()
