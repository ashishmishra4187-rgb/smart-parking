import { api } from "../api";
import { useRef, useState } from "react";
import "./lot-search.css";
import { Link } from "react-router-dom";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { useLoad } from "../useLoad";
import type { Lot } from "../types";

export default function Lots() {
  const { data: lots, error, reload } = useLoad<Lot[]>("/api/parking/lots");

  const [destination, setDestination] = useState("");
  const [places, setPlaces] = useState<{displayName: {text: string}; formattedAddress: string; googleMapsUri: string}[]>([]);
  const [mapQuery, setMapQuery] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  async function findDestination() {
    const request = ++version.current;
    setMapQuery(query);
    setBusy(true);
    setMessage("");
    setPlaces([]);
    try {
      const found = await api<typeof places>("/api/parking/destinations?query=" + encodeURIComponent(query));
      if (request !== version.current) return;
      setPlaces(found);
      if (!found.length) setMessage("No places found. Try adding the city.");
    } catch {
      // The destination map remains available when detailed address lookup is offline.
    } finally {
      if (request === version.current) setBusy(false);
    }
  }
  const query = destination.trim();
  const terms = query.toLowerCase().split(/\s+/);
  const matches = lots?.filter(lot => {
    const location = [lot.name, lot.address].join(" ").toLowerCase();
    return terms.every(term => location.includes(term));
  });

  return (
    <>
      <header className="night-hero"><small>SMART PARKING</small><h1>Find parking.</h1>
        <form className="lot-search" role="search" onSubmit={e => {e.preventDefault(); if (!busy && query.length >= 2) void findDestination();}}>
          <label htmlFor="destination">Where are you going?</label>
          <input id="destination" type="search" placeholder="Search a mall, campus or address"
            maxLength={160} value={destination} onChange={e => {version.current++; setDestination(e.target.value); setMapQuery(""); setPlaces([]); setMessage(""); setBusy(false);}} />
          <button disabled={busy || query.length < 2}>{busy ? "Searching..." : "Search location"}</button>
        </form>
        {matches && (!query || matches.length > 0) && !error && <p role="status">{matches.reduce((sum, lot) => sum + lot.available, 0)} spaces available across {matches.length} {query ? "matching " : ""}{matches.length === 1 ? "lot" : "lots"}</p>}
      </header>
      {mapQuery && <section className="lot" aria-label="Destination map">
        <h2>Location search: {mapQuery}</h2>
        <iframe title={"Google Maps search for " + mapQuery}
          src={"https://maps.google.com/maps?output=embed&q=" + encodeURIComponent(mapQuery)}
          width="100%" height="340" style={{border: 0}} referrerPolicy="strict-origin-when-cross-origin" />
        <a target="_blank" rel="noopener noreferrer"
          href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(mapQuery)}>Open destination in Google Maps</a>
      </section>}
      {message && <p role="status">{message}</p>}
      {places.length > 0 && <section aria-label="Google Maps locations"><h2>Locations from Google Maps</h2>
        {places.map(place => <article className="lot" key={place.googleMapsUri}><strong>{place.displayName.text}</strong>
          <p>{place.formattedAddress}</p><a href={place.googleMapsUri} target="_blank" rel="noopener noreferrer">View location on Google Maps</a></article>)}
      </section>}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && lots === null && <LoadingBox />}
      {!query && lots?.length === 0 && <EmptyBox>No parking lots have been set up yet.</EmptyBox>}
      {query && !error && matches?.length === 0 && <EmptyBox>Live parking availability is unknown for this destination. No connected lot matches your search.</EmptyBox>}
      {query && <p className="external-parking"><a target="_blank" rel="noopener noreferrer"
        href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("parking near " + query)}>
        Find parking near {query} on Google Maps</a></p>}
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