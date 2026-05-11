import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { RunWithSecretsSchema } from "../schemas.js";
import { BwsError } from "../bws.js";

const execFileAsync = promisify(execFile);

const RUN_TIMEOUT_MS = 60_000;
const RUN_MAX_BUFFER = 10 * 1024 * 1024; // 10 MiB

function redact(message: string): string {
  let result = message;
  const token = process.env.BWS_ACCESS_TOKEN;
  if (token) {
    result = result.split(token).join("[REDACTED]");
  }
  return result.replace(
    /--access-token[= ]\S+/g,
    "--access-token [REDACTED]",
  );
}

export async function runWithSecrets(
  input: z.infer<typeof RunWithSecretsSchema>,
): Promise<{
  exitCode: number;
  stdout: string;
  stderr: string;
}> {
  const token = process.env.BWS_ACCESS_TOKEN;
  if (!token || token.trim() === "") {
    throw new BwsError(
      "BWS_ACCESS_TOKEN environment variable not set. Create a machine account access token in Bitwarden Secrets Manager.",
    );
  }

  // bws run <command> [--project-id ID] [--access-token TOKEN] [--server-url URL]
  // The command is a single string that bws executes via its own shell.
  const args: string[] = ["run", input.command];
  if (input.project_id) {
    args.push("--project-id", input.project_id);
  }
  args.push("--access-token", token);
  const url = process.env.BWS_SERVER_URL;
  if (url && url.trim() !== "") {
    args.push("--server-url", url);
  }

  try {
    const { stdout, stderr } = await execFileAsync("bws", args, {
      timeout: RUN_TIMEOUT_MS,
      maxBuffer: RUN_MAX_BUFFER,
      env: process.env,
    });
    return { exitCode: 0, stdout, stderr };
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
        `Command timed out after ${RUN_TIMEOUT_MS / 1000}s`,
      );
    }

    const exitCode = typeof e.code === "number" ? e.code : 1;
    return {
      exitCode,
      stdout: redact(e.stdout ?? ""),
      stderr: redact(e.stderr ?? e.message ?? ""),
    };
  }
}
