import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';

describe('index.html', () => {
  it('names the page "Ticket Ghar" in the browser tab', () => {
    const page = new DOMParser().parseFromString(indexHtml, 'text/html');

    expect(page.title).toBe('Ticket Ghar');
  });
});
