import { WedgePage, wedgeMetadata } from "@/components/site/wedge-page";
import { WEDGES } from "@/lib/qr-wedges";

/* /wedding-qr-code-generator — the wedding wedge (v1.6.0, Bet A). */
const wedge = WEDGES.find((w) => w.slug === "wedding-qr-code-generator")!;

export const metadata = wedgeMetadata(wedge);

export default function Page() {
  return <WedgePage wedge={wedge} />;
}
