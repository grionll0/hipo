document.addEventListener('DOMContentLoaded', () => {
    const video = document.getElementById('player');
    const originalLink = "https://jcevents.hotstar.com/bpk-tv/f0e3e64ae415771d8e460317ce97aa5e/Fallback/index2.m3u8?%7CCookie=hdntl=exp=1768793362~acl=%2F*~id=70e49ec6ef06a45d555dad8ea38f6379~data=hdntl~hmac=15268f35393335992f701ff19094ee5ef31f6092d42b0fb6a9f854952d0f43c0";
    const source = `/proxy?url=${encodeURIComponent(originalLink)}`;

    // UI Stats Elements
    const bitrateStat = document.getElementById('bitrate-stat');
    const resStat = document.getElementById('res-stat');
    const audioStat = document.getElementById('audio-stat'); // New stat

    // --- PREMIUM AUDIO ENGINE (Web Audio API) ---
    let audioCtx, sourceNode, bassNode, trebleNode, compressorNode;
    let audioEnhanced = false;

    function initAudioEngine() {
        if (audioCtx) return;

        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();

        sourceNode = audioCtx.createMediaElementSource(video);

        // 1. Bass Boost (Low Shelf Filter)
        bassNode = audioCtx.createBiquadFilter();
        bassNode.type = 'lowshelf';
        bassNode.frequency.value = 200; // Hz
        bassNode.gain.value = 0; // Default flat

        // 2. Vocal/Treble Clarity (High Shelf Filter)
        trebleNode = audioCtx.createBiquadFilter();
        trebleNode.type = 'highshelf';
        trebleNode.frequency.value = 2000; // Hz
        trebleNode.gain.value = 0; // Default flat

        // 3. Dynamics Compressor (Cinema leveling)
        compressorNode = audioCtx.createDynamicsCompressor();
        compressorNode.threshold.value = -24;
        compressorNode.knee.value = 30;
        compressorNode.ratio.value = 12;
        compressorNode.attack.value = 0.003;
        compressorNode.release.value = 0.25;

        // Connect Chain: Source -> Bass -> Treble -> Compressor -> Destination
        // We disconnect direct destination first
        sourceNode.disconnect();

        sourceNode.connect(bassNode);
        bassNode.connect(trebleNode);
        trebleNode.connect(compressorNode);
        compressorNode.connect(audioCtx.destination);
    }

    window.toggleAudioBoost = function () {
        if (!audioCtx) initAudioEngine();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        audioEnhanced = !audioEnhanced;
        const btn = document.getElementById('btn-audio-boost');
        const status = document.getElementById('audio-enhancement-status');

        if (audioEnhanced) {
            // Apply Boosts
            bassNode.gain.setTargetAtTime(8, audioCtx.currentTime, 0.1); // +8dB Bass
            trebleNode.gain.setTargetAtTime(4, audioCtx.currentTime, 0.1); // +4dB Treble
            btn.classList.add('active');
            btn.innerText = "Audio Enhanced: ON";
            status.innerText = "Cinema Mode Active";
            status.style.color = "#00E5FF";
        } else {
            // Flatten
            bassNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
            trebleNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
            btn.classList.remove('active');
            btn.innerText = "Enable Audio Boost";
            status.innerText = "Standard Audio";
            status.style.color = "var(--text-secondary)";
        }
    };
    // ---------------------------------------------

    // Default options
    const defaultOptions = {
        controls: [
            'play-large', 'play', 'rewind', 'fast-forward',
            'current-time', 'duration', 'progress',
            'mute', 'volume', 'settings', 'pip', 'airplay', 'fullscreen'
        ],
        settings: ['quality', 'speed', 'audio'], // Added fake 'audio' if supported by custom logic, but Plyr uses tracks
        quality: { default: 0, options: [0], forced: true, onChange: (e) => updateQuality(e) }
    };

    let hls;

    if (Hls.isSupported()) {
        hls = new Hls({
            debug: false,
            enableWorker: true,
            lowLatencyMode: true,
            // Prefer higher quality audio codecs
            defaultAudioCodec: 'mp4a.40.2',
        });

        hls.loadSource(source);

        hls.on(Hls.Events.MANIFEST_PARSED, function (event, data) {
            console.log("Manifest loaded.");

            // Quality Setup (Video)
            const availableQualities = hls.levels.map((l) => l.height);
            defaultOptions.quality = {
                default: 0,
                options: [0, ...hls.levels.map(l => l.height).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => b - a)],
                forced: true,
                onChange: (newQuality) => updateQuality(newQuality)
            };

            const player = new Plyr(video, defaultOptions);
            hls.attachMedia(video);

            // AUTO-START Audio Engine interaction on first play
            player.on('play', () => {
                if (!audioCtx) initAudioEngine();
                if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
            });
        });

        // Audio Track Detection
        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, function (event, data) {
            const tracks = data.audioTracks;
            console.log("Audio Tracks found:", tracks);
            if (tracks.length > 0) {
                const trackName = tracks[0].name || tracks[0].lang || 'Stereo';
                if (audioStat) audioStat.innerText = trackName.toUpperCase();
            }
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, function (event, data) {
            const level = hls.levels[data.level];
            if (level) {
                if (resStat) resStat.innerText = level.height + 'p';
                if (bitrateStat) bitrateStat.innerText = (level.bitrate / 1000).toFixed(0) + ' kbps';
            }
        });

        // Error Recovery
        hls.on(Hls.Events.ERROR, function (event, data) {
            if (data.fatal) {
                switch (data.type) {
                    case Hls.ErrorTypes.NETWORK_ERROR:
                        hls.startLoad();
                        break;
                    case Hls.ErrorTypes.MEDIA_ERROR:
                        hls.recoverMediaError();
                        break;
                    default:
                        hls.destroy();
                        break;
                }
            }
        });
    } else {
        const player = new Plyr(video, defaultOptions);
        video.src = source;
    }

    function updateQuality(newQuality) {
        if (!hls) return;
        if (newQuality === 0) {
            hls.currentLevel = -1;
            if (resStat) resStat.innerText = 'Auto';
        } else {
            const levelIndex = hls.levels.findIndex(l => l.height === newQuality);
            if (levelIndex !== -1) {
                hls.currentLevel = levelIndex;
            }
        }
    }
});
