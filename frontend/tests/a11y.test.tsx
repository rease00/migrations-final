import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

test('button has accessible name via aria-label', () => {
  render(<button aria-label="Close dialog">X</button>);
  expect(screen.getByRole('button', { name: /close dialog/i })).toBeInTheDocument();
});

test('heading hierarchy starts with h1 and descends correctly', () => {
  render(
    <main>
      <h1>Main Title</h1>
      <h2>Subsection</h2>
    </main>,
  );
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Main Title');
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Subsection');
});

test('images have alt text', () => {
  render(<img src="test.jpg" alt="A test image" />);
  const img = screen.getByRole('img');
  expect(img).toHaveAttribute('alt', 'A test image');
});

test('form inputs have associated labels', () => {
  render(
    <label htmlFor="email">
      Email
      <input id="email" type="email" />
    </label>,
  );
  expect(screen.getByLabelText('Email')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument();
});
