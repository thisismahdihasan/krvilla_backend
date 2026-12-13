import { z } from "zod";

export const uploadableTypeSchema = z
  .enum(["NID_FRONT", "NID_BACK", "PHOTO", "AGREEMENT"])
  .meta({ description: "A tenant has one file of each type. Uploading again replaces the old file." });

export const tenancyDocumentsParamsSchema = z.object({ tenancyId: z.string().min(1) });

export const documentParamsSchema = tenancyDocumentsParamsSchema.extend({ type: uploadableTypeSchema });

// Only describes the form for Swagger. The file itself is checked in documents.file.ts.
export const uploadDocumentBodySchema = z
  .object({
    file: z.string().meta({
      type: "string",
      format: "binary",
      description: "A JPG, PNG or WebP photo, at most 5 MB. A PDF is also allowed for AGREEMENT.",
    }),
  })
  .meta({ id: "UploadDocumentBody" });

const timestampSchema = z.date().meta({ type: "string", format: "date-time" });

export const documentSchema = z
  .object({
    id: z.string(),
    type: uploadableTypeSchema,
    originalFileName: z.string().meta({ description: "The name of the file the admin chose", example: "IMG_2041.jpg" }),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .meta({ id: "Document" });

export const fileLinkSchema = z
  .object({
    url: z.string().meta({ description: "Opens or saves the file. Stops working after 5 minutes." }),
    fileName: z.string().meta({ example: "2A-abdul-karim-nid-front.jpg" }),
    expiresAt: timestampSchema,
  })
  .meta({ id: "FileLink" });

export type UploadableDocumentType = z.infer<typeof uploadableTypeSchema>;
