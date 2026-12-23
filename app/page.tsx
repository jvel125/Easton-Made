import Link from "next/link";
import { Sign } from "@/components/Sign";
import { TabBar } from "@/components/TabBar";
import { ShopView } from "@/components/ShopView";
import { getServerClient } from "@/lib/supabase";
import { loadShopData, money0, summarize } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const sb = getServerClient();
  let content: React.ReactNode;
  let headline = "Shop progress";
  if (!sb) {
    content = <Notice>Supabase is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel.</Notice>;
  } else {
    try {
      const data = await loadShopData(sb);
      const s = summarize(data);
      headline = `${money0(s.spent)} spent, ${money0(s.left)} left`;
      content = <ShopView data={data} />;
    } catch (e) {
      content = <Notice>Could not load the shop data: {(e as Error).message}</Notice>;
    }
  }
  return (
    <main className="wrap">
      <header className="head">
        <div>
          <p className="eyebrow">Easton Made · father and son shop</p>
          <h1>{headline}</h1>
          <p className="muted">Startup budget, sales, purchases and the launch checklist</p>
        </div>
        <Sign />
      </header>
      {content}
      <footer className="foot">
        <span>Made on our street, for yours.</span>
        <Link href="/admin">Add sales and purchases</Link>
      </footer>
      <TabBar active="progress" />
    </main>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <section className="panel"><p>{children}</p></section>;
}
