/**
 * Maps a tenant's brand colours onto the semantic theme tokens (`--primary`, `--ring`, ink), so
 * buttons, selected states and headings follow the tenant, not only the sidebar.
 *
 * A colour is used only when it stays readable: the primary must keep white button text at
 * 4.5:1 or better, and the ink (accent colour) must reach 7:1 on white because it is also drawn
 * on lightly tinted surfaces. Anything else keeps the OG value from `src/index.css`.
 * Light surfaces and borders take the primary's hue at the OG saturation and lightness, so text
 * contrast on them is unchanged.
 */
export const BRAND_TOKEN_NAMES = [
  '--primary',
  '--ring',
  '--foreground',
  '--card-foreground',
  '--primary-hover',
  '--muted',
  '--accent',
  '--accent-hover',
  '--secondary',
  '--border',
  '--background',
] as const;

type TokenName = (typeof BRAND_TOKEN_NAMES)[number];

function rgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

/** `#RRGGBB` → the `H S% L%` triplet Tailwind's `hsl(var(--token))` expects, or null. */
export function hexToHsl(hex: string): string | null {
  const c = rgb(hex);
  if (!c) return null;
  const [r, g, b] = c.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  // One decimal keeps the exact sRGB colour on the round trip (whole numbers drift by 1/255).
  const r1 = (x: number) => Number(x.toFixed(1));
  return `${r1(h)} ${r1(s * 100)}% ${r1(l * 100)}%`;
}

/** WCAG contrast ratio of a hex colour against white; 0 for a malformed colour. */
export function contrastOnWhite(hex: string): number {
  const c = rgb(hex);
  if (!c) return 0;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

export function brandTokens(colors: {
  primary_color?: string;
  accent_color?: string;
}): Partial<Record<TokenName, string>> {
  const tokens: Partial<Record<TokenName, string>> = {};
  const primary = colors.primary_color ?? '';
  if (contrastOnWhite(primary) >= 4.5) {
    const hsl = hexToHsl(primary)!;
    const hue = hsl.split(' ')[0];
    tokens['--primary'] = tokens['--ring'] = hsl;
    tokens['--muted'] = tokens['--accent'] = tokens['--secondary'] = `${hue} 33% 94%`;
    tokens['--border'] = tokens['--accent-hover'] = `${hue} 26% 88%`;
    tokens['--background'] = `${hue} 29% 97%`;
  }
  const ink = colors.accent_color ?? '';
  if (contrastOnWhite(ink) >= 7) {
    tokens['--foreground'] =
      tokens['--card-foreground'] =
      tokens['--primary-hover'] =
        hexToHsl(ink)!;
  }
  return tokens;
}
