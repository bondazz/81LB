import { NextRequest, NextResponse } from "next/server";
import { deriveElectrumReceiveAddress } from "@/lib/btc-address";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const zpub = process.env.ELECTRUM_ZPUB?.trim();
    if (!zpub) {
      return NextResponse.json(
        { error: "BTC watch-only key is not configured on server" },
        { status: 500 }
      );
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
    const fnUrl = `${supaUrl}/functions/v1/btc-deposit-sync`;
    const headers = {
      "Content-Type": "application/json",
      apikey: supaKey,
      Authorization: authHeader,
    };

    // Retry up to 5 times if concurrent users grab the same derivation_index from the 500-slot pool
    for (let attempt = 0; attempt < 5; attempt++) {
      const statusRes = await fetch(fnUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "status", forceNew: attempt === 0 && forceNew }),
      });
      const statusJson = await statusRes.json();
      if (!statusRes.ok) {
        return NextResponse.json(statusJson, { status: statusRes.status });
      }
      if (statusJson.assigned && statusJson.record) {
        return NextResponse.json({ record: statusJson.record });
      }

      const nextIndex = Number(statusJson.nextIndex ?? 0);
      const derived = deriveElectrumReceiveAddress(zpub, nextIndex);

      const assignRes = await fetch(fnUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "assign",
          address: derived.address,
          derivationIndex: derived.derivationIndex,
          derivationPath: derived.derivationPath,
          network: derived.network,
        }),
      });
      const assignJson = await assignRes.json();
      if (assignRes.ok) {
        return NextResponse.json({ record: assignJson.record }, { status: 201 });
      }
      if (assignRes.status !== 409) {
        return NextResponse.json(assignJson, { status: assignRes.status });
      }
    }

    return NextResponse.json({ error: "Could not allocate deposit address" }, { status: 409 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}
