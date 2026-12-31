/** Borra lo que versiones anteriores del service worker guardaron de páginas
 *  privadas. Los archivos de la app no contienen datos de nadie y se quedan. */
export async function clearPrivateCache() {
  if (!("caches" in window)) return;
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => !name.includes("precache"))
      .map((name) => caches.delete(name)),
  );
}
