import { useEffect, useState } from "react";
import { api } from "../api";
import type { Destination } from "../maps/destinations";

interface Photo { url: string; title: string; credit: string; source: string; authors?: { displayName: string; uri?: string }[] }
const dwarka: Photo[] = [
  {"url": "/venues/dwarka/campus-courtyard.webp", "title": "Academic buildings and central courtyard, Dwarka Campus", "credit": "GGSIPU, Annual Accounts 2025-26 (cover photograph)", "source": "https://www.ipu.ac.in/naac/3_AnnualReports/balance-sheet/Annual%20Account%20%28FY2025-26%29%20Without_CA-compressed.pdf#page=1"},
];

const campusPhotos: Record<string, Photo[]> = {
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

async function nearbyPhotos(place: Destination, signal: AbortSignal): Promise<Photo[]> {
  const normalize = (text:string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const name = normalize(place.displayName.text);
  if (name.length < 5) return [];
  const params = new URLSearchParams({ action:"query", format:"json", origin:"*", generator:"search",
    gsrsearch:name, gsrnamespace:"6", gsrlimit:"30", prop:"imageinfo", iiprop:"url|mime|extmetadata", iiurlwidth:"960" });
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

type GooglePhoto = {name:string; authorAttributions?: NonNullable<Photo["authors"]>};
interface Venue {displayName:{text:string}; formattedAddress:string; location:NonNullable<Destination["location"]>; photos?:GooglePhoto[]}

async function googlePhotos(place: Destination, signal: AbortSignal): Promise<Photo[]> {
  const norm = (s:string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const matches = await api<Venue[]>("/api/parking/venue-photos?query="+encodeURIComponent(place.displayName.text+", "+place.formattedAddress));
  const name = norm(place.displayName.text);
  const venue = matches.find(v => {
    const googleName = norm(v.displayName.text);
    if (!googleName || !(name === googleName || name.startsWith(googleName+" ") || googleName.startsWith(name+" "))) return false;
    if (place.location && v.location) {
      const dx=(v.location.longitude-place.location.longitude)*Math.cos(place.location.latitude*Math.PI/180);
      return Math.hypot(dx,v.location.latitude-place.location.latitude)*111000 < 350;
    }
    const words = norm(v.formattedAddress).split(" ");
    return norm(place.formattedAddress).split(" ").filter(w=>words.includes(w)).length >= 3;
  });
  if (!venue?.photos || signal.aborted) return [];
  const results = await Promise.allSettled(venue.photos.map(async (photo):Promise<Photo> => {
    const media = await api<{photoUri:string}>("/api/parking/venue-photo-media?name="+encodeURIComponent(photo.name));
    return {url:media.photoUri, title:place.displayName.text, authors:photo.authorAttributions ?? [], credit:"Google Maps", source:place.googleMapsUri};
  }));
  return results.flatMap(r=>r.status==="fulfilled" ? [r.value] : []);
}

export default function PlaceDetail({place}:{place:Destination}) {
  const campus = campusPhotos[place.displayName.text];
  const [photos,setPhotos] = useState<Photo[]>(campus ?? []);
  useEffect(() => {

    const controller = new AbortController();
    async function load() {
      if (campus) return; // The official dated gallery takes precedence over undated provider photos.
      const google = import.meta.env.VITE_ENABLE_GOOGLE_PHOTOS === "true"
        ? await googlePhotos(place,controller.signal).catch(() => []) : [];
      if (controller.signal.aborted) return;
      const items = google.length ? google : await nearbyPhotos(place,controller.signal);
      if (!controller.signal.aborted) setPhotos(items);
    }
    void load().catch(() => {});
    return () => controller.abort();
  }, [place,campus]);
  return <article className="place-detail">
    {photos.length > 0 && <div className="place-gallery">{photos.map(photo =>
      <figure key={photo.url}><img loading="lazy" src={photo.url} alt={photo.title}/>{photo.authors && <small>Google Maps{photo.authors.map(a => <span key={a.uri ?? a.displayName}> ? <a href={a.uri} target="_blank" rel="noreferrer">{a.displayName}</a></span>)}</small>}</figure>)}</div>}
    <div className="place-caption"><h2>{place.displayName.text}</h2><p>{place.formattedAddress}</p></div>
    {photos.some(photo=>!photo.authors) && <details className="photo-credits"><summary>Photo credits</summary><ul>{photos.filter(photo=>!photo.authors).map(photo =>
      <li key={photo.source}><a href={photo.source} target="_blank" rel="noreferrer">{photo.title}</a> ? {photo.credit}</li>)}</ul></details>}
  </article>;
}
