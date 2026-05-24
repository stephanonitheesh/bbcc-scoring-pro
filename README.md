# BBCC Scoring Pro 🏏

A state-of-the-art, premium Cricket Scoring Web Application built using Vanilla HTML5, CSS3, and JavaScript (ES6+). Optimized for mobile, tablet, and desktop screens, this application provides an immersive, reliable cockpit for BBCC scorers on the field.

---

## 🚀 How to Run Locally

You can launch and interact with the application using either of the following two simple options:

### Option A: Standard Web Server (Recommended)
This gives you a hot-reloading local development server:
1. Open your terminal in this directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open the displayed local URL (typically `http://localhost:5173`) in your browser.

### Option B: Zero-Install Direct Run
Since the application is a pure Vanilla SPA:
1. Double-click the `index.html` file in your file explorer to open it directly in any modern browser!

---

## ✨ Features & Architecture

- **State-of-the-Art Sporty Dark Theme**: Built with customized CSS variables, glassmorphism panel backdrops (`backdrop-filter`), pulsing striker indicators, and micro-animations for boundary scoring events.
- **Strict Cricket Scoring Rules**:
  - **Standard Runs**: Supports 0, 1, 2, 3, 4, and 6 runs with active strike rotations (odd runs rotate strike).
  - **Wides (Wd)**: Wide balls grant +1 extra run, do not count as legal deliveries, and support tracking of additional runs ran (which rotates strike on odd runs).
  - **No Balls (Nb)**: No balls grant +1 extra run, do not count as legal deliveries, and credit runs hit off the bat directly to the batsman's individual score.
  - **Byes & Leg Byes (B/Lb)**: Count as legal deliveries and balls faced by batsmen, but runs are credited to team extras and not against the bowler.
- **Fail-Safe Undo Stack**: A state snapshot history stack that stores up to 50 historical steps. If you make a mistake (highly common during rapid scoring), simply tap **"Undo Ball"** to safely roll back the entire match state!
- **Accidental Refresh Recovery**: The entire state automatically serializes to `localStorage` on every ball. If you accidentally close your tab or refresh the page, the match state is immediately recovered without data loss.
- **Dynamic Tab Views**:
  - **Scoring Console**: Interactive keypad with large touch targets, active striker/non-striker indicators, and manual strike swap or player renames.
  - **Full Scorecard**: Dynamically compiled, responsive, real-time scorecard displaying detailed batting averages (Runs, Balls, 4s, 6s, SR), custom bowling analytics (Overs, Maidens, Runs, Wickets, Economy), and a visual **Fall of Wickets** timeline.
  - **Match Log**: Ball-by-ball chronological commentary of every single delivery bowled in the innings, along with historical completed over badges.

---

## 📂 Project Structure

```
cricket-scorer/
├── index.html     # Semantic SPA HTML structural layout
├── styles.css     # Glassmorphic sport design tokens and style rules
├── app.js         # Core cricket state engine & interactive bindings
├── package.json   # Node developer configurations for Vite
└── README.md      # Project developer guide (This file)
```

## 🛠️ Verification Checklist
- [x] Standard run inputs (1s, 2s, boundary 4s and 6s) rotate strike correctly on odd boundaries.
- [x] Automatic bowler selection prompt fires at the end of every completed over (6 legal balls).
- [x] Wicket modal allows selecting caught/runout dismissal types and registers the new incoming batsman name.
- [x] Undo action perfectly reverts run tallies, player scorecards, and historical commentary logs.
- [x] Page reloads recover the exact match state, including 2nd Innings run equations.
