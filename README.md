# 🌌 OA Player

**OA Player** is a premium, high-fidelity music player designed with a stunning **Glassmorphic UI**. 
Built for those who appreciate both exceptional sound quality and modern aesthetics, it offers a professional-grade audio experience with a sleek, translucent interface.


![OA Player](screenshots/main.png)

## 📸 Screenshots

| External Playlist | OA 3D Visualizer |
|:---:|:---:|
| ![External playlist](screenshots/external-playlist.png) | ![3D visualizer](screenshots/visualizer.png) |
| **DSP Presets** | **Equalizer** |
| ![DSP](screenshots/dsp.png) | ![Equalizer](screenshots/equalizer.png) |
| **Digital to Reel** | **OA Nature** |
| ![Digital to Reel](screenshots/digital-to-reel.png) | ![OA Nature](screenshots/oa-nature.png) |
| **Advanced Stereo** | **Settings** |
| ![Advanced stereo](screenshots/advanced-stereo.png) | ![Settings](screenshots/settings.png) |

## ✨ Key Features

### 🎨 Premium Design
- **Glassmorphic Interface**:  A beautiful, modern UI with smooth transitions and glass-like effects.
- **Dynamic Themes**: 		   Choose between **Dark** and **Light** modes to suit your workspace.
- **Customizable Appearance**: Adjust transparency levels and accent colors to make the player truly yours.

### 🎧 Advanced Audio Engine
- **High-Fidelity Playback**:  Supports a wide range of formats including MP3, WAV, OGG, FLAC, and more.

- **** Professional DSP ****: 

- **10/16/32 Band EQ.**:Fine-tune your audio with precision.

- **Bass Boost**:       Deep, punchy low-end enhancement.

- **Stereo Enhancer**:  Widens the soundstage for an immersive experience.

- **Natural Dynamics**: Intelligently expands or recovers the dynamic range of music that has been overly compressed (combating the "Loudness War" effect).
						Its goal is to restore "air," punch, and relief to transients (such as drum hits), 
						making the audio sound less flat, more organic, and closer to a live performance without drastically altering the overall volume.
						
- **Balance Control**:  Adjust the left/right audio distribution.

- **Sound Textures**:   Add vintage character with **Vinyl** and **Cassette** noise effects.

- **Engine Control**:   Configure output devices, sample rates, and latency modes for optimal performance.

- **Auto Gain Control**:Continuously modulates and levels the output volume in real-time.
						It analyzes the incoming signal to normalize audio levels across your library; 
						if a song is recorded too quietly, it smoothly raises the gain, and if a loud track plays, it attenuates it.
						This eliminates the need to manually adjust your volume knob between different tracks.
							 
- **Discrete Reverb**:  Simulates the acoustics of a real physical space in an extremely controlled and subtle manner.
						Rather than creating an exaggerated "cathedral echo" effect, it injects a light atmosphere, depth, and three-dimensionality into the sound. 
						This helps lift instruments and vocals out of a completely dry mix, enveloping the listener naturally.

- **High Exciter**:     Synthesizes and introduces subtle harmonic overtones into the high-frequency spectrum of the audio.
						Unlike a traditional equalizer that merely boosts existing treble, the High Exciter revitalizes dull or lower-quality audio files, 
						adding brightness, clarity, definition, and a crystalline sense of openness to the top end.

- **Limiter**:    		Acts as an absolute safety barrier at the final stage of the audio chain. 
						Its job is to strictly prevent the signal from exceeding 0 dB (the digital ceiling), 
						completely eliminating digital clipping and distortion. It ensures that even if the High Exciter or AGC push the signal hard,
						the output remains clean, safe for your ears, and free of artifacts.
						
- **Digital to Reel**:  Enjoy the Analog professional experience, classic 30/15ips Reel-to-Reel simulation.

- **Pitch Convert**:    From 440hz (Standard pitch) convert to 432hz (Cosmic Vibe/Old-school music experience).

