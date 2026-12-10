import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { getOpenApiJson } from "./docs.controller";
import { buildOpenApiDocument } from "./docs.service";

export const docsRouter = Router();

docsRouter.get("/openapi.json", getOpenApiJson);
docsRouter.use("/", swaggerUi.serve, swaggerUi.setup(buildOpenApiDocument()));
