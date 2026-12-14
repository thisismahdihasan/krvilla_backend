import { z } from "zod";

const flatSchema = z
  .object({
    id: z.string(),
    side: z.enum(["A", "B"]),
    code: z.string().meta({ example: "1A" }),
    electricityBillId: z
      .string()
      .nullable()
      .meta({ description: "Palli Bidyut bill account number of a postpaid meter. Empty for prepaid or unknown." }),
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

export const flatIdParamsSchema = z.object({ id: z.string().min(1) });

export const updateFlatBodySchema = z
  .object({
    electricityBillId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{4,30}$/, "Bill ID must be 4 to 30 letters and digits, with no spaces")
      .nullable()
      .meta({
        description:
          "Palli Bidyut bill account number of the flat's postpaid meter, the one typed into bKash to see and pay the bill. " +
          "It stays the same whoever lives there. null clears it (for example a prepaid meter).",
        example: "123456789012",
      }),
  })
  .meta({ id: "UpdateFlatBody" });

export const settingsSchema = z.object({ maxFloors: z.number().int() }).meta({ id: "BuildingSettings" });

export { flatSchema, floorSchema };
export type CreateFloorBody = z.infer<typeof createFloorBodySchema>;
export type UpdateSettingsBody = z.infer<typeof updateSettingsBodySchema>;
export type UpdateFlatBody = z.infer<typeof updateFlatBodySchema>;
