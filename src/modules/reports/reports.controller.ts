import type { Request, Response } from "express";
import { getIncomeReport } from "./reports.service";
import { incomeReportQuerySchema } from "./reports.validation";

export async function getIncome(req: Request, res: Response) {
  res.json(await getIncomeReport(incomeReportQuerySchema.parse(req.query)));
}
