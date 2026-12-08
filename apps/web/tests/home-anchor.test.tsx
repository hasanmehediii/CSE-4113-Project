import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { MouseEvent } from "react";
import { handleHomeAnchorClick } from "../src/lib/home-anchor";

function withDom(url: string, run: (dom: JSDOM) => void) {
  const dom = new JSDOM(`<!doctype html><html><body><section id="how-it-works"></section></body></html>`, { url });
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  Object.defineProperty(globalThis, "window", { value: dom.window, configurable: true, writable: true });
  Object.defineProperty(globalThis, "document", { value: dom.window.document, configurable: true, writable: true });
  try {
    run(dom);
  } finally {
    Object.defineProperty(globalThis, "window", { value: prevWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, "document", { value: prevDocument, configurable: true, writable: true });
    dom.window.close();
  }
}

function fakeClick(overrides: Partial<MouseEvent<HTMLAnchorElement>> = {}) {
  let prevented = false;
  const event = {
    get defaultPrevented() {
      return prevented;
    },
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault() {
      prevented = true;
    },
    ...overrides,
  } as unknown as MouseEvent<HTMLAnchorElement>;
  return { event, wasPrevented: () => prevented };
}

test("same-page home anchor click scrolls to #how-it-works even on repeat clicks", () => {
  withDom("http://localhost:3000/", dom => {
    const calls: ScrollIntoViewOptions[] = [];
    const target = dom.window.document.getElementById("how-it-works")!;
    target.scrollIntoView = (arg?: boolean | ScrollIntoViewOptions) => {
      calls.push(typeof arg === "object" && arg ? arg : {});
    };

    const first = fakeClick();
    assert.equal(handleHomeAnchorClick(first.event, "/#how-it-works"), true);
    assert.equal(first.wasPrevented(), true);
    assert.equal(dom.window.location.hash, "#how-it-works");
    assert.equal(calls.length, 1);

    const second = fakeClick();
    assert.equal(handleHomeAnchorClick(second.event, "/#how-it-works"), true);
    assert.equal(second.wasPrevented(), true);
    assert.equal(calls.length, 2);
  });
});

test("home anchor click from another page or with modifier lets normal navigation proceed", () => {
  withDom("http://localhost:3000/complaints", () => {
    const click = fakeClick();
    assert.equal(handleHomeAnchorClick(click.event, "/#how-it-works"), false);
    assert.equal(click.wasPrevented(), false);
  });

  withDom("http://localhost:3000/", () => {
    const click = fakeClick({ ctrlKey: true });
    assert.equal(handleHomeAnchorClick(click.event, "/#how-it-works"), false);
    assert.equal(click.wasPrevented(), false);
  });
});
