import { useEffect, useState } from 'react';

interface UseContentProtectionOptions {
  /** Enable protection ONLY on public views (never block /admin editing) */
  enabled: boolean;
  /** Callback fired immediately when DevTools open state changes */
  onDevToolsChange?: (isOpen: boolean) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, [contenteditable="true"]'));
}

/**
 * Multi-layered public content protection hook:
 * - Blocks text selection, copy, cut, drag, print, view-source, save-page, and right-click context menus
 *   (while preserving search input usability)
 * - Blocks common DevTools / Inspect keyboard shortcuts
 * - Detects docked DevTools on standalone desktop windows and notifies the caller to lock audio & text
 */
export function useContentProtection({
  enabled,
  onDevToolsChange,
}: UseContentProtectionOptions): { devToolsBlocked: boolean } {
  const [devToolsBlocked, setDevToolsBlocked] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setDevToolsBlocked(false);
      onDevToolsChange?.(false);
      return;
    }

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      if (e.clipboardData) {
        try {
          e.clipboardData.setData('text/plain', '');
        } catch {
          // Ignore browser clipboard restrictions
        }
      }
    };

    const handleSelectStart = (e: Event) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const editable = isEditableElement(e.target);

      // Block F12 (DevTools)
      if (e.key === 'F12') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Block DevTools / Inspect / Console / Element Picker shortcuts
      if (
        (mod && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
        (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c' || key === 'u'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Block Save Page (Ctrl/Cmd+S), View Source (Ctrl/Cmd+U), Print/PDF (Ctrl/Cmd+P)
      if (mod && (key === 's' || key === 'u' || key === 'p')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Block Copy (Ctrl/Cmd+C), Cut (Ctrl/Cmd+X), Select All (Ctrl/Cmd+A) outside search input
      if (!editable && mod && (key === 'c' || key === 'x' || key === 'a')) {
        e.preventDefault();
        e.stopPropagation();
        window.getSelection()?.removeAllRanges();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('copy', handleCopyOrCut, true);
    document.addEventListener('cut', handleCopyOrCut, true);
    document.addEventListener('selectstart', handleSelectStart, true);
    document.addEventListener('dragstart', handleDragStart, true);
    window.addEventListener('keydown', handleKeyDown, true);

    // Docked DevTools size heuristic:
    // Record initial baseline outer-vs-inner deltas on mount so browser sidebars
    // (Edge/Opera/Chrome side panels) and embedded/non-Chrome chrome never false-positive.
    const isMobileOrInAppWebView = /FBAN|FBAV|Instagram|WhatsApp|wv|Mobile/i.test(
      typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
    );
    const baseWidthDelta = Math.max(0, window.outerWidth - window.innerWidth);
    const baseHeightDelta = Math.max(0, window.outerHeight - window.innerHeight);

    let lastOpen = false;
    const checkDevTools = () => {
      try {
        if (window.self !== window.top) return;
        if (isMobileOrInAppWebView) return;
        const isTouchMobile =
          window.matchMedia?.('(pointer: coarse)')?.matches &&
          window.innerWidth < 900;
        if (isTouchMobile) return;

        const currentWidthDelta = Math.max(
          0,
          window.outerWidth - window.innerWidth
        );
        const currentHeightDelta = Math.max(
          0,
          window.outerHeight - window.innerHeight
        );
        const widthIncrease = currentWidthDelta - baseWidthDelta;
        const heightIncrease = currentHeightDelta - baseHeightDelta;

        const looksOpen =
          window.outerWidth > 400 &&
          window.outerHeight > 400 &&
          (widthIncrease > 160 || heightIncrease > 160);

        if (looksOpen !== lastOpen) {
          lastOpen = looksOpen;
          setDevToolsBlocked(looksOpen);
          onDevToolsChange?.(looksOpen);
          if (looksOpen) {
            window.getSelection()?.removeAllRanges();
          }
        }
      } catch {
        // Safe fallback
      }
    };

    const intervalId = window.setInterval(checkDevTools, 900);
    window.addEventListener('resize', checkDevTools);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('copy', handleCopyOrCut, true);
      document.removeEventListener('cut', handleCopyOrCut, true);
      document.removeEventListener('selectstart', handleSelectStart, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', checkDevTools);
      window.clearInterval(intervalId);
    };
  }, [enabled, onDevToolsChange]);

  return { devToolsBlocked };
}
