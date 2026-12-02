import { useEffect, useState } from "react";
import type { Destination } from "../maps/destinations";
import { campusPhotos, nearbyPhotos, type Photo } from "../maps/venuePhotos";

const cache = new Map<string, Photo | null>();

export default function PlaceThumbnail({place}:{place:Destination}) {
  const saved = campusPhotos[place.displayName.text]?.[0];
  const [photo,setPhoto] = useState<Photo | null>(saved ?? cache.get(place.googleMapsUri) ?? null);
  useEffect(() => {
    if (saved || cache.has(place.googleMapsUri)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const [first] = await nearbyPhotos(place, controller.signal, 160);
        if (controller.signal.aborted) return;
        if (cache.size >= 150) cache.clear();
        cache.set(place.googleMapsUri, first ?? null);
        setPhoto(first ?? null);
      } catch { /* Address selection remains available during photo service outages. */ }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [place,saved]);
  if (!photo) return null;
  return <img className="place-thumb" src={photo.url} alt={photo.title}
    title={photo.credit} loading="lazy" onError={() => setPhoto(null)}/>;
}
