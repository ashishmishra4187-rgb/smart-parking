import type { Destination } from "./destinations";

export interface Photo { url: string; title: string; credit: string; source: string; authors?: { displayName: string; uri?: string }[] }
const dwarka: Photo[] = [
  {"url": "/venues/dwarka/campus-courtyard.webp", "title": "Academic buildings and central courtyard, Dwarka Campus", "credit": "GGSIPU, Annual Accounts 2025-26 (cover photograph)", "source": "https://www.ipu.ac.in/naac/3_AnnualReports/balance-sheet/Annual%20Account%20%28FY2025-26%29%20Without_CA-compressed.pdf#page=1"},
];

export const campusPhotos: Record<string, Photo[]> = {
  "Guru Gobind Singh Indraprastha University - Dwarka Campus": dwarka,
  "Guru Gobind Singh Indraprastha University - East Delhi Campus": [{
    url: "/venues/east-delhi/exterior.webp",
    title: "Front of the East Delhi Campus building in Surajmal Vihar",
    credit: "Guru Gobind Singh Indraprastha University, 2025 brochure",
    source: "https://www.ipu.ac.in/Pubinfo2025/nt240725242%20%281%29.pdf#page=1",
  }],
};

interface CommonsFile {
  title: string;
  imageinfo?: { thumburl?: string; descriptionurl: string; mime: string; extmetadata?: Record<string,{value:string}> }[];
}

export async function nearbyPhotos(place: Destination, signal: AbortSignal, width = 960): Promise<Photo[]> {
  const normalize = (text:string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const name = normalize(place.displayName.text);
  if (name.length < 5) return [];
  const params = new URLSearchParams({ action:"query", format:"json", origin:"*", generator:"search",
    gsrsearch:name, gsrnamespace:"6", gsrlimit:"30", prop:"imageinfo", iiprop:"url|mime|extmetadata", iiurlwidth:String(width) });
  const response = await fetch("https://commons.wikimedia.org/w/api.php?"+params, {signal});
  if (!response.ok) return [];
  const files: Record<string,CommonsFile> = (await response.json()).query?.pages ?? {};
  return Object.values(files).flatMap(file => {
    const info = file.imageinfo?.[0];
    const title = normalize(file.title);
    if (!info?.thumburl || info.mime !== "image/jpeg") return [];
    const tokens = title.split(" ");
    if (!name.split(" ").every(word => tokens.includes(word))) return [];
    // Chain venues can share a name across branches; require the selected sector.
    const sector = place.formattedAddress.match(/sector[ -]+(\d+)/i);
    if (sector && /coffee roasters/i.test(name) && !title.includes("sector "+sector[1])) return [];
    const meta = info.extmetadata;
    const artist = new DOMParser().parseFromString(meta?.Artist?.value ?? "", "text/html").body.textContent;
    const license = meta?.LicenseShortName?.value;
    if (!artist || !license) return [];
    return [{url:info.thumburl,title:file.title.replace(/^File:|\.jpg$/gi,""),credit:artist+" · "+license,source:info.descriptionurl}];
  });
}

