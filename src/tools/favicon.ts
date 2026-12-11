const eggIcons = import.meta.glob<string>('../assets/garage/confetti/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

/**
 * Pick a random Easter egg favicon without browser storage
 * @returns Nothing
 */
export function randomizeFavicon(): void {
  const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  const paths = Object.keys(eggIcons);
  if (!favicon || paths.length === 0) return;

  const selectedPath = paths[Math.floor(Math.random() * paths.length)];
  favicon.href = eggIcons[selectedPath];
}
