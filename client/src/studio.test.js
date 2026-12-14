import { readFileSync } from 'fs';
import { join } from 'path';
import { fireEvent, within } from '@testing-library/react';

const html = readFileSync(join(__dirname, '..', 'public', 'studio', 'index.html'), 'utf8');
let frame;

beforeEach(() => {
  // Run the shipped inline scripts in a fresh document, as when opening the offline copy.
  frame = document.body.appendChild(document.createElement('iframe'));
  frame.contentWindow.HTMLElement.prototype.scrollIntoView = jest.fn();
  const studio = frame.contentDocument;
  studio.open();
  studio.write(html);
  studio.close();
});

afterEach(() => frame.remove());

test('each harbor choice has a distinct consequence and can be replayed', () => {
  const page = within(frame.contentDocument.body);
  for (const [choice, consequence] of [
    [/Row out/, /a year off your age/],
    [/Raise the harbor chain/, /lanterns/],
    [/RETURN TO SENDER/, /tide rolls uphill/]
  ]) {
    const button = page.getByRole('button', { name: choice });
    fireEvent.click(button);
    expect(page.getByText(consequence, { selector: '#passage' })).toHaveFocus();
    expect(button).not.toBeVisible();
    fireEvent.click(page.getByRole('button', { name: /Choose again/ }));
    expect(page.getByText(/Your mother waves/, { selector: 'em' })).toBeVisible();
    expect(button).toBeVisible();
  }
});

test('both scenarios charge for free and paid generations and round payers up', () => {
  const page = within(frame.contentDocument.body);
  expect(page.getByText('-$34,200')).toBeVisible();
  expect(page.getByText('-$18,000')).toBeVisible();
  expect(page.getByText('+$87,800')).toBeVisible();
  expect(page.getByText(/3\.7231% or 37,231 payers/)).toBeVisible();

  fireEvent.click(page.getByRole('button', { name: 'Downside' }));
  expect(page.getByText('-$70,560')).toBeVisible();
  expect(page.getByText('-$14,400')).toBeVisible();
  expect(page.getByText('-$160,960')).toBeVisible();
  expect(page.getByText(/4\.4567% or 44,567 payers/)).toBeVisible();
});

test('custom assumptions distinguish exact break-even, infeasible and invalid cases', () => {
  const page = within(frame.contentDocument.body);
  const edit = (label, value) => fireEvent.input(page.getByLabelText(label), { target: { value } });
  edit(/Monthly active players/, 10);
  edit(/Payer share/, 10);
  edit(/Cost per generation/, 0);
  edit(/Other cost per player/, 0);
  edit(/Fixed costs/, 9);
  edit(/Price per payer/, 10);
  expect(page.getByText('$0', { selector: '#result' })).toBeVisible();
  expect(page.getByText(/10\.0000% or 1 payer\./)).toBeVisible();

  edit(/Fixed costs/, 91);
  expect(page.getByText(/even if every player pays/)).toBeVisible();
  edit(/Price per payer/, 0);
  expect(page.getByText(/Converting a player adds no positive contribution/)).toBeVisible();
  edit(/Monthly active players/, 0);
  expect(page.getByRole('alert')).toHaveTextContent(/Monthly active players/);
  expect(page.getByText('Gross sales')).not.toBeVisible();

  fireEvent.click(page.getByRole('button', { name: 'Baseline' }));
  expect(page.getByText('Gross sales')).toBeVisible();
  expect(page.getByText('+$87,800')).toBeVisible();
});
