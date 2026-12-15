const thumbnails: ReadonlyMap<string, string> = new Map([
  ["/jekyll-and-hyde/poster.png", "/jekyll-and-hyde/poster-thumb.webp"],
  ["/toc-toc/poster.png", "/toc-toc/poster-thumb.webp"],
  ["/Rent/rent-poster.png", "/Rent/rent-poster-thumb.webp"],
  ["/dead-poets-society/new-poster.png", "/dead-poets-society/new-poster-thumb.webp"],
])

export function getPosterThumbnail(source: string) {
  return thumbnails.get(source) ?? (source || "/placeholder.svg")
}