- **OA Nature**:        Combine your favorite music with nature sounds to rest, meditate or sleep.

- **Clock**:            Features automatic voice announcements for the current time, programmable at 15, 30, or 60 minute intervals.
						Multi-language support included (English, Spanish, Portuguese, and Russian).         

- ** And more, check new updates....

### 🌐 Streaming & Discovery
- **Jamendo Integration**: Discover, search, and stream thousands of independent tracks directly within the app.
- **Audius Integration**: Discover, search, and stream music from Audius.
- **Web Radios**: 		   Built-in support for online radio stations. Add your own custom streams via URL (M3U, PLS).

### 🆕 New in Version 1.6.0
- **Four new OA 3D scenes**: Crystal, Vinyl Arena, Synthwave and City, next to the Default one. Pick them from the model list in the visualizer.
- **3D OA logo on the floor**: Turn it on in the visualizer settings. It works with every scene, can pulse with the bass, and has size and opacity controls.

| Crystal | Vinyl Arena |
|:---:|:---:|
| ![Crystal](screenshots/3d-crystal.png) | ![Vinyl Arena](screenshots/3d-vinyl-arena.png) |
| **Synthwave** | **City** |
| ![Synthwave](screenshots/3d-synthwave.png) | ![City](screenshots/3d-city.png) |

### Version 1.5.0
- **External Playlist Window**: Open the playlist in a separate, resizable window. Playlist tabs, names, tracks, playback state, and shuffle/repeat settings stay synchronized with the main player.
- **OA 3D Visualizer**: View audio-reactive 3D models and frequency bars in a separate window. Customize the scene, colors, camera, and animation, or switch to fullscreen.

### 🚀 Smart Functionality
- **Mini Player Mode**:    Switch to a compact **Mini App** view or hide the player to the **System Tray**.
- **Visual Feedback**:     Real-time **Waveform** and **OA 3D** visualizations of your music.
- **Playlist Management**: Organize music across synchronized playlist tabs, including the separate External Playlist window. Supports importing and exporting standard formats (M3U, M3U8, PLS, XSPF, AIMPPL4).
- **Metadata Extraction**: Automatically fetches artist info, album art, and technical file details (bitrate, sample rate, etc.).

## 📥 Installation

Download from the [releases page](https://github.com/deenbee/oa-player/releases).

| System | x64 | ARM64 |
|---|---|---|
| Windows (portable, no installation) | `.exe` | `.exe` |
| Linux AppImage | ✅ | ✅ |
| Linux .deb | ✅ | ✅ |
| Linux .snap | ✅ | ✅ |

Snap Store: https://snapcraft.io/oa-player

## 🧑‍💻 Build from source

Requires Node.js 20.

```bash
npm ci
npm run dev                  # development
npx tsc && npx vite build    # compile
npx electron-builder --linux AppImage deb --x64 --arm64
npx electron-builder --win portable --x64
```

Pushing a tag named `oa_player_*` runs the GitHub Actions build for every platform and creates a draft release.

## 🛠️ Built With
- **Framework**:   Electron
- **UI Logic**:    React + TypeScript
- **Styling**:     Vanilla CSS (Premium Glassmorphism)
- **Audio Logic**: Howler.js & Web Audio API
- **Metadata**:    Music-Metadata

## 📄 License

The source code of OA Player is open source under the [MIT License](LICENSE.txt). Audio, images, 3D models, icons and screenshots are excluded: see [ASSETS-LICENSE.md](ASSETS-LICENSE.md). Third-party services (Jamendo, Audius, radio stations) and their content keep their own terms.

## 👨‍💻 Author
**Danubio Rodriguez** (Softwalk Technologies)
- Website:   [https://github.com/deenbee/oa-player] 
- Youtube:   [https://www.youtube.com/@DanubioRodriguez]
- FreeMusic: [https://www.jamendo.com/artist/368880/danubio-rodriguez]

## $ Support the app:
https://www.paypal.com/paypalme/dnbstartrek

*Elevate your listening experience with OA Player.*
