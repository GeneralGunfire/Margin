/** Pictures are cropped square, shrunk to 256 px and kept as a small data URL on the profile. */
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;
const SIZE = 256;

export const AVATAR_ACCEPT = ".jpg,.jpeg,.png,.webp";

export async function avatarDataUrl(file: File): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Use a JPEG, PNG or WebP picture.");
  if (file.size > MAX_BYTES) throw new Error("That picture is larger than 2 MB. Choose a smaller one.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error("That file could not be read as a picture."));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    const g = c.getContext("2d");
    if (!g) throw new Error("This browser cannot resize pictures.");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    return c.toDataURL("image/jpeg", 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}
