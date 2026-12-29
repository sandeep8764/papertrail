import { NextRequest, NextResponse } from "next/server";
import { getOrderDetail, OrderServiceError } from "@/lib/orders-service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    const result = await getOrderDetail(reference);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    console.error("GET /api/orders/[reference] failed:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Unable to load order." } },
      { status: 500 }
    );
  }
}
