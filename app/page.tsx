import { ShopApp } from "@/components/ShopApp";
import { getServerClient } from "@/lib/supabase";
import { loadShopData } from "@/lib/data";
import type { ShopData } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const sb = getServerClient();
  let initial: ShopData | null = null;
  let loadError: string | undefined;
  if (sb) {
    try { initial = await loadShopData(sb); } catch (e) { loadError = (e as Error).message; }
  }
  return <ShopApp initial={initial} loadError={loadError} initialTab={tab} />;
}
