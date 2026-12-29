import { NextRequest, NextResponse } from "next/server";
import { lookupCustomerStatus, OrderServiceError } from "@/lib/orders-service";
import { customerLookupSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = customerLookupSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Please enter both your reference and email.",
          },
        },
        { status: 400 }
      );
    }

    const view = await lookupCustomerStatus(parsed.data.reference, parsed.data.email);
    return NextResponse.json({ order: view });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    console.error("POST /api/status failed:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Unable to look up order status." } },
      { status: 500 }
    );
  }
}
