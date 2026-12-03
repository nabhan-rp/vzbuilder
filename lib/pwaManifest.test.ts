import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPortalWebManifest,
  countVisibleCodeStudioPanes,
  DEFAULT_CODE_STUDIO_PANES,
  detectPwaPlatform,
  getCodeStudioPreviewDeviceSpec,
  resolveDraftButtonState,
  toggleCodeStudioPane,
} from './pwaManifest';

test('buildPortalWebManifest builds compliant dynamic manifest for all 3 portals', () => {
  const cases = [
    { hostHeader: 'builder.vz.gay', expectedShort: 'VZ Builder', expectedPortal: 'builder' },
    { hostHeader: 'business.vz.gay', expectedShort: 'VZ Business', expectedPortal: 'business' },
    { hostHeader: 'go-blog.vz.gay', expectedShort: 'VZ Go-Blog', expectedPortal: 'blog' },
  ] as const;

  const seenIds = new Set<string>();
  const seen192 = new Set<string>();
  const seen512 = new Set<string>();
  const seenShortNames = new Set<string>();

  for (const item of cases) {
    const manifest = buildPortalWebManifest({ hostHeader: item.hostHeader });
    assert.equal(manifest.id, `/?app=${item.expectedPortal}`);
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.short_name, item.expectedShort);
    assert.ok(manifest.short_name.length <= 12, 'short_name must be <= 12 chars');

    const icon192 = manifest.icons.find((i) => i.sizes === '192x192' && i.purpose === 'any');
    const icon512 = manifest.icons.find((i) => i.sizes === '512x512' && i.purpose === 'any');
    const iconMaskable = manifest.icons.find(
      (i) => i.sizes === '512x512' && i.purpose === 'maskable'
    );
    assert.equal(icon192?.src, `/brand/pwa/${item.expectedPortal}-192.png?v=3`);
    assert.equal(icon512?.src, `/brand/pwa/${item.expectedPortal}-512.png?v=3`);
    assert.equal(iconMaskable?.src, `/brand/pwa/${item.expectedPortal}-maskable-512.png?v=3`);

    seenIds.add(manifest.id);
    seen192.add(icon192!.src);
    seen512.add(icon512!.src);
    seenShortNames.add(manifest.short_name);
  }

  assert.equal(seenIds.size, 3, 'Each portal must have a unique PWA id');
  assert.equal(seen192.size, 3, 'Each portal must have a unique 192px icon');
  assert.equal(seen512.size, 3, 'Each portal must have a unique 512px icon');
  assert.equal(seenShortNames.size, 3, 'Each portal must have a unique short_name');
});

test('buildPortalWebManifest honors explicit portal query override without leaking builder icons', () => {
  const business = buildPortalWebManifest({
    portalQuery: 'business',
    hostHeader: 'localhost:3000',
  });
  assert.equal(business.short_name, 'VZ Business');
  assert.ok(business.name.includes('VZ Business'));
  assert.ok(business.icons.every((i) => i.src.includes('/business-') && !i.src.includes('/builder-')));

  const blog = buildPortalWebManifest({
    portalQuery: 'blog',
    hostHeader: 'localhost:3000',
  });
  assert.equal(blog.short_name, 'VZ Go-Blog');
  assert.ok(blog.name.includes('Go-Blog'));
  assert.ok(blog.icons.every((i) => i.src.includes('/blog-') && !i.src.includes('/builder-')));
});

test('detectPwaPlatform identifies iOS, iPadOS, macOS Safari, Firefox Android, and Chromium', () => {
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
    ),
    'ios_safari'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
      5
    ),
    'ipados_safari'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
      0
    ),
    'macos_safari'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (Android 14; Mobile; rv:124.0) Gecko/124.0 Firefox/124.0'
    ),
    'android_firefox'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
    ),
    'chromium_android'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    ),
    'chromium_desktop'
  );
});

test('resolveDraftButtonState toggles dynamically between Simpan Draf and Ubah ke Draf', () => {
  const draftId = resolveDraftButtonState('draft', false, 'id');
  assert.equal(draftId.mode, 'save_draft');
  assert.equal(draftId.label, 'Simpan Draf');

  const publishedId = resolveDraftButtonState('published', false, 'id');
  assert.equal(publishedId.mode, 'switch_to_draft');
  assert.equal(publishedId.label, 'Ubah ke Draf');

  // After switching published -> draft in-place, label immediately reverts to Simpan Draf
  const revertedId = resolveDraftButtonState('draft', false, 'id');
  assert.equal(revertedId.mode, 'save_draft');
  assert.equal(revertedId.label, 'Simpan Draf');

  // English labels
  assert.equal(resolveDraftButtonState('published', false, 'en').label, 'Switch to Draft');
  assert.equal(resolveDraftButtonState('draft', false, 'en').label, 'Save Draft');
  assert.equal(resolveDraftButtonState('published', true, 'id').label, 'Mengubah...');
});

test('toggleCodeStudioPane toggles Show/Hide while keeping at least 1 pane visible', () => {
  assert.equal(countVisibleCodeStudioPanes(DEFAULT_CODE_STUDIO_PANES), 3);

  const hideTree = toggleCodeStudioPane(DEFAULT_CODE_STUDIO_PANES, 'tree');
  assert.deepEqual(hideTree, { tree: false, code: true, preview: true });

  const hidePreview = toggleCodeStudioPane(hideTree, 'preview');
  assert.deepEqual(hidePreview, { tree: false, code: true, preview: false });

  // Attempt to hide the last visible pane (`code`) must be prevented
  const guardLast = toggleCodeStudioPane(hidePreview, 'code');
  assert.deepEqual(guardLast, { tree: false, code: true, preview: false });

  // Re-showing `tree` works cleanly
  const restoreTree = toggleCodeStudioPane(guardLast, 'tree');
  assert.deepEqual(restoreTree, { tree: true, code: true, preview: false });
});

test('getCodeStudioPreviewDeviceSpec returns exact Desktop, Tab, and Mobile viewport dimensions', () => {
  assert.equal(getCodeStudioPreviewDeviceSpec('desktop').widthCss, '100%');
  assert.equal(getCodeStudioPreviewDeviceSpec('tablet').widthCss, '768px');
  assert.equal(getCodeStudioPreviewDeviceSpec('tablet').labelId, 'Tab');
  assert.equal(getCodeStudioPreviewDeviceSpec('mobile').widthCss, '390px');
  assert.equal(getCodeStudioPreviewDeviceSpec('mobile').labelId, 'Mobile');
});
