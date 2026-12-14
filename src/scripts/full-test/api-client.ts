import { check } from "./scoreboard";

// A small HTTP client for the full test. It talks to the API the way the website does:
// it keeps the login cookie, and it sends the API's own address as Origin,
// because the API refuses changes that come from another website.

export type ApiResponse<Body> = {
  status: number;
  body: Body;
};

export type FileResponse = {
  status: number;
  contentType: string;
  bytes: Buffer;
};

export type UploadFile = {
  bytes: Buffer;
  fileName: string;
  contentType: string;
};

const LOGIN_COOKIE_NAME = "krvilla_token";
// A sleeping Render server can take close to a minute for its first answer
const REQUEST_TIMEOUT_MS = 90_000;

export class ApiClient {
  private loginCookie: string | null = null;

  constructor(private readonly apiUrl: string) {}

  login(email: string, password: string) {
    return this.send<{ role?: string }>("POST", "/api/v1/auth/login", { json: { email, password } });
  }

  get<Body>(path: string) {
    return this.send<Body>("GET", path);
  }

  post<Body>(path: string, json: unknown = {}) {
    return this.send<Body>("POST", path, { json });
  }

  patch<Body>(path: string, json: unknown) {
    return this.send<Body>("PATCH", path, { json });
  }

  delete<Body>(path: string) {
    return this.send<Body>("DELETE", path);
  }

  // Sends one file in the form field named "file", like the upload button does
  upload<Body>(path: string, file: UploadFile) {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(file.bytes)], { type: file.contentType }), file.fileName);
    return this.send<Body>("PUT", path, { form });
  }

  // Downloads a file (a receipt, or a stored photo). A path starting with / is on the API.
  async download(pathOrUrl: string): Promise<FileResponse> {
    const url = pathOrUrl.startsWith("/") ? `${this.apiUrl}${pathOrUrl}` : pathOrUrl;
    const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    return {
      status: response.status,
      contentType: response.headers.get("content-type") ?? "",
      bytes: Buffer.from(await response.arrayBuffer()),
    };
  }

  private async send<Body>(
    method: string,
    path: string,
    payload: { json?: unknown; form?: FormData } = {},
  ): Promise<ApiResponse<Body>> {
    const headers: Record<string, string> = { Origin: new URL(this.apiUrl).origin };
    if (this.loginCookie) {
      headers.Cookie = this.loginCookie;
    }

    let body: string | FormData | undefined;
    if (payload.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(payload.json);
    } else if (payload.form) {
      body = payload.form;
    }

    const response = await fetch(`${this.apiUrl}${path}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    this.keepLoginCookie(response);
    return { status: response.status, body: parseJson(await response.text()) as Body };
  }

  // After a login the API sends the cookie back. Only "name=value" is kept and sent from then on.
  private keepLoginCookie(response: Response) {
    const cookie = response.headers.getSetCookie().find((line) => line.startsWith(`${LOGIN_COOKIE_NAME}=`));
    if (cookie) {
      this.loginCookie = cookie.split(";")[0] ?? null;
    }
  }
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// "HTTP 409: This tenant already has an advance". Only the status and the API's error line are shown,
// never the whole answer, so no receipt link or phone number reaches the public log.
export function describe(response: ApiResponse<unknown>): string {
  const body = response.body;
  const error = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "";
  return `HTTP ${response.status}${error ? `: ${error}` : ""}`;
}

// The request worked (any 2xx answer)
export function expectOk(response: ApiResponse<unknown>, what: string) {
  check(response.status >= 200 && response.status < 300, `${what} failed with ${describe(response)}`);
}

// The request got exactly this answer, like 409 for a refused delete
export function expectStatus(response: ApiResponse<unknown>, expected: number, what: string) {
  check(response.status === expected, `${what}: expected HTTP ${expected}, got ${describe(response)}`);
}
