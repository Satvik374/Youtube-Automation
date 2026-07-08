export type ServerConfig = {
  appUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  evomapApiKey: string;
  evomapBaseUrl: string;
  evomapModel: string;
};

export type GoogleConfig = {
  appUrl: string;
  googleClientId: string;
  googleClientSecret: string;
};

export type EvomapConfig = {
  evomapApiKey: string;
  evomapBaseUrl: string;
  evomapModel: string;
};

export type SetupStatus = {
  appUrl: string;
  redirectUris: {
    drive: string;
    youtube: string;
  };
  missing: string[];
  googleConfigured: boolean;
  evomapConfigured: boolean;
  ready: boolean;
};

const DEFAULT_APP_URL = "http://localhost:3000";
const DEFAULT_EVOMAP_BASE_URL = "https://api.evomap.ai/";
const DEFAULT_EVOMAP_MODEL = "evomap-deepseek-v4-flash";

function readEnv(env: NodeJS.ProcessEnv, key: string): string {
  return env[key]?.trim() ?? "";
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

export function getAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  return stripTrailingSlash(readEnv(env, "APP_URL") || DEFAULT_APP_URL);
}

export function getRedirectUri(provider: "drive" | "youtube", env: NodeJS.ProcessEnv = process.env): string {
  return `${getAppUrl(env)}/api/auth/${provider}/callback`;
}

export function getSetupStatus(env: NodeJS.ProcessEnv = process.env): SetupStatus {
  const appUrl = getAppUrl(env);
  const missing = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "EVOMAP_API_KEY"].filter((key) => !readEnv(env, key));

  return {
    appUrl,
    redirectUris: {
      drive: `${appUrl}/api/auth/drive/callback`,
      youtube: `${appUrl}/api/auth/youtube/callback`
    },
    missing,
    googleConfigured: !missing.includes("GOOGLE_CLIENT_ID") && !missing.includes("GOOGLE_CLIENT_SECRET"),
    evomapConfigured: !missing.includes("EVOMAP_API_KEY"),
    ready: missing.length === 0
  };
}

export function getServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    ...getGoogleConfig(env),
    ...getEvomapConfig(env)
  };
}

export function getGoogleConfig(env: NodeJS.ProcessEnv = process.env): GoogleConfig {
  const appUrl = getAppUrl(env);
  const missing = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].filter((key) => !readEnv(env, key));

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  return {
    appUrl,
    googleClientId: readEnv(env, "GOOGLE_CLIENT_ID"),
    googleClientSecret: readEnv(env, "GOOGLE_CLIENT_SECRET")
  };
}

export function getEvomapConfig(env: NodeJS.ProcessEnv = process.env): EvomapConfig {
  const missing = ["EVOMAP_API_KEY"].filter((key) => !readEnv(env, key));

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  return {
    evomapApiKey: readEnv(env, "EVOMAP_API_KEY"),
    evomapBaseUrl: stripTrailingSlash(readEnv(env, "EVOMAP_BASE_URL") || DEFAULT_EVOMAP_BASE_URL),
    evomapModel: readEnv(env, "EVOMAP_MODEL") || DEFAULT_EVOMAP_MODEL
  };
}
