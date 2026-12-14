import { BadRequestError, ConflictError, NotFoundError } from "../../lib/app-error";
import { isUniqueViolation } from "../../lib/prisma-errors";
import {
  countTenanciesOnFloor,
  createDefaultSetting,
  createFloorWithFlats,
  deleteFloorWithFlats,
  findFloorById,
  findHighestFloorNumber,
  findSetting,
  floorNumberExists,
  listFloors,
  updateFlatBillId,
  updateMaxFloors,
} from "./building.repository";
import type { CreateFloorBody, UpdateFlatBody, UpdateSettingsBody } from "./building.validation";

// The settings table holds exactly one row. It is created the first time it is needed.
async function getSetting() {
  return (await findSetting()) ?? (await createDefaultSetting());
}

export async function getBuilding() {
  const [setting, floors] = await Promise.all([getSetting(), listFloors()]);
  return { maxFloors: setting.maxFloors, floors };
}

export async function addFloor(body: CreateFloorBody) {
  const setting = await getSetting();
  if (body.number > setting.maxFloors) {
    throw new BadRequestError(`The building can have at most ${setting.maxFloors} floors`);
  }
  if (await floorNumberExists(body.number)) {
    throw new ConflictError(`Floor ${body.number} already exists`);
  }
  return createFloorWithFlats(body.number);
}

export async function removeFloor(floorId: string) {
  if (!(await findFloorById(floorId))) {
    throw new NotFoundError("Floor not found");
  }
  if ((await countTenanciesOnFloor(floorId)) > 0) {
    throw new ConflictError("This floor has tenants, so it cannot be deleted");
  }
  await deleteFloorWithFlats(floorId);
}

export async function changeMaxFloors(body: UpdateSettingsBody) {
  const highest = await findHighestFloorNumber();
  if (body.maxFloors < highest) {
    throw new BadRequestError(`Floor ${highest} already exists, so the limit cannot be lower than ${highest}`);
  }
  const setting = await getSetting();
  return updateMaxFloors(setting.id, body.maxFloors);
}

// The postpaid meter's bill account number belongs to the flat, not the tenant, because the meter stays
export async function changeFlat(flatId: string, body: UpdateFlatBody) {
  try {
    const flat = await updateFlatBillId(flatId, body.electricityBillId);
    if (!flat) {
      throw new NotFoundError("Flat not found");
    }
    return flat;
  } catch (error) {
    // Every meter has its own number, so the same one on two flats is a typing mistake
    if (isUniqueViolation(error)) {
      throw new ConflictError("Another flat already has this bill ID");
    }
    throw error;
  }
}
