import { describe, it, expect } from "vitest";

// ManagerDeptFilter ichidagi sof logikani test qilamiz —
// React render qilmasdan, sof JS xatti-harakatini tekshirish.

interface DeptManager {
  id: string;
  name: string;
}

interface DeptGroup {
  dept: { id: string; name: string };
  managers: DeptManager[];
}

// Komponent ichidagi toggleManager tepasini takrorlaymiz
function toggleManager(
  selected: string[],
  id: string,
): string[] {
  const set = new Set(selected);
  return set.has(id)
    ? selected.filter((x) => x !== id)
    : [...selected, id];
}

// toggleDept — bo'limdagi hammasini bir martada toggle
function toggleDept(selected: string[], group: DeptGroup): string[] {
  const set = new Set(selected);
  const ids = group.managers.map((m) => m.id);
  const allOn = ids.every((id) => set.has(id));
  if (allOn) {
    return selected.filter((x) => !ids.includes(x));
  }
  const merged = new Set(selected);
  for (const id of ids) merged.add(id);
  return [...merged];
}

// "Hammasini tanlash" — ko'rinib turgan barcha id'lar
function toggleAllVisible(
  selected: string[],
  visibleIds: string[],
): string[] {
  const set = new Set(selected);
  const allOn =
    visibleIds.length > 0 && visibleIds.every((id) => set.has(id));
  if (allOn) {
    const visibleSet = new Set(visibleIds);
    return selected.filter((id) => !visibleSet.has(id));
  }
  const merged = new Set(selected);
  for (const id of visibleIds) merged.add(id);
  return [...merged];
}

describe("ManagerDeptFilter — toggleManager", () => {
  it("yangi managerni ro'yxatga qo'shadi", () => {
    expect(toggleManager([], "a")).toEqual(["a"]);
    expect(toggleManager(["a"], "b")).toEqual(["a", "b"]);
  });

  it("mavjud managerni olib tashlaydi", () => {
    expect(toggleManager(["a", "b"], "a")).toEqual(["b"]);
    expect(toggleManager(["a"], "a")).toEqual([]);
  });

  it("multi-select: 5 ta menejerni tanlay oladi", () => {
    let s: string[] = [];
    for (const id of ["a", "b", "c", "d", "e"]) s = toggleManager(s, id);
    expect(s).toHaveLength(5);
    expect(s).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("ManagerDeptFilter — toggleDept (bo'lim hammasini toggle)", () => {
  const group: DeptGroup = {
    dept: { id: "d1", name: "Otdel Prodaja" },
    managers: [
      { id: "m1", name: "Aziza" },
      { id: "m2", name: "Xusnora" },
      { id: "m3", name: "Muslima" },
    ],
  };

  it("bo'lim bo'sh tanlovda barchasini qo'shadi", () => {
    const result = toggleDept([], group);
    expect(result).toEqual(["m1", "m2", "m3"]);
  });

  it("ba'zilari tanlangan bo'lsa, qolganlarini qo'shib chiqadi", () => {
    const result = toggleDept(["m1"], group);
    expect(result.sort()).toEqual(["m1", "m2", "m3"]);
  });

  it("hammasi tanlangan bo'lsa, hammasini olib tashlaydi", () => {
    const result = toggleDept(["m1", "m2", "m3"], group);
    expect(result).toEqual([]);
  });

  it("boshqa bo'limning manager'lariga ta'sir qilmaydi", () => {
    const result = toggleDept(["xx"], group);
    expect(result.sort()).toEqual(["m1", "m2", "m3", "xx"]);
  });
});

describe("ManagerDeptFilter — toggleAllVisible (qidiruv natijasi bo'yicha)", () => {
  it("ko'rinib turgan barchasini tanlaydi", () => {
    const result = toggleAllVisible([], ["a", "b", "c"]);
    expect(result.sort()).toEqual(["a", "b", "c"]);
  });

  it("ko'rinib turgan barchasi tanlangan bo'lsa, faqat shularni olib tashlaydi", () => {
    const result = toggleAllVisible(["a", "b", "c", "x"], ["a", "b", "c"]);
    expect(result).toEqual(["x"]);
  });

  it("ko'rinmaydigan tanlovlarni saqlaydi", () => {
    const result = toggleAllVisible(["a", "x"], ["a", "b", "c"]);
    expect(result.sort()).toEqual(["a", "b", "c", "x"]);
  });

  it("bo'sh visible list — hech narsa qilmaydi", () => {
    expect(toggleAllVisible(["a"], [])).toEqual(["a"]);
  });
});
