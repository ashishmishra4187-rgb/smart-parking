import { liveSuggestions, matchingLandmarks, type Destination } from "../maps/destinations";
import { useEffect, useState } from "react";
import "./lot-search.css";
import { Link } from "react-router-dom";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { useLoad } from "../useLoad";
import type { Lot } from "../types";

export default function Lots() {
  const { data: lots, error, reload } = useLoad<Lot[]>("/api/parking/lots");

  const [destination, setDestination] = useState("");
  const [places, setPlaces] = useState<Destination[]>([]);
  const [selected, selectPlace] = useState<Destination | null>(null);
  const [directoryOnly, setDirectoryOnly] = useState(false);
  const query = destination.trim();
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!query || selected) return;
    const controller = new AbortController();
    const local = matchingLandmarks(query);
    setPlaces(local);
    setMessage("");
    if (directoryOnly) {
      if (!local.length) setMessage("No source-checked listing matches this search.");
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const found = await liveSuggestions(query, controller.signal);
        if (controller.signal.aborted) return;
        const unique = new Map([...local, ...found].map(place => [place.googleMapsUri, place]));
        setPlaces([...unique.values()]);
        if (!found.length && !local.length) setMessage("No matching places. Try a name and city.");
      } catch {
        if (!controller.signal.aborted && !local.length) setMessage("No saved match. Live place search is currently unavailable.");
      }
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [query, selected, directoryOnly]);
  const terms = query.toLowerCase().split(/\s+/);
  const matches = lots?.filter(lot => {
    const location = [lot.name, lot.address].join(" ").toLowerCase();
    return terms.every(term => location.includes(term));
  });

  return (
    <>
      <header className="night-hero"><small>SMART PARKING</small><h1>Find parking.</h1>
        <div className="lot-search" role="search">
          <label htmlFor="destination">Where are you going?</label>
          <input id="destination" type="search" placeholder="Search a place, café or neighbourhood"
            maxLength={160} value={destination} onChange={e => {setDestination(e.target.value); selectPlace(null); setPlaces([]); setMessage("");}} />
          <label><input type="checkbox" checked={directoryOnly} onChange={e => {setDirectoryOnly(e.target.checked); selectPlace(null);}} /> Only places with a source-checked address</label>
          {!selected && places.length > 0 && <ul className="place-results" aria-label="Matching places">
            {places.map(place => <li key={place.googleMapsUri}><button type="button" onClick={() => selectPlace(place)}>
              <strong>{place.displayName.text}</strong><span>{place.formattedAddress}</span><small>{place.sourceUrl ? "Source-checked address" : "Esri listing"}</small>
            </button></li>)}
          </ul>}
          {!selected && places.length > 0 && <small>Place suggestions from Esri and the local directory</small>}
        </div>
        {matches && (!query || matches.length > 0) && !error && <p role="status">{matches.reduce((sum, lot) => sum + lot.available, 0)} spaces available across {matches.length} {query ? "matching " : ""}{matches.length === 1 ? "lot" : "lots"}</p>}
      </header>
      {selected && <article className="lot"><h2>{selected.displayName.text}</h2>
        <p>{selected.formattedAddress}</p>{selected.sourceUrl && <p><a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">Check the address source</a></p>}<a target="_blank" rel="noopener noreferrer" href={selected.googleMapsUri}>Open in Google Maps</a>
        <button onClick={() => selectPlace(null)}>Back to results</button>
      </article>}
      {message && <p role="status">{message}</p>}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && lots === null && <LoadingBox />}
      {!query && lots?.length === 0 && <EmptyBox>No parking lots have been set up yet.</EmptyBox>}
      {selected && !error && matches?.length === 0 && <EmptyBox>Live parking availability is unknown for this destination. No connected lot matches your search.</EmptyBox>}
      {matches?.map((lot) => {
        const pct = lot.total === 0 ? 0 : Math.round((100 * lot.available) / lot.total);
        return (
          <div className="lot" key={lot.id}>
            <Link to={`/lots/${lot.id}`}><strong>{lot.name}</strong></Link>
            {lot.address && <span> ({lot.address})</span>}
            <p>{typeof lot.gateLatitude === "number" && typeof lot.gateLongitude === "number"
              ? <a target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${lot.gateLatitude},${lot.gateLongitude}&travelmode=driving&dir_action=navigate`}>Navigate to entrance</a>
              : "Entrance GPS pin pending"}</p>
            <div className="bar">
              <div className="fill" style={{ width: `${pct}%` }} />
            </div>
            <p>
              {lot.available} of {lot.total} free, {lot.reserved} reserved, {lot.occupied} occupied,{" "}
              {lot.maintenance} in maintenance. Reservations last {lot.reservationMinutes} minutes.
            </p>
          </div>
        );
      })}
    </>
  );
}