import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
test("overview and responsive navigation", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Credential overview" }),
  ).toBeVisible();
  await expect(page.getByText("Credential activity")).toBeVisible();
  await expect(page.locator(".metric").first().locator("strong")).toHaveText(
    "150",
    { timeout: 45000 },
  );
  await page.screenshot({
    path: testInfo.outputPath("overview.png"),
    fullPage: true,
  });
  const a = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(a.violations).toEqual([]);
  await page.getByRole("button", { name: "Credentials", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Credentials", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Credential status" })
    .selectOption("3");
  await page
    .getByRole("columnheader", { name: "Credential" })
    .getByRole("button")
    .click();
  await expect(
    page.getByRole("columnheader", { name: "Credential" }),
  ).toHaveAttribute("aria-sort", "descending");
  await page
    .getByRole("columnheader", { name: "Credential" })
    .getByRole("button")
    .click();
  await expect(
    page.getByRole("columnheader", { name: "Credential" }),
  ).toHaveAttribute("aria-sort", "ascending");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Verify a credential" }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("mobile-verify.png"),
    fullPage: true,
  });
});
test("workspace routes render", async ({ page }) => {
  for (const [path, title] of [
    ["/issuers", "Issuer management"],
    ["/policies", "Resolver policies"],
    ["/activity", "Activity"],
    ["/contracts", "Contracts"],
    ["/settings", "Workspace settings"],
    ["/docs", "Integration guide"],
    ["/credentials/new", "Issue credential"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  }
});

test("public verification reads live lifecycle states", async ({ page }) => {
  test.skip(
    process.env.TEST_LIVE !== "1",
    "Requires a seeded local Anvil deployment",
  );
  const { createPublicClient, http, parseAbi } = await import("viem");
  const { foundry } = await import("viem/chains");
  const fs = await import("node:fs");
  const d = JSON.parse(fs.readFileSync("deployments/local.json", "utf8"));
  const abi = JSON.parse(
    fs.readFileSync("packages/contract-abis/src/resolver.json", "utf8"),
  );
  const client = createPublicClient({
    chain: foundry,
    transport: http("http://127.0.0.1:8545"),
  });
  const logs = await client.getLogs({
    address: d.eas,
    event: parseAbi([
      "event Attested(address indexed recipient,address indexed attester,bytes32 uid,bytes32 indexed schemaUID)",
    ])[0],
    fromBlock: BigInt(d.deploymentBlock),
    toBlock: "latest",
  });
  const seen = new Set<number>();
  for (const log of logs) {
    const uid = log.args.uid;
    if (!uid) continue;
    const status = Number(
      await client.readContract({
        address: d.resolver,
        abi,
        functionName: "getCredentialStatus",
        args: [uid],
      }),
    );
    if (![2, 3, 4].includes(status) || seen.has(status)) continue;
    seen.add(status);
    await page.goto("/verify?chain=31337&uid=" + uid);
    await expect(page.locator(".detail .badge")).toHaveText(
      ({ 2: "Valid", 3: "Expired", 4: "Revoked" } as Record<number, string>)[
        status
      ],
    );
    if (seen.size === 3) break;
  }
  expect(seen.size).toBe(3);
});

test("explorer filters are shareable and issuance validates input", async ({
  page,
}) => {
  await page.goto("/credentials?status=3");
  await expect(
    page.getByRole("combobox", { name: "Credential status" }),
  ).toHaveValue("3");
  await page
    .getByLabel("Credential type filter", { exact: true })
    .selectOption("Professional certification");
  await expect(page).toHaveURL(/type=Professional/);
  await page.reload();
  await expect(
    page.getByLabel("Credential type filter", { exact: true }),
  ).toHaveValue("Professional certification");
  await page.goto("/credentials/new");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter a valid address")).toBeVisible();
  await page
    .getByPlaceholder("0x…")
    .fill("0x1111111111111111111111111111111111111111");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Credential details" }),
  ).toBeVisible();
});
