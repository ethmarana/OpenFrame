# OpenFrame audio credits

## Roblox Reels

OpenFrame adapts code from [playlikemen/roblox-reels-skill](https://github.com/playlikemen/roblox-reels-skill/tree/fd5397d9f4dd28640caabd70c4ccf7bcf8c03047/skills/roblox-reels/scripts) at fd5397d9f4dd28640caabd70c4ccf7bcf8c03047. The frame and audio rates, breathing space and line workflow come from `tts.py`. The cue table, envelopes, oscillator sweeps and mix are TypeScript/JavaScript ports of `mix.py`. The caption layout, chunk scoring, palette, safe area and entrance animation adapt `captions.py`. OpenFrame replaces the fixed story, recorded assets and second recognition pass with a dynamic timeline, synthesized effects and Kokoro duration outputs. No upstream audio tracks, character assets or story text are included.

```
MIT License

Copyright (c) 2026 playlikemen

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
```

## Voice timing

OpenFrame uses the American English language module from [HeadTTS 2.0.0](https://github.com/met4citizen/HeadTTS) and adapts its duration indexing. The English voice packs and model are [timestamped Kokoro-82M](https://huggingface.co/met4citizen/Kokoro-82M-v1.0-ONNX-HeadTTS), distributed separately under [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). The app downloads the selected files to the user's local cache when narration is explicitly requested. No model binaries are distributed with OpenFrame.

```
MIT License

Copyright (c) 2025 Mika Suominen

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
```
