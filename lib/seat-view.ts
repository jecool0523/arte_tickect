import { seatViews } from "@/data/seat-views"
import { getSeatRows, SEAT_SECTIONS } from "@/lib/seat-map"

export type SeatViewPhoto = {
  seatId: string
  date: string
  alt: string
  observations: readonly string[]
}

export type SeatViewLayout = {
  performanceId: string
  version: string
  venue: string
  setup: string
  photos: readonly SeatViewPhoto[]
  references: readonly { seatId: string; photoSeatId: string }[]
}

const seatGroups = new Map(SEAT_SECTIONS.flatMap((section) =>
  getSeatRows(section).flatMap(({ areas }) => areas.flatMap(({ area, seats }) =>
    seats.map((seat) => [seat.id, `${section.id}:${area.id}`] as const))),
))
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function defineSeatViews(layouts: readonly SeatViewLayout[]) {
  const performances = new Set<string>()
  for (const layout of layouts) {
    const { performanceId, version, venue, setup, photos, references } = layout
    if (!slug.test(performanceId) || !slug.test(version) || performances.has(performanceId)
      || !venue.trim() || !setup.trim() || !photos.length) {
      throw new Error(`Invalid or duplicate seat view layout: ${performanceId}/${version}`)
    }
    performances.add(performanceId)
    const photoIds = new Set<string>()
    for (const photo of photos) {
      if (!seatGroups.has(photo.seatId) || photoIds.has(photo.seatId) || !photo.alt.trim()
        || !/^\d{4}-\d{2}-\d{2}$/.test(photo.date) || photo.observations.some((note) => !note.trim())) {
        throw new Error(`Invalid or duplicate seat view photo: ${performanceId}/${photo.seatId}`)
      }
      photoIds.add(photo.seatId)
    }
    const referenceIds = new Set<string>()
    for (const { seatId, photoSeatId } of references) {
      if (referenceIds.has(seatId) || seatId === photoSeatId || !photoIds.has(photoSeatId)
        || seatGroups.get(seatId) !== seatGroups.get(photoSeatId)) {
        throw new Error(`Invalid or duplicate seat view reference: ${performanceId}/${seatId}`)
      }
      referenceIds.add(seatId)
    }
  }
  return layouts
}

const publishedSeatViews = defineSeatViews(seatViews)

export function getSeatView(performanceId: string, venue: string, layouts = publishedSeatViews) {
  return layouts.find((layout) => layout.performanceId === performanceId && layout.venue === venue)
}

export function resolveSeatView(layout: SeatViewLayout, seatId: string):
  | { kind: "exact" | "reference"; photo: SeatViewPhoto }
  | { kind: "missing" } {
  const exact = layout.photos.find((photo) => photo.seatId === seatId)
  if (exact) return { kind: "exact", photo: exact }
  const reference = layout.references.find((entry) => entry.seatId === seatId)
  const photo = reference && layout.photos.find((entry) => entry.seatId === reference.photoSeatId)
  return photo ? { kind: "reference", photo } : { kind: "missing" }
}

export function getSeatViewImagePath(layout: SeatViewLayout, photo: SeatViewPhoto, size: "preview" | "full") {
  return `/seat-views/${layout.performanceId}/${layout.version}/${photo.seatId}-${size}.webp`
}
