import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import { poppins } from './poppins';

export const FONT = '"OpenFrame Display", sans-serif';
export const WEIGHT = 800;

// The font travels inside the script and is loaded from bytes. That works the same
// in a render and in the app, whose security policy blocks font URLs.
let ready = false;
const hold = delayRender('Loading the caption font');
const bytes = Uint8Array.from(atob(poppins), (c) => c.charCodeAt(0));
const loading = new FontFace('OpenFrame Display', bytes, { weight: String(WEIGHT) }).load().then((face) => {
  document.fonts.add(face);
  ready = true;
  continueRender(hold);
});
loading.catch(cancelRender);

// Text is measured before it is drawn, so nothing may draw until the font is in.
export function useFont() {
  const [loaded, setLoaded] = useState(ready);
  useEffect(() => {
    let mounted = true;
    void loading.then(() => mounted && setLoaded(true));
    return () => void (mounted = false);
  }, []);
  return loaded;
}
