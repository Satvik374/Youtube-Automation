import { google, type Auth } from "googleapis";
import { getGoogleConfig, getRedirectUri } from "./config";
import { deleteConnection, getConnection, saveConnection, type ConnectionRow, type Provider } from "./db";
import { AppError } from "./errors";

export type AuthProvider = Provider;

export type ProviderConfig = {
  provider: AuthProvider;
  label: string;
  callbackPath: string;
  scopes: string[];
};

const PROVIDER_CONFIGS: Record<AuthProvider, ProviderConfig> = {
  drive: {
    provider: "drive",
    label: "Google Drive",
    callbackPath: "/api/auth/drive/callback",
    scopes: ["https://www.googleapis.com/auth/drive", "openid", "email", "profile"]
  },
  youtube: {
    provider: "youtube",
    label: "YouTube",
    callbackPath: "/api/auth/youtube/callback",
    scopes: ["https://www.googleapis.com/auth/youtube.upload", "openid", "email", "profile"]
  }
};

export function parseAuthProvider(value: string): AuthProvider {
  if (value === "drive" || value === "youtube") {
    return value;
  }

  throw new AppError("Unsupported Google provider.", 404, "UNSUPPORTED_PROVIDER");
}

export async function disconnectProvider(provider: AuthProvider): Promise<void> {
  const connection = getConnection(provider);

  if (connection?.accessToken) {
    const client = createOAuthClient(provider);
    try {
      await client.revokeToken(connection.accessToken);
    } catch {
      // Local disconnect should still succeed if Google token revocation is unavailable.
    }
  }

  deleteConnection(provider);
}

export function getProviderConfig(provider: AuthProvider): ProviderConfig {
  return PROVIDER_CONFIGS[provider];
}

export function createOAuthClient(provider: AuthProvider): Auth.OAuth2Client {
  const config = getGoogleConfig();

  return new google.auth.OAuth2(config.googleClientId, config.googleClientSecret, getRedirectUri(provider));
}

export function getAuthorizationUrl(provider: AuthProvider, state: string): string {
  const client = createOAuthClient(provider);

  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: getProviderConfig(provider).scopes,
    include_granted_scopes: true,
    state
  });
}

async function fetchAccountEmail(client: Auth.OAuth2Client): Promise<string | null> {
  try {
    const oauth2 = google.oauth2({ auth: client, version: "v2" });
    const response = await oauth2.userinfo.get();
    return response.data.email ?? null;
  } catch {
    return null;
  }
}

export async function exchangeCodeForConnection(provider: AuthProvider, code: string): Promise<ConnectionRow> {
  const client = createOAuthClient(provider);
  const { tokens } = await client.getToken(code);

  if (!tokens.access_token) {
    throw new AppError("Google did not return an access token.", 502, "GOOGLE_TOKEN_MISSING");
  }

  client.setCredentials(tokens);

  return saveConnection({
    provider,
    accountEmail: await fetchAccountEmail(client),
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? null,
    expiryDate: tokens.expiry_date ?? null,
    scope: tokens.scope ?? getProviderConfig(provider).scopes.join(" ")
  });
}

export function getAuthorizedOAuthClient(provider: AuthProvider): Auth.OAuth2Client {
  const connection = getConnection(provider);

  if (!connection) {
    throw new AppError(`${getProviderConfig(provider).label} is not connected.`, 401, `${provider.toUpperCase()}_NOT_CONNECTED`);
  }

  const client = createOAuthClient(provider);
  client.setCredentials({
    access_token: connection.accessToken,
    refresh_token: connection.refreshToken ?? undefined,
    expiry_date: connection.expiryDate ?? undefined,
    scope: connection.scope ?? undefined
  });

  return client;
}
