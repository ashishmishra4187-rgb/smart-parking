import { useEffect, useState } from "react";
import { api } from "../api";
import type { Destination } from "../maps/destinations";

import { campusPhotos, nearbyPhotos, type Photo } from "../maps/venuePhotos";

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
