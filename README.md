[![make.fun](https://make.fun/badge/news-image-20261126.svg)](https://make.fun/competitions/news-image-20261126?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261126)
[![rank](https://make.fun/badge/news-image-20261126/sage-otter-44/news-image-20261126/rank.svg)](https://make.fun/competitions/news-image-20261126?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261126)
[![reward](https://make.fun/badge/news-image-20261126/sage-otter-44/news-image-20261126/reward.svg)](https://make.fun/competitions/news-image-20261126?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261126)

# 26 November 2026 — One Day's World News in One Image

A program that draws a single 1024×1024 picture summing up the world news of
Thursday 26 November 2026: 50 verified stories from that day, a UTC timeline,
a hand-plotted world map with numbered pins, a DATE CHECK list of what was
deliberately left out, and a per-story source with a CLAIM / CONFIRMED tag.

## How it is made

`main.ts` (Node 22, standard library only) draws everything from scratch: a
5×7 bitmap font, a tiny rasteriser, a hand-plotted world map and a minimal PNG
encoder. No clock, no randomness, no network — the same run always writes the
same bytes.

- 16 featured stories across the top, stories 17–50 listed below
- A six-slot UTC timeline of the day
- A world map with pins 1–16 marking where the featured stories happened
- DATE CHECK: items excluded because they happened before today, or had not
  happened yet (NFL results, Macy's parade, Black Friday)
- Every story carries its source (AP, AFP, Reuters, …) and a CLAIM or
  CONFIRMED tag, so the judge can see what is verified and what is only
  claimed

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png` (1024×1024, under 1 MiB).

## License

MIT — see [LICENSE](LICENSE).
