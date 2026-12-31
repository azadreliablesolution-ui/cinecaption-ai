# CineCaption AI — Tutorial Screen Recordings

Place your real 1920x1080 (16:9) screen-recorded tutorial videos in this folder using the exact filenames below. Keep `.vtt` subtitle files next to each video for built-in **CC** captions inside the player.

| Chapter | Video Filename | Optional Subtitles (.vtt) | Target Length |
| --- | --- | --- | --- |
| 1. Getting Started | `01-getting-started.mp4` | `01-getting-started.vtt` | 2–3 min |
| 2. Upload Your Video | `02-upload-video.mp4` | `02-upload-video.vtt` | 2–3 min |
| 3. AI Captions | `03-ai-captions.mp4` | `03-ai-captions.vtt` | 3–4 min |
| 4. Caption Templates | `04-caption-templates.mp4` | `04-caption-templates.vtt` | 3–4 min |
| 5. Timeline Editing | `05-timeline-editing.mp4` | `05-timeline-editing.vtt` | 3–5 min |
| 6. Video Templates | `06-video-templates.mp4` | `06-video-templates.vtt` | 2–3 min |
| 7. Reel FX | `07-reel-fx.mp4` | `07-reel-fx.vtt` | 2–3 min |
| 8. AI B-Roll Studio | `08-ai-broll-studio.mp4` | `08-ai-broll-studio.vtt` | 4–5 min |
| 9. Export Your Video | `09-export-video.mp4` | `09-export-video.vtt` | 2–3 min |

## Recommended Recording & Export Settings

- **Resolution:** `1920x1080` Full HD (16:9 landscape)
- **Frame Rate:** `30 fps`
- **Container / Codec:** `.mp4` (`H.264` video + `AAC` stereo audio, `faststart` enabled)
- **Audio:** Clear Hindi/Hinglish voiceover normalized around `-14 LUFS`
- **Tip:** You can also generate `.vtt` subtitles directly using CineCaption AI's own Export modal!

## How to Activate Videos in the Tutorial Center

Once you add the video files (or upload them to a free/approved host such as YouTube Unlisted or Cloudflare R2 free tier), set `videoUrl` (and optional `subtitleUrl`) on each chapter inside `src/data/tutorialData.ts`:

```ts
videoUrl: '/tutorials/01-getting-started.mp4',
subtitleUrl: '/tutorials/01-getting-started.vtt',
```

If a file is hosted externally (for example, on your own CDN/object storage bucket), use the full `https://...` MP4 URL instead.

## Free / Low-Cost Storage Recommendations (No Paid Services Enabled)

1. **Local / App Bundle (`public/tutorials/`):** Free for short compressed tutorials (keep total size modest — compress with HandBrake/FFmpeg CRF 24–26 so each 3-min 1080p clip is ~15–35 MB).
2. **Cloudflare R2 (Free Tier):** 10 GB free storage and zero egress fees — ideal for 9 Full HD MP4 tutorials.
3. **YouTube (Unlisted):** Completely free unlimited 1080p streaming if you ever prefer embeds over direct MP4 files.
