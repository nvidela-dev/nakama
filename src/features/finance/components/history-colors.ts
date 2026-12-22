// Neutral surfaces and controls inherit Nakama's palette. Only data series need
// distinct hues. Mix toward the theme's ink for contrast in both Day and Night.
const palette = [
  "#dd7032",
  "#8777da",
  "#119988",
  "#5795d6",
  "#cf537d",
  "#92a035",
  "#537493",
  "#cb9727",
  "#b55ac2",
  "#409db3",
  "#bc6464",
  "#849987",
];

// Keep the solar accent distinct from the dashed ink line on Night's pale palette.
export const spendingColor = "color-mix(in srgb, var(--color-solar) 55%, " + palette[0] + ")";

export function categoryColor(key: number) {
  const hue = palette[key] ?? "hsl(" + ((key * 137.5) % 360) + " 56% 52%)";
  return "color-mix(in srgb, " + hue + " 79%, var(--color-ink))";
}

export function categoryText(key: number) {
  return "color-mix(in srgb, " + categoryColor(key) + " 57%, var(--color-ink))";
}
