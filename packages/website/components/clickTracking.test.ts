import { expect, test } from "bun:test";
import {
  applyOptOutSignal,
  OPT_OUT_SIGNALS,
  setupClickTrackingHarness,
} from "@a2f0/testing/clickTrackingHarness";

import { startClickTracking, trackingPage } from "./clickTracking";

const harness = setupClickTrackingHarness({
  originUrl: "https://a2f0.net/",
  responseStatus: 202,
});

test("only the production build on the exact apex origin starts tracking", async () => {
  for (const environment of ["test", "development"]) {
    Object.assign(process.env, { NODE_ENV: environment });
    expect(startClickTracking()).toBeUndefined();
  }
  Object.assign(process.env, { NODE_ENV: "production" });
  for (const origin of [
    "http://localhost:4003",
    "http://a2f0.net",
    "https://staging.a2f0.net",
    "https://resume.a2f0.net",
    "https://a2f0.net:444",
    "https://a2f0.net.example.com",
  ]) {
    window.location.href = origin;
    expect(startClickTracking()).toBeUndefined();
  }
  harness.click(document.body);
  await harness.flush();
  expect(harness.send).not.toHaveBeenCalled();
});

test("production overrides GPC and sends fixed site, environment, and safe routes", async () => {
  window.location.href = "https://a2f0.net/app/skyline?secret=value#private";
  harness.stop = startClickTracking();
  harness.click(document.body);
  await harness.flush();
  expect(harness.batch()).toMatchObject({
    site: "a2f0-net",
    environment: "production",
    events: [{ app: "website", page: "/app/skyline", target: "body" }],
  });
  expect(String(harness.send.mock.calls[0]?.[1]?.body)).not.toContain("secret");
});

test("shadow controls and unlabelled canvases inherit their nearest app boundary", async () => {
  const frame = document.createElement("div");
  frame.dataset.ctApp = "skyline";
  const host = document.createElement("div");
  frame.append(host);
  document.body.append(frame);
  const shadow = host.attachShadow({ mode: "open" });
  const control = document.createElement("button");
  control.dataset.ct = "skyline.wireframe";
  const canvas = document.createElement("canvas");
  shadow.append(control, canvas);

  harness.stop = startClickTracking();
  harness.click(control);
  harness.click(canvas);
  harness.click(document.body);
  await harness.flush();
  expect(harness.batch().events).toMatchObject([
    { app: "skyline", label: "skyline.wireframe", target: "button" },
    { app: "skyline", label: null, target: "canvas" },
    { app: "website", label: null, target: "body" },
  ]);
});

test.each([...OPT_OUT_SIGNALS])(
  "%s opt-out still blocks tracking with the GPC override",
  async (signal) => {
    applyOptOutSignal(signal);
    harness.stop = startClickTracking();
    harness.click(document.body);
    await harness.flush();
    expect(harness.send).not.toHaveBeenCalled();
  },
);

test("form fields, explicit exclusions, and synthetic clicks stay excluded", async () => {
  const input = document.createElement("input");
  input.value = "private";
  const ignored = document.createElement("button");
  ignored.dataset.ctIgnore = "";
  document.body.append(input, ignored);
  harness.stop = startClickTracking();
  harness.click(input);
  harness.click(ignored);
  document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await harness.flush();
  expect(harness.send).not.toHaveBeenCalled();
});

test("a remount destroys old listeners and cleanup drops pending clicks", async () => {
  harness.stop = startClickTracking();
  harness.click(document.body);
  harness.stop?.();
  harness.stop = startClickTracking();
  harness.click(document.body);
  await harness.flush();
  expect(harness.batch().events).toHaveLength(1);
  harness.stop?.();
  harness.click(document.body);
  await harness.flush();
  expect(harness.send).toHaveBeenCalledTimes(1);
});

test("the page dimension allowlists static mini-app paths", () => {
  for (const app of ["resume", "ascii-art", "skyline", "dnbm", "dnbm-player"]) {
    expect(trackingPage(`/app/${app}`)).toBe(`/app/${app}`);
    expect(trackingPage(`/app/${app}/`)).toBe(`/app/${app}`);
  }
  for (const path of ["/", "/private", "/app/unknown", "/app/dnbm/my-song"]) {
    expect(trackingPage(path)).toBe("/");
  }
});
