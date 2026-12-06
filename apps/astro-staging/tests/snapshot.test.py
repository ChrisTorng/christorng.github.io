import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.snapshot import sanitized, public_bookmark_aliases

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

if __name__=='__main__':
    test_escaped_root_text_stays_text()
    test_sanitize_active_content()
    test_external_link_policy()
    test_old_bookmark_slug_requires_verified_public_308()
    print('Snapshot escaping and URL isolation passed.')
