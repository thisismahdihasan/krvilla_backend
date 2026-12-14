// WhatsApp click-to-chat links (wa.me). Opening one starts a chat with the number and the message
// already written; the admin taps Send on their own phone. Nothing is sent by the server, and it costs nothing.

// Tenant phones are stored as 01XXXXXXXXX. WhatsApp wants Bangladesh's country code 880 in front, without "+".
// The number already starts with 0, so only "88" is added: 01712345678 becomes 8801712345678.
export function phoneForWhatsapp(phone: string): string {
  return `88${phone}`;
}

export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phoneForWhatsapp(phone)}?text=${encodeURIComponent(text)}`;
}
