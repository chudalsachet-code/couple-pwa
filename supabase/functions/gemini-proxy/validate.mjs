// Attachment rules, shared by the Edge Function and the Node tests.
export const MAX_IMAGE_BYTES = 5.5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Returns "" when every attachment is allowed, otherwise { message, status }.
export function checkAttachments(contents) {
  for (const entry of contents) {
    for (const part of entry.parts) {
      if (part?.fileData || part?.file_data) return { message: "Linked files are not accepted.", status: 415 };
      const inline = part?.inlineData || part?.inline_data;
      if (!inline) continue;
      if (!IMAGE_TYPES.includes(inline.mimeType || inline.mime_type)) return { message: "Only JPG, PNG or WebP images are accepted.", status: 415 };
      if (typeof inline.data !== "string" || inline.data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) return { message: "That image is too large.", status: 413 };
    }
  }
  return "";
}
