import { NextResponse } from "next/server";
import { forgotPasswordSchema } from "@/lib/dto/auth-token-dto";
import { requestPasswordReset } from "@/lib/application/request-password-reset";
import { checkRateLimit } from "@/lib/application/check-rate-limit";
import { authTokenRepository, loginAttemptRepository, userRepository } from "@/lib/adapters/db";
import { buildForgotPasswordEmail } from "@/lib/email/auth";
import { sendEmailSafe } from "@/lib/application/send-email";
import { getEmailBranding } from "@/lib/email/branding";
import { getBaseUrl } from "@/lib/utils/base-url";
import { getClientIp } from "@/lib/utils/client-ip";
import { getDefaultCenter } from "@/lib/server/default-center";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", errors: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { email } = parsed.data;
    // Una cuenta por centro: se recupera la cuenta del centro del deployment.
    const center = await getDefaultCenter();
    if (!center) {
      return NextResponse.json(
        { success: true, message: "Si el email existe, recibirás un enlace" },
        { status: 200 }
      );
    }
    const centerId = center.id;
    const ip = getClientIp(request) ?? "unknown";

    const rateLimit = await checkRateLimit({
      key: { email, centerId },
      maxAttempts: 3,
      windowMinutes: 60,
      repo: loginAttemptRepository,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { code: "RATE_LIMITED", retryAfter: rateLimit.retryAfterSeconds },
        { status: 429 }
      );
    }

    await loginAttemptRepository.create({ email, centerId, ip, success: false });

    const result = await requestPasswordReset(email, centerId, {
      tokenRepo: authTokenRepository,
      userRepo: userRepository,
    });

    if (result.token) {
      const baseUrl = getBaseUrl();
      const user = result.userId ? await userRepository.findById(result.userId) : null;
      const branding = await getEmailBranding(centerId);

      sendEmailSafe(
        buildForgotPasswordEmail({
          toEmail: email,
          userName: user?.name ?? undefined,
          resetUrl: `${baseUrl}/auth/reset-password?token=${result.token}`,
          branding,
        })
      );
    }

    return NextResponse.json(
      { success: true, message: "Si el email existe, recibirás un enlace" },
      { status: 200 }
    );
  } catch (err) {
    console.error("[forgot-password]", err);
    return NextResponse.json(
      { code: "SERVER_ERROR", message: "Error al procesar la solicitud" },
      { status: 500 }
    );
  }
}
