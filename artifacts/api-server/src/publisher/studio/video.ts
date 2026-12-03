import { readFile, writeFile, copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { command, probe, decode, fontPath, registeredAsset, StudioError } from "./runtime";
import { produceImage } from "./image";
import { measureAudio } from "./audio";
import type { StudioRequest } from "./request";
/**
 * A registered, hash-checked, parcel-scoped video is the only accepted moving
 * source. Never accept a raw user path, remote URL or a guessed provider result.
 */
export async function prepareGameplaySource(request: StudioRequest, dir: string) {
  if (!request.videoAssetId) throw new StudioError("GAMEPLAY_VIDEO_ASSET_REQUIRED");
  const asset = await registeredAsset(request.videoAssetId, request.parcelId);
  const p = await probe(asset.file);
  const v = p.streams.find((s) => s.codec_type === "video");
  const duration = Number(p.format.duration);
  if (!v || v.codec_name !== "h264" || v.width < 320 || v.height < 568 ||
      v.height <= v.width || !Number.isFinite(duration) || duration < 3 || duration > 60)
    throw new StudioError("GAMEPLAY_VIDEO_SOURCE_INVALID");
  await decode(asset.file);
  await copyFile(asset.file, path.join(dir, "source-video.mp4"));
  await command("ffmpeg", [
    "-v", "error", "-nostdin", "-y",
    "-ss", String(Math.min(1, duration / 3)), "-i", "source-video.mp4",
    "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x0c0814,setsar=1",
    "-frames:v", "1", "image.png",
  ], dir);
  return {
    provider: "registered-gameplay-video",
    assetId: asset.id,
    sourceSha256: asset.sha256,
    rights: asset.rights,
    sourceDurationSeconds: duration,
    sourceDimensions: { width: v.width, height: v.height },
    imageDerivedFromVideo: true,
  };
}
export async function prepareShotSequence(request: StudioRequest, dir: string) {
  const ids = request.shotAssetIds!;
  const shots = [];
  const totalFrames = Math.ceil(request.durationSeconds * 30);
  for (const [i, assetId] of ids.entries()) {
    const work = path.join(dir, "shot-work");
    await mkdir(work);
    try {
      const provenance = await produceImage({ ...request, assetId, shotAssetIds: undefined }, work);
      const filename = "shot-" + i + ".mp4";
      const frames = Math.floor((i + 1) * totalFrames / ids.length) - Math.floor(i * totalFrames / ids.length);
      await command("ffmpeg", ["-v","error","-nostdin","-y","-loop","1","-framerate","30","-i",path.join(work,"image.png"),
        "-vf","zoompan=z='min(1+on*0.0005,1.08)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30,format=yuv420p,setsar=1",
        "-frames:v",String(frames),"-an","-c:v","libx264","-threads","2","-preset","fast",filename],dir);
      if (i === 0) await copyFile(path.join(work,"image.png"),path.join(dir,"image.png"));
      shots.push({ assetId, filename, frames, start: Math.floor(i * totalFrames / ids.length) / 30, end: Math.floor((i + 1) * totalFrames / ids.length) / 30, provenance });
    } finally { await rm(work,{recursive:true,force:true}); }
  }
  await writeFile(path.join(dir,"shot-timeline.json"), JSON.stringify({ fps: 30, shots }, null, 2) + "\n");
  await writeFile(path.join(dir,"shots.txt"),shots.map(s => "file '" + s.filename + "'").join("\n")+"\n");
  await command("ffmpeg",["-v","error","-nostdin","-y","-f","concat","-safe","1","-i","shots.txt","-c","copy","source-video.mp4"],dir);
  return { provider: "registered-shot-sequence", shots };
}
const stamp = (n: number, ass = false) => {
  const ms = Math.round(n * (ass ? 100 : 1000)),
    unit = ass ? 100 : 1000;
  return `${String(Math.floor(ms / (3600 * unit))).padStart(ass ? 1 : 2, "0")}:${String(Math.floor(ms / (60 * unit)) % 60).padStart(2, "0")}:${String(Math.floor(ms / unit) % 60).padStart(2, "0")}${ass ? "." : ","}${String(ms % unit).padStart(ass ? 2 : 3, "0")}`;
};
export function captionLines(text: string) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (word.length > 28) throw new StudioError("CAPTION_WORD_TOO_LONG");
    if (line && (line + " " + word).length > 28) {
      lines.push(line);
      line = word;
    } else line += (line ? " " : "") + word;
  }
  if (line) lines.push(line);
  if (lines.length > 3) throw new StudioError("CAPTION_TOO_LONG");
  return lines;
}
export async function produceVideo(
  request: StudioRequest,
  dir: string,
  audio: { segments: { caption: string; start: number; end: number }[] },
) {
  const captions = audio.segments.map((s, i) => ({
    ...s,
    end:
      i === audio.segments.length - 1
        ? Math.max(s.end, request.durationSeconds - 0.3)
        : s.end,
    lines: captionLines(s.caption),
  }));
  const ass =
    `[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 2\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,DejaVu Sans,58,&H00FFFFFF,&H00FFFFFF,&H00090812,&H80090812,-1,0,0,0,100,100,0,0,3,3,1,2,70,70,290,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` +
    captions
      .map(
        (s) =>
          `Dialogue: 0,${stamp(s.start, true)},${stamp(s.end, true)},Default,,0,0,0,,${s.lines.join("\\N")}`,
      )
      .join("\n") +
    "\n";
  await writeFile(path.join(dir, "captions.ass"), ass);
  await writeFile(
    path.join(dir, "captions.srt"),
    captions
      .map(
        (s, i) =>
          `${i + 1}\n${stamp(s.start)} --> ${stamp(s.end)}\n${s.lines.join("\n")}\n`,
      )
      .join("\n"),
  );
  // Machine-readable edit timeline for downstream creative review.
  // These are caption beats over a single visual source, not generated shots.
  await writeFile(path.join(dir, "storyboard.json"), JSON.stringify({
    version: 1,
    title: request.title,
    durationSeconds: request.durationSeconds,
    format: { width: 1080, height: 1920, fps: 30 },
    visualSource: request.shotAssetIds ? { kind: "registered-shot-sequence", assetIds: request.shotAssetIds, motion: "zoom-and-cut" } : request.videoAssetId
      ? { kind: "registered-video", assetId: request.videoAssetId, motion: "source-loop" }
      : { kind: "still-image", filename: "image.png", motion: "slow-zoom" },
    beats: captions.map((s, index) => ({
      index: index + 1, start: s.start, end: s.end, caption: s.caption,
    })),
    publicationApproved: false,
  }, null, 2) + "\n");
  await writeFile(path.join(dir, "title.txt"), request.title);
  const font = await fontPath();
  const movingSource = !!request.videoAssetId || !!request.shotAssetIds;
  const filter = `${movingSource
    ? "fps=30,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x0c0814,setsar=1"
    : "zoompan=z='min(max(zoom,pzoom)+0.00007,1.045)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30"},drawbox=x=0:y=130:w=iw:h=170:color=0x0c0814@0.92:t=fill,drawtext=fontfile='${font}':textfile=title.txt:expansion=none:fontcolor=white:fontsize=64:x=(w-text_w)/2:y=180,subtitles=captions.ass,format=yuv420p,setsar=1`;
  // Keep the legacy still-image path byte-for-byte equivalent in intent.
  /* replaced legacy filter */ 
  await command(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-y",
      ...(movingSource ? ["-stream_loop", "-1", "-i", "source-video.mp4"] : ["-loop", "1", "-framerate", "30", "-i", "image.png"]),
      "-i",
      "audio.wav",
      "-filter_threads",
      "1",
      "-vf",
      filter,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-t",
      String(request.durationSeconds),
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "20",
      "-threads",
      "2",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "30",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      "short.mp4",
    ],
    dir,
  );
  const file = path.join(dir, "short.mp4"),
    p = await probe(file),
    v = p.streams.find((s) => s.codec_type === "video"),
    a = p.streams.find((s) => s.codec_type === "audio");
  const duration = Number(p.format.duration);
  if (
    !v ||
    !a ||
    v.width !== 1080 ||
    v.height !== 1920 ||
    v.codec_name !== "h264" ||
    a.codec_name !== "aac" ||
    v.pix_fmt !== "yuv420p" ||
    v.r_frame_rate !== "30/1" ||
    Math.abs(duration - request.durationSeconds) > 0.1 ||
    Number(a.sample_rate) !== 48000 ||
    a.channels !== 2
  )
    throw new StudioError("MP4_FORMAT_VERIFICATION_FAILED");
  await decode(file);
  const loudness = await measureAudio(file);
  if (
    Math.abs(loudness.integratedLufs + 16) > 1 ||
    loudness.truePeakDbtp > -0.5
  )
    throw new StudioError("MP4_AUDIO_VERIFICATION_FAILED");
  await command(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-y",
      "-ss",
      String(Math.min(2, duration / 4)),
      "-i",
      "short.mp4",
      "-frames:v",
      "1",
      "-threads",
      "2",
      "poster.jpg",
    ],
    dir,
  );
  // Review evidence: sample the entire timeline, not just the poster.
  const columns = 4;
  const rows = Math.ceil(Math.ceil(duration) / columns);
  await command("ffmpeg", ["-v","error","-nostdin","-y","-i","short.mp4",
    "-vf", `fps=1:start_time=0,scale=180:320,tile=${columns}x${rows}:padding=4:margin=4`,
    "-frames:v","1","-threads","2","contact.jpg"], dir);
  await writeFile(path.join(dir,"motion-review.json"), JSON.stringify({
    version: 1, status: "awaiting-creative-review", contactSheet: "contact.jpg",
    sampleIntervalSeconds: 1, columns, rows,
    criteria: ["first-two-seconds","mobile-readability","motion-quality","visual-variety","audio-sync"],
    scores: null, publicationApproved: false,
    limitations: "Still frames cannot verify motion smoothness or audio synchronization."
  }, null, 2) + "\n");
  const frames = await command(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-i",
      "short.mp4",
      "-an",
      "-vf",
      "fps=1/4,scale=90:160",
      "-f",
      "framemd5",
      "-",
    ],
    dir,
  );
  const frameHashes = frames.stdout
    .split("\n")
    .filter((s) => s && !s.startsWith("#"))
    .map((s) => s.split(",").at(-1)?.trim());
  if (new Set(frameHashes).size < 2)
    throw new StudioError("VIDEO_ANIMATION_UNVERIFIED");
  // Caption changes alone cannot prove image animation. Measure a central
  // crop outside the title/caption regions and above codec noise.
  const motion = await command(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-i",
      "short.mp4",
      "-an",
      "-vf",
      "fps=1/4,crop=720:480:180:600,scale=180:120,tblend=all_mode=difference,signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=-",
      "-f",
      "null",
      "-",
    ],
    dir,
  );
  const imageMotion = Array.from(
    motion.stdout.matchAll(/lavfi.signalstats.YAVG=([\d.]+)/g),
    (m) => Number(m[1]),
  );
  if (
    imageMotion.filter((n) => n > 0.35).length <
      Math.min(2, imageMotion.length) ||
    imageMotion.length === 0
  )
    throw new StudioError(movingSource ? "GAMEPLAY_MOTION_NOT_VERIFIED" : "IMAGE_ZOOM_NOT_VERIFIED");
  return {
    verified: true,
    fullDecode: true,
    width: v.width,
    height: v.height,
    fps: 30,
    durationSeconds: duration,
    videoCodec: v.codec_name,
    pixelFormat: v.pix_fmt,
    audioCodec: a.codec_name,
    sampleRate: 48000,
    channels: a.channels,
    loudness,
    synchronizedCaptionCount: captions.length,
    subtitleTiming:
      "per-sentence measured TTS durations; no word-level alignment",
    animation: request.shotAssetIds ? "registered still images with zoom and hard cuts" : movingSource ? "verified source footage from the registered video asset" : "slow image zoom; no inferred character or gameplay animation",
    sourceKind: request.shotAssetIds ? "registered-shot-sequence" : movingSource ? "real-gameplay-video" : "still-image",
    distinctSampledFrames: new Set(frameHashes).size,
    imageMotionOutsideCaptions: imageMotion,
  };
}
