import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { sendVerificationEmail } from "@/lib/email";

const verifySchema = z.object({
  token: z.string().min(10, "Verification token is required"),
});

const resendSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export async function POST(request) {
  try {
    const body = await readJson(request);

    if (body?.resend) {
      const { email } = resendSchema.parse(body);
      const user = await prisma.user.findUnique({
        where: { email },
        select: { name: true, email: true, emailVerified: true },
      });

      if (user && !user.emailVerified) {
        const token = crypto.randomBytes(32).toString("hex");
        await prisma.verificationToken.create({
          data: {
            identifier: user.email,
            token,
            expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
        await sendVerificationEmail(user.email, user.name, token);
      }

      return apiSuccess({
        message: "If your email is unverified, a fresh verification link has been sent.",
      });
    }

    const { token } = verifySchema.parse(body);
    const record = await prisma.verificationToken.findUnique({
      where: { token },
    });

    if (!record || record.expires < new Date()) {
      return apiError("Verification link is invalid or has expired.", 400);
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { email: record.identifier },
        data: { emailVerified: new Date() },
      }),
      prisma.verificationToken.delete({
        where: { token },
      }),
    ]);

    return apiSuccess({ message: "Email verified successfully." });
  } catch (error) {
    return handleApiError(error);
  }
}
