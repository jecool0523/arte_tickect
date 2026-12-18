const thumbnails: ReadonlyMap<string, string> = new Map([
  ["/jekyll-and-hyde/poster.png", "/jekyll-and-hyde/poster-thumb.webp"],
  ["/toc-toc/poster.png", "/toc-toc/poster-thumb.webp"],
  ["/Rent/rent-poster.png", "/Rent/rent-poster-thumb.webp"],
  ["/dead-poets-society/new-poster.png", "/dead-poets-society/new-poster-thumb.webp"],
])

const heroPosters: ReadonlyMap<string, string> = new Map([
  ["/jekyll-and-hyde/poster.png", "/jekyll-and-hyde/poster-hero.webp"],
  ["/toc-toc/poster.png", "/toc-toc/poster-hero.webp"],
  ["/Rent/rent-poster.png", "/Rent/rent-poster-hero.webp"],
  ["/dead-poets-society/new-poster.png", "/dead-poets-society/new-poster-hero.webp"],
])

const castThumbnails: ReadonlyMap<string, string> = new Map([
  ["/Rent/1.png", "/Rent/thumbs/1.webp"],
  ["/Rent/2.png", "/Rent/thumbs/2.webp"],
  ["/Rent/3.png", "/Rent/thumbs/3.webp"],
  ["/Rent/4.png", "/Rent/thumbs/4.webp"],
  ["/Rent/5.png", "/Rent/thumbs/5.webp"],
  ["/Rent/6.png", "/Rent/thumbs/6.webp"],
  ["/Rent/7.png", "/Rent/thumbs/7.webp"],
  ["/Rent/8.png", "/Rent/thumbs/8.webp"],
  ["/Rent/9.png", "/Rent/thumbs/9.webp"],
  ["/Rent/10.png", "/Rent/thumbs/10.webp"],
  ["/Rent/11.png", "/Rent/thumbs/11.webp"],
  ["/Rent/12.png", "/Rent/thumbs/12.webp"],
  ["/dead-poets-society/cast-member-1.png", "/dead-poets-society/thumbs/cast-member-1.webp"],
  ["/dead-poets-society/cast-member-2.png", "/dead-poets-society/thumbs/cast-member-2.webp"],
  ["/dead-poets-society/cast-member-3.png", "/dead-poets-society/thumbs/cast-member-3.webp"],
  ["/dead-poets-society/cast-member-4.png", "/dead-poets-society/thumbs/cast-member-4.webp"],
  ["/dead-poets-society/cast-member-5.png", "/dead-poets-society/thumbs/cast-member-5.webp"],
  ["/dead-poets-society/cast-member-6.png", "/dead-poets-society/thumbs/cast-member-6.webp"],
  ["/dead-poets-society/cast-member-7.png", "/dead-poets-society/thumbs/cast-member-7.webp"],
  ["/dead-poets-society/cast-member-8.png", "/dead-poets-society/thumbs/cast-member-8.webp"],
  ["/toc-toc/ansier.jpg", "/toc-toc/thumbs/ansier.webp"],
  ["/toc-toc/blanca.jpg", "/toc-toc/thumbs/blanca.webp"],
  ["/toc-toc/bob.png", "/toc-toc/thumbs/bob.webp"],
  ["/toc-toc/camilo.jpg", "/toc-toc/thumbs/camilo.webp"],
  ["/toc-toc/essence.jpg", "/toc-toc/thumbs/essence.webp"],
  ["/toc-toc/fred.png", "/toc-toc/thumbs/fred.webp"],
  ["/toc-toc/mari.jpg", "/toc-toc/thumbs/mari.webp"],
  ["/toc-toc/riley.jpg", "/toc-toc/thumbs/riley.webp"],
  ["/toc-toc/william.jpg", "/toc-toc/thumbs/william.webp"],
  ["/jekyll-and-hyde/cast/gu-minchan.webp", "/jekyll-and-hyde/cast/thumbs/gu-minchan.webp"],
  ["/jekyll-and-hyde/cast/park-geunwoo.webp", "/jekyll-and-hyde/cast/thumbs/park-geunwoo.webp"],
  ["/jekyll-and-hyde/cast/je-siwon.webp", "/jekyll-and-hyde/cast/thumbs/je-siwon.webp"],
  ["/jekyll-and-hyde/cast/jeong-sehun.webp", "/jekyll-and-hyde/cast/thumbs/jeong-sehun.webp"],
  ["/jekyll-and-hyde/cast/kim-cheonghwi.webp", "/jekyll-and-hyde/cast/thumbs/kim-cheonghwi.webp"],
  ["/jekyll-and-hyde/cast/sim-hwi.webp", "/jekyll-and-hyde/cast/thumbs/sim-hwi.webp"],
  ["/jekyll-and-hyde/cast/kim-hyunwoo.webp", "/jekyll-and-hyde/cast/thumbs/kim-hyunwoo.webp"],
  ["/jekyll-and-hyde/cast/kim-woochan.webp", "/jekyll-and-hyde/cast/thumbs/kim-woochan.webp"],
  ["/jekyll-and-hyde/cast/gwak-seunghyun.webp", "/jekyll-and-hyde/cast/thumbs/gwak-seunghyun.webp"],
])

export function getPosterThumbnail(source: string) {
  return thumbnails.get(source) ?? (source || "/placeholder.svg")
}

export function getPosterHero(source: string) {
  return heroPosters.get(source) ?? thumbnails.get(source) ?? (source || "/placeholder.svg")
}

export function getCastThumbnail(source: string) {
  return castThumbnails.get(source) ?? (source || "/placeholder.svg")
}
