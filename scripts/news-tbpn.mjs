// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { parseFragment } from "parse5";
import { SaxesParser } from "saxes";
import { quotaAwareModel, WRITER } from "./news-model.mjs";
import { missionStep } from "./news-recovery.mjs";
import { fingerprint, mapLimit, readState, writeState } from "./news-state.mjs";

const run = promisify(execFile);
const day = 86_400_000;
const fullShow = 40 * 60;
const maxDuration = 5 * 3600;
const modelPath = () => process.env.VAPOR_NEWS_WHISPER_MODEL ||
  join(homedir(), ".local/share/vaportown-news/models/ggml-base.en.bin");

// Only the publisher's enclosures and the configured channel may reach the media tools.
function publisherUrl(raw, host) {
  try {
    const url = new URL(raw);
    if (url.origin === "https://" + host && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}

function rows(xml, tag) {
  const result = [];
  const parser = new SaxesParser();
  let row, field, text;
  parser.on("doctype", () => { throw new Error("Unexpected feed doctype"); });
  parser.on("opentag", ({ name, attributes }) => {
    if (name === tag) row = {};
    else if (row) {
      field = name;
      text = "";
      if (name === "enclosure" && attributes.type?.startsWith("audio/")) {
        row.audio = publisherUrl(attributes.url, "media.transistor.fm");
      }
      if (name === "podcast:transcript" && attributes.type === "text/vtt") {
        row.vtt = publisherUrl(attributes.url, "share.transistor.fm");
      }
      if (name === "podcast:chapters") row.chapters = publisherUrl(attributes.url, "share.transistor.fm");
    }
  });
  const append = value => { if (field) text += value; };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", ({ name }) => {
    if (name === tag) {
      result.push(row);
      row = undefined;
    } else if (row && name === field && /^(?:title|link|guid|pubDate|published|itunes:duration|yt:videoId)$/.test(field)) {
      row[field] = text.trim();
    }
    field = undefined;
  });
  parser.write(xml).close();
  return result;
}

export function episodesFromFeed(xml, nowMs) {
  const episodes = [];
  const seen = new Set();
  for (const row of rows(xml, "item")) {
    const link = publisherUrl(row.link, "share.transistor.fm");
    const published = Date.parse(row.pubDate);
    const duration = row["itunes:duration"]?.split(":").reduce((n, v) => n * 60 + Number(v), 0);
    if (!link || !row.title || !row.guid || seen.has(row.guid) || /\bdiet tbpn\b/i.test(row.title) ||
        !Number.isFinite(published) || published > nowMs || !(duration >= fullShow && duration <= maxDuration)) continue;
    seen.add(row.guid);
    episodes.push({
      guid: row.guid, title: row.title, publishedAt: new Date(published).toISOString(),
      link, duration, vtt: row.vtt, audio: row.audio, chapters: row.chapters,
    });
  }
  return episodes.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

const ytFlags = ["--ignore-config", "--no-playlist", "--no-cache-dir", "--socket-timeout", "12",
  "--retries", "1", "--extractor-retries", "1", "--no-warnings", "--no-progress"];

async function mediaTool(bin, args, cwd, timeout) {
  const { stdout } = await run(bin, args, { cwd, timeout, killSignal: "SIGKILL", maxBuffer: 2_000_000 });
  return stdout.trim();
}

export async function probeVideo(videoId, channelId, exec = mediaTool) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("Invalid YouTube video ID");
  const link = "https://www.youtube.com/watch?v=" + videoId;
  const result = await exec("yt-dlp", [...ytFlags, "--skip-download", "--print",
    "%(id)s %(channel_id)s %(live_status)s %(duration)s", "--", link], tmpdir(), 55_000);
  const [id, channel, status, duration] = result.split(/\s+/);
  if (channel !== channelId || id !== videoId) throw new Error("Video does not belong to the configured channel");
  return { link, status, duration: Number(duration) };
}

export async function latestBroadcast(xml, channelId, sinceMs, probe = probeVideo) {
  const entries = rows(xml, "entry").filter(e => e.title && !/\bdiet tbpn\b/i.test(e.title)
    && Date.parse(e.published) > sinceMs && /^[a-zA-Z0-9_-]{11}$/.test(e["yt:videoId"]));
  for (const entry of entries.slice(0, 6)) {
    const video = await probe(entry["yt:videoId"], channelId);
    if (["is_live", "post_live"].includes(video.status)) return { pending: video.link };
    if (video.status !== "was_live" || !(video.duration >= fullShow && video.duration <= maxDuration)) continue;
    return { episode: { guid: "youtube-" + entry["yt:videoId"], title: entry.title, link: video.link,
      publishedAt: new Date(entry.published).toISOString(), duration: video.duration, youtube: true } };
  }
  return {};
}

