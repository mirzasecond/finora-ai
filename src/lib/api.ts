import { NextResponse } from "next/server";

import { ApiError } from "@/lib/errors";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function fail(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: { message: error.message, code: error.code ?? "ERROR", details: error.details } },
      { status: error.status },
    );
  }
  console.error("[api] unhandled error", error);
  const message = error instanceof Error ? error.message : "Terjadi kesalahan internal.";
  return NextResponse.json({ error: { message, code: "INTERNAL_ERROR" } }, { status: 500 });
}

/** Wraps a route handler with uniform error handling. */
export function route<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      return fail(error);
    }
  };
}

export async function parseJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError(400, "Body permintaan tidak valid.", { code: "INVALID_JSON" });
  }
}

export function searchParamsObject(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

/** Parses + validates JSON bodies, surfacing the first validation message. */
export async function parseBody<T>(request: Request, schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } } }): Promise<T> {
  const body = await parseJson<unknown>(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0]?.message ?? "Data tidak valid", { code: "VALIDATION_ERROR" });
  }
  return parsed.data;
}
