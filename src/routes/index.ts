import { Router } from "express";
import { adminsRouter } from "../modules/admins/admins.route";
import { authRouter } from "../modules/auth/auth.route";
import { buildingRouter } from "../modules/building/building.route";
import { documentsRouter } from "../modules/documents/documents.route";
import { healthRouter } from "../modules/health/health.route";
import { tenanciesRouter } from "../modules/tenancies/tenancies.route";

type ModuleRoute = {
  path: string;
  router: Router;
};

// Every feature module is listed here. A new module adds one line.
const moduleRoutes: ModuleRoute[] = [
  { path: "/health", router: healthRouter },
  { path: "/auth", router: authRouter },
  { path: "/admins", router: adminsRouter },
  { path: "/building", router: buildingRouter },
  // Listed before /tenancies so these longer paths are matched first
  { path: "/tenancies/:tenancyId/documents", router: documentsRouter },
  { path: "/tenancies", router: tenanciesRouter },
];

export const apiRouter = Router();

moduleRoutes.forEach((moduleRoute) => {
  apiRouter.use(moduleRoute.path, moduleRoute.router);
});
