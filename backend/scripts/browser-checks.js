import { createRequire } from "node:module";
import assert from "node:assert/strict";
export async function browserChecks(app, env, person) {
  assert.equal(env.FRONTEND_URL, "http://localhost:5198");
  assert.equal(env.PORT, 5098);
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const server = app.listen(env.PORT);
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    page.on("dialog", (d) => d.accept());
    const photo = {
      name: "test.png",
      mimeType: "image/png",
      buffer: await (
        await import("sharp")
      )
        .default({
          create: { width: 40, height: 40, channels: 3, background: "green" },
        })
        .png()
        .toBuffer(),
    };
    const upload = () => page.locator("input[type=file]").setInputFiles(photo);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const go = (path) =>
      page.goto(env.FRONTEND_URL + path, { waitUntil: "domcontentloaded" });
    const at = (path) => page.waitForURL(env.FRONTEND_URL + path);
    const click = (text) =>
      page.getByText(text, { exact: true }).first().click();
    const fill = async (fields) => {
      for (const [key, value] of Object.entries(fields))
        await page.locator('[name="' + key + '"]').fill(value);
    };
    async function widths() {
      if (process.env.TEST_AXE === "1") {
        await page.addScriptTag({
          path: createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
        });
        const issues = await page.evaluate(async () =>
          (
            await window.axe.run({
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            })
          ).violations.map((v) => [v.id, v.nodes.length, v.nodes[0].target]),
        );
        console.log(
          "Accessibility",
          new URL(page.url()).pathname,
          JSON.stringify(issues),
        );
      }
      for (const width of [320, 375, 768, 1024, 1366]) {
        await page.setViewportSize({ width, height: 860 });
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          page.url() + " overflow " + width,
        );
      }
    }
    const login = async (email, role, password = person.password) => {
      await fill({ email, password });
      await click("Log in");
      await at("/" + role + "/dashboard");
      await page.locator("h1").waitFor();
      await widths();
    };
    async function logout() {
      await page.getByLabel("Account menu").click();
      await click("Log out");
      await click("Confirm");
      await at("/login");
    }
    if (process.env.TEST_ANALYTICS === "1") {
      await go("/login");
      await login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
      await go("/admin/analytics");
      await page.getByText("60%", { exact: true }).first().waitFor();
      await page.locator(".leaflet-interactive").first().waitFor();
      await page.locator(".recharts-line").first().waitFor();
      if (process.env.TEST_CAPTURE)
        await page.screenshot({ path: process.env.TEST_CAPTURE });
      await page
        .getByText("View data table", { exact: true })
        .first()
        .press("Enter");
      await widths();
      await page
        .getByLabel("Reports and resolutions interval")
        .selectOption("weekly");
      await page
        .locator("select[name=wardId]")
        .selectOption({ label: "=Synthetic" });
      await click("Apply filters");
      await page.getByText("75%", { exact: true }).first().waitFor();
      const file = page.waitForEvent("download");
      await click("Export CSV");
      assert.match((await file).suggestedFilename(), /complaints\.csv/);
      await page.emulateMedia({ media: "print" });
      assert.equal(
        await page.getByText("Print", { exact: true }).isVisible(),
        false,
      );
      await page.emulateMedia({ media: "screen" });
      await page.locator("select[name=mode]").selectOption("demo");
      await page.locator("select[name=wardId]").selectOption("");
      await click("Apply filters");
      await page.getByText(/DEMONSTRATION · Includes simulation/).waitFor();
      await widths();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.env.TEST_RECYCLING === "1") {
      const adminLogin = () =>
        login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
      const detail = async (role) => {
        await go("/" + role + "/recycling");
        if (role === "admin") {
          await page.locator(".recharts-bar").first().waitFor();
          await fill({ search: "boxes" });
          await page.selectOption("[name=material]", "CARDBOARD");
          await click("Apply filters");
        }
        await widths();
        await click("View pickup #1");
        await page.getByText("Pickup location").waitFor();
        await widths();
      };
      const next = new Date(Date.now() + 2 * 86400000).toISOString();
      await go("/login");
      await login(person.email, "citizen");
      await go("/citizen/recycling");
      await page.getByRole("button", { name: "Cardboard" }).press("Enter");
      await page.locator("select[name=wardId]").selectOption({ index: 1 });
      await fill({
        title: "Simulated boxes",
        description: "Test only",
        estimatedKg: "12",
        preferredDate: next.slice(0, 10),
        address: "Test only",
        latitude: "17",
        longitude: "78",
      });
      await upload();
      await page.getByAltText("Preview 1").waitFor();
      await widths();
      await click("Submit listing");
      await page.getByText("Pickup location").waitFor();
      await click("Edit listing");
      await page.locator("select[name=wardId]").waitFor();
      await fill({ description: "Test pickup instructions" });
      await widths();
      await click("Save listing");
      await page
        .getByText("Test pickup instructions", { exact: true })
        .waitFor();
      await widths();
      await logout();
      await adminLogin();
      await detail("admin");
      await page.locator("[name=verifiedMaterial]").check();
      await click("Approve listing");
      await page.locator("select[name=workerId]").selectOption({
        label: "Test Worker 1 · P1 · Demo Ward 1 · AVAILABLE",
      });
      await fill({ scheduledAt: next.slice(0, 16) });
      await click("Schedule pickup");
      await page.getByText("Assigned", { exact: true }).first().waitFor();
      await logout();
      await login("pickup1@example.org", "worker");
      await detail("worker");
      await click("Start pickup");
      await upload();
      await click("Upload evidence");
      await page.getByAltText("Evidence photo").waitFor();
      await widths();
      await fill({ actualKg: "10.125", condition: "Dry" });
      await click("Mark collected");
      await page.getByText("My assigned pickups").waitFor();
      await logout();
      await adminLogin();
      await detail("admin");
      await page.locator("input[name=verified]").check();
      await click("Complete recycling request");
      await page.getByText("10.125 kg verified", { exact: true }).waitFor();
      await logout();
      await login(person.email, "citizen");
      await go("/citizen/recycling");
      await page.getByText("10.125 kg", { exact: true }).waitFor();
      await widths();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.env.TEST_ROUTES === "1") {
      await go("/login");
      await login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
      await go("/admin/routes");
      await page.getByText("Manage vehicles").press("Enter");
      await page.getByLabel("Registration number").waitFor();
      await widths();
      await page.getByText("Manage vehicles").press("Enter");
      await page.getByRole("checkbox", { name: /SIM-TRUCK/ }).check();
      await page.getByRole("checkbox", { name: /C1 ·/ }).check();
      await page
        .getByRole("button", { name: "Generate optimized routes" })
        .press("Enter");
      await page.locator(".leaflet-marker-icon").first().waitFor();
      await widths();
      await click("Assign routes");
      await click("Publish routes");
      await page.getByText("OPERATIONAL · PUBLISHED").waitFor();
      await logout();
      await login("worker1@example.org", "worker");
      await go("/worker/routes");
      await page.getByText("Task and evidence").waitFor();
      await widths();
      await click("Task and evidence");
      await page.waitForURL(/worker\/tasks\/\d+/);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.env.TEST_HOTSPOTS === "1") {
      await go("/login");
      await login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
      await go("/admin/hotspots");
      await page
        .getByRole("button", { name: "Generate analysis" })
        .press("Enter");
      await page.getByText("SIM-1", { exact: true }).waitFor();
      await page.locator(".leaflet-interactive").first().waitFor();
      await page.locator(".recharts-bar").first().waitFor();
      await widths();
      await go("/admin/priorities");
      await click("Recalculate all active complaints");
      await page
        .getByText(/Incomplete ·/)
        .first()
        .waitFor();
      await page.getByRole("button", { name: "SIM-1" }).press("Enter");
      await page.selectOption("[name=level]", "CRITICAL");
      await fill({ reason: "Simulated decision" });
      await click("Apply decision");
      await page.getByText(/Administrator priority · CRITICAL/).waitFor();
      await widths();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.env.TEST_OVERFLOW === "1") {
      await go("/login");
      await login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
      await go("/admin/overflow");
      await page.getByText(/MAE/).first().waitFor();
      await fill({ fill: "25" });
      await click("Save reading");
      await page.getByText("Manual reading saved.").waitFor();
      await page.getByText("Current fill · 25.0%").waitFor();
      await widths();
      await page.getByRole("button", { name: "Simulated scenario" }).focus();
      await page.keyboard.press("Enter");
      await page.getByText("Forecast all bins (10)").waitFor();
      await click("Forecast all bins (10)");
      await page.getByText(/10 of 10 bins forecast/).waitFor();
      await page.locator(".recharts-area").first().waitFor();
      await page
        .locator(".leaflet-interactive")
        .nth(9)
        .waitFor({ state: "attached" });
      await widths();
      await page.getByLabel("Filter by area").selectOption("MARKET");
      assert.equal(await page.locator("tbody tr").count(), 2);
      await click("Forecast selected bin");
      await page.getByText(/1 of 1 bins forecast/).waitFor();
      await go("/admin/workers");
      await click("Create worker");
      await fill({
        ...person,
        employeeCode: "OVERFLOW-TEST",
        confirm: person.password,
      });
      await page.locator("select").selectOption({ index: 1 });
      await page
        .locator("dialog")
        .getByRole("button", { name: "Create worker" })
        .click();
      await page.getByText(person.email.toLowerCase()).waitFor();
      await logout();
      await login(person.email, "worker");
      await go("/worker/readings");
      await fill({ fill: "31" });
      await click("Save reading");
      await page.getByText("Current fill · 31.0%").waitFor();
      await widths();
      assert.deepEqual(errors, []);
      return;
    }
    await go("/");
    await page.locator("h1").waitFor();
    await widths();
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement.tagName),
      "A",
    );
    await go("/admin/users");
    await at("/login");
    await click("Create a citizen account");
    await fill({ ...person, confirm: person.password });
    await click("Create citizen account");
    await at("/login");
    await login(person.email, "citizen");
    await page.reload();
    await click("Report waste");
    await fill({
      title: "Street cleanup",
      description: "Collection requested",
      address: "Test address",
      latitude: "17.4",
      longitude: "78.5",
    });
    await page.locator("[name=wardId]").selectOption({ index: 1 });
    await upload();
    await page.getByText("Remove photo 1").waitFor();
    await widths();
    await click("Submit Complaint");
    await page.getByText("Status timeline").waitFor();
    await page.locator('img[alt="Reported waste"]').waitFor();
    const detection = page.getByRole("button", { name: /1\. bottle · 75%/ });
    await detection.focus();
    await page.keyboard.press("Enter");
    assert.equal(await detection.getAttribute("aria-pressed"), "true");
    await click("Annotated photo");
    await page.locator('img[alt="Annotated waste detections"]').waitFor();
    await widths();
    await click("Nearby bins");
    await page.getByText(/No active municipal bins/).waitFor();
    assert.equal(await page.locator(".leaflet-marker-icon").count(), 0);
    await widths();
    await go("/admin/users");
    await at("/403");
    await go("/citizen/profile");
    await fill({ fullName: "Updated Citizen" });
    await click("Save changes");
    await page.getByText("Profile saved").waitFor();
    const next = person.password.slice(0, -2) + "XY";
    await fill({
      currentPassword: person.password,
      newPassword: next,
      confirm: next,
    });
    await click("Change password and sign out");
    await at("/login");
    await login(person.email, "citizen", next);
    await logout();
    await login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
    await go("/admin/ai-insights");
    await page.getByText("1 suspected dumping photo awaiting review").waitFor();
    await widths();
    await click("Users");
    await fill({ search: "Updated" });
    await page.locator("select[name=role]").selectOption("CITIZEN");
    await page.locator("select[name=isActive]").selectOption("true");
    await click("Search");
    await page.getByText("Updated Citizen").waitFor();
    await click("Details");
    await page.locator("dialog strong").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("select[name=isActive]").selectOption("");
    await click("Search");
    await page.getByText("Updated Citizen").waitFor();
    await widths();
    for (const action of ["Deactivate", "Activate"]) {
      await click(action);
      await click("Confirm");
    }
    await page.getByText("Deactivate", { exact: true }).waitFor();
    await click("Vehicles");
    await page.getByRole("columnheader", { name: "Registration" }).waitFor();
    await page.locator("tbody tr").first().waitFor();
    assert.equal(await page.locator("tbody tr").count(), 3);
    await widths();
    await click("Bins");
    const demoToggle = page.getByLabel("Show demonstration bins only");
    await demoToggle.check();
    await page.getByRole("columnheader", { name: "Fill" }).waitFor();
    await page.locator("tbody tr").first().waitFor();
    assert.equal(await page.locator("tbody tr").count(), 10);
    assert.equal(
      await page.getByText("Assign Worker", { exact: true }).count(),
      0,
    );
    await widths();
    await demoToggle.uncheck();
    await click("Create bin");
    await fill({
      code: "BIN-QA",
      name: "Collection point",
      capacity: "75",
      fill: "32",
      latitude: "17.4",
      longitude: "78.5",
    });
    await page.locator("dialog [name=wardId]").selectOption({ index: 1 });
    await click("Save bin");
    const testBin = page.locator("tbody tr").filter({ hasText: "BIN-QA" });
    await testBin.getByText("Edit").click();
    await fill({ fill: "54" });
    await click("Save bin");
    await testBin.getByText(/54%/).waitFor();
    await click("Workers");
    await click("Create worker");
    const email = "staff@example.org";
    await fill({
      ...person,
      email,
      employeeCode: "STAFF-1",
      confirm: person.password,
    });
    await page.locator("select").selectOption({ index: 1 });
    await page
      .locator("dialog")
      .getByRole("button", { name: "Create worker" })
      .click();
    await page.getByText(email).waitFor();
    await go("/admin/complaints");
    await click("View details");
    await fill({ note: "Disposable review" });
    await click("Save review");
    await page.getByText("Disposable review", { exact: true }).waitFor();
    await click("Verify complaint");
    await page.locator("[name=workerId]").selectOption({ index: 1 });
    await fill({
      scheduledAt: new Date(Date.now() + 172800000).toISOString().slice(0, 16),
    });
    await click("Assign Worker");
    await page.getByText("View assigned task").waitFor();
    await go("/admin/tasks");
    await page.getByLabel("Target type").selectOption("Active bin");
    await page.getByLabel("Collection target").selectOption({ index: 1 });
    await page.locator("[name=workerId]").selectOption({ index: 1 });
    await fill({
      scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    });
    await click("Assign Worker");
    await page.locator("tbody tr").nth(1).waitFor();
    await widths();
    await logout();
    await login(email, "worker");
    await page.getByText(/STAFF-1/).waitFor();
    await go("/worker/tasks");
    await page
      .locator("article")
      .filter({ hasText: "Street cleanup" })
      .getByText("View details")
      .click();
    await click("Start Collection");
    await upload();
    await click("Upload before photo");
    await page.getByText("Upload after photo").waitFor();
    await upload();
    await click("Upload after photo");
    await fill({ collectedWasteKg: "2.75" });
    await widths();
    await click("Complete Task");
    await page.getByText(/2.75 kg/).waitFor();
    await go("/worker/evidence");
    await page.locator('img[alt="after collection"]').waitFor();
    await widths();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByLabel("Open navigation").click();
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await go("/admin/users");
    await at("/403");
    await page.setViewportSize({ width: 1366, height: 860 });
    await go("/worker/history");
    await click("View details");
    await logout();
    await login(person.email, "citizen", next);
    await go("/citizen/nearby-bins");
    await page.getByText("BIN-QA").waitFor();
    await page.reload();
    await page.locator(".leaflet-marker-icon").first().waitFor();
    assert.equal(await page.locator(".leaflet-marker-icon").count(), 1);
    await widths();
    await go("/citizen/complaints");
    await click("View details");
    await page.getByText("RESOLVED", { exact: true }).first().waitFor();
    for (const stage of ["before", "after"])
      await page.locator('img[alt="' + stage + ' collection"]').waitFor();
    for (const latitude of ["16.4", "16.4004"]) {
      await go("/citizen/report-waste");
      await fill({
        title: "Matching cleanup",
        description: "Synthetic test report",
        address: "Test address",
        latitude,
        longitude: "78.5",
      });
      await page.locator("[name=wardId]").selectOption({ index: 1 });
      await upload();
      await page.getByText("Remove photo 1").waitFor();
      await click("Submit Complaint");
      await page.getByText("Status timeline").waitFor();
    }
    await logout();
    await login(process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD);
    await go("/admin/duplicates");
    await page.getByText("Hash distance 0 / 64").waitFor();
    await page.locator('img[alt="Matching photo B"]').waitFor();
    await page
      .locator(".leaflet-interactive")
      .nth(1)
      .waitFor({ state: "attached" });
    await widths();
    await page.getByRole("button", { name: "Confirm duplicate" }).focus();
    await page.keyboard.press("Enter");
    await page.getByText("No pending matches.").waitFor();
    await page.getByRole("button", { name: "Confirmed", exact: true }).click();
    await page.getByText("Hash distance 0 / 64").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    server.close();
    await browser.close();
  }
}
