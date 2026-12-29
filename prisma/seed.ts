import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import { normalizeEmail, normalizeReference } from "../src/lib/domain";

interface SampleOrderInput {
  reference: string;
  customerName: string;
  email: string;
  service: string;
  receivedOn: string;
  stage: string;
  stageSince: string;
  neededBy: string | null;
  heldFrom: string | null;
  holdReason: string | null;
}

const prisma = new PrismaClient();

async function main() {
  const filePath = path.resolve(process.cwd(), "orders.json");
  const raw = fs.readFileSync(filePath, "utf-8");
  const orders: SampleOrderInput[] = JSON.parse(raw);

  let createdCount = 0;
  let skippedCount = 0;

  for (const row of orders) {
    const reference = normalizeReference(row.reference);
    const existing = await prisma.order.findUnique({ where: { reference } });

    if (existing) {
      skippedCount += 1;
      continue;
    }

    const emailTrimmed = row.email.trim();
    const normalizedEmail = normalizeEmail(row.email);

    await prisma.order.create({
      data: {
        reference,
        customerName: row.customerName.trim(),
        email: emailTrimmed,
        normalizedEmail,
        service: row.service,
        receivedOn: row.receivedOn,
        stage: row.stage,
        stageSince: row.stageSince,
        neededBy: row.neededBy,
        heldFrom: row.heldFrom,
        holdReason: row.holdReason,
        history: {
          create: {
            action: "IMPORTED",
            fromStage: null,
            toStage: row.stage,
            reason: row.holdReason,
            note:
              row.stage === "ON_HOLD" && !row.holdReason
                ? "Imported from orders.json (legacy hold missing reason)"
                : "Imported from orders.json",
            actor: "System Seed",
          },
        },
      },
    });

    createdCount += 1;
  }

  console.log(
    `Seed complete: ${createdCount} orders created, ${skippedCount} already existed.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