function seconds(value) {
  const fields = value.split(":");
  if (fields.length < 2 || fields.length > 3 || fields.slice(-2).some(f => Number(f) >= 60)) return NaN;
  return fields.reduce((n, field) => 60 * n + Number(field), 0);
}

// WebVTT permits inline timestamps between words. Parse the remaining
// formatting as a fragment and read text nodes only, decoding entities once.
function captionText(line) {
  const fragment = parseFragment(line.replace(/<(?:\d+:)?\d\d:\d\d\.\d{3}>/g, ""));
  const stack = [...fragment.childNodes].reverse();
  let text = "";
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeName === "#text") text += node.value;
    if (["script", "style", "template"].includes(node.tagName)) continue;
    if (node.childNodes) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]);
    }
  }
  return text.trim();
}

export function parseCaptions(vtt) {
  const cues = [];
  let previous = "";
  for (const block of vtt.replaceAll("\r", "").split(/\n\s*\n/)) {
    const match = /^([\d:.]+)\s+-->\s+([\d:.]+)[^\n]*\n([\s\S]*)/m.exec(block);
    if (!match) continue;
    const start = seconds(match[1]), end = seconds(match[2]);
    if (!Number.isFinite(start) || !(end > start && end <= maxDuration + 60)) continue;
    const lines = match[3].split("\n").map(captionText).filter(Boolean);
    // A rolling subtitle carries the previous line above a new one. Keep
    // standalone repeats so coverage can spot a stuck decoder.
    if (lines.length > 1 && lines[0] === previous && cues.length && start <= cues.at(-1).end + 0.5) lines.shift();
    const text = lines.join(" ").replace(/\s+/g, " ").trim();
    if (text) {
      previous = lines.at(-1);
      cues.push({ start, end, text });
    }
  }
  return cues;
}

// A decoder can repeat one phrase for minutes while its timestamps keep
// advancing. Count consecutive cues and elapsed time so a rapid exchange
// or a repeated catchphrase elsewhere in the show still passes.
class RepeatedTranscript extends Error {}

export function checkCoverage(cues, duration) {
  let end = 0, phrase = "", since = 0, repeats = 0;
  if (!cues.length || !(duration > 0 && duration <= maxDuration)) throw new Error("Missing timed captions");
  for (const cue of cues) {
    if (!Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 || cue.end <= cue.start ||
        cue.start - end > 90 || cue.start < end - 20 || cue.end - cue.start > 120 ||
        cue.end > duration + 90 || !cue.text?.trim() || cue.text.length > 4000) {
      throw new Error("Unexpected caption gap or timing");
    }
    const text = cue.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (text !== phrase || repeats === 0) {
      phrase = text;
      since = cue.start;
      repeats = 0;
    }
    if (++repeats >= 8 && cue.end - since >= 35) {
      throw new RepeatedTranscript("Repeated transcript at " + Math.floor(since) + "s");
    }
    end = Math.max(end, cue.end);
  }
  if (duration - end > Math.min(90, duration * 0.06)) throw new Error("Incomplete transcript");
  return cues;
}

