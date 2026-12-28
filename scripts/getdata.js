import * as fs from 'fs';

// GitHub sometimes answers a raw file request with a short-lived 5xx (503
// most often), which used to fail the whole build or test run. Retry those a
// few times with a short wait; any other error fails at once.
const TRIES = 3;
const WAIT_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function getData(url, local = false) {
  let fileLoc = url.replace('https://github.com/ScanGov/data/raw/refs/heads/main/', '');
  if (local && fs.existsSync('../data/' + fileLoc)) {
    return JSON.parse(fs.readFileSync('../data/' + fileLoc, 'utf8'));
  }

  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await fetch(url);
    } catch (error) {
      throw new Error(`Fetch error: ${error.message}`);
    }
    if (response.ok) {
      const json = await response.json();
      console.log('got ' + url);
      return json;
    }
    if (response.status >= 500 && attempt < TRIES) {
      console.warn(`getData: ${url} answered ${response.status}, try ${attempt} of ${TRIES}; trying again in ${(WAIT_MS * attempt) / 1000}s`);
      await sleep(WAIT_MS * attempt);
      continue;
    }
    throw new Error(`Fetch error: Response status: ${response.status}`);
  }
}
