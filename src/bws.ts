import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const BWS_TIMEOUT_MS = 30_000;
const BWS_MAX_BUFFER = 10 * 1024 * 1024; // 10 MiB

export class BwsError extends Error {
  constructor(
    message: string,
    public readonly code?: number | null,
    public readonly stderr?: string,
  ) {
    super(message);
    this.name = "BwsError";
  }
}

function getAccessToken(): string {
  const token = process.env.BWS_ACCESS_TOKEN;
  if (!token || token.trim() === "") {
    throw new BwsError(
      "BWS_ACCESS_TOKEN environment variable not set. Create a machine account access token in Bitwarden Secrets Manager and set it as BWS_ACCESS_TOKEN.",
    );
  }
  return token;
}

function getServerUrl(): string | undefined {
  const url = process.env.BWS_SERVER_URL;
  return url && url.trim() !== "" ? url : undefined;
}

/**
 * Build the bws argv with auth + optional server URL appended.
 * Args go FIRST so positional args (e.g. `secret get <id>`) work correctly.
 */
function buildArgs(args: string[]): string[] {
  const out = [...args, "--access-token", getAccessToken()];
  const url = getServerUrl();
  if (url) {
    out.push("--server-url", url);
  }
  return out;
}

/**
 * Redact the access token (and any token-looking strings) from a message.
 */
function redact(message: string): string {
  let result = message;
  const token = process.env.BWS_ACCESS_TOKEN;
  if (token) {
    result = result.split(token).join("[REDACTED]");
  }
  // Strip any --access-token <value> pairs that may have leaked into stderr.
  result = result.replace(
    /--access-token[= ]\S+/g,
    "--access-token [REDACTED]",
  );
  return result;
}

/**
 * Run `bws` and return its raw stdout.
 */
export async function runBws(args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync("bws", buildArgs(args), {
      timeout: BWS_TIMEOUT_MS,
      maxBuffer: BWS_MAX_BUFFER,
      env: process.env,
    });
    return stdout;
  } catch (err) {
    const e = err as NodeJS.ErrnoException & {
      stderr?: string;
      stdout?: string;
      code?: number | string | null;
      killed?: boolean;
      signal?: string;
    };

    if (e.code === "ENOENT") {
      throw new BwsError(
        "bws CLI not installed or not found on PATH. Install via: https://bitwarden.com/help/secrets-manager-cli/",
      );
    }

    if (e.killed && e.signal === "SIGTERM") {
      throw new BwsError(
        `bws command timed out after ${BWS_TIMEOUT_MS / 1000}s`,
      );
    }

    const stderr = redact((e.stderr ?? "").trim());
    const stdout = redact((e.stdout ?? "").trim());
    const msg =
      stderr ||
      stdout ||
      redact(e.message) ||
      "bws command failed with no error output";
    const numericCode = typeof e.code === "number" ? e.code : null;
    throw new BwsError(`bws error: ${msg}`, numericCode, stderr);
  }
}

/**
 * Run `bws` and parse stdout as JSON.
 */
export async function runBwsJson<T = unknown>(args: string[]): Promise<T> {
  const stdout = await runBws(args);
  const trimmed = stdout.trim();
  if (trimmed === "") {
    // Some bws subcommands (e.g. delete) emit nothing on success.
    return null as unknown as T;
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new BwsError(
      `Failed to parse bws JSON output. Raw output: ${trimmed.slice(0, 500)}`,
    );
  }
}

/**
 * Verify the bws binary is present on PATH. Throws BwsError if not.
 * Does NOT require an access token.
 */
export async function assertBwsInstalled(): Promise<void> {
  try {
    await execFileAsync("bws", ["--version"], {
      timeout: 5_000,
    });
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code === "ENOENT") {
      throw new BwsError(
        "bws CLI not installed or not found on PATH. Install via: https://bitwarden.com/help/secrets-manager-cli/",
      );
    }
    // Non-zero exit on --version is weird but non-fatal; let real calls surface errors.
  }
}
