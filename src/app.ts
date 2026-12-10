import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/error-handler";
import { notFound } from "./middleware/not-found";
import { requireTrustedOrigin } from "./middleware/require-trusted-origin";
import { docsRouter } from "./modules/docs/docs.route";
import { apiRouter } from "./routes";

export const app = express();

// Lets the app see the real visitor IP when it runs behind the hosting proxy (0 = no proxy)
app.set("trust proxy", env.TRUST_PROXY_HOPS);

app.use(helmet());
// credentials: true lets the browser send the login cookie to this API
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Every API endpoint lives under /api/v1. The version changes only when an endpoint breaks old clients.
app.use("/api/v1", requireTrustedOrigin, apiRouter);

// The API docs describe every endpoint, so they are not served in production
if (env.NODE_ENV !== "production") {
  app.use("/docs", docsRouter);
}

app.use(notFound);
app.use(errorHandler);
