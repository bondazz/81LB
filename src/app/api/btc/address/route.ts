import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let forceNew = false;
    try {
      const body = await req.json();
      forceNew = Boolean(body?.forceNew);
    } catch {
      // optional body
    }

    const supaUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "https://vroszfbdcrnxwlehvtbf.supabase.co";
    const supaKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      "sb_publishable_KI6upR75zx4wr0_apkiD5A_q-Eu40RC";

    const rpcRes = await fetch(`${supaUrl}/rest/v1/rpc/allocate_ephemeral_btc_deposit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supaKey,
        Authorization: authHeader,
      },
      body: JSON.stringify({ p_force_new: forceNew }),
      cache: "no-store",
    });

    const data = await rpcRes.json().catch(() => null);
    if (!rpcRes.ok) {
      const errMsg =
        (data && typeof data === "object" && ("message" in data ? data.message : "error" in data ? data.error : null)) ||
        "Could not allocate deposit address";
      const status = rpcRes.status === 401 || rpcRes.status === 403 ? 401 : rpcRes.status;
      return NextResponse.json({ error: String(errMsg) }, { status });
    }

    if (!data || typeof data !== "object" || !("address" in data)) {
      return NextResponse.json({ error: "Could not allocate deposit address" }, { status: 500 });
    }

    return NextResponse.json({ record: data }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}
