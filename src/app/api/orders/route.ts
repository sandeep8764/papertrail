import { NextRequest, NextResponse } from "next/server";
import { listOrders, OrderServiceError } from "@/lib/orders-service";

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const focusLimitParam = params.get("limit");
    const parsedLimit = focusLimitParam ? Number.parseInt(focusLimitParam, 10) : undefined;

    const result = await listOrders({
      stage: params.get("stage"),
      risk: params.get("risk"),
      focusOnly: params.get("focus") === "true",
      focusLimit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
      search: params.get("search"),
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    console.error("GET /api/orders failed:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Unable to load orders." } },
      { status: 500 }
    );
  }
}
