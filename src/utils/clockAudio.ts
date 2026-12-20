const HOUR12_WORDS: Record<number, string> = {
  1: 'ONE', 2: 'TWO', 3: 'THREE', 4: 'FOUR', 5: 'FIVE', 6: 'SIX',
  7: 'SEVEN', 8: 'EIGHT', 9: 'NINE', 10: 'TEN', 11: 'ELEVEN'
};

const VOICE_PATHS: Record<string, string> = {
  en: './assets/time/12_am_pm/english/',
  es: './assets/time/24_hours/es-latin/',
  pt: './assets/time/24_hours/pt/',
  ru: './assets/time/24_hours/ru/'
};

export function getClockPlaylist(date: Date, voiceLang: string): string[] {
  const h = date.getHours();
  const m = date.getMinutes();
  const urls: string[] = [];
  const base = VOICE_PATHS[voiceLang] || VOICE_PATHS['es'];

  if (voiceLang === 'en') {
    if (h === 0) {
      urls.push(`${base}HS_MIDNIGHT.mp3`);
    } else if (h === 12 && m === 0) {
      urls.push(`${base}HS_NOON.mp3`);
    } else {
      const h12 = h % 12 || 12;
      urls.push(`${base}HS_${HOUR12_WORDS[h12]}.mp3`);
      if (m === 15 || m === 30 || m === 45) urls.push(`${base}MIN_${m}.mp3`);
      urls.push(`${base}${h < 12 ? 'AM' : 'PM'}.mp3`);
    }
  } else {
    const hh = String(h).padStart(2, '0');
    urls.push(`${base}HRS${hh}_O.mp3`);
    if (m === 15 || m === 30 || m === 45) urls.push(`${base}MIN${String(m).padStart(2, '0')}.mp3`);
  }
  return urls;
}
