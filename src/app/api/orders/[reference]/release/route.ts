import { NextRequest, NextResponse } from "next/server";
import { OrderServiceError, releaseOrder } from "@/lib/orders-service";
import { releaseOrderSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reference: string }> }
) {
  try {
    const { reference } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = releaseOrderSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: firstIssue?.message ?? "Invalid request body.",
          },
        },
        { status: 400 }
      );
    }

    const result = await releaseOrder(reference, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    console.error("POST /api/orders/[reference]/release failed:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Unable to release order." } },
      { status: 500 }
    );
  }
}
