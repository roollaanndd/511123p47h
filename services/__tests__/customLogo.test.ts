// The custom logo from localStorage only reaches <img src> when it is the
// base64 image data URL the admin upload writes (CodeQL js/xss-through-dom).
import { describe, it, expect, beforeEach } from 'vitest';
import { readCustomLogo } from '../../components/Navbar';

const KEY = 'surepath_custom_logo';

describe('readCustomLogo', () => {
  beforeEach(() => localStorage.removeItem(KEY));

  it('returns null when nothing is stored', () => {
    expect(readCustomLogo()).toBeNull();
  });

  it('accepts the data URL an admin upload produces', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    localStorage.setItem(KEY, png);
    expect(readCustomLogo()).toBe(png);
  });

  it.each([
    'javascript:alert(1)',
    '"><img src=x onerror=alert(1)>',
    'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    'https://evil.example/logo.png',
    'data:image/png;base64,abc"onerror="x',
  ])('rejects %s', (bad) => {
    localStorage.setItem(KEY, bad);
    expect(readCustomLogo()).toBeNull();
  });
});
