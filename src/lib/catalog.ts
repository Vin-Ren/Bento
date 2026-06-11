// Catalog-level data derived from the modular tool system, plus the small
// hand-authored bits (suggested-next list, feedback target options).
import { SPECS, CATS } from './tools';

// Roadmap of next tools — shipped ones auto-drop below, so this list always
// reflects real upcoming targets.
const ROADMAP = [
  'Image to PDF',
  'Crop Image',
  'OCR scan',
  'QR Generator',
  'PDF to Word',
  'Trim Audio',
  'GIF Maker'
];

/** Suggested next tools (the faint "incoming" hint), minus anything shipped. */
export const SUGGESTED = ROADMAP.filter(
  (name) => !SPECS.some((s) => s.name.toLowerCase() === name.toLowerCase())
);

export interface TargetOption {
  value: string;
  label: string;
  sub: string;
}

/** "Which tool is this about?" options for the feedback form — derived. */
export const TARGET_OPTIONS: TargetOption[] = [
  { value: 'general', label: 'General', sub: 'app-wide, or a brand-new tool' },
  ...SPECS.map((t) => ({
    value: t.id,
    label: t.name,
    sub: `${CATS[t.cat].label} tool`
  }))
];

export function targetLabel(v: string): string {
  return (TARGET_OPTIONS.find((o) => o.value === v) ?? { label: 'General' }).label;
}
