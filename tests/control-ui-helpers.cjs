async function openDisclosure(page, id) {
  const disclosure = page.locator(id);
  if (!await disclosure.evaluate(node => node.open)) await disclosure.locator(':scope > summary').click();
}

async function openRiderSheet(page) {
  if (await page.locator('#sidebar').getAttribute('aria-hidden') === 'true') {
    await page.locator('#panelToggle').click();
  }
}

module.exports = {openDisclosure, openRiderSheet};
