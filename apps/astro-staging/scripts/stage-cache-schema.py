"""Generate additive, idempotent SQL for the isolated Astro staging DBs only."""
import argparse
import json

def schema(db):
    statements = [
        "CREATE TABLE IF NOT EXISTS astro_cache_epoch (singleton INTEGER PRIMARY KEY CHECK(singleton=1), revision INTEGER NOT NULL)",
        "INSERT OR IGNORE INTO astro_cache_epoch(singleton,revision) VALUES(1,0)",
    ]
    relevant = {
        'notes': {'notes': "status='published'",
                  'note_tags': "EXISTS (SELECT 1 FROM notes WHERE id={row}.note_id AND status='published')"},
        'bookmarks': {
            'bookmarks': 'stage IN (3,4)',
            'bookmark_tags': 'EXISTS (SELECT 1 FROM bookmarks WHERE id={row}.bookmark_id AND stage IN (3,4))',
            'tags': None,
            'bookmark_settings': "{row}.key LIKE 'redirect-title:%'",
            'article_reading': 'EXISTS (SELECT 1 FROM bookmarks WHERE normalized_url={row}.url AND stage IN (3,4))',
        },
    }
    for table, clause in relevant[db].items():
        for action, rows in [('insert', ['NEW']), ('update', ['OLD','NEW']), ('delete', ['OLD'])]:
            def predicate(row):
                if '{row}' in clause:
                    return clause.format(row=row)
                return row+'.'+clause
            when = ' WHEN '+' OR '.join('('+predicate(row)+')' for row in rows) if clause else ''
            statements.append(f'CREATE TRIGGER IF NOT EXISTS astro_epoch_{table}_{action} AFTER {action.upper()} ON {table}{when} BEGIN '
                              'UPDATE astro_cache_epoch SET revision=revision+1 WHERE singleton=1; END')
    return statements

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('database',choices=['notes','bookmarks'])
    p.add_argument('--json',action='store_true')
    a=p.parse_args()
    statements=schema(a.database)
    print(json.dumps(statements) if a.json else ';\n'.join(statements)+';')
