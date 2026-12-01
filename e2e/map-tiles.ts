import type { Page } from "@playwright/test";

export async function stubMapTiles(page: Page) {
  await page.route("https://tile.openstreetmap.org/**", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#edf1ef"/><path d="M0 128H256M128 0V256" stroke="#fff" stroke-width="8"/></svg>',
  }));
  await page.route("https://tiles.openfreemap.org/**", (route) => {
    const style = new URL(route.request().url()).pathname.split("/").at(-1);
    return route.fulfill({ json: {
      version: 8,
      sources: {},
      layers: [{ id: "background", type: "background", paint: { "background-color": style === "dark" ? "#202b38" : style === "liberty" ? "#e2ebde" : "#f0f1f3" } }],
    } });
  });
}
