import { normals, type Field, type Film, type Normal, type Part } from "./data";

export function faceName(section: number, face: Normal, count: number) {
  const label =
    face === "-X"
      ? section === 1
        ? "Left end"
        : "Left ledge"
      : face === "+X"
        ? section === count
          ? "Right end"
          : "Right ledge"
        : { "-Y": "Bottom", "+Y": "Top", "-Z": "Back", "+Z": "Front" }[face];
  return section + " · " + label + " (" + face + ")";
}

export function exposed(parts: Part[], field: Field) {
  const masks = parts.map((p) => p.mask ?? field.profiles![p.profile].join(""));
  return masks.flatMap((mask, i) =>
    normals
      .filter((face) => {
        if (face[1] !== "X") return true;
        const other = masks[i + (face === "+X" ? 1 : -1)];
        return (
          !other || [...mask].some((v, n) => v === "1" && other[n] === "0")
        );
      })
      .map((face) => ({ section: i + 1, face })),
  );
}

// End conditions stay at the assembly ends. Side films follow the part.
// Carry a ledge film only when its two original neighbours still touch.
export function moveFilms(films: Film[], oldCount: number, sources: number[]) {
  return films.flatMap((f) => {
    if (f.face === "-X" && f.section === 1) return [f];
    if (f.face === "+X" && f.section === oldCount)
      return [{ ...f, section: sources.length }];
    const step = f.face === "+X" ? 1 : -1;
    return sources.flatMap((source, i) =>
      source === f.section &&
      (f.face[1] !== "X" || sources[i + step] === source + step)
        ? [{ ...f, section: i + 1 }]
        : [],
    );
  });
}
