import json,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from importlib import import_module
install=import_module('prepare-content-pages').install

class AuthoredPages(unittest.TestCase):
    def test_known_paths_and_overlay(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/'fixtures').mkdir()
            seed=ROOT/'fixtures/site-pages.json'
            (root/'fixtures/site-pages.json').write_bytes(seed.read_bytes())
            catalog=root/'public/catalog'
            catalog.mkdir(parents=True)
            (catalog/'index.json').write_text('[]')
            self.assertEqual(install(root),[])
            self.assertEqual((catalog/'index.json').read_text(),'[]')
            about=json.loads((catalog/'about.json').read_text())
            self.assertIn('id="音樂歷程"',about['body'])
            self.assertEqual(about['body'].count('<details>'),7)
            piano=json.loads((catalog/'about/public-piano.json').read_text())['body']
            self.assertEqual(piano.count('<audio '),10)
            self.assertEqual(piano.count('<video '),1)
            self.assertEqual(piano.count('>在 YouTube 觀看：'),6)
            self.assertIn('mailto:piano@christorng.idv.tw?subject=',piano)
            draft=json.loads(seed.read_text())
            draft['/about/']['body']='<script>danger()</script><p onclick="bad()">Edited content</p>'
            candidate=root/'candidate.json'
            candidate.write_text(json.dumps(draft))
            self.assertEqual(install(root,candidate),['/about/'])
            self.assertEqual(json.loads((catalog/'about.json').read_text())['body'],'<p>Edited content</p>')
            draft['/drafts/']={'body':'draft','title':'Draft'}
            candidate.write_text(json.dumps(draft))
            with self.assertRaises(ValueError):
                install(root,candidate)

if __name__=='__main__':
    unittest.main()
