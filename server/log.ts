/**
 * Minimal structured logger. Writes one JSON object per line so entries are
 * searchable in Vercel's log viewer. Never pass secrets or raw request bodies.
 */

type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

function serializeError(error: unknown): Fields {
  if (error instanceof Error) {
    return { error: error.message, errorName: error.name, stack: error.stack };
  }
  return { error: String(error) };
}

function write(level: Level, message: string, fields: Fields = {}) {
  const entry = {
    level,
    msg: message,
    time: new Date().toISOString(),
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  debug: (message: string, fields?: Fields) => {
    if (process.env.NODE_ENV !== "production") write("debug", message, fields);
  },
  info: (message: string, fields?: Fields) => write("info", message, fields),
  warn: (message: string, fields?: Fields) => write("warn", message, fields),
  error: (message: string, error?: unknown, fields?: Fields) =>
    write("error", message, {
      ...fields,
      ...(error === undefined ? {} : serializeError(error)),
    }),
};
