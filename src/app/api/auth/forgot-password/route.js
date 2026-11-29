import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendPasswordResetEmail } from "@/lib/email";

const forgotSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
});

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`forgot-pwd:${ip}`, 8, 300);
    if (!rl.allowed) {
      return apiError("Too many password reset requests. Please try again later.", 429);
    }

    const body = await readJson(request);
    const { email } = forgotSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, isDisabled: true },
    });

    if (user && !user.isDisabled) {
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await prisma.passwordResetToken.create({
        data: {
          email: user.email,
          token,
          expiresAt,
        },
      });

      await sendPasswordResetEmail(user.email, user.name, token);
    }

    // Generic message prevents account enumeration
    return apiSuccess({
      message:
        "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
