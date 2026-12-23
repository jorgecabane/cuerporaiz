import { NextResponse } from "next/server";
import { authService } from "@/lib/adapters/auth";
import { userRepository, authTokenRepository } from "@/lib/adapters/db";
import { signupBodySchema } from "@/lib/dto/auth-dto";
import { DEFAULT_SIGNUP_ROLE } from "@/lib/domain/role";
import { sendEmailSafe } from "@/lib/application/send-email";
import { buildWelcomeStudentEmail } from "@/lib/email";
import { requestEmailVerification } from "@/lib/application/request-email-verification";
import { buildEmailVerificationEmail } from "@/lib/email/auth";
import { getEmailBranding } from "@/lib/email/branding";
import { getDefaultCenter } from "@/lib/server/default-center";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = signupBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", message: "Datos inválidos", errors: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const { email, password, name } = parsed.data;

    // Una cuenta por centro: la cuenta se crea en el centro del deployment.
    const center = await getDefaultCenter();
    if (!center) {
      return NextResponse.json(
        { code: "CENTER_NOT_FOUND", message: "Centro no encontrado" },
        { status: 404 }
      );
    }

    const existing = await userRepository.findByEmail(center.id, email);
    if (existing) {
      return NextResponse.json(
        { code: "EMAIL_IN_USE", message: "Ya existe una cuenta con ese email" },
        { status: 409 }
      );
    }

    const passwordHash = await authService.hashPassword(password);
    const user = await userRepository.create({ centerId: center.id, email, passwordHash, name });
    await userRepository.addRole(user.id, center.id, DEFAULT_SIGNUP_ROLE);

    const baseUrl = new URL(request.url).origin;
    const branding = await getEmailBranding(center.id);
    sendEmailSafe(buildWelcomeStudentEmail({
      toEmail: email,
      userName: name ?? email.split("@")[0],
      dashboardUrl: `${baseUrl}/panel`,
      profileUrl: `${baseUrl}/panel/mi-perfil`,
      customBodyFragment: center.welcomeEmailCustomBody?.trim() || undefined,
      branding,
    }));

    const verificationToken = await requestEmailVerification(user.id, authTokenRepository);
    const verifyUrl = `${baseUrl}/auth/verify-email?token=${verificationToken}`;
    sendEmailSafe(buildEmailVerificationEmail({
      toEmail: email,
      userName: name ?? undefined,
      verifyUrl,
      branding,
    }));

    return NextResponse.json(
      { id: user.id, email: user.email, name: user.name },
      { status: 201 }
    );
  } catch (err) {
    console.error("[signup]", err);
    return NextResponse.json(
      { code: "SERVER_ERROR", message: "Error al crear la cuenta" },
      { status: 500 }
    );
  }
}
