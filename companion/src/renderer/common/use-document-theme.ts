import { useLayoutEffect } from 'react';
import type { UiTextScalePercent } from '@shared/types';

/** Keep portals and native form controls on the unified dark palette and text scale before paint. */
export function useDocumentTheme(textScale: UiTextScalePercent): void {
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = 'dark';
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.textScale = String(textScale);
  }, [textScale]);
}
