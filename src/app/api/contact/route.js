import { verifyOriginCsrf } from "@/server/security/csrf";
import { z } from "zod";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/email";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
  email: z.string().trim().email("Enter a valid email"),
  subject: z.string().trim().min(3, "Subject is required").max(150),
  message: z.string().trim().min(10, "Message must be at least 10 characters").max(2000),
});

export async function POST(request) {
  try {
    verifyOriginCsrf(request);
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`contact:${ip}`, 5, 300);
    if (!rl.allowed) {
      return apiError("Too many messages sent. Please try again shortly.", 429);
    }

    const body = await readJson(request);
    const data = contactSchema.parse(body);

    const supportInbox = process.env.CONTACT_TO_EMAIL || "support@tripcraft.ai";
    const delivery = await sendEmail({
      to: supportInbox,
      subject: `[Contact Form] ${data.subject}`,
      text: `From: ${data.name} <${data.email}>\n\n${data.message}`,
    });

    if (!delivery.ok) return apiError("The contact form is temporarily unavailable.", 503);
    return apiSuccess({ message: "Thank you for reaching out. Our team will respond shortly." });
  } catch (error) {
    return handleApiError(error);
  }
}
