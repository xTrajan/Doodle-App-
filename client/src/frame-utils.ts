/** Keep surviving entries in their original order without allocating a new array. */
export function retainInPlace<T>(items: T[], keep: (item: T) => boolean): void {
  let write = 0;
  for (let read = 0; read < items.length; read++) {
    const item = items[read];
    if (keep(item)) items[write++] = item;
  }
  items.length = write;
}
