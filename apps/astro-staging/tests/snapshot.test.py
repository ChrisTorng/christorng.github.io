import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from scripts.snapshot import sanitized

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

if __name__=='__main__':
    test_escaped_root_text_stays_text()
    test_sanitize_active_content()
    test_external_link_policy()
    print('Snapshot escaping and URL isolation passed.')
