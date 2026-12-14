import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { deleteFloor, getBuildingOverview, patchFlat, patchSettings, postFloor } from "./building.controller";

export const buildingRouter = Router();

buildingRouter.use(requireAuth, requireRole("SUPER_ADMIN", "ADMIN"));

buildingRouter.get("/", getBuildingOverview);
buildingRouter.patch("/settings", patchSettings);
buildingRouter.post("/floors", postFloor);
buildingRouter.delete("/floors/:id", deleteFloor);
buildingRouter.patch("/flats/:id", patchFlat);
