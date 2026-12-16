# 🎲 Expected Value (EV) Math Trainer

Sharpen your decision-making and probability skills by practicing how to calculate **expected value (EV)**:
*is this game worth playing, and by how much?*

Every question is generated fresh from random numbers, so you learn the method instead of memorizing answers.
Perfect for:

- 📈 Aspiring traders and quants
- 🧮 Math students
- 🎮 Gamers and strategists
- 🧠 Anyone who wants to improve fast mental math

A sibling of **Mental Math Tricks Trainer** and **The Trading Game** (same look and controls).

---

## 🔗 Play Online Instantly

No downloads needed, just click to start:

👉 **[Play Now](https://raptor8600.github.io/Expected-Value-EV-Math-Trainer/)**
*(Best on desktop or tablet)*

Or open `index.html` in any browser. No install, no internet needed.

---

## 🎯 How to Play

1. Pick a **difficulty**, the **scenario types** you want, the number of **rounds** and a **hint mode**
2. Read the scenario (flip a coin, roll a die, spin a wheel, buy a raffle ticket or a mystery box...)
3. Type the **EV in dollars**, e.g. `1.25`, `-0.4`, `$2.50` or `(0.25)` for a loss
4. Answers are checked **to the cent**

> **Example:**
> _Pay $4 to play. 40% → win $12 · 30% → win $4 · otherwise → lose $6 more_
> EV = 40% × 12 + 30% × 4 − 30% × 6 − 4 = 4.8 + 1.2 − 1.8 − 4 = **$0.20**

EV = (chance × prize) for every outcome, added up, minus what you pay to play.
Prizes are what you receive; the cost is paid every time, win or lose.

---

## 🧩 Scenario types × difficulty

| Type | Easy (1 outcome, free) | Medium (2–3 outcomes + cost) | Hard (messy %, losses, averages) |
|---|---|---|---|
| 🪙 Coin flip | heads wins $X | heads/tails prizes, or $X per head on 2 coins | 2 coins (HH / TT / mixed), 3 coins all heads, with losses |
| 🎲 Dice | win on 1–3 faces | two prize tiers + cost | $k × the roll (average 3.5), doubles on 2 dice, win/lose faces |
| 🎡 Prize wheel | p% to win $X | two prizes + cost | N equal slices, or messy % with a jackpot |
| 🎟️ Raffle | 1 in N tickets | 1–2 prizes ÷ tickets sold − price | several tickets, 3 prizes, EV of all your tickets |
| 📦 Mystery box | p% to hold a $X item | 2–3 items + cost | 3–4 items, messy %, rare big item |
| ⚖️ Win or lose | p% to lose $X | win or "lose $Y more" | two wins + a loss, work out "the rest" % |

---

## 💡 Hints: numbers only, one step at a time

Each question has a hint panel that works the problem with its own numbers:

```
⚡ EV = 40% × 12 + 30% × 4 − 30% × 6 − 4
 1  100% − 40% − 30% = 30%            the rest
 2  40% × 12 → 40 × 12 = 480 → 4.8 ⟵⟵
 3  30% × 4 → 30 × 4 = 120 → 1.2 ⟵⟵
 4  30% × 6 → 30 × 6 = 180 → 1.8 ⟵⟵ → −1.8   loss
 5  4.8 + 1.2 − 1.8 = 4.2
 6  4.2 − 4 = 0.2                     pay
```

- **yellow** = the new number in this step · **blue `.` + ⟵** = the decimal point moved (1 arrow = 1 place) · ~~red~~ = zeros removed · purple tag = what the step is for
- Hint modes: *Always show*, *One step at a time* (press **H**), or *After I answer*
- The last step stays blurred until you answer (click it to peek)

## 🔁 Built for repetition

- **First miss** opens all the steps and gives you one more try for **half points**
- Smart feedback: *close* (within 1%), *forgot to subtract the cost*, or *wrong sign*
- **R** = same scenario type, new numbers · **Next** waits for you (no auto-advance timer)
- **End-of-session summary**: score, first-try %, average time, best streak, and your weakest types first, each with a **Drill 10 ▶** button
- Keys: **Enter** check / next · **H** next hint step · **A** all steps · **R** same type again · **S** reveal
- Sound effects for win & click (🔊 toggle)

## 📈 Progress (saved in your browser)

The main menu shows Quizlet-style progress for each scenario type: **Not started**, **Still learning**, **Almost there** or **Mastered**,
with your last 8 tries (bar height = difficulty, dark green = right but slow), accuracy, average time and a **Practice ▶** button.

Each type gets a **skill score** from its last 5–8 tries = accuracy × difficulty × speed:
a first-try right answer earns full points on Hard (Medium 78%, Easy 55%) within the target time
(Easy 15s · Medium 30s · Hard 50s), sliding to half points at 3× slower; wrong answers earn 0.
**Mastered** = skill 80%+ with the last 3 right. A **day streak** counts the days in a row you've played.

Progress is stored in the browser's `localStorage` (no account, nothing sent anywhere). It stays until you press
**↺ Reset progress** (asks to confirm first) or clear the site's data; private windows don't keep it.

---

## 📁 Files

- `ev.js`: the scenario generators, step-by-step hints and answer checking (pure logic, also runs in Node)
- `game.js`: the UI
- `index.html`, `style.css`, `click.mp3`, `success.mp3`

---

## 📥 Download Locally (Optional)

You can also download the game and run it offline:

### Option 1: ZIP

[📦 Download ZIP](https://github.com/raptor8600/Expected-Value-EV-Math-Trainer/archive/refs/heads/main.zip)

Unzip the folder and open `index.html` in your browser.

### Option 2: Clone via Git

```bash
git clone https://github.com/raptor8600/Expected-Value-EV-Math-Trainer.git
```
