const radians = Math.PI / 180;
export const earthRadius = 6371000;

export function haversine(a, b) {
  const lat = (b.latitude - a.latitude) * radians;
  const lon = (b.longitude - a.longitude) * radians;
  const h =
    Math.sin(lat / 2) ** 2 +
    Math.cos(a.latitude * radians) *
      Math.cos(b.latitude * radians) *
      Math.sin(lon / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(Math.min(1, h)));
}

// Keep all 64 bits. JS number bitwise operators truncate to 32.
export function hamming(a, b) {
  let bits = BigInt("0x" + a) ^ BigInt("0x" + b);
  let count = 0;
  while (bits) {
    bits &= bits - 1n;
    count++;
  }
  return count;
}

export function bestMatch(a, b, limits) {
  if (a.id === b.id) return null;
  const seconds = Math.abs(a.created_at - b.created_at) / 1000;
  if (seconds > limits.DUPLICATE_WINDOW_HOURS * 3600) return null;
  const metres = haversine(a, b);
  if (metres > limits.DUPLICATE_RADIUS_M) return null;
  let best = null;
  for (const x of a.images)
    for (const y of b.images) {
      const distance = hamming(x.hash, y.hash);
      if (
        distance <= limits.DUPLICATE_HASH_DISTANCE &&
        (!best || best.distance > distance)
      )
        best = { distance, seconds, metres, image: x.id, matchedImage: y.id };
    }
  return best;
}
