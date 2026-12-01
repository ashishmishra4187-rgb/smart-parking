import { useEffect, useState } from "react";
import type { Destination } from "../maps/destinations";

interface Photo { url: string; title: string; credit: string; source: string }
const dwarka: Photo[] = [
  {url:"/venues/dwarka/block-c.webp", title:"Block C at Dwarka Campus", credit:"ThePerfectYellow · CC BY 4.0", source:"https://commons.wikimedia.org/wiki/File:GGSIPU_Campus_Block_C.jpg"},
  {url:"/venues/dwarka/cafeteria.webp", title:"Dwarka Campus cafeteria", credit:"Bill william compton · CC BY-SA 3.0", source:"https://commons.wikimedia.org/wiki/File:GGSIPU_Dwarka_campus%27s_cafetaria.jpg"},
  {"url": "/venues/dwarka/13318029.webp", "title": "Hostel buildings during construction", "credit": "Bill william compton - CC BY-SA 3.0", "source": "https://commons.wikimedia.org/wiki/File:GGSIPU_hostels_(under_construction).jpg"},
  {"url": "/venues/dwarka/14595035.webp", "title": "Campus hostels in 2010", "credit": "Bill william compton - CC BY-SA 3.0", "source": "https://commons.wikimedia.org/wiki/File:GGSIPU_hostels_in_2010.png"},
  {"url": "/venues/dwarka/26459259.webp", "title": "Campus shopping complex", "credit": "Kmr ashish - CC BY-SA 3.0", "source": "https://commons.wikimedia.org/wiki/File:Indian_Bank_at_University%27s_Shopping_Complex.jpg"},
];

interface CommonsFile {
  title: string;
  imageinfo?: { thumburl?: string; descriptionurl: string; mime: string; extmetadata?: Record<string,{value:string}> }[];
}

async function nearbyPhotos(place: Destination, signal: AbortSignal): Promise<Photo[]> {
  if (!place.location) return [];
  const params = new URLSearchParams({ action:"query", format:"json", origin:"*", generator:"geosearch",
    ggscoord:place.location.latitude+"|"+place.location.longitude, ggsradius:"200", ggsnamespace:"6", ggslimit:"100",
    prop:"imageinfo", iiprop:"url|mime|extmetadata", iiurlwidth:"960" });
  const response = await fetch("https://commons.wikimedia.org/w/api.php?"+params, {signal});
  if (!response.ok) return [];
  const files: Record<string,CommonsFile> = (await response.json()).query?.pages ?? {};
  const normalize = (text:string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const name = normalize(place.displayName.text);
  if (name.length < 5) return [];
  return Object.values(files).flatMap(file => {
    const info = file.imageinfo?.[0];
    if (!info?.thumburl || info.mime !== "image/jpeg" || !normalize(file.title).includes(name)) return [];
    const meta = info.extmetadata;
    const artist = new DOMParser().parseFromString(meta?.Artist?.value ?? "", "text/html").body.textContent;
    const license = meta?.LicenseShortName?.value;
    if (!artist || !license) return [];
    return [{url:info.thumburl,title:file.title.replace(/^File:|\.jpg$/gi,""),credit:artist+" · "+license,source:info.descriptionurl}];
  });
}

export default function PlaceDetail({place}:{place:Destination}) {
  const campus = place.displayName.text === "Guru Gobind Singh Indraprastha University - Dwarka Campus";
  const [photos,setPhotos] = useState<Photo[]>(campus ? dwarka : []);
  useEffect(() => {
    if (campus) return;
    const controller = new AbortController();
    void nearbyPhotos(place,controller.signal).then(items => {if (!controller.signal.aborted) setPhotos(items);}).catch(() => {});
    return () => controller.abort();
  }, [place,campus]);
  return <article className="place-detail">
    {photos.length > 0 && <div className="place-gallery">{photos.map(photo =>
      <figure key={photo.url}><img loading="lazy" src={photo.url} alt={photo.title}/></figure>)}</div>}
    <div className="place-caption"><h2>{place.displayName.text}</h2><p>{place.formattedAddress}</p></div>
    {photos.length > 0 && <details className="photo-credits"><summary>Photo credits</summary><ul>{photos.map(photo =>
      <li key={photo.source}><a href={photo.source} target="_blank" rel="noreferrer">{photo.title}</a> ? {photo.credit}</li>)}</ul></details>}
  </article>;
}
