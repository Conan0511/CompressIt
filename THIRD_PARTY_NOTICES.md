# Third-Party Notices

CompressIt incorporates or builds upon the following open-source projects:

## 1. Open Quality Method (OQM)
- Repository: https://github.com/naveen-gunawardana/open-quality-method
- Files adapted: `src/lib/patcher/oqmPatch.ts` (from `website/src/lib/oqm/patch.ts`) and `src/lib/patcher/silentTail.ts` (from `website/src/lib/oqm/silentTail.ts`)
- License: MIT License
- Copyright (c) 2026 Open Quality Method contributors

## 2. tiktok-lossless-upload (Silent-Tail Reference)
- Repository: https://github.com/buwryme/tiktok-lossless-upload (commit `348c179f21eef1202d22faabf704b80d78f216ca`)
- Referenced via `src/lib/patcher/silentTail.ts`
- License: MIT License
- Copyright (c) 2026 miles

## 3. Mediabunny
- Repository: https://github.com/Vanilagy/mediabunny
- License: MPL-2.0 (loaded via npm dependency `mediabunny`)

## 4. FFmpeg.wasm
- Repository: https://github.com/ffmpegwasm/ffmpeg.wasm
- License: MIT (`@ffmpeg/ffmpeg`, `@ffmpeg/util`) / LGPL-2.1 (`@ffmpeg/core`)

## 5. Live Preview Sample Photograph
- Source: Wikimedia Commons — `File:Shinjuku_-_Shinjuku258.jpg` (`public/preview-hd.jpg`, `public/preview-low.jpg`)
- License: CC0 1.0 Universal (Public Domain Dedication — no copyright)

---

### MIT License Text (OQM & tiktok-lossless-upload)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