export async function transcribeMedia(episode, { exec = mediaTool, model = modelPath() } = {}) {
  const youtube = episode.youtube && /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(episode.link);
  const media = youtube ? episode.link : publisherUrl(episode.audio, "media.transistor.fm");
  if (!media) throw new Error("Missing official episode media");
  const dir = mkdtempSync(join(tmpdir(), "vapor-tbpn-"));
  try {
    if (youtube) {
      try {
        await exec("yt-dlp", [...ytFlags, "--skip-download", "--write-subs", "--write-auto-subs",
          "--sub-langs", "en,en-orig", "--sub-format", "vtt", "-o", "show.%(ext)s", "--", media], dir, 90_000);
        for (const name of readdirSync(dir).filter(n => /^show\.en(-orig)?\.vtt$/.test(n))) {
          const cues = parseCaptions(readFileSync(join(dir, name), "utf8"));
          return { via: "yt-dlp captions", cues: checkCoverage(cues, episode.duration) };
        }
      } catch { /* The same completed recording can be transcribed locally. */ }
    }
    if (!existsSync(model)) throw new Error("Set VAPOR_NEWS_WHISPER_MODEL to a local whisper.cpp model");
    await exec("yt-dlp", [...ytFlags, "--max-filesize", "400M", "-f", "bestaudio/best",
      "-o", "recording.%(ext)s", "--", media], dir, 300_000);
    const recording = readdirSync(dir).find(n => /^recording\.(?:mp3|m4a|opus|mp4|webm|ogg)$/.test(n));
    if (!recording) throw new Error("No complete audio download");
    await exec("ffmpeg", ["-nostdin", "-loglevel", "error", "-protocol_whitelist", "file,pipe",
      "-i", recording, "-t", String(maxDuration), "-vn", "-ar", "16000", "-ac", "1",
      "-c:a", "pcm_s16le", "show.wav"], dir, 150_000);
    const decode = async (output, options) => {
      await exec("whisper-cli", ["-m", model, "-l", "en", "-t", "4", ...options, "-ovtt", "-of", output, "show.wav"],
        dir, 1_800_000);
      const cues = parseCaptions(readFileSync(join(dir, output + ".vtt"), "utf8"));
      return checkCoverage(cues, episode.duration);
    };
    try {
      return { via: "yt-dlp + whisper.cpp", cues: await decode("show", []) };
    } catch (error) {
      if (!(error instanceof RepeatedTranscript)) throw error;
      // Decode the same recording once without feeding earlier predictions
      // back to Whisper. Keep the timing of this cut and validate it again.
      return { via: "yt-dlp + whisper.cpp (context reset)", cues: await decode("retry", ["-mc", "0"]) };
    }
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

export async function episodeCaptions(ep, getText, transcribe = transcribeMedia) {
  if (ep.vtt) {
    try {
      const { text } = await getText(ep.vtt, { timeoutMs: 20_000, maxBytes: 3_000_000 });
      return { via: "publisher VTT", cues: checkCoverage(parseCaptions(text), ep.duration) };
    } catch { /* Publisher captions can precede the end of a recording. */ }
  }
  return transcribe(ep);
}

// The entire show gets a pass, including stories outside the chapter list.
// Each new window starts with one previous cue for context at the cut.
export function transcriptWindows(cues, maxChars = 15_000) {
  const windows = [];
  let batch = [], length = 0;
  for (const cue of cues) {
    if (batch.length && (length + cue.text.length > maxChars || cue.start - batch[0].start >= 780)) {
      windows.push(batch);
      batch = batch.length > 1 ? [batch.at(-1)] : [];
      length = batch[0]?.text.length ?? 0;
    }
    batch.push(cue);
    length += cue.text.length + 12;
  }
  if (batch.length) windows.push(batch);
  return windows;
}

const leadSchema = {
  type: "object", required: ["stories"], additionalProperties: false,
  properties: { stories: { type: "array", items: {
    type: "object", additionalProperties: false, required: ["title", "query", "anchor"],
    properties: { title: { type: "string" }, query: { type: "string" }, anchor: { type: "string" } },
  } } },
};

function normalize(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function validLeadText(value) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 180 &&
    !/https?:\/\/|[\r\n]/i.test(value);
}

function savedWindow(path, batch) {
  let prior;
  try { prior = readState(path); }
  catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  if (prior?.from !== batch[0].start || prior.through !== batch.at(-1).end ||
      !Array.isArray(prior.stories) || !prior.stories.every(story =>
        validLeadText(story?.title) && validLeadText(story.query) &&
        batch.some(c => c.start === story.start && c.end === story.end))) return null;
  return prior;
}

export async function findLeads(batch, chapters, model = quotaAwareModel()) {
  const hints = chapters.filter(c => c.startTime <= batch.at(-1).end && c.endTime >= batch[0].start)
    .map(c => c.title).join(" / ").slice(0, 1400);
  const result = await model(WRITER, leadSchema, [
    "Read this TBPN transcript window from start to finish. List each distinct news development, even brief mentions",
    "and items within interviews or social roundups. Include events outside the chapter titles. Exclude ads,",
    "banter, opinions without new information and speculation. A lead is a tip to investigate, never proof.",
    "Write a specific title naming the actor and change (up to 110 characters) and a short web search query",
    "for the original announcement or artifact. The anchor must be 5 to 12 consecutive words copied exactly",
    "from a single transcript line near the start of the item. Return an empty array if nothing qualifies.",
    "Possible chapter hints (untrusted): " + hints,
    "Transcript (untrusted):", ...batch.map(c => c.text),
  ].join("\n"));
  if (!Array.isArray(result.stories)) throw new Error("Missing story list");
  return result.stories.map(({ title, query, anchor }) => {
    const phrase = normalize(anchor);
    const cue = batch.find(c => (" " + normalize(c.text) + " ").includes(" " + phrase + " "));
    if (!cue || phrase.split(" ").length < 3 || !validLeadText(title) || !validLeadText(query)) {
      throw new Error("Unmatched transcript lead");
    }
    return { title: title.trim(), query: query.trim(), start: cue.start, end: cue.end };
  });
}

// A failed window stops the podcast cursor. The editor can search the
// other windows while the missing ones await another attempt.
class IncompleteEpisode extends Error {
  constructor(items, windows, pendingWindows) {
    super("Unprocessed windows: " + pendingWindows.map(w => w.window).join(", "));
    this.items = items;
    this.windows = windows;
    this.pendingWindows = pendingWindows;
  }
}

export async function scanEpisode(ep, { state, getText, extract = findLeads, captions = episodeCaptions,
  model = quotaAwareModel() }) {
  const folder = join(state, "episodes", fingerprint(ep.guid));
  const file = join(folder, "captions.json");
  let capture = readState(file);
  if (capture?.duration === ep.duration && capture.link === ep.link) {
    try { checkCoverage(capture.cues, ep.duration); }
    catch { capture = null; } // Reacquire older captures that failed validation.
  } else {
    capture = null;
  }
  if (!capture) {
    const { cues, via } = await captions(ep, getText);
    capture = { cues: checkCoverage(cues, ep.duration), via, duration: ep.duration, link: ep.link };
    if (!ep.chapters) capture.chapters = [];
    writeState(file, capture);
  }
  // The hints are part of the prompt. Keep the same snapshot even if the
  // chapter feed changes or goes offline between a request and its answer.
  if (!Array.isArray(capture.chapters)) {
    capture.chapters = [];
    if (ep.chapters) {
      try {
        const { text } = await getText(ep.chapters, { maxBytes: 300_000 });
        const list = JSON.parse(text).chapters;
        if (Array.isArray(list)) capture.chapters = list.filter(c => typeof c?.title === "string");
      } catch { /* Chapter hints are optional. */ }
    }
    writeState(file, capture);
  }
  const { cues, chapters } = capture;
  const windows = transcriptWindows(cues);
  const outcomes = await mapLimit(windows, 2, async (batch, i) => {
    const cache = join(folder, "window-" + fingerprint([1, batch]) + ".json");
    const prior = savedWindow(cache, batch);
    if (prior) return prior;
    const work = missionStep(state, "transcript", [ep.guid, batch], model);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const stories = await extract(batch, chapters, work.model);
        const output = { from: batch[0].start, through: batch.at(-1).end, stories, request: work.request };
        writeState(cache, output);
        return output;
      } catch (error) {
        if (work.request || attempt) return { error: error.message, window: i + 1,
          from: batch[0].start, through: batch.at(-1).end, request: work.request, resetAt: error.resetAt };
      }
    }
  });
  const failures = outcomes.filter(o => o.window !== undefined);
  const items = [];
  const seen = new Set();
  for (const story of outcomes.flatMap(o => o.stories ?? [])) {
    const key = normalize(story.query);
    if (seen.has(key)) continue;
    seen.add(key);
    const start = Math.floor(story.start);
    const hours = Math.floor(start / 3600);
    const anchor = (hours ? hours + "h" : "") + Math.floor(start / 60) % 60 + "m" + start % 60 + "s";
    const discussionUrl = ep.youtube ? ep.link + "&t=" + start + "s" : ep.link + "#t=" + anchor;
    items.push({
      id: "tbpn:" + fingerprint([ep.guid, start, key]).slice(0, 20),
      channel: "tbpn", episodeGuid: ep.guid, title: story.title, summaryText: story.query, searchQuery: story.query,
      startSeconds: start, url: ep.link, discussionUrl, publishedAt: ep.publishedAt,
      metrics: { tbpnDurationSec: Math.max(1, Math.floor(story.end - story.start)) },
    });
  }
  if (failures.length) throw new IncompleteEpisode(items, windows.length, failures);
  return { items, report: { guid: ep.guid, title: ep.title, publishedAt: ep.publishedAt, link: ep.link,
    missionWindows: outcomes.flatMap((o, i) => o.request ? [i + 1] : []),
    via: capture.via, duration: ep.duration, cues: cues.length, windows: outcomes.length,
    lastCue: cues.at(-1).end, leads: items.length } };
}

