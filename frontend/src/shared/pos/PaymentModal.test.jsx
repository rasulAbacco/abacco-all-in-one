import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PaymentModal } from './PaymentModal.jsx';

describe('PaymentModal', () => {
  it('split tender: card then cash with change; completes with both tenders', () => {
    const onPay = vi.fn();
    render(<PaymentModal open dueCents={1250} currency="USD" methods={['CASH', 'CARD']} onClose={() => {}} onPay={onPay} />);
    fireEvent.click(screen.getByRole('button', { name: 'Card' }));
    fireEvent.change(screen.getByPlaceholderText('12.50'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cash' }));
    fireEvent.change(screen.getByPlaceholderText('7.50'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Cash' }));
    const done = screen.getByRole('button', { name: /Complete sale/ });
    expect(done).toHaveTextContent('change $2.50');
    fireEvent.click(done);
    expect(onPay).toHaveBeenCalledWith([{ method: 'CARD', amountCents: 500, reference: undefined }, { method: 'CASH', amountCents: 1000, reference: undefined }], 250);
  });
  it('does not allow a card overpayment', () => {
    render(<PaymentModal open dueCents={1000} currency="USD" methods={['CASH', 'CARD']} onClose={() => {}} onPay={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Card' }));
    fireEvent.change(screen.getByPlaceholderText('10.00'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Card' }));
    expect(screen.getByText('Only cash can be more than the amount due.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Complete sale/ })).toBeDisabled();
  });
});
