export interface Destination {
  displayName: { text: string };
  formattedAddress: string;
  googleMapsUri: string;
  sourceUrl?: string;
  location?: { latitude: number; longitude: number };
}

// Local landmarks keep these branches searchable when Places is unavailable.
const university = "Guru Gobind Singh Indraprastha University";
// Official campus directory: https://www.ipu.ac.in/Campusmain.php
const branches = [
  { sourceUrl: "https://www.ipu.ac.in/Campusmain.php", category: "university GGSIPU IPU campus", name: university + " - Dwarka Campus", address: "Sector 16-C, Dwarka, New Delhi 110078" },
  { sourceUrl: "https://www.ipu.ac.in/Campusmain.php", category: "university GGSIPU IPU campus", name: university + " - East Delhi Campus", address: "Surajmal Vihar, Delhi 110092" },
  { sourceUrl: "https://www.ipu.ac.in/Campusmain.php", category: "university GGSIPU IPU campus", name: university + " - North Campus", address: "Narela, Delhi 110040" },
  { sourceUrl: "https://www.dlfmallofindia.com/contact-us", category: "mall", name: "DLF Mall of India", address: "Plot M-03, Sector 18, Noida", latitude: 28.567190, longitude: 77.320892 },
  { sourceUrl: "https://www.scai.in/portfolio/dlf-mall-8/", category: "mall", name: "DLF Promenade", address: "Vasant Kunj, New Delhi", latitude: 28.5427817, longitude: 77.1555187 },
  { sourceUrl: "https://stores.bluetokaicoffee.com/location/uttar-pradesh/noida", category: "cafe coffee", name: "Blue Tokai Coffee Roasters", address: "P/9, Ground Floor, Sector 18, Noida" },
  { sourceUrl: "https://stores.bluetokaicoffee.com/location/uttar-pradesh/noida", category: "cafe coffee", name: "Blue Tokai Coffee Roasters", address: "UG/01, Starling Mall, Sector 104, Hazipur, Noida" },
];

export function matchingLandmarks(query: string): Destination[] {
  const words = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
  if (!words.length) return [];
  return branches.filter(branch => {
    const tokens = (branch.name + " " + branch.category + " " + branch.address).toLowerCase().split(/[^a-z0-9]+/);
    return words.every(word => tokens.some(token => token.startsWith(word)));
  }).map(({ name, address, latitude, longitude, sourceUrl }) => ({
    sourceUrl, displayName: { text: name }, formattedAddress: address, location: latitude !== undefined && longitude !== undefined ? { latitude, longitude } : undefined,
    googleMapsUri: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(name + ", " + address),
  }));
}
export async function liveSuggestions(query: string, signal: AbortSignal): Promise<Destination[]> {
  const params = new URLSearchParams({
    text: query, countryCode: "IND", location: "77.2,28.6",
    category: "POI,Address,Populated Place", maxSuggestions: "12", f: "json",
  });
  const response = await fetch("https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?" + params, { signal });
  if (!response.ok) throw new Error("Location service unavailable");
  const data = await response.json() as { suggestions?: {text: string; magicKey: string; isCollection: boolean}[] };
  if (!Array.isArray(data.suggestions)) throw new Error("Location service unavailable");
  const suggestions = data.suggestions.filter(item => !item.isCollection && item.magicKey &&
    item.text.split(",")[0].trim().toLowerCase() !== university.toLowerCase()).slice(0, 6);
  const checked = await Promise.all(suggestions.map(async item => {
    const lookup = new URLSearchParams({ magicKey: item.magicKey, SingleLine: item.text,
      sourceCountry: "IND", f: "json", outFields: "Country", maxLocations: "1", outSR: "4326" });
    const result = await fetch("https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?" + lookup, { signal });
    if (!result.ok) throw new Error("Place lookup unavailable");
    const record = await result.json();
    if (record.error) throw new Error("Place lookup unavailable");
    const candidate = record.candidates?.[0];
    if (!candidate || candidate.score < 95 || candidate.attributes?.Country !== "IND") return null;
    const {x, y} = candidate.location ?? {};
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90) return null;
    const [name, ...address] = item.text.split(", ");
    return { displayName: {text: name}, formattedAddress: address.join(", "),
      location: {latitude: y, longitude: x},
      googleMapsUri: "https://www.google.com/maps/search/?api=1&query=" + y + "," + x };
  }));
  return checked.filter(place => place !== null);
}
