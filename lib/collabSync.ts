import type { SiteProject } from './types';

/**
 * Computes the preserved caret/selection offsets when a text field's value
 * changes from `previousValue` to `nextValue` (for example during a remote
 * collaborative update) so the user's cursor does NOT jump to the end mid-edit.
 */
export function computePreservedCaretPosition(
  previousValue: string,
  nextValue: string,
  selectionStart: number,
  selectionEnd: number = selectionStart
): { start: number; end: number } {
  if (previousValue === nextValue) {
    const clampedStart = Math.max(0, Math.min(selectionStart, nextValue.length));
    const clampedEnd = Math.max(clampedStart, Math.min(selectionEnd, nextValue.length));
    return { start: clampedStart, end: clampedEnd };
  }

  let prefixLen = 0;
  const minLen = Math.min(previousValue.length, nextValue.length);
  while (prefixLen < minLen && previousValue[prefixLen] === nextValue[prefixLen]) {
    prefixLen += 1;
  }

  let prevSuffixIdx = previousValue.length;
  let nextSuffixIdx = nextValue.length;
  while (
    prevSuffixIdx > prefixLen &&
    nextSuffixIdx > prefixLen &&
    previousValue[prevSuffixIdx - 1] === nextValue[nextSuffixIdx - 1]
  ) {
    prevSuffixIdx -= 1;
    nextSuffixIdx -= 1;
  }

  const delta = nextValue.length - previousValue.length;

  const transformOffset = (offset: number): number => {
    const clamped = Math.max(0, Math.min(offset, previousValue.length));
    // Edit happened strictly after the caret -> caret stays intact
    if (clamped <= prefixLen) {
      return clamped;
    }
    // Edit happened strictly before the caret -> shift caret by delta
    if (clamped >= prevSuffixIdx) {
      return Math.max(0, Math.min(nextValue.length, clamped + delta));
    }
    // Edit overlapped the caret -> anchor at end of the newly inserted region
    return Math.max(0, Math.min(nextValue.length, nextSuffixIdx));
  };

  const nextStart = transformOffset(selectionStart);
  const nextEnd = Math.max(nextStart, transformOffset(selectionEnd));
  return { start: nextStart, end: nextEnd };
}

export interface RemoteMergeOptions {
  /**
   * Key describing the currently focused local field, e.g.:
   * - "site:name"
   * - "site:seoTitle"
   * - "site:seoDescription"
   * - "block:<blockId>:heading"
   * - "block:<blockId>:subheading"
   * - "block:<blockId>:body"
   * - "block:<blockId>:eyebrow"
   * - "block:<blockId>:ctaLabel"
   * - "customCode:html" | "customCode:css" | "customCode:js"
   */
  focusedFieldKey?: string | null;
  /**
   * If true, the local user typed very recently (< 1200ms), so the currently focused
   * field MUST keep its local value to prevent remote snapshots from clobbering keystrokes
   * or resetting browser cursor selection.
   */
  isActivelyTyping?: boolean;
}

/**
 * Merges an incoming remote SiteProject snapshot into local state while strictly
 * protecting the field currently being typed into by the local collaborator.
 * Non-conflicting fields (other blocks, theme, posts, products, collab settings)
 * update seamlessly in real time.
 */
export function mergeRemoteSiteSnapshot(
  localSite: SiteProject,
  remoteSite: SiteProject,
  options: RemoteMergeOptions = {}
): SiteProject {
  const focusedKey = options.focusedFieldKey?.trim() || null;
  const protectFocused = Boolean(focusedKey && options.isActivelyTyping);

  if (!protectFocused || !focusedKey) {
    return remoteSite;
  }

  const merged: SiteProject = {
    ...remoteSite,
    blocks: remoteSite.blocks.map((remoteBlock) => {
      const localBlock = localSite.blocks.find((b) => b.id === remoteBlock.id);
      if (!localBlock) return remoteBlock;
      if (!focusedKey.startsWith(`block:${remoteBlock.id}:`)) {
        return remoteBlock;
      }
      const field = focusedKey.slice(`block:${remoteBlock.id}:`.length);
      if (field === 'heading') return { ...remoteBlock, heading: localBlock.heading };
      if (field === 'subheading') return { ...remoteBlock, subheading: localBlock.subheading };
      if (field === 'body') return { ...remoteBlock, body: localBlock.body };
      if (field === 'eyebrow') return { ...remoteBlock, eyebrow: localBlock.eyebrow };
      if (field === 'ctaLabel') return { ...remoteBlock, ctaLabel: localBlock.ctaLabel };
      if (field === 'ctaHref') return { ...remoteBlock, ctaHref: localBlock.ctaHref };
      if (field === 'secondaryCtaLabel') {
        return { ...remoteBlock, secondaryCtaLabel: localBlock.secondaryCtaLabel };
      }
      return remoteBlock;
    }),
  };

  if (focusedKey === 'site:name') {
    merged.name = localSite.name;
  } else if (focusedKey === 'site:seoTitle') {
    merged.seoTitle = localSite.seoTitle;
  } else if (focusedKey === 'site:seoDescription') {
    merged.seoDescription = localSite.seoDescription;
  } else if (focusedKey === 'customCode:html' && localSite.customCode && merged.customCode) {
    merged.customCode = { ...merged.customCode, html: localSite.customCode.html };
  } else if (focusedKey === 'customCode:css' && localSite.customCode && merged.customCode) {
    merged.customCode = { ...merged.customCode, css: localSite.customCode.css };
  } else if (focusedKey === 'customCode:js' && localSite.customCode && merged.customCode) {
    merged.customCode = { ...merged.customCode, js: localSite.customCode.js };
  }

  return merged;
}
