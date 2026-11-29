/// <reference types="node" />

import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ds5 = readFileSync(new URL('./styles/theme-ds5.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

it('preserves the unified DS5 dark theme as the brand reference', () => {
  const reference = Object.fromEntries(
    [...ds5.slice(0, ds5.indexOf('}')).matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2]])
  );
  expect(ds5).toContain(':root:not([data-theme]),\n:root[data-theme="dark"],\n.shell[data-theme="dark"] {');
  expect(reference).toMatchObject({
    'theme-color-scheme': 'dark',
    'app-bg-flat': '#0A0B10',
    'window-bar-bg-flat': '#12131C',
    'sidebar-bg': '#12131C',
    'bridge-mark-primary': '#ffffff',
    'bridge-mark-secondary': '#A78BFA',
    'text-primary': '#f7f9ff',
    'text-strong': '#ffffff',
    'text-secondary': '#c1cadd',
    'text-muted': '#9fb1c9',
    accent: '#7C3AED',
    'accent-strong': '#A78BFA',
    'accent-text': '#ffffff',
    'accent-selected': '#7C3AED',
    success: '#55d76c',
    warning: '#ffd36a',
    danger: '#ff7f93',
    info: '#c6d8f6',
    'shadow-menu': '0 24px 70px rgba(0, 0, 0, 0.52)'
  });
});
