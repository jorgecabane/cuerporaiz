import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import type { Role } from "@/lib/domain/role";
import { decideGoogleSignIn } from "@/lib/domain/google-signin-policy";

/**
 * Errores estructurados de credenciales. Auth.js v5 sólo propaga al cliente el
 * campo `code` cuando se lanza una subclase de CredentialsSignin — un
 * `Error("RATE_LIMITED")` genérico nunca llega como `result.error` al frontend.
 */
class RateLimitedError extends CredentialsSignin {
  code = "RATE_LIMITED";
}
class EmailNotVerifiedError extends CredentialsSignin {
  code = "EMAIL_NOT_VERIFIED";
}

declare module "next-auth" {
  interface User {
    id: string;
    email: string;
    name?: string | null;
    role?: Role;
    centerId?: string;
  }

  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      role: Role;
      centerId: string;
    };
  }
}

const FIVE_MINUTES = 5 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      authorization: { params: { prompt: "select_account" } },
    }),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }
        const { authService } = await import("@/lib/adapters/auth");
        const { loginAttemptRepository } = await import("@/lib/adapters/db");
        const { checkRateLimit } = await import("@/lib/application/check-rate-limit");
        const { getDefaultCenter } = await import("@/lib/server/default-center");

        const email = String(credentials.email);
        const password = String(credentials.password);
        // Una cuenta por centro: el centro es SIEMPRE el del deployment, nunca
        // uno que mande el cliente.
        const center = await getDefaultCenter();
        if (!center) {
          return null;
        }

        const rateCheck = await checkRateLimit({
          key: { email, centerId: center.id },
          maxAttempts: 5,
          windowMinutes: 15,
          repo: loginAttemptRepository,
        });
        if (!rateCheck.allowed) {
          throw new RateLimitedError();
        }

        try {
          const result = await authService.authenticateWithCredentials(email, password, center.id);

          // C6: el usuario debe haber verificado su email antes de poder loguear.
          // Excepción: invitados pending (passwordHash="") no llegan acá porque
          // authenticateWithCredentials ya falla en verifyPassword sobre hash vacío.
          const { prisma } = await import("@/lib/adapters/db/prisma");
          const dbUser = await prisma.user.findUnique({
            where: { id: result.user.id },
            select: { emailVerifiedAt: true },
          });
          if (!dbUser?.emailVerifiedAt) {
            // No contamos como failed attempt para no contaminar el rate-limit
            // de password incorrecto: el usuario ya tuvo password correcta.
            throw new EmailNotVerifiedError();
          }

          await loginAttemptRepository.create({
            email,
            centerId: center.id,
            ip: "server",
            success: true,
          });
          return {
            id: result.user.id,
            email: result.user.email,
            name: result.user.name,
            role: result.role,
            centerId: result.centerId,
          };
        } catch (err) {
          if (err instanceof CredentialsSignin) throw err;
          await loginAttemptRepository.create({
            email,
            centerId: center.id,
            ip: "server",
            success: false,
          });
          return null;
        }
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24, // 24h
  },
  cookies: {
    sessionToken: {
      name: "cuerporaiz.session",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24,
      },
    },
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google" && user.email) {
        const { prisma } = await import("@/lib/adapters/db/prisma");
        const email = user.email;
        const googleId = account.providerAccountId;

        const googleEmailVerified =
          (profile as { email_verified?: boolean } | undefined)?.email_verified === true;

        const { getDefaultCenter } = await import("@/lib/server/default-center");
        const center = await getDefaultCenter();
        if (!center) return false;
        const centerId = center.id;

        // Una cuenta por centro: sólo se vincula con la cuenta de ESTE centro.
        let dbUser = await prisma.user.findUnique({
          where: { centerId_email: { centerId, email } },
        });

        const decision = decideGoogleSignIn({
          googleEmailVerified,
          localUser: dbUser
            ? { googleId: dbUser.googleId, emailVerifiedAt: dbUser.emailVerifiedAt }
            : null,
        });
        if (decision === "reject") {
          return false;
        }

        if (decision === "allow_new_user") {
          dbUser = await prisma.user.create({
            data: {
              centerId,
              email,
              passwordHash: "",
              name: user.name ?? null,
              imageUrl: user.image ?? null,
              googleId,
              emailVerifiedAt: new Date(),
            },
          });
          await prisma.userCenterRole.create({
            data: { userId: dbUser.id, centerId, role: "STUDENT" },
          });
        } else if (dbUser) {
          // allow_link: backfilear googleId/emailVerifiedAt si faltan + asegurar membership.
          const updates: Record<string, unknown> = {};
          if (!dbUser.googleId) updates.googleId = googleId;
          if (!dbUser.emailVerifiedAt) updates.emailVerifiedAt = new Date();
          if (Object.keys(updates).length > 0) {
            await prisma.user.update({ where: { id: dbUser.id }, data: updates });
          }
          const membership = await prisma.userCenterRole.findUnique({
            where: { userId_centerId: { userId: dbUser.id, centerId } },
          });
          if (!membership) {
            await prisma.userCenterRole.create({
              data: { userId: dbUser.id, centerId, role: "STUDENT" },
            });
          }
        }
      }
      return true;
    },

    async jwt({ token, user }) {
      // Credentials flow: user object is present on first sign-in
      if (user && user.role && user.centerId) {
        const { prisma } = await import("@/lib/adapters/db/prisma");
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { tokenVersion: true },
        });
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
        token.role = user.role;
        token.centerId = user.centerId;
        token.tokenVersion = dbUser?.tokenVersion ?? 0;
        token.tokenVersionCheckedAt = Date.now();
        return token;
      }

      // Google OAuth flow: user present but no role/centerId yet.
      // La cuenta es la del email en el centro del deployment (la que signIn
      // acaba de crear o vincular); la sesión toma el centro de esa cuenta.
      if (user && !token.centerId) {
        const { prisma } = await import("@/lib/adapters/db/prisma");
        const { getDefaultCenter } = await import("@/lib/server/default-center");
        const center = await getDefaultCenter();
        const dbUser = center
          ? await prisma.user.findUnique({
              where: { centerId_email: { centerId: center.id, email: user.email! } },
            })
          : null;
        const membership = dbUser
          ? await prisma.userCenterRole.findUnique({
              where: { userId_centerId: { userId: dbUser.id, centerId: dbUser.centerId } },
            })
          : null;
        if (dbUser && membership) {
          token.id = dbUser.id;
          token.email = dbUser.email;
          token.name = dbUser.name;
          token.role = membership.role;
          token.centerId = dbUser.centerId;
          token.tokenVersion = dbUser.tokenVersion;
          token.tokenVersionCheckedAt = Date.now();
        }
        return token;
      }

      // Periodic tokenVersion check (every 5 minutes)
      if (
        token.id &&
        token.tokenVersionCheckedAt &&
        Date.now() - (token.tokenVersionCheckedAt as number) < FIVE_MINUTES
      ) {
        return token;
      }

      if (token.id) {
        const { prisma } = await import("@/lib/adapters/db/prisma");
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { tokenVersion: true, centerId: true },
        });
        if (
          !dbUser ||
          dbUser.tokenVersion !== token.tokenVersion ||
          dbUser.centerId !== token.centerId
        ) {
          return {}; // Invalidate session — forces re-login
        }
        token.tokenVersionCheckedAt = Date.now();
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
        session.user.name = token.name as string | null;
        session.user.role = token.role as Role;
        session.user.centerId = token.centerId as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/login",
  },
  trustHost: true,
});
