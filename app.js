/**
 * BBCC SCORING PRO - CORE APP ENGINE
 * Implements strict MCC cricket rules, responsive state binding,
 * undo state snapshots, and localStorage automatic recovery.
 */

class CricketScorerApp {
    constructor() {
        this.initializeState();
        this.domElements = {};
    }

    // --- STATE INITIALIZATION & MANAGEMENT ---
    initializeState() {
        this.state = {
            gameStatus: 'setup', // 'setup' | 'active' | 'ended'
            currentInningsIndex: 0, // 0 = 1st innings, 1 = 2nd innings
            oversLimit: 20,
            maxPlayers: 11,
            team1: { name: 'Green Valley CC', squad: [] },
            team2: { name: 'Riverside XI', squad: [] },
            innings: [
                this.createInningsObject('Green Valley CC', 'Riverside XI'),
                this.createInningsObject('Riverside XI', 'Green Valley CC')
            ],
            undoStack: []
        };
    }

    createInningsObject(battingTeam, bowlingTeam) {
        return {
            battingTeam: battingTeam,
            bowlingTeam: bowlingTeam,
            runs: 0,
            wickets: 0,
            ballsCount: 0, // Number of legal deliveries bowled
            extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
            battingPerformance: [], // list of {name, runs, balls, fours, sixes, status, dismissal}
            bowlingPerformance: [], // list of {name, balls, maidens, runs, wickets, currentOverRuns}
            fallOfWickets: [],      // list of {wicketNum, batsmanName, teamScore, overs}
            oversLog: [],           // completed overs: {overNum, bowlerName, runs, wickets, ballsLog}
            currentOver: {
                bowlerName: '',
                ballsLog: [],       // visual ticker list e.g. ["1", "•", "Wd", "6", "W"]
                runsConceded: 0,
                wicketsTaken: 0,
                legalBallsThisOver: 0,
                isMaidenEligible: true // True if no runs conceded off bat/wide/no-ball in this over
            },
            strikerName: '',
            nonStrikerName: '',
            currentBowlerName: ''
        };
    }

    // --- SNAPSHOT FOR UNDO STACK ---
    saveStateSnapshot() {
        // Deep copy state but limit stack size to 50 items for efficiency
        const serialized = JSON.stringify({
            gameStatus: this.state.gameStatus,
            currentInningsIndex: this.state.currentInningsIndex,
            oversLimit: this.state.oversLimit,
            maxPlayers: this.state.maxPlayers,
            team1: this.state.team1,
            team2: this.state.team2,
            innings: this.state.innings
        });
        
        this.state.undoStack.push(serialized);
        if (this.state.undoStack.length > 50) {
            this.state.undoStack.shift();
        }
        
        // Auto-save to LocalStorage
        this.persistToLocalStorage();
    }

    undoLastAction() {
        if (this.state.undoStack.length === 0) {
            this.showToast('No actions to undo!', 'warning');
            return;
        }

        const previousStateRaw = this.state.undoStack.pop();
        const prev = JSON.parse(previousStateRaw);

        this.state.gameStatus = prev.gameStatus;
        this.state.currentInningsIndex = prev.currentInningsIndex;
        this.state.oversLimit = prev.oversLimit;
        this.state.maxPlayers = prev.maxPlayers;
        this.state.team1 = prev.team1;
        this.state.team2 = prev.team2;
        this.state.innings = prev.innings;

        this.persistToLocalStorage();
        this.updateUI();
        this.showToast('Last delivery undone!', 'success');
    }

    persistToLocalStorage() {
        const stateToSave = {
            gameStatus: this.state.gameStatus,
            currentInningsIndex: this.state.currentInningsIndex,
            oversLimit: this.state.oversLimit,
            maxPlayers: this.state.maxPlayers,
            team1: this.state.team1,
            team2: this.state.team2,
            innings: this.state.innings,
            undoStack: this.state.undoStack
        };
        localStorage.setItem('bbcc_scorer_match_state_v1', JSON.stringify(stateToSave));
    }

