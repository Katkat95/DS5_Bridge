import { useEffect, useState } from 'react';
import type { BridgeSnapshot, UiTextScalePercent } from '@shared/types';
import { useLocalization } from '../common/localization';
import { useDocumentTheme } from '../common/use-document-theme';
import {
  applyUiTextScalePercent,
  saveUiTextScalePercent,
  storedUiTextScalePercent
} from '../ui-text-scale-preferences';

/**
 * Text size and language. Until the first snapshot arrives the window uses the
 * text size saved from the last run; afterwards the bridge settings win and are saved.
 */
export function useAppAppearance(snapshot: BridgeSnapshot | null) {
  const localization = useLocalization();
  const [savedTextScale, setSavedTextScale] = useState<UiTextScalePercent>(storedUiTextScalePercent);
  const liveTextScale = snapshot?.settings.uiTextScalePercent;
  const liveLocale = snapshot?.settings.uiLocale;

  useEffect(() => {
    if (!liveLocale || liveLocale === localization.preference) return;
    localization.setPreference(liveLocale);
  }, [liveLocale]);

  useEffect(() => {
    if (!liveTextScale) return;
    setSavedTextScale(liveTextScale);
    applyUiTextScalePercent(liveTextScale);
    saveUiTextScalePercent(liveTextScale);
  }, [liveTextScale]);

  const textScale = liveTextScale ?? savedTextScale;
  useDocumentTheme(textScale);
  return { textScale };
}
