import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from lxml import html
from scripts.snapshot import sanitized, public_bookmark_aliases, restore_public_article_video, api_note, api_bookmark, note_excerpt, article_excerpt

def test_escaped_root_text_stays_text():
    out=sanitized('&lt;script&gt;alert(1)&lt;/script&gt;<p>test</p>')
    assert '<script>' not in out and '&lt;script&gt;' in out

def test_sanitize_active_content():
    out=sanitized('<p><a href="javascript:alert(1)">bad</a><img src="/blog-assets/images/test.png" onerror="bad()"/></p><script>bad!</script>')
    assert 'javascript:' not in out and 'onerror' not in out and 'bad!' not in out
    assert 'https://assets.christorng.idv.tw/images/test.png' in out

def test_external_link_policy():
    out=sanitized('<a href="https://example.com/" target="_blank" rel="opener">example</a><img src="https://example.com/image.png">')
    assert 'target="_blank" rel="noopener noreferrer"' in out
    assert 'referrerpolicy="no-referrer"' in out

def test_old_bookmark_slug_requires_verified_public_308():
    base='https://christorng.idv.tw/bookmarks/'
    rows={
        'now':{'rss_guid':base+'before/'},
        'current':{'rss_guid':base+'current/'},
        'elsewhere':{'rss_guid':'https://not-site.invalid/bookmarks/nope/'},
        'loop':{'rss_guid':base+'overlap/'},
        'overlap':{'rss_guid':base+'overlap/'},
        'new-one':{'rss_guid':base+'ambiguous/'},
        'new-two':{'rss_guid':base+'ambiguous/'},
        'no-change':{'rss_guid':base+'no-redirect/'},
        'not-public':{'rss_guid':base+'unavailable/'},
    }
    codes={
        'before':'308 '+base+'now/',
        'no-redirect':'200',
        'unavailable':'308 https://not-site.invalid/bookmarks/not-public/',
    }
    seen=[]
    def resolve(x):
        seen.append(x)
        return codes[x]
    assert public_bookmark_aliases(rows,resolve)=={'before':'now'}
    assert set(seen)==set(codes)

def test_historical_video_preserves_the_exact_public_link():
    path='https://media.christorng.idv.tw/piano/video/three-hands-piano.mp4'
    snippet=(f'<p>內文</p><figure><a href="{path}">觀看影片：鋼琴 &amp; 合奏</a></figure>'
             f'<figure><a href="{path}?token=redacted">觀看影片：其他</a></figure>'
             f'<figure><a href="{path}">一般連結</a></figure>'
             '<figure><a href="https://media.christorng.idv.tw/piano/video/unknown.mp4">觀看影片：未知</a></figure>'
             '<audio controls preload="auto" autoplay></audio><iframe src="https://www.youtube.com/embed/xxx"></iframe>')
    for slug,expected in [('20260330-my-piano',1),('some-other-post',0)]:
        body=html.fragment_fromstring(snippet,create_parent='div')
        restore_public_article_video(slug,body)
        restore_public_article_video(slug,body)
        out=html.fragment_fromstring(sanitized(html.tostring(body,encoding='unicode')))
        assert len(out.xpath('.//video'))==expected
        assert not out.xpath('.//iframe|.//*[@autoplay]')
        assert len(out.xpath('.//audio[@controls and @preload="none"]'))==1
        if expected:
            v=out.xpath('.//video')[0]
            assert v.get('src')==path and v.get('aria-label')=='鋼琴 & 合奏'
            assert v.get('preload')=='none' and 'controls' in v.attrib
            assert v.getnext().xpath('./a/@href')==[path]

def test_public_api_projection_discards_unlisted_fields():
    note=api_note({'id':'n','markdown':'public','bookmark_id':'unavailable','bookmark_title':'stale',
                   'bookmark_url':'https://example.invalid/stale','private_comment':'none'}, {'known'})
    assert note['bookmark_id'] is None and note['bookmark_title'] is None and note['bookmark_url'] is None
    assert 'private_comment' not in note
    assert api_note({'bookmark_id':'known'}, {'known'})['bookmark_id']=='known'
    bm=api_bookmark({'url':'https://example.invalid/public','redirect_url':'javascript:alert(1)',
         'read_at':'2026-01-01T10:30:12Z','published_at':'2026-01-01','updated_at':'2026-01-01T10:20:00Z',
         'ingest_token':'not included','references':[{'url':'https://example.invalid/ref','private':'omit'}],
         'reading_summary':{'summary':'public','raw_body':'not included','original':{'chars':10,'email':'omit'}}})
    assert bm['read_at'] is None and bm['updated_at'] is None and bm['published_at']=='2026-01-01'
    assert bm['redirect_url'] is None and 'ingest_token' not in bm
    assert bm['reading_summary']['original']=={'chars':10} and 'raw_body' not in bm['reading_summary']
    assert bm['references']==[{'url':'https://example.invalid/ref','title':'','kind':'link'}]

def test_article_excerpt_uses_the_rendered_body():
    body = ('<h2> 開頭 &amp; 引言</h2><p>中文<strong>重點</strong>。'
            '<a href="https://example.org/never-visible">英文連結</a><br>下一行</p>'
            '<!-- hidden comment --><script>hidden script</script>'
            '<p><span aria-hidden="true">hidden duplicate</span>再一段</p>')
    assert article_excerpt(body) == '開頭 & 引言 中文重點。英文連結 下一行 再一段'
    assert article_excerpt('') == ''
    assert article_excerpt('<p>短文</p>') == '短文'
    assert article_excerpt('<p>'+'文'*205+'</p>') == '文'*200
    assert article_excerpt('<p>'+'文'*199+'e\u0301更多</p>') == '文'*199

if __name__=='__main__':
    test_article_excerpt_uses_the_rendered_body()
    assert note_excerpt('<article><time>Jan 1</time><h1>repeat title</h1><aside><article><div class="prose">linked article</div></article></aside><div class="mt-3 prose"><p>Note text</p><p>Second paragraph</p></div></article>')=='Note text Second paragraph'
    test_public_api_projection_discards_unlisted_fields()
    test_escaped_root_text_stays_text()
    test_sanitize_active_content()
    test_external_link_policy()
    test_old_bookmark_slug_requires_verified_public_308()
    test_historical_video_preserves_the_exact_public_link()
    print('Snapshot escaping and URL isolation passed.')
