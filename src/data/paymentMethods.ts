import { CreditCard, Landmark, Coins } from 'lucide-react';
export const paymentMethods = [
  { id: 'card', fa: 'واریز به حساب', en: 'Deposit to account', icon: CreditCard },
  { id: 'card2card', fa: 'کارت به کارت', en: 'Card-to-card', icon: CreditCard },
  { id: 'transfer', fa: 'حواله بانکی', en: 'Bank transfer', icon: Landmark },
  { id: 'crypto', fa: 'ارز دیجیتال', en: 'Cryptocurrency', icon: Coins },
] as const;
export type PaymentMethod = typeof paymentMethods[number]['id'];
export type InvoicePaymentMethod = PaymentMethod | 'wallet';

/** Display only, including archived receipts. */
export const historicalPaymentNames: Record<string,string> = {perfectmoney:"Perfect Money",webmoney:"WebMoney",payeer:"Payeer"};
