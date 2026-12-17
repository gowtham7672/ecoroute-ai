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
    page.setDefaultTimeout(6000);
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
      for (const width of [320, 768, 1366]) {
        await page.setViewportSize({ width, height: 860 });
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
      await page.locator("summary").click();
      await click("Log out");
      await click("Confirm");
      await at("/login");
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
    await click("Nearby bins");
    await page.locator(".leaflet-marker-icon").first().waitFor();
    assert.equal(await page.locator(".leaflet-marker-icon").count(), 10);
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
    await page.getByRole("columnheader", { name: "Fill" }).waitFor();
    await page.locator("tbody tr").first().waitFor();
    assert.equal(await page.locator("tbody tr").count(), 10);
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
    await logout();
    await login(email, "worker");
    await page.getByText(/STAFF-1/).waitFor();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByLabel("Open navigation").click();
    await page.keyboard.press("Escape");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await go("/admin/users");
    await at("/403");
    assert.deepEqual(errors, []);
  } finally {
    server.close();
    await browser.close();
  }
}
