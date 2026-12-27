# SkiRun

A snowboard drift game in the browser, built with three.js. One new track every day, out of ten.

## Run it

The game loads its files over HTTP, so open it through a small local server:

```
python -m http.server 5178
```

Then go to http://localhost:5178

## Controls

Arrow keys or WASD to ride, Space to drift, R to restart, C to change camera, Esc for the menu. On a phone, use the on-screen buttons.

## About this version

This repository holds the code and only the assets that are free to share. The snowboard and shop podium are original and built entirely in code. The racer (`assets/hero`) was made for this game from AI-generated pictures, turned into a 3D model with TRELLIS, then cleaned, repainted and rigged here. The full game also has other music and recorded sounds that can't be shared here. Those files are not included, so the browser console shows warnings for the missing files.

## Asset credits

All of these are CC0 (public domain):

- Trees, rocks and plants: [Quaternius](https://quaternius.com)
- Holiday props: [Kenney](https://kenney.nl)
- Snow texture and sky: [Poly Haven](https://polyhaven.com)

The page also loads three.js (MIT) from jsDelivr and fonts from Google Fonts.

## License

The code is under the [MIT License](LICENSE). The files in `assets/` were made by the creators listed above and are CC0. Four exceptions: the racer (`assets/hero`), the coin (`assets/coin`), the music and mountain sound (`assets/music`) and the shop pictures of the suits (`assets/shop`), all made for this game, are under the MIT License like the code, and the loading screen picture (`assets/ui/loading.webp`) belongs to the game and is not free to reuse.
