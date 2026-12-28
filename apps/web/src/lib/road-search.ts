import type { Road } from "./civic";

export type SearchableRoad = Road & { name_bn?: string | null };

export function normalizeRoadQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}

/** Match case-insensitively against the road's name and any Bangla or translated name available. */
export function matchesRoadSearch(
  road: SearchableRoad,
  query: string,
  translate?: (text: string) => string,
): boolean {
  const search = normalizeRoadQuery(query);
  if (!search) return true;
  const candidates = [
    road.name,
    road.name_bn ?? "",
    translate ? translate(road.name) : "",
  ];
  return candidates.some(
    (value) => Boolean(value) && value.toLocaleLowerCase().includes(search),
  );
}

export function filterRoads<T extends SearchableRoad>(
  roads: T[],
  query: string,
  translate?: (text: string) => string,
): T[] {
  const search = normalizeRoadQuery(query);
  if (!search) return roads;
  return roads.filter((road) => matchesRoadSearch(road, search, translate));
}
