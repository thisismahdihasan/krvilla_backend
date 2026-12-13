import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { requireAdminPage } from "./docs.access";
import { getOpenApiJson } from "./docs.controller";
import { sendLoginScript, showLoginPage } from "./docs.login";
import { buildOpenApiDocument } from "./docs.service";

export const docsRouter = Router();

// Open to everyone, so an admin can log in
docsRouter.get("/login", showLoginPage);
docsRouter.get("/login.js", sendLoginScript);

// Everything below needs a logged-in admin
docsRouter.use(requireAdminPage);
docsRouter.get("/openapi.json", getOpenApiJson);
docsRouter.use("/", swaggerUi.serve, swaggerUi.setup(buildOpenApiDocument()));
