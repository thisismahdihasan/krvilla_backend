import { z } from "zod";

// The token is 32 random bytes written as base64url, so always 43 letters, digits, "-" or "_".
export const receiptParamsSchema = z.object({
  token: z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/, "This receipt link is not valid")
    .meta({ description: "The long random code from the receipt link", example: "Xq3v0mJ8sR2kT6yWb1nC4eH7uL9pA5dF0gZ2iK8oQ1s" }),
});

export const receiptQuerySchema = z.object({
  lang: z
    .enum(["BN", "EN"])
    .optional()
    .meta({ description: "Show the receipt in this language. Without it, the language chosen when the payment was recorded is used." }),
});

export type ReceiptQuery = z.infer<typeof receiptQuerySchema>;
