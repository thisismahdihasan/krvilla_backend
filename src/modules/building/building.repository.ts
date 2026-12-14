import { prisma } from "../../lib/prisma";

const flatSelect = { id: true, side: true, code: true, electricityBillId: true } as const;

const floorSelect = {
  id: true,
  number: true,
  flats: { select: flatSelect, orderBy: { side: "asc" } },
} as const;

export function findSetting() {
  return prisma.buildingSetting.findFirst({ select: { id: true, maxFloors: true } });
}

export function createDefaultSetting() {
  return prisma.buildingSetting.create({ data: {}, select: { id: true, maxFloors: true } });
}

export function updateMaxFloors(id: string, maxFloors: number) {
  return prisma.buildingSetting.update({ where: { id }, data: { maxFloors }, select: { maxFloors: true } });
}

export function listFloors() {
  return prisma.floor.findMany({ select: floorSelect, orderBy: { number: "asc" } });
}

export function findFloorById(id: string) {
  return prisma.floor.findUnique({ where: { id }, select: { id: true } });
}

export async function floorNumberExists(number: number): Promise<boolean> {
  const count = await prisma.floor.count({ where: { number } });
  return count > 0;
}

export async function findHighestFloorNumber(): Promise<number> {
  const result = await prisma.floor.aggregate({ _max: { number: true } });
  return result._max.number ?? 0;
}

// The floor and its two flats are created in one step: all three or none
export function createFloorWithFlats(number: number) {
  return prisma.floor.create({
    data: {
      number,
      flats: {
        create: [
          { side: "A", code: `${number}A` },
          { side: "B", code: `${number}B` },
        ],
      },
    },
    select: floorSelect,
  });
}

// Every tenancy ever, including tenants who already left, because their history must stay
export function countTenanciesOnFloor(floorId: string) {
  return prisma.tenancy.count({ where: { flat: { floorId } } });
}

export function deleteFloorWithFlats(floorId: string) {
  return prisma.$transaction([
    prisma.flat.deleteMany({ where: { floorId } }),
    prisma.floor.delete({ where: { id: floorId }, select: { id: true } }),
  ]);
}

// Returns null when the flat does not exist
export async function updateFlatBillId(flatId: string, electricityBillId: string | null) {
  const found = await prisma.flat.findUnique({ where: { id: flatId }, select: { id: true } });
  if (!found) return null;
  return prisma.flat.update({ where: { id: flatId }, data: { electricityBillId }, select: flatSelect });
}
