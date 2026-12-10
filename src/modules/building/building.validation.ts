import { z } from "zod";

const flatSchema = z
  .object({
    id: z.string(),
    side: z.enum(["A", "B"]),
    code: z.string().meta({ example: "1A" }),
  })
  .meta({ id: "Flat" });

const floorSchema = z
  .object({
    id: z.string(),
    number: z.number().int().meta({ description: "1 is the first floor. There is no ground floor." }),
    flats: z.array(flatSchema),
  })
  .meta({ id: "Floor" });

export const buildingSchema = z
  .object({ maxFloors: z.number().int(), floors: z.array(floorSchema) })
  .meta({ id: "Building" });

export const createFloorBodySchema = z
  .object({ number: z.number().int().min(1).meta({ example: 1 }) })
  .meta({ id: "CreateFloorBody" });

export const updateSettingsBodySchema = z
  .object({ maxFloors: z.number().int().min(1).max(20).meta({ example: 5 }) })
  .meta({ id: "UpdateBuildingSettingsBody" });

export const floorIdParamsSchema = z.object({ id: z.string().min(1) });

export const settingsSchema = z.object({ maxFloors: z.number().int() }).meta({ id: "BuildingSettings" });

export { floorSchema };
export type CreateFloorBody = z.infer<typeof createFloorBodySchema>;
export type UpdateSettingsBody = z.infer<typeof updateSettingsBodySchema>;
