// Kleine Helfer für die Spiel-Schleife.
//
// retainInPlace filtert ein Array an Ort und Stelle, statt wie
// Array.filter jedes Mal ein neues Array zu erzeugen. Das spart
// im laufenden Spiel (Plattformen, Sterne, Items, Gegner werden
// jeden Frame aufgeräumt) Speicher und Arbeit für den Garbage
// Collector. Reihenfolge und Objekte bleiben unverändert.

export function retainInPlace<T>(items: T[], keep: (item: T) => boolean): T[] {
  let write = 0;
  for (let read = 0; read < items.length; read++) {
    const item = items[read];
    if (item !== undefined && keep(item)) {
      items[write] = item;
      write++;
    }
  }
  items.length = write;
  return items;
}
