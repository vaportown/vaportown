// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { lookup } from "node:dns";
import { get as http } from "node:http";
import { get as https } from "node:https";
import { BlockList, isIP } from "node:net";

const privateV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 3],
]) privateV4.addSubnet(network, prefix);

export function publicPage(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return ["https:", "http:"].includes(u.protocol) && !u.username && !u.password && !u.port &&
      u.hostname.includes(".") && !isIP(u.hostname) && !u.hostname.includes(":") &&
      !/\.(?:internal|local|localhost|home|lan|arpa)\.?$/i.test(u.hostname) && u.href.length <= 2048;
  } catch {
    return false;
  }
}

// Resolve once per connection, including each redirect. Only the checked public
// address is passed to the socket. Server name and certificate checks use the hostname.
function publicLookup(name, options, callback) {
  lookup(name, { family: 4 }, (err, ip) => {
    if (err) return callback(err);
    if (!isIP(ip) || privateV4.check(ip)) return callback(new Error("Non-public address"));
    callback(null, ip, 4);
  });
}

export async function fetchBytes(rawUrl, { timeoutMs = 12_000, maxBytes = 1_500_000, accept, truncate = false } = {}) {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(rawUrl);
  for (let hop = 0; hop < 6; hop++) {
    if (!publicPage(url)) throw new Error("Expected a public web page");
    const request = url.protocol === "https:" ? https : http;
    const response = await new Promise((resolve, reject) => {
      request(url, {
        signal, lookup: publicLookup, family: 4, agent: false,
        headers: { "user-agent": "vaportown-news/2.0 (+https://vapor.town/news)", accept: accept ?? "*/*",
          "accept-encoding": "identity" },
      }, resolve).once("error", reject);
    });
    const status = response.statusCode;
    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      url = new URL(response.headers.location, url);
      continue;
    }
    if (status < 200 || status > 299) {
      response.destroy();
      throw new Error("HTTP " + status + " from " + url.hostname);
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response) {
      if (size + chunk.length > maxBytes) {
        if (!truncate) throw new Error("Response exceeded limit on " + url.hostname);
        chunks.push(chunk.subarray(0, maxBytes - size));
        break;
      }
      chunks.push(chunk);
      size += chunk.length;
    }
    return { bytes: Buffer.concat(chunks), finalUrl: url.href };
  }
  throw new Error("Too many redirects");
}

export async function fetchBoundedText(url, options) {
  const { bytes, finalUrl } = await fetchBytes(url, options);
  return { text: bytes.toString("utf8"), finalUrl };
}
