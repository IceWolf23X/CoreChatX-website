import gallery from '../assets/js/core/preview-gallery.js';
import modrinth from '../assets/js/core/modrinth-releases.js';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { CONFIG_FILES } from '../tools/config-sync-map.mjs';
import { buildDocsBundle } from '../tools/build-docs-bundle.mjs';
import { buildPageMeta } from '../tools/build-page-meta.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
await buildDocsBundle(root, { check: true });
await buildPageMeta(root, { check: true });
const context = vm.createContext({ window: {} });
for (const rel of [
  'assets/js/data/site-config.js',
  'assets/js/data/ui-text.js',
  'assets/js/data/landing-content.js',
  'assets/js/data/docs-content.js',
  'assets/js/generated/docs-bodies.js',
  'assets/js/generated/config-files.js',
  'assets/js/generated/releases.js'
]) {
  vm.runInContext(readFileSync(resolve(root, rel), 'utf8'), context, { filename: rel });
}
const site=context.window.COREX_SITE, ui=context.window.COREX_UI, landing=context.window.COREX_LANDING;
const docs=context.window.COREX_DOCS, configs=context.window.COREX_CONFIG_FILES, releases=context.window.COREX_RELEASES;
function assert(value, message){if(!value)throw new Error(message);}

assert(site && site.brand && site.brand.product, 'site-config.js must define a product');
assert(ui && ui.docs && ui.search && ui.code, 'ui-text.js is incomplete');
assert(landing && Array.isArray(landing.order), 'landing-content.js order missing');
landing.order.forEach(key=>assert(landing[key], `Landing section '${key}' is listed but missing`));
assert(Array.isArray(docs.articles) && docs.articles.length >= 60, 'Documentation article set is unexpectedly small');
assert(new Set(docs.articles.map(a=>a.id)).size === docs.articles.length, 'Duplicate documentation article id');

const articleIds=new Set(docs.articles.map(a=>a.id));
const manifestIds=new Set(CONFIG_FILES.map(f=>f.id));
assert(Object.keys(configs.files).length===CONFIG_FILES.length, 'Generated config bundle does not match manifest count');
for(const item of CONFIG_FILES){
  assert(existsSync(resolve(root,item.target)),`Missing synced config file: ${item.target}`);
  assert(articleIds.has(item.article),`Manifest article missing: ${item.article}`);
  const generated=configs.files[item.id];
  assert(generated,`Generated bundle missing: ${item.id}`);
  const raw=readFileSync(resolve(root,item.target),'utf8').replace(/\r\n/g,'\n');
  assert(generated.content===raw,`Generated bundle content differs from ${item.target}`);
  const hash=createHash('sha256').update(raw).digest('hex');
  assert(generated.sha256===hash,`SHA-256 mismatch for ${item.id}`);
}
assert(releases && Array.isArray(releases.releases), 'Generated release bundle missing');
assert(releases.schemaVersion === 1 && releases.provider === 'modrinth', 'Expected Modrinth snapshot');
assert(releases.project === site.releases.project, 'Incorrect project');
assert(site.links.modrinth === modrinth.projectURL(site.releases), 'Project links must agree');
assert(JSON.stringify(modrinth.makeSnapshot(releases.releases,site.releases,releases.generatedAt))===JSON.stringify(releases),'Unexpected release metadata');
for(const release of modrinth.normalizeReleases(releases.releases,site.releases).releases){
  for(const file of [release.paper,release.velocity].filter(Boolean)){
    assert(file.path.startsWith(site.links.modrinth+'/version/'), 'Expected a Modrinth version page');
  }
}
for(const article of docs.articles){
  if(!article.configFile)continue;
  assert(article.configFile.type==='config-file',`Unexpected config component type in ${article.id}`);
  assert(manifestIds.has(article.configFile.id),`Unknown config file id in ${article.id}: ${article.configFile.id}`);
  assert((article.bodyHtml||'').includes(`data-config-file="${article.configFile.id}"`),`Config mount missing from ${article.id}`);
}

for(const asset of [site.brand.logo,site.brand.favicon]){
  assert(asset && existsSync(resolve(root,asset)),`Configured asset does not exist: ${asset}`);
}
const previewKey=landing.hero?.preview?.assetKey || 'heroPreview';
for(const image of gallery.normalizeSlides(site.assets?.[previewKey])) {
  if (/^(?:https?:|data:)/i.test(image.src)) continue;
  const assetPath=decodeURIComponent(image.src.split(/[?#]/)[0]);
  assert(existsSync(resolve(root,assetPath)),`Gallery image asset does not exist: ${image.src}`);
}

const index=readFileSync(resolve(root,'index.html'),'utf8');
assert(index.includes('<div id="app-root">') && index.includes('id="hero-title"'),'Missing statically rendered homepage');
assert(index.includes('assets/js/data/landing-content.js'),'index.html does not load landing-content.js');
assert(index.includes('assets/js/data/docs-content.js'),'index.html does not load docs-content.js');
assert(index.includes('assets/js/generated/config-files.js'),'index.html does not load generated config bundle');
assert(index.includes('assets/js/generated/releases.js'),'index.html does not load release fallback');
assert(index.includes('assets/js/core/modrinth-releases.js'),'index.html does not load public Modrinth provider');
assert(index.includes('assets/js/core/releases-core.js'),'index.html does not load safe release formatter');

console.log(`Theme validation passed: ${docs.articles.length} articles, ${CONFIG_FILES.length} synchronized config sources, ${releases.releases.length} releases.`);
