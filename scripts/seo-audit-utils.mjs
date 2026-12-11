/** Pure route/canonical helpers shared by SEO preflight and regression tests. */
export function normalizeRoutePath(pathname) {
  const clean = String(pathname).replace(/\\/+$/, "");
  return clean || "/";
}

export function routeFromHtmlPath(relativePath) {
  const rel = String(relativePath).replace(/\\\\/g, "/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return `/${rel.slice(0, -"index.html".length - 1)}`;
  if (rel.endsWith(".html")) return `/${rel.slice(0, -".html".length)}`;
  return null;
}

export function sitemapRoute(value, siteUrl) {
  try {
    const url = new URL(value);
    if (url.origin !== siteUrl || url.username || url.password || url.search || url.hash) return null;
    return normalizeRoutePath(url.pathname);
  } catch {
    return null;
  }
}

export function canonicalMatchesPage(canonical, siteUrl, expectedRoute) {
  const route = sitemapRoute(canonical, siteUrl);
  return route !== null && route === normalizeRoutePath(expectedRoute);
}
