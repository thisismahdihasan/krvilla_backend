import type { Request, Response } from "express";
import { addFloor, changeMaxFloors, getBuilding, removeFloor } from "./building.service";
import { createFloorBodySchema, floorIdParamsSchema, updateSettingsBodySchema } from "./building.validation";

export async function getBuildingOverview(_req: Request, res: Response) {
  res.json(await getBuilding());
}

export async function postFloor(req: Request, res: Response) {
  const floor = await addFloor(createFloorBodySchema.parse(req.body));
  res.status(201).json(floor);
}

export async function deleteFloor(req: Request, res: Response) {
  const { id } = floorIdParamsSchema.parse(req.params);
  await removeFloor(id);
  res.status(204).end();
}

export async function patchSettings(req: Request, res: Response) {
  res.json(await changeMaxFloors(updateSettingsBodySchema.parse(req.body)));
}
