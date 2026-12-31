import { expect, test } from "vitest";
import {
  active,
  display,
  si,
  form,
  makeCase,
  type Solver,
  type Field,
} from "./data";
test("Celsius round trip", () => {
  expect(display(273.15, "K")).toBe(0);
  expect(si(100, "K")).toBe(373.15);
  expect(display(si(-40, "K"), "K")).toBe(-40);
  expect(display(7, "Pa")).toBe(7);
});
test("conditional schema and required fields", () => {
  const h = { when: ["type", "film"], example: 1 } as Field;
  expect(active(h, { type: "fixed" })).toBe(false);
  const s = {
    id: "test",
    name: "Test",
    version: "1",
    discipline: "demo",
    example: "Demo",
    method: "demo",
    equations: "",
    assumptions: "",
    conventions: "",
    fields: { temp: { title: "T", group: "Test", unit: "K", example: 300 }, h },
  } as Solver;
  expect(makeCase(s, form(s)).inputs).toEqual({ temp: 300 });
  expect(() => makeCase(s, { temp: "" })).toThrow("T is required");
});
test("elastic modulus uses GPa on screen and Pa in saved data", () => {
  const s = {
    id: "elastic",
    fields: { young: { unit: "Pa", example: 200e9 } },
  } as unknown as Solver;
  expect(form(s).young).toBe(200);
  expect(makeCase(s, { young: "70.5" }).inputs.young).toBe(70.5e9);
});
