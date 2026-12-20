import { describe, expect, it } from 'vitest';
import { BRAND_TOKEN_NAMES, brandTokens, contrastOnWhite, hexToHsl } from './brandTokens';

describe('hexToHsl', () => {
  it('converts hex colours to the triplets Tailwind reads', () => {
    expect(hexToHsl('#3F713E')).toBe('118.8 29.1% 34.3%');
    expect(hexToHsl('#274f35')).toBe('141 33.9% 23.1%');
    expect(hexToHsl('#184E76')).toBe('205.5 66.2% 27.8%');
  });

  it('rejects anything that is not a 6-digit hex colour', () => {
    for (const bad of ['', 'blue', '#123', '#12345g', 'rgb(0,0,0)', '#1234567']) {
      expect(hexToHsl(bad), bad).toBeNull();
    }
  });
});

describe('brandTokens', () => {
  it('maps a readable tenant primary and ink onto the semantic tokens', () => {
    const tokens = brandTokens({ primary_color: '#184E76', accent_color: '#112233' });
    expect(tokens['--primary']).toBe(hexToHsl('#184E76'));
    expect(tokens['--ring']).toBe(tokens['--primary']);
    expect(tokens['--foreground']).toBe(hexToHsl('#112233'));
    expect(tokens['--card-foreground']).toBe(tokens['--foreground']);
    expect(tokens['--primary-hover']).toBe(tokens['--foreground']);
    // Surfaces keep OG lightness (94% / 88%) in the tenant's hue.
    expect(tokens['--muted']).toBe('205.5 33% 94%');
    expect(tokens['--accent']).toBe(tokens['--muted']);
    expect(tokens['--border']).toBe('205.5 26% 88%');
    // Secondary buttons hover onto the same pale tint, so they never flash the OG green.
    expect(tokens['--accent-hover']).toBe(tokens['--border']);
    expect(tokens['--background']).toBe('205.5 29% 97%');
    for (const name of Object.keys(tokens)) expect(BRAND_TOKEN_NAMES).toContain(name);
  });

  it('keeps OG tokens for colours that would make text unreadable', () => {
    // #7CA05C under white button text is about 2.9:1; #6B7F99 as body text is under 7:1.
    expect(contrastOnWhite('#7CA05C')).toBeLessThan(4.5);
    const tokens = brandTokens({ primary_color: '#7CA05C', accent_color: '#6B7F99' });
    expect(tokens).toEqual({});
  });

  it('ignores malformed colours', () => {
    expect(brandTokens({ primary_color: 'blue', accent_color: '' })).toEqual({});
  });
});
