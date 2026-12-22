const palette = [
  "#4cdec8",
  "#afabff",
  "#eeb467",
  "#72b5fa",
  "#f08aa4",
  "#c7d67e",
  "#95adcb",
  "#f49060",
  "#ac87ed",
  "#61cbea",
  "#ecc06c",
  "#ee85bf",
];
export function categoryColor(key: number) {
  return palette[key] ?? "hsl(" + ((key * 137.5) % 360) + " 68% 69%)";
}
