import { useState, useEffect, useCallback } from 'react';
import { player } from '../audio/Player';

export function usePlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(() => {
    const saved = localStorage.getItem('volume');
    return saved ? parseFloat(saved) : 0.8;
  });
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  // --- NUEVOS ESTADOS PARA LAS 3 BARRAS DE VINILO Y EL PITCH ---
  const [vinylNoise, setVinylNoise] = useState(() => parseFloat(localStorage.getItem('vinylNoiseVol') || '0.3'));
  const [vinylCrackle, setVinylCrackle] = useState(() => parseFloat(localStorage.getItem('vinylCrackleVol') || '0.2'));
  const [vinylClicks, setVinylClicks] = useState(() => parseFloat(localStorage.getItem('vinylClicksVol') || '0.15'));
  const [vinylPitch, setVinylPitch] = useState(() => parseFloat(localStorage.getItem('vinylClicksPitch') || '150'));

  useEffect(() => {
    player.setVolume(volume);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const p = player.getProgress();
      const d = player.getDuration();
      if (!isNaN(p)) setProgress(p);
      if (!isNaN(d)) setDuration(d);
    }, 500);
    return () => clearInterval(interval);
  }, []);

  const togglePlay = useCallback((url?: string) => {
    if (isPlaying) {
      player.pause();
      setIsPlaying(false);
    } else {
      const trackUrl = url || player.currentUrl;
      if (trackUrl) {
        player.play(trackUrl);
        setIsPlaying(true);
      }
    }
  }, [isPlaying]);

  const updateVolume = useCallback((val: number) => {
    setVolume(val);
    player.setVolume(val);
    localStorage.setItem('volume', val.toString());
  }, []);

  // --- NUEVAS FUNCIONES PARA ACTUALIZAR DESDE LOS SLIDERS EN TU UI ---
  const updateVinylNoise = useCallback((val: number) => {
    setVinylNoise(val);
    player.setVinylNoiseVolume(val);
    localStorage.setItem('vinylNoiseVol', val.toString());
  }, []);

  const updateVinylCrackle = useCallback((val: number) => {
    setVinylCrackle(val);
    player.setVinylCrackleVolume(val);
    localStorage.setItem('vinylCrackleVol', val.toString());
  }, []);

  const updateVinylClicks = useCallback((val: number) => {
    setVinylClicks(val);
    player.setVinylClicksVolume(val);
    localStorage.setItem('vinylClicksVol', val.toString());
  }, []);

  const updateVinylPitch = useCallback((val: number) => {
    setVinylPitch(val);
    player.setVinylClicksPitch(val);
    localStorage.setItem('vinylClicksPitch', val.toString());
  }, []);

  const seek = useCallback((percent: number) => {
    player.seek(percent);
    setProgress(percent);
  }, []);

  const playTrack = useCallback((url: string) => {
    player.play(url);
    setIsPlaying(true);
  }, []);

  const stop = useCallback(() => {
    player.stop();
    setIsPlaying(false);
    setProgress(0);
  }, []);

  return {
    isPlaying,
    volume,
    progress,
    duration,
    togglePlay,
    playTrack,
    updateVolume,
    seek,
    stop,
    // Retornamos las nuevas variables y funciones para que tu UI las use
    vinylNoise,
    vinylCrackle,
    vinylClicks,
    vinylPitch,
    updateVinylNoise,
    updateVinylCrackle,
    updateVinylClicks,
    updateVinylPitch
  };
}