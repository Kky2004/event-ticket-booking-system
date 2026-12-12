import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';

describe('App (smoke test)', () => {
  it('renders the application heading', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Event Tickets' })).toBeInTheDocument();
  });
});
