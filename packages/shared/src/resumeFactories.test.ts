import { describe, expect, it, vi } from "vitest";

import { resumeConfiguration } from "./configuration";
import PdfResumeFactory from "./pdfResumeFactory";
import { Resume } from "./resume";
import { toResumeConfig } from "./resumeConfig";
import SvgResumeFactory from "./svgResumeFactory";

const sampleResume = new Resume({
  first_name: "Ada",
  last_name: "Lovelace",
  city_state: "London, UK",
  phone_number: { number: "555-0100", uri: "tel:+15550100" },
  email: { email: "ada@example.com", uri: "mailto:ada@example.com" },
  url: "https://example.com/resume",
  experience: [
    {
      title: "Analyst",
      company: "[Analytical Engine](https://example.com/engine) Lab",
      date_range: "1842 - 1843",
      location: "London",
      accomplishments: [
        "Authored the first [published algorithm](https://example.com/algo) for machine execution.",
      ],
    },
  ],
  education: [
    {
      institution: "University of London",
      credential: "Mathematics",
      url: "https://example.com/edu",
    },
  ],
  internet_presences: ["https://example.com/notes"],
  general_technologies: [],
});

const darkConfig = () =>
  toResumeConfig({
    foregroundColor: resumeConfiguration.darkForegroundColor,
    backgroundColor: resumeConfiguration.darkBackgroundColor,
    highlightColor: resumeConfiguration.darkHighlightColor,
  });

describe("SvgResumeFactory", () => {
  it("renders plain text and linked text with identical styling and exact element IDs", () => {
    const factory = new SvgResumeFactory(darkConfig(), sampleResume);
    const svg = factory.getResume();

    const firstName = svg.querySelector("#firstName");
    expect(firstName?.tagName).toBe("text");
    expect(firstName?.getAttribute("fill")).toBe("#DCDCDC");
    expect(firstName?.getAttribute("dominant-baseline")).toBe("middle");
    expect((firstName as SVGTextElement).style.whiteSpace).toBe("pre");
    expect(firstName?.getAttribute("class")).toBeNull();
    expect(firstName?.innerHTML).toBe("Ada");

    // Linked company chunk keeps the exact `positionCompanyName-0` ID (no `-0` line suffix)
    // and preserves `class="hoverable"` on the wrapped `<text>`.
    const companyLinks = svg.querySelectorAll(
      'a[href="https://example.com/engine"] > text#positionCompanyName-0',
    );
    expect(companyLinks).toHaveLength(1);
    const companyLinkText = companyLinks[0] as SVGTextElement;
    expect(companyLinkText.getAttribute("class")).toBe("hoverable");
    expect(companyLinkText.getAttribute("fill")).toBe("#DCDCDC");
    expect(companyLinkText.getAttribute("dominant-baseline")).toBe("middle");
    expect(companyLinkText.style.whiteSpace).toBe("pre");
    expect(companyLinkText.innerHTML).toBe("Analytical Engine");

    const plainCompanyChunks = [
      ...svg.querySelectorAll("text#positionCompanyName-0"),
    ].filter((el) => el.parentNode === svg);
    expect(plainCompanyChunks).toHaveLength(1);
    expect(plainCompanyChunks[0].innerHTML).toBe(" Lab");
    expect(plainCompanyChunks[0].getAttribute("class")).toBeNull();

    // Accomplishment chunks keep the line-indexed ID and link wrapping.
    const algoLink = svg.querySelector(
      'a[href="https://example.com/algo"] > text#positionAccomplishmentLine-0-0-0',
    );
    expect(algoLink?.getAttribute("class")).toBe("hoverable");
    expect(algoLink?.innerHTML).toBe("published algorithm");

    // Attribute order on linked text keeps `class` before `id`.
    expect(
      [...companyLinkText.attributes].map((attribute) => attribute.name),
    ).toEqual([
      "x",
      "y",
      "font-size",
      "font-family",
      "fill",
      "dominant-baseline",
      "style",
      "class",
      "id",
    ]);
  });

  it("supports CSS color variables and mobile single-column layout", () => {
    const varFactory = new SvgResumeFactory(
      darkConfig(),
      sampleResume,
      false,
      0,
      true,
    );
    const varSvg = varFactory.getResume();
    expect(varSvg.querySelector("#firstName")?.getAttribute("fill")).toBe(
      "var(--resume-foreground)",
    );
    expect(varSvg.querySelector("#lastName")?.getAttribute("fill")).toBe(
      "var(--resume-highlight)",
    );
    expect(
      (varSvg.querySelector("#leftPartition") as SVGRectElement).style.fill,
    ).toBe("var(--resume-background)");

    const mobileFactory = new SvgResumeFactory(
      darkConfig(),
      sampleResume,
      true,
      300,
    );
    const mobileSvg = mobileFactory.getResume();
    expect(mobileSvg.querySelector("#leftPartition")).toBeNull();
    expect(mobileSvg.querySelector("#verticalDivider")).toBeNull();
    expect(mobileSvg.querySelector("#positionHeader-0-0")).not.toBeNull();
    expect(mobileFactory.getContentHeight()).toBeGreaterThan(0);
  });
});

describe("PdfResumeFactory", () => {
  it("renders linked and unlinked text and produces a valid single-page PDF", () => {
    const factory = new PdfResumeFactory(darkConfig(), sampleResume);
    const doc = factory.getResume();
    const output = doc.output();

    expect(output.startsWith("%PDF-")).toBe(true);
    expect(output.match(/\/Type \/Page\b/g)?.length).toBe(1);
    expect(output).toContain("https://example.com/engine");
    expect(output).toContain("https://example.com/algo");
    expect(output).toContain("https://example.com/edu");
    expect(output).toContain("https://example.com/notes");
    expect(output).toContain("tel:+15550100");
    expect(output).toContain("mailto:ada@example.com");
  });

  it("invokes addText styling before creating each link annotation", () => {
    const calls: string[] = [];
    const factory = new PdfResumeFactory(darkConfig(), sampleResume);
    const doc = factory.getResume();
    const origSetFont = doc.setFont.bind(doc);
    const origText = doc.text.bind(doc);
    const origLink = doc.link.bind(doc);
    vi.spyOn(doc, "setFont").mockImplementation((...args) => {
      calls.push(`setFont:${args[0]}`);
      return origSetFont(...args);
    });
    vi.spyOn(doc, "text").mockImplementation((...args) => {
      calls.push(`text:${String(args[0])}`);
      return origText(...args);
    });
    vi.spyOn(doc, "link").mockImplementation((...args) => {
      calls.push(`link:${args[4].url}`);
      return origLink(...args);
    });

    (
      factory as unknown as {
        addTextWithLink: (
          x: number,
          y: number,
          fontSize: number,
          fontFamily: string,
          color: ReturnType<typeof darkConfig>["foregroundColor"],
          text: string,
          url: string,
        ) => void;
      }
    ).addTextWithLink(
      10,
      20,
      10,
      "Helvetica",
      darkConfig().foregroundColor,
      "LinkLabel",
      "https://example.com/test",
    );

    expect(calls).toEqual([
      "setFont:Helvetica",
      "text:LinkLabel",
      "link:https://example.com/test",
    ]);
  });
});
