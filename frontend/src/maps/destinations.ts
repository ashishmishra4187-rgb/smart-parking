export interface Destination {
  displayName: { text: string };
  formattedAddress: string;
  googleMapsUri: string;
  location?: { latitude: number; longitude: number };
}

// Local landmarks keep these branches searchable when Places is unavailable.
const branches = [
  { name: "DLF Mall of India", address: "Plot M-03, Sector 18, Noida", latitude: 28.567190, longitude: 77.320892 },
  { name: "DLF Promenade", address: "Vasant Kunj, New Delhi", latitude: 28.5427817, longitude: 77.1555187 },
];

export function matchingLandmarks(query: string): Destination[] {
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  if (!words.length) return [];
  return branches.filter(branch => {
    const tokens = (branch.name + " mall " + branch.address).toLowerCase().split(/[^a-z0-9]+/);
    return words.every(word => tokens.includes(word));
  }).map(({ name, address, latitude, longitude }) => ({
    displayName: { text: name }, formattedAddress: address, location: { latitude, longitude },
    googleMapsUri: "https://www.google.com/maps/search/?api=1&query=" + latitude + "," + longitude,
  }));
}