    loadFromLocalStorage() {
        const saved = localStorage.getItem('bbcc_scorer_match_state_v1');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                this.state.gameStatus = parsed.gameStatus;
                this.state.currentInningsIndex = parsed.currentInningsIndex;
                this.state.oversLimit = parsed.oversLimit;
                this.state.maxPlayers = parsed.maxPlayers;
                this.state.team1 = parsed.team1;
                this.state.team2 = parsed.team2;
                this.state.innings = parsed.innings;
                this.state.undoStack = parsed.undoStack || [];
                return true;
            } catch (e) {
                console.error("Error loading local storage state: ", e);
                return false;
            }
        }
        return false;
    }

    // --- DOM BINDINGS & APPS START ---
    start() {
        this.cacheDOMElements();
        this.bindEvents();

        // Load existing game if available
        if (this.loadFromLocalStorage()) {
            if (this.state.gameStatus !== 'setup') {
                this.showView('match-view');
                this.updateUI();
                this.showToast('Restored ongoing match from local save!', 'success');
            } else {
                this.showView('setup-view');
            }
        } else {
            this.showView('setup-view');
        }
    }

    cacheDOMElements() {
        // Core panels
        this.domElements.setupView = document.getElementById('setup-view');
        this.domElements.matchView = document.getElementById('match-view');

        // Setup inputs
        this.domElements.setupForm = document.getElementById('match-setup-form');
        this.domElements.team1Input = document.getElementById('team1-name');
        this.domElements.team2Input = document.getElementById('team2-name');
        this.domElements.oversInput = document.getElementById('match-overs');
        this.domElements.playersInput = document.getElementById('max-players');
        this.domElements.team1Squad = document.getElementById('team1-squad');
        this.domElements.team2Squad = document.getElementById('team2-squad');

        // Nav info
        this.domElements.navTeamVs = document.getElementById('nav-team-vs');
        this.domElements.navOversBadge = document.getElementById('nav-overs-badge');

        // Scoreboard HUD elements
        this.domElements.hudBattingTeam = document.getElementById('hud-batting-team');
        this.domElements.hudInningsLabel = document.getElementById('hud-innings-label');
        this.domElements.hudRunsWickets = document.getElementById('hud-runs-wickets');
        this.domElements.hudOvers = document.getElementById('hud-overs');
        this.domElements.hudCrr = document.getElementById('hud-crr');
        this.domElements.hudRrrItem = document.getElementById('hud-rrr-item');
        this.domElements.hudRrr = document.getElementById('hud-rrr');
        this.domElements.hudChaseBar = document.getElementById('hud-chase-equation-bar');
        this.domElements.hudChaseText = document.getElementById('hud-chase-text');
        this.domElements.hudOverTicker = document.getElementById('hud-over-ticker');

        // Active Player names & scores
        this.domElements.b1Card = document.getElementById('card-batsman1');
        this.domElements.b1Name = document.getElementById('b1-name');
        this.domElements.b1Runs = document.getElementById('b1-runs');
        this.domElements.b1Balls = document.getElementById('b1-balls');
        this.domElements.b1Fours = document.getElementById('b1-fours');
        this.domElements.b1Sixes = document.getElementById('b1-sixes');
        this.domElements.b1Sr = document.getElementById('b1-sr');

        this.domElements.b2Card = document.getElementById('card-batsman2');
        this.domElements.b2Name = document.getElementById('b2-name');
        this.domElements.b2Runs = document.getElementById('b2-runs');
        this.domElements.b2Balls = document.getElementById('b2-balls');
        this.domElements.b2Fours = document.getElementById('b2-fours');
        this.domElements.b2Sixes = document.getElementById('b2-sixes');
        this.domElements.b2Sr = document.getElementById('b2-sr');

        this.domElements.bowlerCard = document.getElementById('card-bowler');
        this.domElements.bowlerName = document.getElementById('bowler-name');
        this.domElements.bowlerWickets = document.getElementById('bowler-wickets');
        this.domElements.bowlerOvers = document.getElementById('bowler-overs');
        this.domElements.bowlerMaidens = document.getElementById('bowler-maidens');
        this.domElements.bowlerRuns = document.getElementById('bowler-runs');
        this.domElements.bowlerEcon = document.getElementById('bowler-econ');

        // Modals
        this.domElements.wicketModal = document.getElementById('wicket-modal');
        this.domElements.bowlerModal = document.getElementById('bowler-modal');
        this.domElements.extrasModal = document.getElementById('extras-modal');
        this.domElements.inningsModal = document.getElementById('innings-modal');
        this.domElements.matchOverModal = document.getElementById('match-over-modal');
        this.domElements.renameModal = document.getElementById('rename-modal');
        this.domElements.retireModal = document.getElementById('retire-modal');
    }

    bindEvents() {
        // Setup Form submission
        this.domElements.setupForm.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleMatchSetup();
        });

        // Tab Switching
        const tabs = document.querySelectorAll('.workspace-tabs .tab-btn');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                
                const targetId = tab.getAttribute('data-target');
                document.querySelectorAll('.tab-panel').forEach(panel => {
                    panel.classList.remove('active');
                });
                document.getElementById(targetId).classList.add('active');
                
                // If Full Scorecard panel is activated, refresh content
                if (targetId === 'panel-scorecard') {
                    this.renderFullScorecard();
                } else if (targetId === 'panel-history') {
                    this.renderMatchLog();
                }
            });
        });

        // Runs Keypad buttons
        document.querySelectorAll('.runs-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const runs = parseInt(btn.getAttribute('data-runs'));
                this.handleRunsDelivery(runs);
            });
        });

        // Extras Action buttons
        document.getElementById('extra-wd-btn').addEventListener('click', () => this.openExtrasModal('Wide'));
        document.getElementById('extra-nb-btn').addEventListener('click', () => this.openExtrasModal('No Ball'));
        document.getElementById('extra-b-btn').addEventListener('click', () => this.openExtrasModal('Byes'));
        document.getElementById('extra-lb-btn').addEventListener('click', () => this.openExtrasModal('Leg Byes'));

        // Core buttons
        document.getElementById('event-wicket-btn').addEventListener('click', () => this.openWicketModal());
        document.getElementById('strike-swap-btn').addEventListener('click', () => this.handleStrikeSwapAction());
        document.getElementById('undo-btn').addEventListener('click', () => this.undoLastAction());
        document.getElementById('retire-btn').addEventListener('click', () => this.openRetireModal());
        document.getElementById('restart-match-btn').addEventListener('click', () => this.confirmRestartMatch());

        // Modal Forms
        document.getElementById('extras-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleExtrasSubmission();
        });
        document.getElementById('wicket-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleWicketSubmission();
        });
        document.getElementById('bowler-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleBowlerSubmission();
        });
        document.getElementById('rename-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleRenameSubmission();
        });
        document.getElementById('retire-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleRetireSubmission();
        });

        // Innings transitions
        document.getElementById('start-inn2-btn').addEventListener('click', () => {
            this.closeInningsModal();
            this.startSecondInnings();
        });

        // Match over summary buttons
        document.getElementById('summary-view-scorecard-btn').addEventListener('click', () => {
            this.closeModal(this.domElements.matchOverModal);
            document.getElementById('tab-scorecard').click();
        });
        document.getElementById('summary-new-game-btn').addEventListener('click', () => {
            this.closeModal(this.domElements.matchOverModal);
            this.confirmRestartMatch(false); // Quick reset without prompt
        });

        // Scorecard Innings Selector Toggle
        document.getElementById('scorecard-inn1-btn').addEventListener('click', (e) => {
            document.querySelectorAll('.toggle-inn-btn').forEach(btn => btn.classList.remove('active'));
            e.target.classList.add('active');
            this.renderFullScorecard(0);
        });
        document.getElementById('scorecard-inn2-btn').addEventListener('click', (e) => {
            document.querySelectorAll('.toggle-inn-btn').forEach(btn => btn.classList.remove('active'));
            e.target.classList.add('active');
            this.renderFullScorecard(1);
        });

        // Download and print action bindings
        document.getElementById('download-pdf-btn').addEventListener('click', () => {
            window.print();
        });
        document.getElementById('download-excel-btn').addEventListener('click', () => {
            this.exportToExcel();
        });
    }

    // --- GAME ROUTER VIEW SYSTEM ---
    showView(viewId) {
        this.domElements.setupView.classList.add('hidden');
        this.domElements.matchView.classList.add('hidden');

        if (viewId === 'setup-view') {
            this.domElements.setupView.classList.remove('hidden');
        } else if (viewId === 'match-view') {
            this.domElements.matchView.classList.remove('hidden');
        }
    }

    openModal(modalElement) {
        modalElement.classList.remove('hidden');
    }

    closeModal(modalElement) {
        modalElement.classList.add('hidden');
    }

    // --- MATCH INITIALIZATION & SETUP ---
    handleMatchSetup() {
        const team1Name = this.domElements.team1Input.value.trim() || 'Team A';
        const team2Name = this.domElements.team2Input.value.trim() || 'Team B';
        const overs = parseInt(this.domElements.oversInput.value) || 20;
        const maxPlayers = parseInt(this.domElements.playersInput.value) || 11;

        // Parse Squad Textareas (Split by line, trim, filter out empty lines)
        const parseSquad = (textareaVal) => {
            return textareaVal.split('\n')
                .map(line => line.trim())
                .filter(name => name.length > 0);
        };

        const squad1 = parseSquad(this.domElements.team1Squad.value);
        const squad2 = parseSquad(this.domElements.team2Squad.value);

        // Setup state
        this.state.gameStatus = 'active';
        this.state.currentInningsIndex = 0;
        this.state.oversLimit = overs;
        this.state.maxPlayers = maxPlayers;
        this.state.team1 = { name: team1Name, squad: squad1 };
        this.state.team2 = { name: team2Name, squad: squad2 };

        // Initialize Innings objects
        this.state.innings = [
            this.createInningsObject(team1Name, team2Name),
            this.createInningsObject(team2Name, team1Name)
        ];
        this.state.undoStack = [];

        // Prompt for first batsmen and bowler on-the-fly, or load pre-entered squad values
        const firstStriker = squad1[0] || 'Batsman 1';
        const firstNonStriker = squad1[1] || 'Batsman 2';
        const firstBowler = squad2[0] || 'Bowler 1';

        const inn = this.getCurrentInnings();
        inn.strikerName = firstStriker;
        inn.nonStrikerName = firstNonStriker;
        inn.currentBowlerName = firstBowler;

        // Add them to performance track lists immediately
        this.getOrCreateBatsmanPerformance(firstStriker);
        this.getOrCreateBatsmanPerformance(firstNonStriker);
        this.getOrCreateBowlerPerformance(firstBowler);

        inn.currentOver.bowlerName = firstBowler;

        // Save progress, update screen
        this.saveStateSnapshot();
        this.showView('match-view');
        this.updateUI();

        // Switch to Scorer tab
        document.getElementById('tab-scorer').click();

        this.showToast(`Match initialized! 1st Innings: ${team1Name} Batting.`, 'success');
    }

    confirmRestartMatch(ask = true) {
        if (!ask || confirm("Are you sure you want to reset this match? All live scoring data will be lost!")) {
            localStorage.removeItem('bbcc_scorer_match_state_v1');
            this.initializeState();
            this.showView('setup-view');
            this.showToast('Match state has been reset.', 'warning');
        }
    }

    // --- GETTERS & STATE INQUIRY ---
    getCurrentInnings() {
        return this.state.innings[this.state.currentInningsIndex];
    }

    getOrCreateBatsmanPerformance(name) {
        const inn = this.getCurrentInnings();
        let batsman = inn.battingPerformance.find(b => b.name.toLowerCase() === name.toLowerCase());
        if (!batsman) {
            batsman = {
                name: name,
                runs: 0,
                balls: 0,
                fours: 0,
                sixes: 0,
                status: 'not_out', // 'not_out' | 'out' | 'retired_hurt' | 'retired_out' | 'yet_to_bat'
                dismissal: 'not out'
            };
            inn.battingPerformance.push(batsman);
        }
        return batsman;
    }

    getOrCreateBowlerPerformance(name) {
        const inn = this.getCurrentInnings();
        let bowler = inn.bowlingPerformance.find(b => b.name.toLowerCase() === name.toLowerCase());
        if (!bowler) {
            bowler = {
                name: name,
                balls: 0,
                maidens: 0,
                runs: 0,
                wickets: 0
            };
            inn.bowlingPerformance.push(bowler);
        }
        return bowler;
    }

    // --- MATCH LOGIC SCORING HANDLERS ---
    
    // Tapping 0, 1, 2, 3, 4, 6 runs
    handleRunsDelivery(runs) {
        this.saveStateSnapshot();
        const inn = this.getCurrentInnings();
        
        // 1. Update batsman stats
        const striker = this.getOrCreateBatsmanPerformance(inn.strikerName);
        striker.runs += runs;
        striker.balls += 1;
        if (runs === 4) striker.fours += 1;
        if (runs === 6) striker.sixes += 1;

        // 2. Update bowler stats
        const bowler = this.getOrCreateBowlerPerformance(inn.currentBowlerName);
        bowler.balls += 1;
        bowler.runs += runs;

        // 3. Update innings score
        inn.runs += runs;
        inn.ballsCount += 1;

        // 4. Over ticker update
        inn.currentOver.legalBallsThisOver += 1;
        let visualLabel = runs === 0 ? '•' : runs.toString();
        if (runs === 4) visualLabel = '4';
        if (runs === 6) visualLabel = '6';
        
        inn.currentOver.ballsLog.push(visualLabel);
        inn.currentOver.runsConceded += runs;
        if (runs > 0) {
            inn.currentOver.isMaidenEligible = false;
        }

        // 5. Strike rotation
        if (runs % 2 !== 0) {
            this.rotateStrike();
        }

        // 6. Check end of over or innings completion
        this.checkOverAndInningsProgress();
    }

    // Swapping batsman strike manually via quick button
    handleStrikeSwapAction() {
        this.saveStateSnapshot();
        this.rotateStrike();
        this.updateUI();
        this.showToast('Strike rotated manually.', 'success');
    }

    rotateStrike() {
        const inn = this.getCurrentInnings();
        const temp = inn.strikerName;
        inn.strikerName = inn.nonStrikerName;
        inn.nonStrikerName = temp;
    }

    // --- MODALS FOR EXTRAS & WICKETS ---
    
    // EXTRAS MODAL FLOW
    openExtrasModal(type) {
        this.domElements.extrasModal.classList.remove('hidden');
        document.getElementById('extras-modal-title').textContent = `Record Extras - ${type}`;
        document.getElementById('extras-type-field').value = type;

        const runsDropdown = document.getElementById('extras-additional-runs');
        runsDropdown.value = "0";

        const descText = document.getElementById('extras-desc-text');
        const runsLabel = document.getElementById('extras-runs-label');
        const boundaryCheck = document.getElementById('extras-boundary-check-group');
        const strikeInfo = document.getElementById('extras-strike-info');

        boundaryCheck.classList.add('hidden');
        strikeInfo.classList.add('hidden');
        document.getElementById('extras-is-boundary').checked = false;

        if (type === 'Wide') {
            descText.textContent = "A Wide ball awards +1 run to the batting team and does not count as a legal delivery in the over. Were any additional runs scored (runs run by batsmen or boundary overthrows)?";
            runsLabel.textContent = "Additional Runs Scored Off Wide";
        } else if (type === 'No Ball') {
            descText.textContent = "A No Ball awards +1 run to the batting team, does not count as a legal delivery, and allows the batsman to score runs off the bat. Select runs scored below:";
            runsLabel.textContent = "Runs Scored (Off the bat or ran)";
            boundaryCheck.classList.remove('hidden');
        } else if (type === 'Byes' || type === 'Leg Byes') {
            descText.textContent = `Byes/Leg Byes count as a valid legal delivery. The batsman receives a ball faced, but the runs are recorded under team Extras, not credited to the batsman. Select runs ran below:`;
            runsLabel.textContent = `Byes/Leg Byes Ran`;
            strikeInfo.classList.remove('hidden');
        }
    }

    closeExtrasModal() {
        this.closeModal(this.domElements.extrasModal);
    }

    handleExtrasSubmission() {
        const type = document.getElementById('extras-type-field').value;
        const additionalRuns = parseInt(document.getElementById('extras-additional-runs').value);
        const isBoundary = document.getElementById('extras-is-boundary').checked;

        this.closeExtrasModal();
        this.saveStateSnapshot();

        const inn = this.getCurrentInnings();
        const striker = this.getOrCreateBatsmanPerformance(inn.strikerName);
        const bowler = this.getOrCreateBowlerPerformance(inn.currentBowlerName);

        if (type === 'Wide') {
            const totalRuns = 1 + additionalRuns;
            
            inn.runs += totalRuns;
            inn.extras.wide += totalRuns;
            
            // Wides count against bowler runs, no ball counted
            bowler.runs += totalRuns;
            
            inn.currentOver.ballsLog.push(totalRuns === 1 ? 'Wd' : `${totalRuns}Wd`);
            inn.currentOver.runsConceded += totalRuns;
            inn.currentOver.isMaidenEligible = false;

            // Wide additional runs run swap strike if odd
            if (additionalRuns % 2 !== 0) {
                this.rotateStrike();
            }

        } else if (type === 'No Ball') {
            const totalTeamRuns = 1 + additionalRuns;
            
            inn.runs += totalTeamRuns;
            inn.extras.noball += 1; // +1 No Ball Extra
            
            // Runs scored off No Ball bat go to batsman
            striker.runs += additionalRuns;
            striker.balls += 1; // bats faced
            if (isBoundary) {
                if (additionalRuns === 4) striker.fours += 1;
                if (additionalRuns === 6) striker.sixes += 1;
            }

            // Bowler concedes all runs
            bowler.runs += totalTeamRuns;

            inn.currentOver.ballsLog.push(additionalRuns === 0 ? 'Nb' : `${additionalRuns}Nb`);
            inn.currentOver.runsConceded += totalTeamRuns;
            inn.currentOver.isMaidenEligible = false;

            // Strike rotates if batsman scored odd runs off the bat
            if (additionalRuns % 2 !== 0) {
                this.rotateStrike();
            }

        } else if (type === 'Byes' || type === 'Leg Byes') {
            // Byes/Leg Byes are valid deliveries
            inn.runs += additionalRuns;
            inn.ballsCount += 1;

            striker.balls += 1; // batsman faced ball, but no runs credited
            bowler.balls += 1;  // bowler bowled valid delivery

            // Byes/Leg Byes DO NOT count against bowler runs
            if (type === 'Byes') {
                inn.extras.bye += additionalRuns;
                inn.currentOver.ballsLog.push(additionalRuns === 0 ? '•' : `${additionalRuns}B`);
            } else {
                inn.extras.legbye += additionalRuns;
                inn.currentOver.ballsLog.push(additionalRuns === 0 ? '•' : `${additionalRuns}Lb`);
            }

            inn.currentOver.legalBallsThisOver += 1;
            inn.currentOver.runsConceded += 0; // bowler conceded 0 runs, but visual updates runs
            
            if (additionalRuns % 2 !== 0) {
                this.rotateStrike();
            }
        }

        this.checkOverAndInningsProgress();
    }

    // WICKET MODAL FLOW
    openWicketModal() {
        const inn = this.getCurrentInnings();
        this.openModal(this.domElements.wicketModal);

        // Populate Batsman Out selector (Striker or Non-striker)
        const select = document.getElementById('wicket-batsman-out');
        select.innerHTML = `
            <option value="${inn.strikerName}">${inn.strikerName} (Striker)</option>
            <option value="${inn.nonStrikerName}">${inn.nonStrikerName} (Non-striker)</option>
        `;

        // Clear fielder name & new batsman fields
        document.getElementById('wicket-fielder').value = '';
        document.getElementById('wicket-new-batsman').value = '';

        // Generate Suggested Batsmen list from pre-entered squads who haven't batted yet
        this.renderSuggestedBatsmen();

        // Listen for Wicket Type shifts to toggle fielder input
        const typeSelect = document.getElementById('wicket-type');
        const fielderGroup = document.getElementById('wicket-fielder-group');
        const fielderLabel = document.getElementById('fielder-label');
        const bowlerCreditCheck = document.getElementById('wicket-bowler-credit');

        const adjustFielderInput = () => {
            const val = typeSelect.value;
            fielderGroup.classList.add('hidden');
            bowlerCreditCheck.checked = true;

            if (val === 'Caught' || val === 'Stumped') {
                fielderGroup.classList.remove('hidden');
                fielderLabel.textContent = val === 'Caught' ? 'Caught By (Fielder Name)' : 'Stumped By (Wicketkeeper)';
            } else if (val === 'Run Out') {
                fielderGroup.classList.remove('hidden');
                fielderLabel.textContent = 'Fielder / Thrower Name';
                bowlerCreditCheck.checked = false; // Runouts aren't bowler credited
            } else if (val === 'Retired Hurt') {
                bowlerCreditCheck.checked = false;
            }
        };

        typeSelect.value = 'Bowled';
        adjustFielderInput();
        typeSelect.onchange = adjustFielderInput;
    }

    renderSuggestedBatsmen() {
        const inn = this.getCurrentInnings();
        const container = document.getElementById('wicket-suggested-batsmen');
        container.innerHTML = '';

        // Filter squad names that aren't already in batting performance
        const battingSquad = this.state.currentInningsIndex === 0 ? this.state.team1.squad : this.state.team2.squad;
        const usedNames = inn.battingPerformance.map(b => b.name.toLowerCase());

        const unbatted = battingSquad.filter(name => !usedNames.includes(name.toLowerCase()));

        unbatted.forEach(name => {
            const span = document.createElement('span');
            span.className = 'suggested-tag';
            span.textContent = name;
            span.onclick = () => {
                document.getElementById('wicket-new-batsman').value = name;
            };
            container.appendChild(span);
        });
    }

    closeWicketModal() {
        this.closeModal(this.domElements.wicketModal);
    }

    handleWicketSubmission() {
        const batsmanOutName = document.getElementById('wicket-batsman-out').value;
        const dismissalType = document.getElementById('wicket-type').value;
        const fielderName = document.getElementById('wicket-fielder').value.trim();
        const isBowlerCredited = document.getElementById('wicket-bowler-credit').checked;
        const newBatsmanName = document.getElementById('wicket-new-batsman').value.trim();

        if (!newBatsmanName) {
            this.showToast('Please enter the name of the next batsman!', 'error');
            return;
        }

        this.closeWicketModal();
        this.saveStateSnapshot();

        const inn = this.getCurrentInnings();
        const striker = this.getOrCreateBatsmanPerformance(inn.strikerName);
        const nonStriker = this.getOrCreateBatsmanPerformance(inn.nonStrikerName);
        const bowler = this.getOrCreateBowlerPerformance(inn.currentBowlerName);

        // Standard Wicket adds +1 ball to striker, bowler and legal over balls
        // Unless it's a retired hurt (not a wicket)
        const isTrueWicket = dismissalType !== 'Retired Hurt';

        if (isTrueWicket) {
            inn.wickets += 1;
            bowler.balls += 1;
            
            if (isBowlerCredited) {
                bowler.wickets += 1;
                inn.currentOver.wicketsTaken += 1;
            }

            inn.ballsCount += 1;
            inn.currentOver.legalBallsThisOver += 1;
            inn.currentOver.ballsLog.push('W');

            // Format dismissal details
            let desc = '';
            if (dismissalType === 'Bowled') {
                desc = `b ${inn.currentBowlerName}`;
            } else if (dismissalType === 'Caught') {
                desc = fielderName ? `c ${fielderName} b ${inn.currentBowlerName}` : `c & b ${inn.currentBowlerName}`;
            } else if (dismissalType === 'LBW') {
                desc = `lbw b ${inn.currentBowlerName}`;
            } else if (dismissalType === 'Stumped') {
                desc = fielderName ? `st ${fielderName} b ${inn.currentBowlerName}` : `st b ${inn.currentBowlerName}`;
            } else if (dismissalType === 'Run Out') {
                desc = fielderName ? `run out (${fielderName})` : `run out`;
            } else if (dismissalType === 'Hit Wicket') {
                desc = `hit wicket b ${inn.currentBowlerName}`;
            }

            // Record batsman performance out
            const victim = batsmanOutName === inn.strikerName ? striker : nonStriker;
            victim.status = 'out';
            victim.balls += 1; // faced the wicket ball
            victim.dismissal = desc;

            // Fall of Wickets list record
            inn.fallOfWickets.push({
                wicketNum: inn.wickets,
                batsmanName: victim.name,
                teamScore: `${inn.runs}`,
                overs: `${Math.floor(inn.ballsCount / 6)}.${inn.ballsCount % 6}`
            });

            // Put new batsman in
            if (batsmanOutName === inn.strikerName) {
                inn.strikerName = newBatsmanName;
            } else {
                inn.nonStrikerName = newBatsmanName;
            }
            this.getOrCreateBatsmanPerformance(newBatsmanName);

            this.showToast(`WICKET! ${victim.name} dismissed: ${dismissalType}.`, 'warning');
        } else {
            // Retired Hurt
            const victim = batsmanOutName === inn.strikerName ? striker : nonStriker;
            victim.status = 'retired_hurt';
            victim.dismissal = 'retired hurt';

            if (batsmanOutName === inn.strikerName) {
                inn.strikerName = newBatsmanName;
            } else {
                inn.nonStrikerName = newBatsmanName;
            }
            this.getOrCreateBatsmanPerformance(newBatsmanName);
            this.showToast(`${victim.name} retired hurt. ${newBatsmanName} is on strike.`, 'success');
        }

        this.checkOverAndInningsProgress();
    }

    // RETIRE BATSMAN FLOW
    openRetireModal() {
        const inn = this.getCurrentInnings();
        this.openModal(this.domElements.retireModal);

        const select = document.getElementById('retire-batsman-select');
        select.innerHTML = `
            <option value="${inn.strikerName}">${inn.strikerName} (Striker)</option>
            <option value="${inn.nonStrikerName}">${inn.nonStrikerName} (Non-striker)</option>
        `;

        document.getElementById('retire-new-batsman').value = '';
        this.renderSuggestedRetireBatsmen();
    }

    renderSuggestedRetireBatsmen() {
        const inn = this.getCurrentInnings();
        const container = document.getElementById('retire-suggested-batsmen');
        container.innerHTML = '';

        const battingSquad = this.state.currentInningsIndex === 0 ? this.state.team1.squad : this.state.team2.squad;
        const usedNames = inn.battingPerformance.map(b => b.name.toLowerCase());
        const unbatted = battingSquad.filter(name => !usedNames.includes(name.toLowerCase()));

        unbatted.forEach(name => {
            const span = document.createElement('span');
            span.className = 'suggested-tag';
            span.textContent = name;
            span.onclick = () => {
                document.getElementById('retire-new-batsman').value = name;
            };
            container.appendChild(span);
        });
    }

    closeRetireModal() {
        this.closeModal(this.domElements.retireModal);
    }

    handleRetireSubmission() {
        const targetName = document.getElementById('retire-batsman-select').value;
        const isHurt = document.getElementById('retire-hurt-check').checked;
        const newBatsman = document.getElementById('retire-new-batsman').value.trim();

        if (!newBatsman) {
            this.showToast('Please enter the name of the incoming batsman!', 'error');
            return;
        }

        this.closeRetireModal();
        this.saveStateSnapshot();

        const inn = this.getCurrentInnings();
        const targetBatsman = this.getOrCreateBatsmanPerformance(targetName);
        
        targetBatsman.status = isHurt ? 'retired_hurt' : 'retired_out';
        targetBatsman.dismissal = isHurt ? 'retired hurt' : 'retired out';

        if (targetName === inn.strikerName) {
            inn.strikerName = newBatsman;
        } else {
            inn.nonStrikerName = newBatsman;
        }

        this.getOrCreateBatsmanPerformance(newBatsman);
        this.updateUI();
        this.showToast(`${targetName} retired. ${newBatsman} enters field.`, 'success');
    }

    // RENAME PLAYER OVERLAY ACTIONS
    triggerPlayerRename(role) {
        const inn = this.getCurrentInnings();
        this.openModal(this.domElements.renameModal);
        
        const label = document.getElementById('rename-label');
        const input = document.getElementById('rename-input');
        document.getElementById('rename-role-field').value = role;

        if (role === 'batsman1') {
            label.textContent = "Rename Striker:";
            input.value = inn.strikerName;
        } else if (role === 'batsman2') {
            label.textContent = "Rename Non-striker:";
            input.value = inn.nonStrikerName;
        } else if (role === 'bowler') {
            label.textContent = "Rename Bowler:";
            input.value = inn.currentBowlerName;
        }
    }

    closeRenameModal() {
        this.closeModal(this.domElements.renameModal);
    }

    handleRenameSubmission() {
        const role = document.getElementById('rename-role-field').value;
        const newName = document.getElementById('rename-input').value.trim();

        if (!newName) return;
        
        this.closeRenameModal();
        this.saveStateSnapshot();

        const inn = this.getCurrentInnings();

        if (role === 'batsman1') {
            const oldName = inn.strikerName;
            inn.strikerName = newName;
            this.renameInPerformanceList(oldName, newName, 'batting');
        } else if (role === 'batsman2') {
            const oldName = inn.nonStrikerName;
            inn.nonStrikerName = newName;
            this.renameInPerformanceList(oldName, newName, 'batting');
        } else if (role === 'bowler') {
            const oldName = inn.currentBowlerName;
            inn.currentBowlerName = newName;
            inn.currentOver.bowlerName = newName;
            this.renameInPerformanceList(oldName, newName, 'bowling');
        }

        this.updateUI();
        this.showToast(`Player renamed successfully.`, 'success');
    }

    renameInPerformanceList(oldName, newName, type) {
        const inn = this.getCurrentInnings();
        if (type === 'batting') {
            const b = inn.battingPerformance.find(p => p.name.toLowerCase() === oldName.toLowerCase());
            if (b) b.name = newName;
        } else {
            const bo = inn.bowlingPerformance.find(p => p.name.toLowerCase() === oldName.toLowerCase());
            if (bo) bo.name = newName;
        }
    }

    // --- OVER & INNINGS TRANSITIONS CORE ENGINE ---
    checkOverAndInningsProgress() {
        const inn = this.getCurrentInnings();
        const overLimitBalls = this.state.oversLimit * 6;

        // 1. Check if Chasing Innings 2 ended by target victory
        if (this.state.currentInningsIndex === 1) {
            const target = this.state.innings[0].runs + 1;
            if (inn.runs >= target) {
                this.endMatch();
                return;
            }
        }

        // 2. Check if All Wickets lost (max Wickets = players - 1)
        const maxWickets = this.state.maxPlayers - 1;
        if (inn.wickets >= maxWickets) {
            this.handleInningsCompletion();
            return;
        }

        // 3. Check if all scheduled overs are bowled
        if (inn.ballsCount >= overLimitBalls) {
            this.handleInningsCompletion();
            return;
        }

        // 4. Check standard Over End (6 legal deliveries)
        if (inn.currentOver.legalBallsThisOver >= 6) {
            this.handleOverEnd();
        } else {
            this.updateUI();
        }
    }

    handleOverEnd() {
        const inn = this.getCurrentInnings();
        const completedOverNum = Math.floor(inn.ballsCount / 6);
        const bowler = this.getOrCreateBowlerPerformance(inn.currentBowlerName);

        // Record Bowler Over summary
        // Calculate Maidens: If bowler conceded 0 runs, 0 wides, 0 noballs in the over
        let isMaiden = false;
        if (inn.currentOver.isMaidenEligible && inn.currentOver.runsConceded === 0) {
            isMaiden = true;
            bowler.maidens += 1;
        }

        // Push completed over to overs log
        inn.oversLog.push({
            overNum: completedOverNum,
            bowlerName: inn.currentBowlerName,
            runs: inn.currentOver.runsConceded,
            wickets: inn.currentOver.wicketsTaken,
            ballsLog: [...inn.currentOver.ballsLog]
        });

        // Rotate Strike for new over end transition (bowling from other side)
        this.rotateStrike();

        // Save progress snapshot BEFORE bowler popup to ensure undo captures completed state
        this.saveStateSnapshot();

        // Clear active over ticker state
        inn.currentOver = {
            bowlerName: '',
            ballsLog: [],
            runsConceded: 0,
            wicketsTaken: 0,
            legalBallsThisOver: 0,
            isMaidenEligible: true
        };

        // Trigger Bowler Swap Modal
        this.openBowlerModal();
    }

    openBowlerModal() {
        this.openModal(this.domElements.bowlerModal);
        document.getElementById('bowler-selection').value = '';
        
        // Show previously used bowler suggestions who are not the last bowler
        const inn = this.getCurrentInnings();
        const bowlingSquad = this.state.currentInningsIndex === 0 ? this.state.team2.squad : this.state.team1.squad;
        
        // Find previously used bowler names from bowlingPerformance
        const usedBowlers = inn.bowlingPerformance.map(b => b.name);
        const activeBowlerName = inn.currentBowlerName;

        const suggestions = bowlingSquad.length > 0 
            ? bowlingSquad.filter(name => name.toLowerCase() !== activeBowlerName.toLowerCase())
            : usedBowlers.filter(name => name.toLowerCase() !== activeBowlerName.toLowerCase());

        const container = document.getElementById('bowler-suggested-bowlers');
        container.innerHTML = '';

        suggestions.slice(0, 5).forEach(name => {
            const span = document.createElement('span');
            span.className = 'suggested-tag';
            span.textContent = name;
            span.onclick = () => {
                document.getElementById('bowler-selection').value = name;
            };
            container.appendChild(span);
        });
    }

    handleBowlerSubmission() {
        const nextBowler = document.getElementById('bowler-selection').value.trim();
        if (!nextBowler) {
            this.showToast('Please specify a bowler for the next over!', 'error');
            return;
        }

        this.closeModal(this.domElements.bowlerModal);

        const inn = this.getCurrentInnings();
        inn.currentBowlerName = nextBowler;
        inn.currentOver.bowlerName = nextBowler;

        this.getOrCreateBowlerPerformance(nextBowler);
        this.persistToLocalStorage();
        this.updateUI();

        this.showToast(`Over starts! ${nextBowler} is bowling.`, 'success');
    }

    // --- INNINGS COMPLETION FLOW ---
    handleInningsCompletion() {
        const inn = this.getCurrentInnings();
        
        // Complete any active final over to log
        if (inn.currentOver.legalBallsThisOver > 0) {
            const completedOverNum = Math.ceil(inn.ballsCount / 6);
            inn.oversLog.push({
                overNum: completedOverNum,
                bowlerName: inn.currentBowlerName,
                runs: inn.currentOver.runsConceded,
                wickets: inn.currentOver.wicketsTaken,
                ballsLog: [...inn.currentOver.ballsLog]
            });
        }

        if (this.state.currentInningsIndex === 0) {
            // End of 1st Innings: Trigger transition
            this.state.gameStatus = 'innings_transition';
            this.saveStateSnapshot();
            this.openInningsModal();
        } else {
            // End of 2nd Innings: Match over!
            this.endMatch();
        }
    }

    openInningsModal() {
        const inn = this.getCurrentInnings();
        this.openModal(this.domElements.inningsModal);

        document.getElementById('innings-modal-title').textContent = `${inn.battingTeam} Innings Complete!`;
        document.getElementById('innings-modal-text').innerHTML = `
            ${inn.battingTeam} finished at <strong>${inn.runs}/${inn.wickets}</strong> in <strong>${Math.floor(inn.ballsCount / 6)}.${inn.ballsCount % 6}</strong> Overs.
        `;

        const target = inn.runs + 1;
        document.getElementById('innings-modal-target').textContent = `${target} Runs`;
        
        const reqRate = (target / this.state.oversLimit).toFixed(2);
        document.getElementById('innings-modal-equation').textContent = `Required Run Rate: ${reqRate} runs per over`;

        // Enable Innings 2 button on scorecard panel
        document.getElementById('scorecard-inn2-btn').removeAttribute('disabled');
    }

    closeInningsModal() {
        this.closeModal(this.domElements.inningsModal);
    }

    startSecondInnings() {
        this.state.currentInningsIndex = 1;
        this.state.gameStatus = 'active';

        // Load 2nd innings starters
        const inn2 = this.getCurrentInnings();
        const battingSquad = this.state.team2.squad;
        const bowlingSquad = this.state.team1.squad;

        const firstStriker = battingSquad[0] || 'Batsman A';
        const firstNonStriker = battingSquad[1] || 'Batsman B';
        const firstBowler = bowlingSquad[0] || 'Bowler A';

        inn2.strikerName = firstStriker;
        inn2.nonStrikerName = firstNonStriker;
        inn2.currentBowlerName = firstBowler;

        this.getOrCreateBatsmanPerformance(firstStriker);
        this.getOrCreateBatsmanPerformance(firstNonStriker);
        this.getOrCreateBowlerPerformance(firstBowler);

        inn2.currentOver.bowlerName = firstBowler;

        this.saveStateSnapshot();
        this.updateUI();
        this.showToast(`Second Innings starts! ${inn2.battingTeam} chasing.`, 'success');
    }

    // --- MATCH END STAGE ---
    endMatch() {
        this.state.gameStatus = 'ended';
        this.saveStateSnapshot();
        this.openMatchOverModal();
    }

    openMatchOverModal() {
        const inn1 = this.state.innings[0];
        const inn2 = this.state.innings[1];
        const target = inn1.runs + 1;

        this.openModal(this.domElements.matchOverModal);

        let winnerText = '';
        let summaryText = `${inn1.battingTeam} ${inn1.runs}/${inn1.wickets} | ${inn2.battingTeam} ${inn2.runs}/${inn2.wickets}`;

        if (inn2.runs >= target) {
            // Chasers won
            const wicketsLeft = this.state.maxPlayers - inn2.wickets - 1;
            winnerText = `${inn2.battingTeam} won by ${wicketsLeft} wicket${wicketsLeft > 1 ? 's' : ''}`;
        } else if (inn2.wickets >= this.state.maxPlayers - 1 || inn2.ballsCount >= this.state.oversLimit * 6) {
            // Defenders won
            if (inn2.runs === inn1.runs) {
                winnerText = "Match Tied!";
            } else {
                const margin = inn1.runs - inn2.runs;
                winnerText = `${inn1.battingTeam} won by ${margin} run${margin > 1 ? 's' : ''}`;
            }
        }

        document.getElementById('winner-announcement').textContent = winnerText;
        document.getElementById('winner-summary').textContent = summaryText;

        document.getElementById('summary-overs-limit').textContent = `${this.state.oversLimit} Overs`;
        document.getElementById('summary-inn1-score').textContent = `${inn1.runs}/${inn1.wickets}`;
        document.getElementById('summary-inn2-score').textContent = `${inn2.runs}/${inn2.wickets}`;
        document.getElementById('summary-total-runs').textContent = `${inn1.runs + inn2.runs} Runs`;

        // Clear scorecard selections & open active scorecard button
        document.getElementById('scorecard-inn2-btn').removeAttribute('disabled');
    }

    // --- SCORECARD EXPORTS ---
    exportToExcel() {
        const inn1 = this.state.innings[0];
        const inn2 = this.state.innings[1];
        const dateStr = new Date().toLocaleDateString();
        
        let html = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
        <meta charset="utf-8">
        <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Match Report</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        <style>
            body { font-family: Arial, sans-serif; }
            table { border-collapse: collapse; margin-bottom: 20px; }
            th, td { border: 1px solid #cccccc; padding: 6px 10px; font-size: 11pt; }
            th { background-color: #e2e8f0; font-weight: bold; }
            .header-title { font-size: 16pt; font-weight: bold; color: #10b981; }
            .section-title { font-size: 13pt; font-weight: bold; color: #0f172a; background-color: #f1f5f9; padding: 5px; }
            .bold { font-weight: bold; }
            .text-right { text-align: right; }
        </style>
        </head>
        <body>
            <div class="header-title">BBCC Scoring Pro - Official Match Report</div>
            <div><strong>Match:</strong> ${this.state.team1.name} vs ${this.state.team2.name}</div>
            <div><strong>Date:</strong> ${dateStr}</div>
            <div><strong>Result:</strong> ${this.getMatchResultText()}</div>
            <br/>
        `;

        const compileInningsHtml = (inn, idx) => {
            let extraTotal = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
            let overTxt = `${Math.floor(inn.ballsCount / 6)}.${inn.ballsCount % 6}`;
            
            let out = `
            <table>
                <tr><th colspan="7" class="section-title">${idx + 1}st Innings - ${inn.battingTeam} Batting</th></tr>
                <tr>
                    <th>Batsman</th>
                    <th>Dismissal</th>
                    <th class="text-right">Runs</th>
                    <th class="text-right">Balls</th>
                    <th class="text-right">4s</th>
                    <th class="text-right">6s</th>
                    <th class="text-right">SR</th>
                </tr>
            `;

            if (inn.battingPerformance.length === 0) {
                out += `<tr><td colspan="7">Awaiting start of innings...</td></tr>`;
            } else {
                inn.battingPerformance.forEach(b => {
                    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                    out += `
                    <tr>
                        <td><strong>${b.name}</strong></td>
                        <td>${b.dismissal}</td>
                        <td class="text-right">${b.runs}</td>
                        <td class="text-right">${b.balls}</td>
                        <td class="text-right">${b.fours}</td>
                        <td class="text-right">${b.sixes}</td>
                        <td class="text-right">${sr}</td>
                    </tr>
                    `;
                });
            }

            out += `
                <tr class="bold">
                    <td colspan="2">Extras (Wd ${inn.extras.wide}, Nb ${inn.extras.noball}, B ${inn.extras.bye}, Lb ${inn.extras.legbye})</td>
                    <td class="text-right">${extraTotal}</td>
                    <td colspan="4"></td>
                </tr>
                <tr class="bold">
                    <td colspan="2">TOTAL (${overTxt} Overs, ${inn.wickets} Wickets)</td>
                    <td class="text-right">${inn.runs}</td>
                    <td colspan="4"></td>
                </tr>
            </table>

            <table>
                <tr>
                    <th>Bowler</th>
                    <th class="text-right">Overs</th>
                    <th class="text-right">Maidens</th>
                    <th class="text-right">Runs</th>
                    <th class="text-right">Wickets</th>
                    <th class="text-right">Econ</th>
                </tr>
            `;

            if (inn.bowlingPerformance.length === 0) {
                out += `<tr><td colspan="6">Awaiting bowling...</td></tr>`;
            } else {
                inn.bowlingPerformance.forEach(bo => {
                    const overs = `${Math.floor(bo.balls / 6)}.${bo.balls % 6}`;
                    const econ = bo.balls > 0 ? ((bo.runs / bo.balls) * 6).toFixed(2) : '0.00';
                    out += `
                    <tr>
                        <td><strong>${bo.name}</strong></td>
                        <td class="text-right">${overs}</td>
                        <td class="text-right">${bo.maidens}</td>
                        <td class="text-right">${bo.runs}</td>
                        <td class="text-right"><strong>${bo.wickets}</strong></td>
                        <td class="text-right">${econ}</td>
                    </tr>
                    `;
                });
            }

            out += `</table><br/>`;
            return out;
        };

        html += compileInningsHtml(inn1, 0);
        
        // Only render Innings 2 if it has started or match has finished
        if (inn2.battingPerformance.length > 0 || this.state.currentInningsIndex === 1 || this.state.gameStatus === 'ended') {
            html += compileInningsHtml(inn2, 1);
        }

        html += `</body></html>`;

        const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.state.team1.name}_vs_${this.state.team2.name}_Scorecard.xls`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.showToast('Excel scorecard downloaded!', 'success');
    }

    getMatchResultText() {
        const inn1 = this.state.innings[0];
        const inn2 = this.state.innings[1];
        const target = inn1.runs + 1;

        if (this.state.gameStatus !== 'ended') {
            if (this.state.currentInningsIndex === 1) {
                return "In Progress (Second Innings)";
            }
            return "In Progress (First Innings)";
        }

        if (inn2.runs >= target) {
            const wicketsLeft = this.state.maxPlayers - inn2.wickets - 1;
            return `${inn2.battingTeam} won by ${wicketsLeft} wickets`;
        } else if (inn2.wickets >= this.state.maxPlayers - 1 || inn2.ballsCount >= this.state.oversLimit * 6) {
            if (inn2.runs === inn1.runs) {
                return "Match Tied!";
            } else {
                const margin = inn1.runs - inn2.runs;
                return `${inn1.battingTeam} won by ${margin} runs`;
            }
        }
        return "Completed";
    }

    // --- UI RENDER WORKSPACE ---
    updateUI() {
        const inn = this.getCurrentInnings();
        const innIndex = this.state.currentInningsIndex;

        // 1. Navbar title Vs & Badge
        this.domElements.navTeamVs.textContent = `${this.state.team1.name} vs ${this.state.team2.name}`;
        this.domElements.navOversBadge.textContent = `${this.state.oversLimit} Overs`;

        // 2. Scoreboard Header HUD
        this.domElements.hudBattingTeam.textContent = inn.battingTeam;
        this.domElements.hudInningsLabel.textContent = innIndex === 0 ? '1st Innings' : '2nd Innings';
        this.domElements.hudRunsWickets.innerHTML = `${inn.runs}<span class="slash">/</span>${inn.wickets}`;
        
        const oversTxt = `${Math.floor(inn.ballsCount / 6)}.${inn.ballsCount % 6}`;
        this.domElements.hudOvers.innerHTML = `${oversTxt}<span class="total-overs">/${this.state.oversLimit}</span>`;

        // Current Run Rate (CRR)
        const crr = inn.ballsCount > 0 ? ((inn.runs / inn.ballsCount) * 6).toFixed(2) : "0.00";
        this.domElements.hudCrr.textContent = crr;

        // 3. Chase equation calculations for 2nd Innings
        if (innIndex === 1) {
            this.domElements.hudRrrItem.classList.remove('hidden');
            this.domElements.hudChaseBar.classList.remove('hidden');

            const target = this.state.innings[0].runs + 1;
            const runsNeeded = target - inn.runs;
            const totalBallsInnings = this.state.oversLimit * 6;
            const ballsRemaining = totalBallsInnings - inn.ballsCount;

            // Required Run Rate (RRR)
            const rrr = ballsRemaining > 0 ? ((runsNeeded / ballsRemaining) * 6).toFixed(2) : "0.00";
            this.domElements.hudRrr.textContent = rrr;

            if (runsNeeded > 0 && ballsRemaining >= 0) {
                this.domElements.hudChaseText.textContent = `${inn.battingTeam} needs ${runsNeeded} runs in ${ballsRemaining} ball${ballsRemaining !== 1 ? 's' : ''}`;
            } else if (runsNeeded <= 0) {
                this.domElements.hudChaseText.textContent = `${inn.battingTeam} has won the match!`;
            } else {
                this.domElements.hudChaseText.textContent = `Innings finished.`;
            }
        } else {
            this.domElements.hudRrrItem.classList.add('hidden');
            this.domElements.hudChaseBar.classList.add('hidden');
        }

        // 4. Over timeline tracker update
        this.renderOverTicker();

        // 5. Active Player cards updates
        this.renderActivePlayersCards();
    }

    renderOverTicker() {
        const inn = this.getCurrentInnings();
        const container = this.domElements.hudOverTicker;
        container.innerHTML = '';

        if (inn.currentOver.ballsLog.length === 0) {
            container.innerHTML = '<span class="empty-ticker-placeholder">First ball coming up...</span>';
            return;
        }

        inn.currentOver.ballsLog.forEach(ball => {
            const span = document.createElement('span');
            span.className = 'ball-badge';
            
            if (ball === '•') {
                span.classList.add('ball-dot');
                span.textContent = '•';
            } else if (ball === 'W') {
                span.classList.add('ball-wicket');
                span.textContent = 'W';
            } else if (ball.includes('Wd') || ball.includes('Nb') || ball.includes('B') || ball.includes('Lb')) {
                span.classList.add('ball-extra');
                span.textContent = ball;
            } else {
                span.classList.add('ball-run');
                span.textContent = ball;
                if (ball === '4') span.classList.add('ball-four');
                if (ball === '6') span.classList.add('ball-six');
            }

            container.appendChild(span);
        });
    }

    renderActivePlayersCards() {
        const inn = this.getCurrentInnings();

        // Batsman 1 (Striker)
        const b1 = this.getOrCreateBatsmanPerformance(inn.strikerName);
        this.domElements.b1Name.textContent = b1.name;
        this.domElements.b1Runs.textContent = b1.runs;
        this.domElements.b1Balls.textContent = b1.balls;
        this.domElements.b1Fours.textContent = b1.fours;
        this.domElements.b1Sixes.textContent = b1.sixes;
        this.domElements.b1Sr.textContent = b1.balls > 0 ? ((b1.runs / b1.balls) * 100).toFixed(1) : "0.0";

        // Batsman 2 (Non-Striker)
        const b2 = this.getOrCreateBatsmanPerformance(inn.nonStrikerName);
        this.domElements.b2Name.textContent = b2.name;
        this.domElements.b2Runs.textContent = b2.runs;
        this.domElements.b2Balls.textContent = b2.balls;
        this.domElements.b2Fours.textContent = b2.fours;
        this.domElements.b2Sixes.textContent = b2.sixes;
        this.domElements.b2Sr.textContent = b2.balls > 0 ? ((b2.runs / b2.balls) * 100).toFixed(1) : "0.0";

        // Set card active glows
        this.domElements.b1Card.classList.add('active');
        this.domElements.b2Card.classList.remove('active');

        // Bowler
        if (inn.currentBowlerName) {
            const bowler = this.getOrCreateBowlerPerformance(inn.currentBowlerName);
            this.domElements.bowlerName.textContent = bowler.name;
            this.domElements.bowlerWickets.textContent = bowler.wickets;
            
            const bowlerOvers = `${Math.floor(bowler.balls / 6)}.${bowler.balls % 6}`;
            this.domElements.bowlerOvers.textContent = bowlerOvers;
            this.domElements.bowlerMaidens.textContent = bowler.maidens;
            this.domElements.bowlerRuns.textContent = bowler.runs;
            
            this.domElements.bowlerEcon.textContent = bowler.balls > 0 ? ((bowler.runs / bowler.balls) * 6).toFixed(2) : "0.00";
        } else {
            this.domElements.bowlerName.textContent = 'Awaiting bowler';
            this.domElements.bowlerWickets.textContent = '0';
            this.domElements.bowlerOvers.textContent = '0.0';
            this.domElements.bowlerMaidens.textContent = '0';
            this.domElements.bowlerRuns.textContent = '0';
            this.domElements.bowlerEcon.textContent = '0.00';
        }
    }

    // --- FULL TAB SCORECARD COMPILER ---
    renderFullScorecard(innIndex = this.state.currentInningsIndex) {
        const inn = this.state.innings[innIndex];

        // 1. Update scorecard title header & button toggles
        document.getElementById('scorecard-inn1-btn').textContent = `${this.state.team1.name} Innings`;
        document.getElementById('scorecard-inn2-btn').textContent = `${this.state.team2.name} Innings`;

        // 2. Render Batting Table
        const battingBody = document.getElementById('scorecard-batting-body');
        battingBody.innerHTML = '';

        if (inn.battingPerformance.length === 0) {
            battingBody.innerHTML = `<tr><td colspan="7" class="text-center italic text-muted">Awaiting start of innings...</td></tr>`;
        } else {
            inn.battingPerformance.forEach(b => {
                const tr = document.createElement('tr');
                const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                
                let rowClass = '';
                if (b.status === 'out') rowClass = 'dismissed-row';
                if (b.name === inn.strikerName || b.name === inn.nonStrikerName) rowClass = 'active-row';

                tr.className = rowClass;
                tr.innerHTML = `
                    <td><strong>${b.name}</strong> ${b.name === inn.strikerName ? '🏏' : ''}</td>
                    <td class="dismissal-text">${b.dismissal}</td>
                    <td class="num-col"><strong>${b.runs}</strong></td>
                    <td class="num-col">${b.balls}</td>
                    <td class="num-col">${b.fours}</td>
                    <td class="num-col">${b.sixes}</td>
                    <td class="num-col">${sr}</td>
                `;
                battingBody.appendChild(tr);
            });
        }

        // 3. Render Extras Line
        const totalExtras = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
        document.getElementById('scorecard-extras').innerHTML = `
            Extras: <strong>${totalExtras}</strong> (Wd ${inn.extras.wide}, Nb ${inn.extras.noball}, B ${inn.extras.bye}, Lb ${inn.extras.legbye})
        `;

        // 4. Render TOTAL Line
        const overTxt = `${Math.floor(inn.ballsCount / 6)}.${inn.ballsCount % 6}`;
        document.getElementById('scorecard-total').innerHTML = `
            TOTAL: <strong>${inn.runs}/${inn.wickets}</strong> (${overTxt} Overs)
        `;

        // 5. Render DNB (Did Not Bat)
        const battingSquad = innIndex === 0 ? this.state.team1.squad : this.state.team2.squad;
        const battedNames = inn.battingPerformance.map(b => b.name.toLowerCase());
        const dnbList = battingSquad.filter(name => !battedNames.includes(name.toLowerCase()));

        const dnbContainer = document.getElementById('scorecard-dnb');
        if (dnbList.length > 0) {
            dnbContainer.classList.remove('hidden');
            dnbContainer.querySelector('.dnb-players').textContent = dnbList.join(', ');
        } else {
            dnbContainer.classList.add('hidden');
        }

        // 6. Render Bowling Table
        const bowlingBody = document.getElementById('scorecard-bowling-body');
        bowlingBody.innerHTML = '';

        if (inn.bowlingPerformance.length === 0) {
            bowlingBody.innerHTML = `<tr><td colspan="6" class="text-center italic text-muted">Awaiting bowling...</td></tr>`;
        } else {
            inn.bowlingPerformance.forEach(bowler => {
                const tr = document.createElement('tr');
                const overs = `${Math.floor(bowler.balls / 6)}.${bowler.balls % 6}`;
                const econ = bowler.balls > 0 ? ((bowler.runs / bowler.balls) * 6).toFixed(2) : '0.00';

                tr.innerHTML = `
                    <td><strong>${bowler.name}</strong></td>
                    <td class="num-col">${overs}</td>
                    <td class="num-col">${bowler.maidens}</td>
                    <td class="num-col">${bowler.runs}</td>
                    <td class="num-col"><strong>${bowler.wickets}</strong></td>
                    <td class="num-col">${econ}</td>
                `;
                bowlingBody.appendChild(tr);
            });
        }

        // 7. Render FOW (Fall of Wickets)
        const fowContainer = document.getElementById('scorecard-fow');
        fowContainer.innerHTML = '';

        if (inn.fallOfWickets.length === 0) {
            fowContainer.innerHTML = `<span class="empty-fow">No wickets fallen.</span>`;
        } else {
            inn.fallOfWickets.forEach(f => {
                const span = document.createElement('span');
                span.className = 'fow-item';
                span.innerHTML = `<strong>${f.wicketNum}-${f.teamScore}</strong> (${f.batsmanName}, ${f.overs} ov)`;
                fowContainer.appendChild(span);
            });
        }
    }

    // --- RENDERING BALL-BY-BALL COMMENTARY HISTORY ---
    renderMatchLog() {
        const inn = this.getCurrentInnings();

        // 1. Deliveries Log (Recent First)
        const listLog = document.getElementById('history-balls-log');
        listLog.innerHTML = '';

        // Compile logs by analyzing completed overs
        const totalLogs = [];

        inn.oversLog.forEach(ov => {
            let ballNum = 1;
            ov.ballsLog.forEach(ballVal => {
                let desc = `Bowler ${ov.bowlerName} to batsman. `;
                if (ballVal === '•') desc += 'Dot ball.';
                else if (ballVal === 'W') desc += 'WICKET falls.';
                else if (ballVal.includes('Wd')) desc += `Wide delivery (${ballVal}).`;
                else if (ballVal.includes('Nb')) desc += `No Ball delivery (${ballVal}).`;
                else if (ballVal.includes('B')) desc += `Byes ran (${ballVal}).`;
                else if (ballVal.includes('Lb')) desc += `Leg Byes ran (${ballVal}).`;
                else desc += `${ballVal} run${parseInt(ballVal) > 1 ? 's' : ''} scored.`;

                totalLogs.unshift({
                    overBall: `${ov.overNum - 1}.${ballNum}`,
                    value: ballVal,
                    desc: desc
                });

                // Increment ball count only if legal delivery
                if (!ballVal.includes('Wd') && !ballVal.includes('Nb')) {
                    ballNum++;
                }
            });
        });

        // Add current live over deliveries to timeline
        let liveBallNum = 1;
        inn.currentOver.ballsLog.forEach(ballVal => {
            let desc = `Bowler ${inn.currentBowlerName} to batsman. `;
            if (ballVal === '•') desc += 'Dot ball.';
            else if (ballVal === 'W') desc += 'WICKET falls.';
            else if (ballVal.includes('Wd')) desc += `Wide delivery (${ballVal}).`;
            else if (ballVal.includes('Nb')) desc += `No Ball delivery (${ballVal}).`;
            else if (ballVal.includes('B')) desc += `Byes ran (${ballVal}).`;
            else if (ballVal.includes('Lb')) desc += `Leg Byes ran (${ballVal}).`;
            else desc += `${ballVal} run${parseInt(ballVal) > 1 ? 's' : ''} scored.`;

            totalLogs.unshift({
                overBall: `${Math.floor(inn.ballsCount / 6)}.${liveBallNum}`,
                value: ballVal,
                desc: desc
            });

            if (!ballVal.includes('Wd') && !ballVal.includes('Nb')) {
                liveBallNum++;
            }
        });

        if (totalLogs.length === 0) {
            listLog.innerHTML = '<div class="empty-log-placeholder">Waiting for the match to begin...</div>';
        } else {
            totalLogs.forEach(log => {
                const div = document.createElement('div');
                div.className = 'log-item';
                
                let badgeClass = 'ball-run';
                if (log.value === '•') badgeClass = 'ball-dot';
                else if (log.value === 'W') badgeClass = 'ball-wicket';
                else if (log.value.includes('Wd') || log.value.includes('Nb') || log.value.includes('B') || log.value.includes('Lb')) badgeClass = 'ball-extra';
                else if (log.value === '4') badgeClass = 'ball-four';
                else if (log.value === '6') badgeClass = 'ball-six';

                div.innerHTML = `
                    <div class="log-badge-area">
                        <span class="ball-badge ${badgeClass}">${log.value}</span>
                    </div>
                    <div class="log-desc">${log.desc}</div>
                    <div class="log-over-num">Over ${log.overBall}</div>
                `;
                listLog.appendChild(div);
            });
        }

        // 2. Overs summaries (Recent completed overs first)
        const listOvers = document.getElementById('history-overs-log');
        listOvers.innerHTML = '';

        if (inn.oversLog.length === 0) {
            listOvers.innerHTML = '<div class="empty-log-placeholder">No overs completed yet.</div>';
        } else {
            [...inn.oversLog].reverse().forEach(ov => {
                const div = document.createElement('div');
                div.className = 'over-summary-card';
                div.innerHTML = `
                    <div>
                        <div class="over-num">Over ${ov.overNum}</div>
                        <div class="bowler-info">Bowled by: <strong>${ov.bowlerName}</strong></div>
                    </div>
                    <div class="over-balls-list">
                        ${ov.ballsLog.map(b => `<span class="ball-badge ${b === '•' ? 'ball-dot' : b === 'W' ? 'ball-wicket' : (b.includes('Wd') || b.includes('Nb') || b.includes('B') || b.includes('Lb')) ? 'ball-extra' : 'ball-run'}">${b}</span>`).join('')}
                    </div>
                    <div class="runs-conceded">
                        ${ov.runs} Runs | ${ov.wickets} Wkts
                    </div>
                `;
                listOvers.appendChild(div);
            });
        }
    }

    // --- SYSTEM TOAST NOTIFICATION UTILITY ---
    showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <span>${message}</span>
            <button style="background:transparent;border:none;color:inherit;cursor:pointer;margin-left:10px;font-weight:700;" onclick="this.parentElement.remove()">×</button>
        `;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            if (toast && toast.parentElement) {
                toast.style.opacity = '0';
                toast.style.transform = 'translateX(100%)';
                toast.style.transition = 'all 0.3s ease';
                setTimeout(() => toast.remove(), 300);
            }
        }, 3500);
    }
}

// Instantiate and start app
const app = new CricketScorerApp();
document.addEventListener('DOMContentLoaded', () => {
    app.start();

    // Register Service Worker for PWA Offline Capability
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('[PWA] Service Worker registered successfully scope:', reg.scope))
            .catch(err => console.error('[PWA] Service Worker registration failed:', err));
    }
});
