import { WedgePage, wedgeMetadata } from "@/components/site/wedge-page";
import { WEDGES } from "@/lib/qr-wedges";

/* /event-qr-code-generator — the events wedge (v1.6.0, Bet A). */
const wedge = WEDGES.find((w) => w.slug === "event-qr-code-generator")!;

export const metadata = wedgeMetadata(wedge);

export default function Page() {
  return <WedgePage wedge={wedge} />;
}
