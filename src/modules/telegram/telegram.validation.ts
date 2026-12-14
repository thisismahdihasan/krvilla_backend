import { z } from "zod";

// Only the parts of a Telegram update the bot uses. Everything else Telegram sends is ignored.
const chatSchema = z.object({ id: z.number() });

export const telegramUpdateSchema = z.object({
  message: z.object({ chat: chatSchema, text: z.string().optional() }).optional(),
  callback_query: z
    .object({
      id: z.string(),
      from: z.object({ id: z.number() }),
      data: z.string().optional(),
      message: z
        .object({
          message_id: z.number(),
          chat: chatSchema,
          reply_markup: z
            .object({
              inline_keyboard: z.array(
                z.array(z.object({ text: z.string(), url: z.string().optional(), callback_data: z.string().optional() })),
              ),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>;
export type CallbackQuery = NonNullable<TelegramUpdate["callback_query"]>;

export const setupResultSchema = z
  .object({
    webhookUrl: z.string().meta({ example: "https://krvilla-backend.onrender.com/api/v1/hooks/telegram" }),
    ownerChatIdSet: z.boolean().meta({
      description: "false: send /start to the bot, put the number it replies with in TELEGRAM_OWNER_CHAT_ID on Render",
    }),
  })
  .meta({ id: "TelegramSetupResult" });
