// Receipt rules, kept free of the database so they are easy to test.

// A short number to read out on the phone: "KRV-" and the last 8 characters of the payment id, in capitals.
// It is only a label. The receipt is found by its long random token, never by this number.
export function receiptNumber(paymentId: string): string {
  return `KRV-${paymentId.slice(-8).toUpperCase()}`;
}

type PaymentOfMonth = {
  id: string;
  amount: number;
  createdAt: Date;
  voidedAt: Date | null;
};

export type ReceiptAmounts = {
  paidBefore: number;
  paidNow: number;
  totalPaid: number;
  remaining: number;
};

// The numbers on one payment's receipt, as they were right after that payment.
// "Paid before" counts the month's earlier payments that are not voided.
// A voided payment's own receipt still shows its amount, because the receipt is stamped "cancelled".
export function receiptAmounts(amountDue: number, payments: PaymentOfMonth[], paymentId: string): ReceiptAmounts {
  const payment = payments.find((item) => item.id === paymentId);
  if (!payment) {
    throw new Error(`Payment ${paymentId} is not in the list of its month's payments`);
  }

  const paidBefore = payments
    .filter((item) => item.voidedAt === null && item.createdAt < payment.createdAt)
    .reduce((total, item) => total + item.amount, 0);
  const totalPaid = paidBefore + payment.amount;

  return { paidBefore, paidNow: payment.amount, totalPaid, remaining: Math.max(0, amountDue - totalPaid) };
}

export type ReceiptStamp = "PAID" | "PARTIAL" | "CANCELLED";

// The stamp on a receipt. It is decided by the numbers right after that payment, not by today's numbers,
// so an old receipt never changes when a later payment comes in. Only voiding changes it, to "cancelled".
export function receiptStamp(remaining: number, voided: boolean): ReceiptStamp {
  if (voided) return "CANCELLED";
  return remaining > 0 ? "PARTIAL" : "PAID";
}
