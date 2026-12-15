// Fail fast with a clear message when a required variable is missing.
// Never log values. Access is lazy so `next build` works before secrets exist.

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example and set it in .env.local or Vercel project settings.`,
    );
  }
  return value;
}

export const env = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabaseAnonKey() {
    return required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  },
  get supabaseServiceRoleKey() {
    return required("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY);
  },
  get appBaseUrl() {
    return required("APP_BASE_URL", process.env.APP_BASE_URL);
  },
  get mcpServerSecret() {
    return required("MCP_SERVER_SECRET", process.env.MCP_SERVER_SECRET);
  },
  get cronSecret() {
    return required("CRON_SECRET", process.env.CRON_SECRET);
  },
  get anthropicApiKey() {
    return required("ANTHROPIC_API_KEY", process.env.ANTHROPIC_API_KEY);
  },
  get anthropicModel() {
    return process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
  },
  get linkedinClientId() {
    return required("LINKEDIN_CLIENT_ID", process.env.LINKEDIN_CLIENT_ID);
  },
  get linkedinClientSecret() {
    return required("LINKEDIN_CLIENT_SECRET", process.env.LINKEDIN_CLIENT_SECRET);
  },
  get linkedinRedirectUri() {
    return required("LINKEDIN_REDIRECT_URI", process.env.LINKEDIN_REDIRECT_URI);
  },
  get linkedinApiVersion() {
    return process.env.LINKEDIN_API_VERSION || "202611";
  },
  get tokenEncryptionKey() {
    return required("TOKEN_ENCRYPTION_KEY", process.env.TOKEN_ENCRYPTION_KEY);
  },
  // Optional until Phase 5: without them, owner notifications are skipped.
  get notifyProviderKey() {
    return process.env.NOTIFY_EMAIL_PROVIDER_KEY;
  },
  get notifyToEmail() {
    return process.env.NOTIFY_TO_EMAIL;
  },
  get notifyFromEmail() {
    return process.env.NOTIFY_FROM_EMAIL || "Fieldnotes <onboarding@resend.dev>";
  },
};
