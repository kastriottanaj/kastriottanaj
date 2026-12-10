import manifest from "./home-images.json";

const pictures: Readonly<Record<string, { width: number; height: number; widths: number[] }>> =
  manifest;

/**
 * The <img> attributes for one of the homepage's photographs, by the file name it
 * has in src/assets/home/, without the extension. `npm run home:images` makes the
 * sizes. A name it never saw fails the build rather than shipping a broken picture.
 */
export function homeImage(name: string) {
  const picture = pictures[name];
  if (!picture) {
    throw new Error(
      `No homepage picture called "${name}". Put ${name}.webp in src/assets/home/ ` +
        `and run \`npm run home:images\`. There are: ${Object.keys(pictures).join(", ")}.`,
    );
  }

  const url = (width: number) => `/assets/home/${name}-${width}.webp`;
  return {
    src: url(picture.width),
    srcset: picture.widths.map((width) => `${url(width)} ${width}w`).join(", "),
    width: picture.width,
    height: picture.height,
  };
}
