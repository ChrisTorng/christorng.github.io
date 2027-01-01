import { defineConfig } from 'astro/config';
import {articleCompatibilityBuild} from './scripts/article-compatibility-build.mjs';
import cloudflare from '@astrojs/cloudflare';
import { releaseTarget } from './src/lib/release-target.mjs';

const target=releaseTarget(process.env.BLOG_RELEASE_TARGET);

export default defineConfig({
  output: 'server',
  integrations:[articleCompatibilityBuild()],
  vite: {define:{'import.meta.env.BLOG_RELEASE_TARGET':JSON.stringify(target.name)}},
  adapter: cloudflare({ imageService: 'passthrough', prerenderEnvironment: 'node' }),
  session: false,
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
