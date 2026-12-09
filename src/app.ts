import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/error-handler";
import { notFound } from "./middleware/not-found";
import { healthRouter } from "./modules/health/health.routes";

export const app = express();

app.use(helmet());
// credentials: true lets the browser send the login cookie to this API
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use("/health", healthRouter);

app.use(notFound);
app.use(errorHandler);
