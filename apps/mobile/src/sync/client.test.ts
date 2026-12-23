import { describe, expect, it, vi } from 'vitest';
const createClient = vi.hoisted(() => vi.fn(() => ({})));
vi.mock('@supabase/supabase-js', () => ({ createClient }));
import { configuredClient } from './client';

describe('optional Supabase configuration', () => {
  it('does not create a client without both environment values', () => {
    createClient.mockClear();
    expect(configuredClient()).toBeNull();
    expect(configuredClient('https://example.invalid')).toBeNull();
    expect(configuredClient('', 'fake-anon-key')).toBeNull();
    expect(configuredClient('https://example.invalid', '   ')).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
    expect(configuredClient('https://example.invalid', 'fake-anon-key')).toEqual({});
    expect(createClient).toHaveBeenCalledOnce();
  });
});
