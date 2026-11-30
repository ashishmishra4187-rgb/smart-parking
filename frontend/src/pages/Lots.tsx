import { useState } from "react";
import "./lot-search.css";
import { Link } from "react-router-dom";
import { EmptyBox, ErrorBox, LoadingBox } from "../components/Status";
import { useLoad } from "../useLoad";
import type { Lot } from "../types";

export default function Lots() {
  const { data: lots, error, reload } = useLoad<Lot[]>("/api/parking/lots");

  const [destination, setDestination] = useState("");
  const query = destination.trim();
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
          <input id="destination" type="search" placeholder="Search a mall, campus or address"
            value={destination} onChange={e => setDestination(e.target.value)} />
        </div>
        {matches && !error && <p role="status">{matches.reduce((sum, lot) => sum + lot.available, 0)} spaces available across {matches.length} {query ? "matching " : ""}{matches.length === 1 ? "lot" : "lots"}</p>}
      </header>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && lots === null && <LoadingBox />}
      {!query && lots?.length === 0 && <EmptyBox>No parking lots have been set up yet.</EmptyBox>}
      {query && !error && matches?.length === 0 && <EmptyBox>No connected parking lot matches ?{query}?.</EmptyBox>}
      {query && <p className="external-parking"><a target="_blank" rel="noopener noreferrer"
        href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("parking near " + query)}>
        Find parking near {query} on Google Maps ?</a></p>}
      {matches?.map((lot) => {
        const pct = lot.total === 0 ? 0 : Math.round((100 * lot.available) / lot.total);
        return (
          <div className="lot" key={lot.id}>
            <Link to={`/lots/${lot.id}`}><strong>{lot.name}</strong></Link>
            {lot.address && <span> ({lot.address})</span>}
            <p>{typeof lot.gateLatitude === "number" && typeof lot.gateLongitude === "number"
              ? <a target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${lot.gateLatitude},${lot.gateLongitude}&travelmode=driving&dir_action=navigate`}>Navigate to entrance ?</a>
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