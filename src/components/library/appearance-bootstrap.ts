// Only appearance is cached. Item data, owner identity and credentials stay out.
export const appearanceCacheKey = 'personal-library:appearance:v1'
export type AppearanceSnapshot = {
  mode: 'light' | 'dark' | 'system'
  palette: string
  largeText: boolean
  reduceMotion: boolean
  highContrast: boolean
  lightStyles: Record<string, string>
}

// Keep these appearance fields aligned with the pre-paint bootstrap below.
export function applyAppearance(snapshot: AppearanceSnapshot) {
  const root = document.documentElement
  const dark =
    snapshot.mode === 'dark' ||
    (snapshot.mode !== 'light' &&
      matchMedia('(prefers-color-scheme: dark)').matches)
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  if (['sage', 'sand', 'slate'].includes(snapshot.palette))
    root.dataset.palette = snapshot.palette
  root.dataset.largeText = String(snapshot.largeText === true)
  root.dataset.reduceMotion = String(snapshot.reduceMotion === true)
  root.dataset.highContrast = String(snapshot.highContrast === true)
  for (const token of [
    'background',
    'foreground',
    'card',
    'card-foreground',
    'popover',
    'popover-foreground',
    'primary',
    'primary-foreground',
  ]) {
    root.style.removeProperty(`--${token}`)
    const value = snapshot.lightStyles?.[token]
    if (!dark && typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value))
      root.style.setProperty(`--${token}`, value)
  }
}

// A literal keeps the head script byte-identical in server and client builds.
// Serializing compiled functions with toString() differs across those builds.
export const appearanceScript = String.raw`(function () {
  var snapshot = { mode: 'system', palette: 'sage', lightStyles: {} };
  try {
    var cached = JSON.parse(localStorage.getItem('personal-library:appearance:v1') || 'null');
    if (cached && ['light', 'dark', 'system'].includes(cached.mode)) snapshot = cached;
  } catch (_) {}
  var root = document.documentElement;
  var dark = snapshot.mode === 'dark' || (snapshot.mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  if (['sage', 'sand', 'slate'].includes(snapshot.palette)) root.dataset.palette = snapshot.palette;
  root.dataset.largeText = String(snapshot.largeText === true);
  root.dataset.reduceMotion = String(snapshot.reduceMotion === true);
  root.dataset.highContrast = String(snapshot.highContrast === true);
  ['background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground', 'primary', 'primary-foreground'].forEach(function (token) {
    root.style.removeProperty('--' + token);
    var value = snapshot.lightStyles && snapshot.lightStyles[token];
    if (!dark && typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value)) root.style.setProperty('--' + token, value);
  });
})();`
