const wellFormed = (value: string) => value.replace(/[\uD800-\uDFFF]/gu, "_");

export function truncateFilename(value: string, length: number) {
  return Array.from(wellFormed(value)).slice(0, length).join("");
}

export function normalizeFilename(value: string) {
  const clean = value.replace(/[\x00-\x1f\x7f/\\]/g, "_").trim();
  const extension = clean.match(/(\.[A-Za-z0-9]{1,10})$/)?.[1] ?? "";
  const stem = extension ? clean.slice(0, -extension.length) : clean;
  return truncateFilename(stem, 180 - extension.length) + extension;
}

export function encodeDownloadFilename(value: string) {
  return encodeURIComponent(wellFormed(value)).replace(
    /[!'()*]/g,
    (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase(),
  );
}
