import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { landingDoors, doorBySlug } from "@/lib/doors";
import { DoorLanding } from "@/components/site/door-landing";

/**
 * The door landing pages (v1.16.04, the master plan's W2: "promote
 * proven doors to landing pages"). Generated from the door registry —
 * every live door whose slug is set gets a real, indexable URL here;
 * a door with no slug has no page (cards deep-link straight into the
 * studio). Static export prerenders them all; the sitemap lists them.
 */

export function generateStaticParams() {
  return landingDoors().map((d) => ({ slug: d.slug! }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const door = doorBySlug(slug);
  if (!door) return {};
  return {
    title: `${door.title} — Free, No Upload`,
    description: door.short,
    alternates: { canonical: `/doors/${slug}` },
    openGraph: {
      title: `${door.title} — FreeSeak`,
      description: door.short,
      url: `/doors/${slug}`,
      type: "website",
      images: [{ url: `/doors/${slug}.png`, width: 1200, height: 630, alt: door.title }],
    },
  };
}

export default async function DoorPage({ params }: Params) {
  const { slug } = await params;
  const door = doorBySlug(slug);
  if (!door) notFound();
  return <DoorLanding door={door} />;
}
