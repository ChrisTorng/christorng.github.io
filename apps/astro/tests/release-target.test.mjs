import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutoverRoute, releaseTarget, siteMetadata } from '../src/lib/release-target.mjs';

test('local preview has noindex and a local canonical',()=>{
  const target=releaseTarget('local');
  assert.equal(target.preview,true);
  assert.deepEqual(siteMetadata(target,'/blogs/test/'),{
    canonical:'http://127.0.0.1:4321/blogs/test/',
    socialImage:'http://127.0.0.1:4321/static/images/logo.png',
    robots:'noindex,nofollow,noarchive',publicIntegrations:true,
  });
  assert.throws(()=>releaseTarget('prod'));
  assert.throws(()=>releaseTarget('staging'));
  assert.equal(releaseTarget().name,'production');
});

test('production canonicals do not point to staging and drafts stay non-indexable',()=>{
  const target=releaseTarget('production');
  assert.equal(siteMetadata(target,'/blogs/test/').canonical,'https://christorng.idv.tw/blogs/test/');
  assert.equal(siteMetadata(target,'/blogs/test/').robots,undefined);
  for(const path of [undefined,'/draft/','/drafts/test/','/staging-copy/']){
    const m=siteMetadata(target,path);
    assert.equal(m.canonical,null);
    assert.equal(m.robots,'noindex,nofollow,noarchive');
    assert.equal(m.publicIntegrations,false);
  }
  assert.equal(siteMetadata(target,'//example.com/').canonical,null);
});

test('gateway contract preserves the current primary admin/API and isolates drafts',()=>{
  const paths={
    '/':'astro','/feed.xml':'astro','/bookmarks/tags/ai/':'astro','/notes/sitemap.xml':'astro',
    '/notes/editor':'notes-worker','/notes/editor/':'notes-worker','/notes/api/admin/2':'notes-worker',
    '/bookmarks/admin/quick/':'bookmarks-worker','/bookmarks/api/ingest/status':'bookmarks-worker',
    '/bookmarks/math/v1/abc.png':'rss-math-worker','/blog-assets/media.webp':'existing-origin',
    '/blog-media/video.mp4':'existing-origin','/notes-shell/index.html':'existing-origin',
    '/draft':'private-drafts','/drafts/some-draft/':'private-drafts','/d%72aft/':'private-drafts',
    '/_staging-admin/notes/editor/':'reject','/staging-copy/':'reject','/%2Fexample.com/':'reject',
    '/bookmarks/../drafts':'reject','/bad%zz':'reject',
  };
  for(const [path,mode] of Object.entries(paths))assert.equal(cutoverRoute(path),mode,path);
});
