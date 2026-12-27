# Critical Line: portfolio outline

Bobi Krstev's portfolio is a walk up the Riemann zeta function. The scrollbar is the critical line, a section opens at each zero, and finishing the site makes the prime numbers appear.

**It must be coded in vanilla HTML, CSS and JavaScript.** No frameworks, no libraries, no build step.

## The idea

The Riemann hypothesis says every non-trivial zero of the zeta function lies on one vertical line in the complex plane. Levent Alpöge announced a proof on 20 November 2026, found with the AI system Claude and [checked in Lean](https://leanprover-community.github.io/blog/posts/riemann-hypothesis/). The site uses that line as its scrollbar: scrolling raises the height t, and the point ζ(½ + it) draws a looping curve across the screen.

Each time the curve passes exactly through zero, a room opens. Fifteen rooms sit at the first fifteen zeros, so the order and spacing of the page are decided by mathematics, not by a designer.

**The payoff:** every room visited adds that zero's wave to a line at the bottom of the screen. One wave looks like nothing. With all fifteen, the line peaks at or beside every prime up to 23. The visitor has rebuilt the primes by reading the portfolio.

## What the visitor sees

- **Left edge:** the critical line, with fifteen dots at the true heights of the zeros. This is the scrollbar.
- **Rest of the screen:** the curve, growing as the visitor scrolls. It starts at ζ(½) ≈ −1.46 and loops back through one point, zero, fifteen times.
- **Bottom edge:** the prime line, from x = 1.6 to 40. It starts flat and gains one wave per visited room. The quieter bumps at 4, 8 and 9 are correct, because powers of primes also show up, more faintly.
- **Start, t = 0:** the name "Bobi Krstev" and the word "scroll".

## The fifteen rooms

Each room has a short text and something to play with. The last seven are a machine learning wing with one story: fit a line, draw a boundary, learn by going downhill, stack it up, turn symbols into points, let them look at each other, and finally speak.

| # | Zero at t | Room | What the visitor does |
| --- | --- | --- | --- |
| 1 | 14.134725 | Calculus | Draws a curve and watches its area build up. The slope of the area is the height of the curve. The tangent can also ride the zeta curve. |
| 2 | 21.022040 | Real analysis | Adds terms of the zeta series and watches it fail to settle. Flips to alternating signs, picks an ε, and sees how many terms it takes. |
| 3 | 25.010858 | Linear algebra | Rolls random matrices and compares their eigenvalue gaps with the gaps between zeros. |
| 4 | 30.424876 | Abstract algebra | Turns and flips a square to fill its 8 × 8 table. Multiplies around a clock with a prime number of hours. |
| 5 | 32.935062 | Category theory | Makes a square commute, joins routes between the rooms, and sends each route to its length. |
| 6 | 37.586178 | Geometry | Inverts the scrollbar: 1/s bends the whole critical line into a circle. |
| 7 | 40.918719 | Algorithms | Races a prime sieve against trial division, with a live count of operations. |
| 8 | 43.327073 | Physics | Stirs ink, then runs time backwards. |
| 9 | 48.005151 | Linear regression | Drags points against squared and absolute error, then fits a line to primes and finds a slope near 1. |
| 10 | 49.773832 | Classification | Paints dots, switches models, lifts a ring into a bowl, and meets a trap about accuracy. |
| 11 | 52.970321 | Gradient descent | Drops three balls into fog, sets the step size, then lifts the fog. |
| 12 | 56.446248 | Neural networks | Trains a network on the curve, switches its neurons off, overfits on purpose, and steps through backpropagation. |
| 13 | 59.347044 | Embeddings | Explores the characters of the language model as points, and replays its training. |
| 14 | 60.831779 | Attention | Types a phrase and sees which earlier letters each letter looks at. |
| 15 | 65.112544 | A tiny language model | Lets a 13,212-parameter model continue a text, one character at a time. |

## Fluid transitions and the blow-up ending

- **Between rooms, the page is ink.** Leaving a room stirs its title and text into swirls. The swirl then runs in reverse and settles into the next room's text.
- **The cursor is an outside force.** It pushes the ink wherever it moves.
- **The ending is a singularity.** Past the fifteenth zero the flow spins faster and tighter until the whole site collapses into one point, exactly at the sixteenth. The point opens into the finished prime line, full screen, with each prime up to 23 labelled.
- **The last word** goes to the tiny model, which writes a new line on each visit.

The ending nods to two announcements from 2026 that a 3D fluid can blow up in finite time: OpenAI in September, with a smooth outside force ([simplified proof by Lei and Ren](https://arxiv.org/abs/2611.41379)), and Alpöge and Buckmaster in November, with no outside force. The site's version is a stylized 2D effect, not a simulation, and a small caption says so.

## Site-wide behaviour

- **One number is the whole state:** the address ends in `#t=14.1347`, so any moment on the curve can be shared.
- **Scroll spacing:** some zeros are only 1.5 apart, so the scroll is stretched to at least one and a half screens per gap. The t readout stays exact.
- **Keys:** the up and down arrows go to the previous and next room, `1` to `9` jump to the first nine, `?` lists everything. A drawing or slider with focus keeps the arrows for itself.
- **The lasso:** draw a box around a stretch of the scrollbar and the site counts the zeros inside by walking around the edge and counting how often ζ winds around zero.
- **Threads:** rooms that share an idea are linked by a faint ink thread, which is an ordinary link.
- **Loss line:** a thin line on the right edge of the machine learning rooms shows the loss of whatever is training.
- **Sound, on by default:** each visited room adds one tone, pitched by its zero. Most browsers hold it back until the first click, tap or key press.
- **Past the ending:** the curve continues to t = 100. Each further zero is computed as the visitor nears it and captioned "On the line. Proven by Alpöge, 2026." Then the line fades upwards.
- **Plain menu:** ordinary links to all rooms are always one click away.

## Look and feel

- **Colour:** near-black background, bone-white text. The curve's colour comes from the angle of ζ, so hue always means something.
- **Type:** a sharp serif for titles, a monospace for numbers and keys. The live value of t is always visible.
- **Motion:** still when the visitor is still. Only scrolling, dragging, training and the cursor move things.
- **Restraint:** no cards, no stock icons. The curve is the only decoration.

## Code

Native ES modules, Canvas 2D, raw WebGL2 for the ink, Web Audio for the tones, a Web Worker for the language model.

```
index.html        all fifteen rooms as real, readable HTML
style.css
js/main.js        scroll and hash to t, then draw
js/zeta.js        ζ in 100 terms, the zeros, and ζ off the line for the lasso
js/curve.js       the looping curve
js/primes.js      the wave line at the bottom
js/ink.js         stirring, unstirring, blow-up
js/rail.js        the critical line
js/keys.js        arrows, 1 to 9 and ?
js/lasso.js       counts zeros by winding
js/threads.js     links between rooms, drawn
js/loss.js        the loss line
js/ml/            matrix helpers, the language model, its worker and its training
js/rooms/*.js     one file per room, loaded when near
data/             five checkpoints, model.json, and the book it learned from
train.html        the training page, not linked and not published
```

- **Computing zeta:** Borwein's accelerated alternating series with 100 terms. The error stays below 10⁻¹² up to t = 100.
- **The prime line:** plot −Σ cos(γ · ln x) over the visited zeros γ.
- **The unmixing:** move particles along a known swirl, then play the same swirl backwards.
- **Fallbacks:** without WebGL2 the ink becomes a fade. With reduced motion on, rooms switch instantly. Without JavaScript all fifteen rooms are still readable.

## The language model

60 characters, up to 32 of them read at once, vectors of 32, one layer, one attention head, a hidden layer of 64. That is 13,212 parameters, or 52,848 bytes per checkpoint. It is trained on the site's own room texts and *Flatland* (Edwin A. Abbott, 1884, public domain).

To train it again, serve this folder (`python3 -m http.server`), open `train.html`, check the gradients, train, and save the six files into `data/`. If the characters, sizes or checkpoints change, `js/ml/model.js` and `js/ml/train.js` are the places to edit.

## Publishing

`deploy/publish.sh` copies the site to the folder Apache serves. No restart is needed.
