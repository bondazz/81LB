import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let btcUsdQuoteMicro = 0;
    try {
      const body = await req.json();
      btcUsdQuoteMicro = Number(body?.btcUsdQuoteMicro ?? 0);
    } catch {
      // optional body
    }

    const requiredConfirmations = Number(process.env.BTC_REQUIRED_CONFIRMATIONS || "1");
    const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supaKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

    const res = await fetch(`${supaUrl}/functions/v1/btc-deposit-sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supaKey,
        Authorization: authHeader,
      },
      body: JSON.stringify({
        action: "sync",
        requiredConfirmations,
        btcUsdQuoteMicro,
      }),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    );
  }
}
