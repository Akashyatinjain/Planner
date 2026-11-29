import bcrypt from "bcryptjs";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiError, apiSuccess, handleApiError, readJson } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendVerificationEmail } from "@/lib/email";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
});

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(`register:${ip}`, 10, 300);
    if (!rl.allowed) {
      return apiError("Too many registration attempts. Please try again later.", 429);
    }

    const body = await readJson(request);
    const { name, email, password } = registerSchema.parse(body);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return apiError("An account with this email already exists.", 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const [user] = await prisma.$transaction([
      prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      }),
      prisma.verificationToken.create({ data: { identifier: email, token, expires } }),
    ]);

    const emailResult = await sendVerificationEmail(email, name, token);

    return apiSuccess(
      {
        user,
        verificationSent: emailResult.ok && !emailResult.devFallback,
        ...(process.env.NODE_ENV !== "production" && emailResult.devFallback
          ? { devVerificationToken: token }
          : {}),
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
