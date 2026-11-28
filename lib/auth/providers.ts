import { Facebook, Google } from "arctic";

export type ProviderId = "google" | "facebook";
export const PROVIDER_IDS: ProviderId[] = ["google", "facebook"];

export const isProvider = (value: string): value is ProviderId => (PROVIDER_IDS as string[]).includes(value);

/** Providers whose client id and secret are configured in the environment. */
export function enabledProviders(): ProviderId[] {
  return PROVIDER_IDS.filter((id) => {
    const prefix = id.toUpperCase();
    return !!process.env[`${prefix}_CLIENT_ID`] && !!process.env[`${prefix}_CLIENT_SECRET`];
  });
}

/** Public base URL, used to build the OAuth redirect address. Set APP_URL in production. */
function baseUrl(request: Request): string {
  return (process.env.APP_URL ?? new URL(request.url).origin).replace(/\/$/, "");
}

export function redirectUri(request: Request, provider: ProviderId): string {
  return `${baseUrl(request)}/api/auth/${provider}/callback`;
}

export function googleClient(request: Request): Google {
  return new Google(process.env.GOOGLE_CLIENT_ID!, process.env.GOOGLE_CLIENT_SECRET!, redirectUri(request, "google"));
}

export function facebookClient(request: Request): Facebook {
  return new Facebook(process.env.FACEBOOK_CLIENT_ID!, process.env.FACEBOOK_CLIENT_SECRET!, redirectUri(request, "facebook"));
}
