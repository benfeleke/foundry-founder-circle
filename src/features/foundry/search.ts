import { skillNames, type DirectoryMember } from "./repository";

export type DirectoryView = "overview" | "members" | "alumni" | "network";
export type DirectoryFilters = { industry: string; city: string; skill: string; company: string };
export const emptyFilters: DirectoryFilters = { industry: "", city: "", skill: "", company: "" };

export function normalize(value: string) {
  return value
    .normalize("NFD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}+]+/gu, " ")
    .trim();
}

export function cityLabel(member: Pick<DirectoryMember, "city" | "country">) {
  return [member.city, member.country].filter(Boolean).join(", ");
}

export function cityKey(member: Pick<DirectoryMember, "city" | "country">) {
  return member.city ? normalize(cityLabel(member)) : "";
}

export function directoryFacets(members: DirectoryMember[]) {
  const values = (options: (string | null | undefined)[]) =>
    [...new Set(options.filter((option): option is string => Boolean(option)))].sort();
  return {
    industry: values(members.map((person) => person.industry)),
    company: values(members.map((person) => person.companies?.name)),
    skill: values(members.flatMap(skillNames)),
    city: [
      ...new Map(members.filter(cityKey).map((p) => [cityKey(p), cityLabel(p)])).entries(),
    ].sort((a, b) => a[1].localeCompare(b[1])),
  };
}

const filler = new Set(
  "find show me someone somebody people person who has have working work in on at the a an and with to is are of from based experience experienced building builds built looking connect introduce intro want interested for can you how do i expert experts knows know".split(
    " ",
  ),
);
const phrases: Record<string, string[]> = {
  ai: ["ai", "artificial intelligence"],
  ml: ["ml", "machine learning"],
  sf: ["san francisco"],
  nyc: ["new york"],
  vc: ["venture capital", "vc"],
  ecommerce: ["e commerce", "ecommerce"],
  devtools: ["developer tools", "devtools"],
  founder: ["founder", "cofounder", "co founder"],
  founders: ["founder", "cofounder", "co founder"],
  cofounder: ["cofounder", "co founder"],
};

export function parseDirectoryQuery(query: string) {
  const words = normalize(query).split(" ");
  const alumni = words.some((word) => ["alumni", "alum", "former"].includes(word));
  const current =
    words.includes("current") || words.some((word) => ["resident", "residents"].includes(word));
  return {
    affiliation: alumni ? "alumni" : current ? "current" : null,
    terms: words.filter(
      (word) =>
        word &&
        !filler.has(word) &&
        ![
          "alumni",
          "alum",
          "former",
          "current",
          "resident",
          "residents",
          "members",
          "member",
        ].includes(word),
    ),
  };
}

export function filterDirectory(
  members: DirectoryMember[],
  view: DirectoryView,
  filters: DirectoryFilters,
  query: string,
) {
  const { affiliation, terms } = parseDirectoryQuery(query);
  return members.filter((person) => {
    const memberAffiliation = person.memberships?.affiliation;
    if (view === "alumni" && memberAffiliation !== "alumni") return false;
    if (view === "members" && memberAffiliation === "alumni") return false;
    const skills = skillNames(person);
    if (
      (affiliation && affiliation !== memberAffiliation) ||
      (filters.industry && person.industry !== filters.industry) ||
      (filters.city && cityKey(person) !== filters.city) ||
      (filters.company && person.companies?.name !== filters.company) ||
      (filters.skill && !skills.includes(filters.skill))
    )
      return false;

    const text = normalize(
      [
        person.full_name,
        person.headline,
        person.industry,
        person.companies?.name,
        cityLabel(person),
        person.memberships?.house,
        ...skills,
      ].join(" "),
    );
    const words = text.split(" ");
    return terms.every((term) =>
      (phrases[term] ?? [term]).some((alias) =>
        alias.includes(" ")
          ? ` ${text} `.includes(` ${alias} `)
          : words.some((word) => (alias.length <= 2 ? word === alias : word.startsWith(alias))),
      ),
    );
  });
}

export function groupLocations(members: DirectoryMember[]) {
  const points = new Map<
    string,
    { key: string; label: string; lat: number; lng: number; count: number }
  >();
  for (const person of members) {
    const location = person.locations;
    if (!location) continue;
    const key = cityKey(location);
    const point = points.get(key);
    if (point) point.count += 1;
    else
      points.set(key, {
        key,
        label: cityLabel(location),
        lat: location.latitude,
        lng: location.longitude,
        count: 1,
      });
  }
  return [...points.values()];
}

export type GlobeLocation = ReturnType<typeof groupLocations>[number];
