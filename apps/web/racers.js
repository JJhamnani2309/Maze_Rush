// Hand-drawn visor sprites share a 64px frame and a centered anchor.
export const racers = [
  "Comet",
  "Mint",
  "Nova",
  "Bolt",
  "Iris",
  "Dash",
  "Orbit",
  "Splash",
];
export const faces = [
  "#ff644e",
  "#33efb1",
  "#ba76ff",
  "#ffcf2e",
  "#ff77bc",
  "#529dff",
  "#deff6a",
  "#4fe8ff",
].map((color, i) => {
  const crest = [
    "M8 26 4 4 24 16 M40 16 60 4 56 26",
    "M8 25 Q-2 1 22 8 L26 22 M38 22 42 8 Q66 1 56 25",
    "M12 26 12 2 28 16 M36 16 52 2 52 26",
    "M20 17 38 1 37 10 50 8 38 22",
    "M14 22 Q2 -5 20 4 L30 22 M34 22 44 4 Q62 -5 50 22",
    "M7 38 1 17 23 25 M41 25 63 17 57 38",
    "M18 17 14 6 20 5 26 18 M38 18 44 5 50 6 46 17",
    "M12 22 32 2 52 22",
  ][i];
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#fff" stroke-width="3" fill="' +
    color +
    '" stroke-linejoin="round"><path d="' +
    crest +
    '"/><rect x="6" y="12" width="52" height="47" rx="21"/></g><rect x="10" y="24" width="44" height="27" rx="13" fill="#100c2f"/><path d="M20 19h12" stroke="white" stroke-width="3" stroke-linecap="round"/><path d="M23 34v7m18-7v7" stroke="' +
    (i % 2 ? "#fffdab" : "#85ffed") +
    '" stroke-linecap="round" stroke-width="6"/></svg>';
  const image = new Image(128, 128);
  image.src = "data:image/svg+xml," + encodeURIComponent(svg);
  return image;
});
