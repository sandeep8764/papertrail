import { OpsDashboard } from "@/components/OpsDashboard";
import { listOrders } from "@/lib/orders-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await listOrders();
  return <OpsDashboard initialData={initialData} />;
}
