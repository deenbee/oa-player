export interface AudiusTrack {
  id: string;
  title: string;
  artist: string;
  duration: number;
  cover_art: string | null;
}

export async function getDiscoveryNode(): Promise<string> {
  const res = await fetch('https://api.audius.co');
  const json = await res.json();
  if (json && json.data && json.data.length > 0) {
    return json.data[Math.floor(Math.random() * json.data.length)];
  }
  throw new Error('No active Audius discovery nodes found.');
}

export async function searchTracks(query: string): Promise<AudiusTrack[]> {
  try {
    const node = await getDiscoveryNode();
    const res = await fetch(`${node}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=OAPlayer`);
    const json = await res.json();
    if (json && json.data) {
      return json.data.map((track: any) => ({
        id: track.id,
        title: track.title,
        artist: track.user?.name || 'Unknown Artist',
        duration: track.duration || 0,
        cover_art: track.artwork?.['150x150'] || track.artwork?.['480x480'] || null,
      }));
    }
  } catch (error) {
    console.error('Error searching Audius tracks:', error);
  }
  return [];
}

export async function getTrendingTracks(genre?: string): Promise<AudiusTrack[]> {
  try {
    const node = await getDiscoveryNode();
    let url = `${node}/v1/tracks/trending?app_name=OAPlayer`;
    if (genre && genre !== 'All') {
      url += `&genre=${encodeURIComponent(genre)}`;
    }
    const res = await fetch(url);
    const json = await res.json();
    if (json && json.data) {
      return json.data.map((track: any) => ({
        id: track.id,
        title: track.title,
        artist: track.user?.name || 'Unknown Artist',
        duration: track.duration || 0,
        cover_art: track.artwork?.['150x150'] || track.artwork?.['480x480'] || null,
      }));
    }
  } catch (error) {
    console.error('Error fetching trending Audius tracks:', error);
  }
  return [];
}

export async function getStreamUrl(trackId: string): Promise<string> {
  const node = await getDiscoveryNode();
  const httpUrl = `${node}/v1/tracks/${trackId}/stream?app_name=OAPlayer`;
  return httpUrl;
}
