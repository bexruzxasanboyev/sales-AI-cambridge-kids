import { describe, it, expect, vi } from "vitest";

// Trigger ning handleChange logikasini izolyatsiya qilib testlaymiz.
// React render emas — sof state transition logic.

function makeHandleChange(
  mode: "single" | "multi",
  selected: string[],
  onChange: (ids: string[]) => void,
  setOpen: (v: boolean) => void = () => {},
) {
  return (ids: string[]) => {
    if (mode === "single") {
      if (ids.length === 0) {
        onChange([]);
      } else {
        const last = ids[ids.length - 1];
        if (selected.length === 1 && selected[0] === last) {
          onChange([]);
        } else {
          onChange([last]);
        }
        setOpen(false);
      }
    } else {
      onChange(ids);
    }
  };
}

describe("ManagerDeptFilterTrigger — single mode", () => {
  it("bo'sh tanlovdan menejer tanlasa onChange faqat shu id ni jo'natadi", () => {
    const cb = vi.fn();
    const h = makeHandleChange("single", [], cb);
    h(["a"]);
    expect(cb).toHaveBeenCalledWith(["a"]);
  });

  it("bitta tanlovdan boshqa menejer tanlasa, eskini almashtiradi", () => {
    const cb = vi.fn();
    const h = makeHandleChange("single", ["a"], cb);
    h(["a", "b"]); // ManagerDeptFilter multi-select bo'lib qaytaradi
    expect(cb).toHaveBeenCalledWith(["b"]); // single mode → faqat oxirgi
  });

  it("hozirgi tanlovni qaytadan bossa, tanlashni bekor qiladi (toggle off)", () => {
    const cb = vi.fn();
    const h = makeHandleChange("single", ["a"], cb);
    h(["a"]); // takror tanladi
    expect(cb).toHaveBeenCalledWith([]);
  });

  it("popoverni yopadi tanlash paytida", () => {
    const setOpen = vi.fn();
    const h = makeHandleChange("single", [], () => {}, setOpen);
    h(["a"]);
    expect(setOpen).toHaveBeenCalledWith(false);
  });

  it("bo'sh massiv kelsa onChange bo'sh massiv jo'natadi", () => {
    const cb = vi.fn();
    const h = makeHandleChange("single", ["a"], cb);
    h([]);
    expect(cb).toHaveBeenCalledWith([]);
  });
});

describe("ManagerDeptFilterTrigger — multi mode", () => {
  it("kelgan ids ni o'zgarishsiz onChange ga uzatadi", () => {
    const cb = vi.fn();
    const h = makeHandleChange("multi", ["a"], cb);
    h(["a", "b", "c"]);
    expect(cb).toHaveBeenCalledWith(["a", "b", "c"]);
  });

  it("popoverni yopmaydi multi mode da", () => {
    const setOpen = vi.fn();
    const h = makeHandleChange("multi", [], () => {}, setOpen);
    h(["a", "b"]);
    expect(setOpen).not.toHaveBeenCalled();
  });
});
