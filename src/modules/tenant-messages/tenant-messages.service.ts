import type { Gender, ReceiptLanguage } from "../../generated/prisma/enums";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-error";
import { thisMonthInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { whatsappLink } from "../../lib/whatsapp";
import { monthOf, monthStart } from "../rent-charges/rent-charges.rules";
import {
  findBillForMessage,
  findMonthMoney,
  findPaymentForMessage,
  findTenancyForMessage,
} from "./tenant-messages.repository";
import { beforeDueDay, monthlyItems, totalOf, unpaidBill } from "./tenant-messages.rules";
import { billMessageText, monthlyMessageText, receiptMessageText } from "./tenant-messages.text";
import type { BillMessageQuery, MonthlyMessageQuery, ReceiptMessageQuery } from "./tenant-messages.validation";

// Messages for tenants: the backend writes the text and the WhatsApp link, the admin taps Send.
// Nothing here sends anything or changes any data.

type TenantRow = {
  id: string;
  nameEn: string;
  nameBn: string | null;
  gender: Gender | null;
  language: ReceiptLanguage;
  phone: string;
  flat: { code: string };
};

// The monthly message: rent, waste and wifi still unpaid, and electricity when asked for
export async function getMonthlyMessage(query: MonthlyMessageQuery) {
  const month = query.month ?? thisMonthInDhaka();
  const tenancy = await findTenancyForMessage(query.tenancyId);
  if (!tenancy) {
    throw new NotFoundError("Tenant not found");
  }
  if (tenancy.mainTenancyId !== null) {
    throw new BadRequestError("A sublet tenant pays the main tenant. Send the message to the flat's main tenant.");
  }
  const language = query.lang ?? tenancy.language;

  const { charge, monthBills, electricityBills } = await findMonthMoney(tenancy.id, monthStart(month));
  if (!charge && monthBills.length === 0) {
    throw new ConflictError(`Nothing was created for ${month} yet. Press "Generate this month's rent" first.`);
  }

  const { items, electricityAvailable } = monthlyItems(
    month,
    charge,
    monthBills,
    electricityBills.map((bill) => ({ ...bill, month: monthOf(bill.month) })),
    query.withElectricity === "true",
  );
  if (items.length === 0) {
    throw new ConflictError(
      electricityAvailable
        ? `Rent, waste and wifi for ${month} are paid. Only electricity is left: add it with withElectricity=true.`
        : `Nothing is left to pay for ${month}`,
    );
  }

  const total = totalOf(items);
  const text = monthlyMessageText(language, tenantOf(tenancy), month, items, total, beforeDueDay(todayInDhaka()));

  return {
    tenancy: summaryOf(tenancy),
    month,
    items,
    total,
    electricity: { available: electricityAvailable, included: items.some((item) => item.type === "ELECTRICITY") },
    language,
    text,
    whatsappLink: whatsappLink(tenancy.phone, text),
  };
}

// One bill on its own, mostly the electricity bill after the paper bill arrives
export async function getBillMessage(billId: string, query: BillMessageQuery) {
  const bill = await findBillForMessage(billId);
  if (!bill) {
    throw new NotFoundError("Bill not found");
  }
  if (unpaidBill(bill) === 0) {
    throw new ConflictError("This bill is already paid or set to 0 taka, so there is nothing to ask for");
  }
  const language = query.lang ?? bill.tenancy.language;

  const month = monthOf(bill.month);
  const text = billMessageText(
    language,
    tenantOf(bill.tenancy),
    month,
    bill.type,
    bill.amount,
    beforeDueDay(todayInDhaka()),
  );

  return {
    tenancy: summaryOf(bill.tenancy),
    billId: bill.id,
    type: bill.type,
    month,
    amount: bill.amount,
    language,
    text,
    whatsappLink: whatsappLink(bill.tenancy.phone, text),
  };
}

// After a rent payment: the amount and the receipt link.
// apiOrigin is this API's own address (like https://api.krvilla.com), because the receipt opens from the API for now.
export async function getReceiptMessage(paymentId: string, query: ReceiptMessageQuery, apiOrigin: string) {
  const payment = await findPaymentForMessage(paymentId);
  if (!payment) {
    throw new NotFoundError("Payment not found");
  }
  if (payment.voidedAt) {
    throw new ConflictError("This payment was voided, so its receipt is not sent");
  }

  const language = query.lang ?? payment.receiptLanguage;
  const { tenancy } = payment.rentCharge;
  const month = monthOf(payment.rentCharge.month);
  const receiptLink = `${apiOrigin}/api/v1/receipts/${payment.receiptToken}?lang=${language}`;
  const text = receiptMessageText(language, tenantOf(tenancy), month, {
    amount: payment.amount,
    fromAdvance: payment.source === "ADVANCE_ADJUSTMENT",
    link: receiptLink,
  });

  return {
    tenancy: summaryOf(tenancy),
    paymentId: payment.id,
    month,
    amount: payment.amount,
    receiptLink,
    language,
    text,
    whatsappLink: whatsappLink(tenancy.phone, text),
  };
}

function tenantOf(row: TenantRow) {
  return { nameEn: row.nameEn, nameBn: row.nameBn, gender: row.gender, flatCode: row.flat.code };
}

// The phone is left out: it is already inside the WhatsApp link
function summaryOf(row: TenantRow) {
  return { id: row.id, nameEn: row.nameEn, nameBn: row.nameBn, flatCode: row.flat.code };
}
