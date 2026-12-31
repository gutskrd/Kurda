import { deviceSwitch } from './devicePref';

/**
 * Settings → Sounds: whether a video on somebody's day starts by itself (roj/film/RojFilm.tsx). Off, it waits for a tap,
 * which also saves a phone's data. On by default and kept per device, like Sounds (soundPref.ts).
 */
const films = deviceSwitch('hevalo_day_videos');

export const setFilms = films.set;
export const useFilmPref = films.useSwitch;
