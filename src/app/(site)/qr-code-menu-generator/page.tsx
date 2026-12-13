import { WedgePage, wedgeMetadata } from "@/components/site/wedge-page";
import { WEDGES } from "@/lib/qr-wedges";

/* /qr-code-menu-generator — the restaurant-menu wedge (v1.6.0, Bet A). */
const wedge = WEDGES.find((w) => w.slug === "qr-code-menu-generator")!;

export const metadata = wedgeMetadata(wedge);

export default function Page() {
  return <WedgePage wedge={wedge} />;
}
