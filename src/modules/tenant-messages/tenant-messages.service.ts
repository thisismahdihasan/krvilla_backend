import type { Gender, ReceiptLanguage } from "../../generated/prisma/enums";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-error";
import { dateOnlyFromDate } from "../../lib/date-only";
import { thisMonthInDhaka, todayInDhaka } from "../../lib/dhaka-time";
import { whatsappLink } from "../../lib/whatsapp";
import { tenantDeadlineOf } from "../reminders/reminders.rules";
import { getReminderSettings } from "../reminders/reminders.settings.service";
import { monthOf, monthStart } from "../rent-charges/rent-charges.rules";
import { rentLastDayOf } from "../rent-charges/rent-charges.service";
import {
  findBillForMessage,
  findMonthMoney,
  findPaymentForMessage,
  findTenancyForMessage,
} from "./tenant-messages.repository";
import { type MessageItem, monthlyItems, payByDayOf, totalOf, unpaidBill } from "./tenant-messages.rules";
import {
  electricityNewText,
  electricityReminderText,
  rentOverdueText,
  rentReminderText,
} from "./tenant-messages.stage-text";
import { billMessageText, type MessageTenant, monthlyMessageText, receiptMessageText } from "./tenant-messages.text";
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

  const stage = query.stage ?? "FIRST";
  const total = totalOf(items);
  // The last day this month's bill told the tenant
  const lastDay = charge ? dateOnlyFromDate(charge.dueDate) : await rentLastDayOf(month);
  const text = monthlyText(stage, language, tenantOf(tenancy), month, items, total, lastDay);

  return {
    tenancy: summaryOf(tenancy),
    month,
    stage,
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
  const stage = query.stage ?? "NEW";
  if (stage === "REMINDER" && bill.type !== "ELECTRICITY") {
    throw new BadRequestError("Only an electricity bill has a reminder message");
  }

  const month = monthOf(bill.month);
  const today = todayInDhaka();
  const tenant = tenantOf(bill.tenancy);
  // The tenant's last day, from Palli Bidyut's last date on the paper bill
  const { electricityTenantDaysBefore } = await getReminderSettings();
  const tenantDeadline = bill.palliBidyutLastDate
    ? tenantDeadlineOf(dateOnlyFromDate(bill.palliBidyutLastDate), electricityTenantDaysBefore)
    : null;

  let text: string;
  if (tenantDeadline === null) {
    if (stage === "REMINDER") {
      throw new ConflictError("This bill has no Palli Bidyut last date, so there is no last day to remind about");
    }
    // A wifi or waste bill is asked for by its month's last day to pay rent
    const payByDay = payByDayOf(today, await rentLastDayOf(month));
    text = billMessageText(language, tenant, month, bill.type, bill.amount, payByDay);
  } else if (stage === "REMINDER") {
    text = electricityReminderText(language, tenant, month, bill.amount, tenantDeadline, today);
  } else {
    text = electricityNewText(language, tenant, month, bill.amount, tenantDeadline, today);
  }

  return {
    tenancy: summaryOf(bill.tenancy),
    billId: bill.id,
    type: bill.type,
    month,
    amount: bill.amount,
    stage,
    tenantDeadline,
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

// The first message of the month, the reminder before the last day, or "the time has passed" after it.
// lastDay is the month's last day to pay, like "2026-12-08".
function monthlyText(
  stage: "FIRST" | "REMINDER" | "OVERDUE",
  language: ReceiptLanguage,
  tenant: MessageTenant,
  month: string,
  items: MessageItem[],
  total: number,
  lastDay: string,
): string {
  const today = todayInDhaka();
  if (stage === "REMINDER") return rentReminderText(language, tenant, month, items, total, lastDay, today);
  if (stage === "OVERDUE") return rentOverdueText(language, tenant, month, items, total, lastDay);
  return monthlyMessageText(language, tenant, month, items, total, payByDayOf(today, lastDay));
}

function tenantOf(row: TenantRow): MessageTenant {
  return { nameEn: row.nameEn, nameBn: row.nameBn, gender: row.gender, flatCode: row.flat.code };
}

// The phone is left out: it is already inside the WhatsApp link
function summaryOf(row: TenantRow) {
  return { id: row.id, nameEn: row.nameEn, nameBn: row.nameBn, flatCode: row.flat.code };
}
