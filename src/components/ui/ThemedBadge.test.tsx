import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemedBadge } from './ThemedBadge';

describe('ThemedBadge', () => {
  it('styles each variant differently', () => {
    const variants = ['default', 'secondary', 'outline', 'destructive'] as const;
    render(
      <>
        {variants.map((v) => (
          <ThemedBadge key={v} variant={v}>
            {v}
          </ThemedBadge>
        ))}
      </>
    );
    const classes = variants.map((v) => screen.getByText(v).className);
    expect(new Set(classes).size).toBe(variants.length);
    expect(screen.getByText('destructive').className).toMatch(/destructive/);
  });
});
