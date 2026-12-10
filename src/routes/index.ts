import { Router } from "express";
import { healthRouter } from "../modules/health/health.route";

type ModuleRoute = {
  path: string;
  router: Router;
};

// Every feature module is listed here. A new module adds one line.
const moduleRoutes: ModuleRoute[] = [{ path: "/health", router: healthRouter }];

export const apiRouter = Router();

moduleRoutes.forEach((moduleRoute) => {
  apiRouter.use(moduleRoute.path, moduleRoute.router);
});
