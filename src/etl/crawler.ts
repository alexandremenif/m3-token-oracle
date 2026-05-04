import { chromium } from 'playwright';
import * as fs from 'fs-extra';
import * as path from 'path';

/**
 * M3 Token Oracle Crawler
 * 
 * This script harvests raw design token JSON data from the official Material 3 documentation.
 * It navigates to each component's spec page and extracts the 'design-system-data' attribute.
 */

async function crawl() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const baseUrl = 'https://m3.material.io';
  const componentsUrl = `${baseUrl}/components`;

  console.log(`[Discovery] Navigating to ${componentsUrl}...`);
  try {
    // Wait for Angular hydration by waiting for networkidle
    await page.goto(componentsUrl, { waitUntil: 'networkidle', timeout: 60000 });
  } catch (error: any) {
    console.error(`[Error] Failed to load components page: ${error.message}`);
    await browser.close();
    process.exit(1);
  }

  // Phase 1: Component Discovery
  console.log('[Discovery] Extracting component links from <mio-card> elements...');
  const componentLinks = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('mio-card'));
    return cards.map(card => {
      const anchor = card.querySelector('a');
      return anchor ? anchor.getAttribute('href') : null;
    }).filter(Boolean) as string[];
  });

  const absoluteUrls = Array.from(new Set(componentLinks.map(link => 
    link.startsWith('http') ? link : `${baseUrl}${link}`
  )));

  if (absoluteUrls.length === 0) {
    console.error('[Error] No component links found. Page structure might have changed.');
    await browser.close();
    process.exit(1);
  }

  console.log(`[Discovery] Found ${absoluteUrls.length} components.`);

  // Phase 2 & 3: Data Harvesting and Persistence
  const rawDataDir = path.join(process.cwd(), 'data', 'raw');
  await fs.ensureDir(rawDataDir);

  for (const url of absoluteUrls) {
    const componentName = url.split('/').filter(Boolean).pop() || 'unknown';
    const specUrl = `${url}/specs`;

    console.log(`[Harvesting] ${componentName}...`);

    try {
      await page.goto(specUrl, { waitUntil: 'networkidle', timeout: 30000 });

      // Wait for <token-viewer> element as per requirements
      try {
        await page.waitForSelector('token-viewer', { timeout: 15000 });
      } catch (e) {
        console.error(`[Skip] <token-viewer> not found for ${componentName} at ${specUrl}`);
        continue;
      }

      // Extraction: Get the value of the 'design-system-data' attribute
      const data = await page.getAttribute('token-viewer', 'design-system-data');

      if (!data) {
        console.error(`[Error] No design-system-data attribute found for ${componentName}.`);
        continue;
      }

      // Parse and save
      try {
        const jsonData = JSON.parse(data);
        const filePath = path.join(rawDataDir, `${componentName}.json`);
        await fs.writeJson(filePath, jsonData, { spaces: 2 });
        console.log(`[Harvesting] ${componentName}... done`);
      } catch (parseError: any) {
        console.error(`[Error] Failed to parse JSON for ${componentName}: ${parseError.message}`);
      }

    } catch (error: any) {
      console.error(`[Error] Failed to navigate to ${specUrl}: ${error.message}`);
    }
  }

  await browser.close();
  console.log('[Crawler] Execution finished.');
}

crawl().catch(err => {
  console.error('[Crawler] Fatal error:', err);
  process.exit(1);
});
