import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4100),
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  // Access tokens are short-lived; the app swaps its refresh token for a new
  // one whenever it expires, so nobody is signed out by this.
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "1h",
  // Refresh tokens: renewed on every refresh (sliding), so someone only signs
  // in again after this long without opening the app.
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? "90d",
  // "Keep me signed in" sessions: renewed on every refresh, so someone only
  // signs in again after this long away.
  jwtRememberExpiresIn: process.env.JWT_REMEMBER_EXPIRES_IN ?? "90d",
  adminSeedEmail: process.env.ADMIN_SEED_EMAIL,
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD,
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  // Pocket's live-update manifest, named on every reply as X-App-Build
  // (middleware/appBuild.ts) so the Android app knows when to update.
  appUpdateUrl: process.env.APP_UPDATE_URL?.trim() || "https://gc-pocket.vercel.app/app-update/latest.json",
  // Where Pocket's emails link to: the Pocket app, not the Girish Creations admin.
  pocketUrl: process.env.POCKET_URL?.trim() || "https://gc-pocket.vercel.app",
  // The same in Girish Creations' own emails (a portfolio-only account's welcome).
  adminSignInUrl: process.env.ADMIN_SIGN_IN_URL?.trim() || "https://girish-creations.vercel.app/admin",
};
