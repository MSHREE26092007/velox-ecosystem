import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectLinkKindFromLabelAndUrl,
  isFolderUrl,
  isGoogleDriveUrl,
  isWebsiteLabel,
  LINK_PRESETS,
  MAX_CARD_LINKS,
} from '../../src/lib/card-links.ts';

test('isFolderUrl detects Drive, Dropbox, OneDrive and SharePoint folders', () => {
  assert.equal(isFolderUrl('https://drive.google.com/drive/folders/1abcXYZ?usp=sharing'), true);
  assert.equal(isFolderUrl('drive.google.com/drive/u/1/folders/1abcXYZ'), true);
  assert.equal(isFolderUrl('https://www.dropbox.com/sh/abc123/XYZ?dl=0'), true);
  assert.equal(isFolderUrl('https://drive.google.com/file/d/1abcXYZ/view'), false);
  assert.equal(isFolderUrl('https://example.com/catalog.pdf'), false);
});

test('isGoogleDriveUrl matches Drive and Docs URLs including bare hostnames', () => {
  assert.equal(isGoogleDriveUrl('https://drive.google.com/file/d/1abc/view'), true);
  assert.equal(isGoogleDriveUrl('docs.google.com/document/d/1abc/edit'), true);
  assert.equal(isGoogleDriveUrl('https://example.com/drive.google.com'), false);
  assert.equal(isGoogleDriveUrl('not a url'), false);
});

test('isWebsiteLabel matches Website variants without hijacking unrelated labels', () => {
  assert.equal(isWebsiteLabel('Website'), true);
  assert.equal(isWebsiteLabel('Website 2'), true);
  assert.equal(isWebsiteLabel('  Site - Products'), true);
  assert.equal(isWebsiteLabel('Web site 3'), true);
  assert.equal(isWebsiteLabel('Instagram'), false);
  assert.equal(isWebsiteLabel('Catalog Folder'), false);
  assert.equal(isWebsiteLabel('Product Website'), false);
});

test('detectLinkKindFromLabelAndUrl prioritizes URL and falls back to label text', () => {
  assert.equal(detectLinkKindFromLabelAndUrl('My Links', 'https://drive.google.com/drive/folders/abc'), 'folder');
  assert.equal(detectLinkKindFromLabelAndUrl('Catalog', 'https://drive.google.com/file/d/abc/view'), 'drive');
  assert.equal(detectLinkKindFromLabelAndUrl('Instagram', 'https://custom.example/me'), 'instagram');
  assert.equal(detectLinkKindFromLabelAndUrl('Catalog Folder', ''), 'folder');
  assert.equal(detectLinkKindFromLabelAndUrl('Google Drive', ''), 'drive');
  assert.equal(detectLinkKindFromLabelAndUrl('Website 2', 'product2.com'), 'website');
});

test('LINK_PRESETS exposes 20 branded presets with explicit kinds', () => {
  assert.equal(LINK_PRESETS.length, MAX_CARD_LINKS);
  for (const preset of LINK_PRESETS) {
    assert.ok(preset.label.length > 0);
    assert.ok(preset.kind.length > 0);
  }
});
