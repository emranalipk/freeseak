import {
  Activity,
  Brush,
  Cake,
  Contact,
  Crop,
  FileArchive,
  FileImage,
  Globe,
  ImageDown,
  Landmark,
  Images,
  LayoutGrid,
  ListOrdered,
  Calculator,
  Merge,
  Package,
  Percent,
  QrCode,
  Repeat,
  Scaling,
  ScanText,
  Shield,
  Sparkles,
  Split,
  Stamp,
  Tags,
  Type,
  type LucideIcon,
} from "lucide-react";

/* v0.4: icon keys for the 6 live tools — entries for planned tools
   were removed with their catalogue entries (Rule 1).
   v0.5: + the 10 PDF tools. v0.8: + the image suite completion.
   v0.10: + the Punjab Registry Estimator.
   v1.15.01: + the five wave tools (tone, retouch, privacy, passport,
   batch) — keys stay catalogue icon names, the map binds them. */
const TOOL_ICONS: Record<string, LucideIcon> = {
  "image-down": ImageDown,
  scaling: Scaling,
  qr: QrCode,
  type: Type,
  percent: Percent,
  calculator: Calculator,
  cake: Cake,
  merge: Merge,
  split: Split,
  "file-image": FileImage,
  images: Images,
  layout: LayoutGrid,
  ordered: ListOrdered,
  stamp: Stamp,
  sparkles: Sparkles,
  scan: ScanText,
  tags: Tags,
  archive: FileArchive,
  repeat: Repeat,
  crop: Crop,
  globe: Globe,
  landmark: Landmark,
  activity: Activity,
  brush: Brush,
  shield: Shield,
  contact: Contact,
  package: Package,
};

export function ToolIcon({
  icon,
  className = "",
}: {
  icon: string;
  className?: string;
}) {
  const Icon = TOOL_ICONS[icon] ?? Type;
  return <Icon className={className} aria-hidden="true" />;
}
