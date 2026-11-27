export function isSafeImageSrc(src?: string): boolean {
  if (!src || typeof src !== 'string') return false;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)) {
    return true;
  }
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/.test(src)) {
    return true;
  }
  return false;
}