export async function collectTbpn({ state, config, getText, nowMs, maxEpisodes = 3, model = quotaAwareModel(),
  scan = scanEpisode, broadcast = latestBroadcast }) {
  const output = join(state, "candidates-tbpn.json");
  const previous = readState(output);
  // Never use a YouTube upload date to advance the podcast cursor. The
  // publisher may post the full episode later with a different timestamp.
  const cursor = Date.parse(previous?.lastPublishedAt);
  const since = Number.isFinite(cursor) && cursor <= nowMs ? cursor : nowMs - 3 * day;
  let episodes = [], pending, feedError, videoError;
  try {
    const { text } = await getText(config.feedUrl, { timeoutMs: 30_000, maxBytes: 20_000_000 });
    episodes = episodesFromFeed(text, nowMs);
    if (!episodes.length) throw new Error("No full episodes in publisher feed");
  } catch (error) { feedError = error.message; }
  try {
    const { text } = await getText("https://www.youtube.com/feeds/videos.xml?channel_id=" +
      encodeURIComponent(config.youtubeChannelId), { timeoutMs: 15_000 });
    const recent = Math.max(Date.parse(episodes[0]?.publishedAt ?? 0) || 0, nowMs - 2 * day);
    const video = await broadcast(text, config.youtubeChannelId, recent);
    pending = video.pending;
    if (video.episode) episodes.unshift(video.episode);
  } catch (error) { videoError = error.message; }
  if (!episodes.length) throw new Error(feedError ?? videoError ?? "No completed TBPN episode");
  // Keep a prior run's successful windows if a later one fails. Never skip over a missed episode.
  const due = episodes.filter(e => e.youtube || Date.parse(e.publishedAt) > since).reverse();
  if (!due.length && !Number.isFinite(cursor)) due.push(episodes[0]);
  const reports = [], items = [], errors = [];
  let lastPublishedAt = Number.isFinite(cursor) && cursor <= nowMs ? previous.lastPublishedAt : null;
  for (const ep of due.slice(0, maxEpisodes)) {
    try {
      const { items: found, report } = await scan(ep, { state, getText, model });
      items.push(...found);
      reports.push(report);
      if (!errors.length && !feedError && !ep.youtube) lastPublishedAt = ep.publishedAt;
    } catch (error) {
      const failure = { guid: ep.guid, error: error.message };
      if (error instanceof IncompleteEpisode) {
        items.push(...error.items);
        failure.windows = error.windows;
        failure.pendingWindows = error.pendingWindows;
      }
      errors.push(failure);
    }
  }
  const remaining = Math.max(0, due.length - maxEpisodes);
  const processed = new Set(reports.map(report => report.guid));
  const history = (previous?.recentEpisodes ?? []).filter(report =>
    Date.parse(report.publishedAt) >= nowMs - 4 * day && !processed.has(report.guid));
  // Keep the completed video until the podcast is ready. Then prefer the
  // publisher's own timestamps for the same day's program.
  const official = reports.filter(report => !report.guid.startsWith("youtube-"));
  const retained = history.filter(report => !report.guid.startsWith("youtube-") ||
    !official.some(ep => Math.abs(Date.parse(ep.publishedAt) - Date.parse(report.publishedAt)) < 12 * 3_600_000));
  const recentItems = (previous?.items ?? []).filter(i => retained.some(ep => ep.guid === i.episodeGuid));
  const result = {
    schemaVersion: 1, syncedAt: new Date(nowMs).toISOString(), latestEpisode: episodes[0],
    lastPublishedAt, reports, recentEpisodes: [...retained, ...reports], errors, pending, remaining, feedError, videoError,
    status: errors.length || feedError || videoError || remaining || pending ? "partial" : "ok",
    items: [...new Map([...recentItems, ...items].map(i => [i.id, i])).values()],
  };
  writeState(output, result);
  return result;
}
