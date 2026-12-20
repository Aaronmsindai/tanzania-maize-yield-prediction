import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, resolveLocale } from "./config";
import { getMessages, messages } from "./messages";

describe("i18n preparation", () => {
  it("defaults to English", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(resolveLocale(undefined)).toBe("en");
    expect(resolveLocale("fr")).toBe("en");
  });

  it("includes Swahili for the first commercial release", () => {
    expect(resolveLocale("sw")).toBe("sw");
    expect(Object.keys(messages.sw).sort()).toEqual(
      Object.keys(messages.en).sort(),
    );
    expect(getMessages("sw").platformTitle).toBe("Usimamizi wa jukwaa");
  });
});
