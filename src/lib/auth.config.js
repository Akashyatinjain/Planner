import Google from "next-auth/providers/google";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/trips",
  "/assistant",
  "/wishlist",
  "/notifications",
  "/profile",
  "/settings",
  "/admin",
];

const providers = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    })
  );
}

/**
 * Edge-compatible Auth.js configuration (no Prisma/Node-only imports).
 */
export const authConfig = {
  providers,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = Boolean(auth?.user);
      const { pathname } = nextUrl;

      const isProtected = PROTECTED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
      );

      if (isProtected && !isLoggedIn) {
        const loginUrl = new URL("/login", nextUrl.origin);
        loginUrl.searchParams.set("callbackUrl", pathname + nextUrl.search);
        return Response.redirect(loginUrl);
      }

      return true;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role || "USER";
        token.preferredCurrency = user.preferredCurrency || "INR";
        token.image = user.image || token.picture || null;
      }
      if (trigger === "update" && session) {
        if (session.name !== undefined) token.name = session.name;
        if (session.image !== undefined) token.image = session.image;
        if (session.preferredCurrency !== undefined) {
          token.preferredCurrency = session.preferredCurrency;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.id;
        session.user.role = token.role || "USER";
        session.user.preferredCurrency = token.preferredCurrency || "INR";
        if (token.image !== undefined) {
          session.user.image = token.image;
        }
      }
      return session;
    },
  },
};
