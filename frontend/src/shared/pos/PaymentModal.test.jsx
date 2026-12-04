import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PaymentModal } from './PaymentModal.jsx';

describe('PaymentModal', () => {
  it('split tender: card then cash with change; completes with both tenders', () => {
    const onPay = vi.fn();
    render(<PaymentModal open dueCents={1250} currency="USD" methods={['CASH', 'CARD']} onClose={() => {}} onPay={onPay} />);
    fireEvent.click(screen.getByRole('button', { name: 'Card' }));
    expect(screen.getByLabelText('Amount')).toHaveValue('12.50');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cash' }));
    expect(screen.getByLabelText('Amount')).toHaveValue('7.50');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Cash' }));
    const done = screen.getByRole('button', { name: /Complete sale/ });
    expect(done).toHaveTextContent('change $2.50');
    fireEvent.click(done);
    expect(onPay).toHaveBeenCalledWith([{ method: 'CARD', amountCents: 500, reference: undefined }, { method: 'CASH', amountCents: 1000, reference: undefined }], 250);
  });
  it('prefills the amount due for other methods; one tap pays in full', () => {
    const onPay = vi.fn();
    render(<PaymentModal open dueCents={64900} currency="USD" methods={['CASH', 'CARD', 'UPI']} onClose={() => {}} onPay={onPay} />);
    fireEvent.click(screen.getByRole('button', { name: 'UPI' }));
    expect(screen.getByLabelText('Amount')).toHaveValue('649.00');
    fireEvent.click(screen.getByRole('button', { name: 'Add UPI' }));
    fireEvent.click(screen.getByRole('button', { name: /Complete sale/ }));
    expect(onPay).toHaveBeenCalledWith([{ method: 'UPI', amountCents: 64900, reference: undefined }], 0);
  });
  it('does not allow a card overpayment', () => {
    render(<PaymentModal open dueCents={1000} currency="USD" methods={['CASH', 'CARD']} onClose={() => {}} onPay={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Card' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Card' }));
    expect(screen.getByText('Only cash can be more than the amount due.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Complete sale/ })).toBeDisabled();
  });
});
