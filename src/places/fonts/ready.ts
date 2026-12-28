import { useEffect, useLayoutEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender } from 'remotion';
import { useFont } from '../../render/captions/font';
import { alfa } from './alfa';
import { patrick } from './patrick';

// Loaded from bytes like the caption font, which the signs also use. Signs are
// drawn into a picture once, so that must wait for every font.
let ready = false;
const load = (name: string, data: string) => new FontFace(name, Uint8Array.from(atob(data), (c) => c.charCodeAt(0))).load();
const loading = Promise.all([load('OpenFrame Hand', patrick), load('OpenFrame Sign', alfa)]).then((faces) => {
  for (const face of faces) document.fonts.add(face);
  ready = true;
});
loading.catch(cancelRender);

export function useSignFonts() {
  const [loaded, setLoaded] = useState(ready),
    all = useFont() && loaded;
  useEffect(() => {
    let mounted = true;
    void loading.then(() => mounted && setLoaded(true));
    return () => void (mounted = false);
  }, []);
  // Hold the frame until the place itself has been drawn with them.
  useLayoutEffect(() => {
    if (all) return;
    const hold = delayRender('Loading the fonts for signs');
    return () => continueRender(hold);
  }, [all]);
  return all;
}
