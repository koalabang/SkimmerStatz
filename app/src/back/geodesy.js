export function toRad(deg) { return (deg * Math.PI) / 180; }
export function toDeg(rad) { return (rad * 180) / Math.PI; }

export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function initialBearingDeg(lat1, lon1, lat2, lon2) {
  const phi1 = toRad(lat1), phi2 = toRad(lat2);
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  let brng = toDeg(Math.atan2(y, x));
  // normaliser 0..360
  return (brng + 360) % 360;
}

// Convertit un locator Maidenhead (2/4/6/8 caractères) vers le centre de la cellule lat/lon
export function maidenheadToLatLon(locator) {
  if (!locator || typeof locator !== 'string') return null;
  const loc = locator.trim().toUpperCase();
  // Champs (AA..RR), carrés (00..99), sous-carrés (AA..XX), étendus (00..99)
  const re = /^[A-R]{2}[0-9]{2}([A-X]{2})?([0-9]{2})?$/;
  if (!re.test(loc)) return null;
  let lon = -180 + (loc.charCodeAt(0) - 65) * 20;
  let lat = -90 + (loc.charCodeAt(1) - 65) * 10;
  lon += parseInt(loc[2], 10) * 2;
  lat += parseInt(loc[3], 10) * 1;
  let lonCell = 2;
  let latCell = 1;
  if (loc.length >= 6) {
    lon += (loc.charCodeAt(4) - 65) * (2 / 24);
    lat += (loc.charCodeAt(5) - 65) * (1 / 24);
    lonCell = 2 / 24;
    latCell = 1 / 24;
  }
  if (loc.length >= 8) {
    lon += parseInt(loc[6], 10) * (lonCell / 10);
    lat += parseInt(loc[7], 10) * (latCell / 10);
    lonCell = lonCell / 10;
    latCell = latCell / 10;
  }
  // centre de la cellule
  lon += lonCell / 2;
  lat += latCell / 2;
  return { lat, lon };
}